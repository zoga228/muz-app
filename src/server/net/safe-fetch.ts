/**
 * safeFetch — единственный способ загрузить адрес, полученный от пользователя
 * (обход сайта, адрес исходящего вебхука, ссылка на медиа).
 *
 * Что гарантирует:
 *  - только http/https, без логина и пароля в адресе, только разрешённые порты;
 *  - имя хоста разрешается один раз, проверяются ВСЕ полученные адреса, а соединение
 *    идёт строго на проверенный адрес — подменить DNS между проверкой и соединением нельзя;
 *  - перенаправления выполняются вручную, и каждое проходит все проверки заново;
 *  - общий таймаут и предел размера ответа (тело читается потоком и обрывается).
 *
 * В `safeFetch` нет опций и переменных окружения, которые разрешают внутренние адреса.
 * Подмена правил возможна только через `createSafeFetch` — она нужна автотестам.
 */
import { lookup as dnsLookup } from "node:dns/promises";
import { Agent, fetch as undiciFetch } from "undici";
import { BRAND_NAME } from "@/config/brand";
import { classifyAddress, inspectHostname } from "./address-rules";

export type SafeFetchErrorCode =
  | "invalid_url"
  | "blocked_protocol"
  | "blocked_host"
  | "blocked_address"
  | "blocked_port"
  | "dns_failed"
  | "too_many_redirects"
  | "timeout"
  | "too_large"
  | "bad_content_type"
  | "network";

const ERROR_MESSAGES: Record<SafeFetchErrorCode, string> = {
  invalid_url: "Некорректный адрес",
  blocked_protocol: "Разрешены только адреса http и https",
  blocked_host: "Этот адрес недоступен для загрузки",
  blocked_address: "Адрес ведёт во внутреннюю сеть",
  blocked_port: "Этот порт недоступен для загрузки",
  dns_failed: "Не удалось найти сайт по этому имени",
  too_many_redirects: "Слишком много перенаправлений",
  timeout: "Сайт не ответил вовремя",
  too_large: "Ответ слишком большой",
  bad_content_type: "Неподходящий тип содержимого",
  network: "Не удалось загрузить адрес",
};

/**
 * Ошибка загрузки. `code` — для логики и выбора текста в интерфейсе; `message` безопасно
 * показывать пользователю. Подробности (`detail`, `cause`) — только для журнала сервера.
 */
export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;
  readonly detail?: string;

  constructor(code: SafeFetchErrorCode, detail?: string, options?: { cause?: unknown }) {
    super(ERROR_MESSAGES[code], options);
    this.name = "SafeFetchError";
    this.code = code;
    this.detail = detail;
  }
}

export type SafeFetchMethod = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";

export type SafeFetchOptions = {
  method?: SafeFetchMethod;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  /** Общий таймаут на всё: DNS, соединение, перенаправления и чтение тела. По умолчанию 15 с. */
  timeoutMs?: number;
  /** Предел размера ответа после распаковки. По умолчанию 5 МБ. */
  maxBytes?: number;
  /** Сколько перенаправлений допустимо: от 0 до 5, по умолчанию 5. */
  maxRedirects?: number;
  /** Разрешённые порты. По умолчанию 80 и 443. */
  allowedPorts?: readonly number[];
  /** Допустимые типы содержимого: точные (`text/html`) или с маской (`image/*`). По умолчанию любые. */
  allowedContentTypes?: readonly string[];
  /** Разрешить перенаправление с https на http. По умолчанию запрещено. */
  allowHttpsDowngrade?: boolean;
};

export type SafeFetchResult = {
  status: number;
  ok: boolean;
  /** Итоговый адрес после перенаправлений. */
  url: string;
  headers: Headers;
  bytes: Buffer;
  /** Текст в кодировке из Content-Type (если она не указана или неизвестна — UTF-8). */
  text(): string;
  /** Разбор тела как JSON; на некорректном JSON бросает SyntaxError. */
  json<T = unknown>(): T;
};

export type ResolvedAddress = { address: string; family: 4 | 6 };
export type LookupFunction = (hostname: string) => Promise<ResolvedAddress[]>;

/** Один сетевой запрос без перенаправлений на заранее проверенные адреса. */
export type TransportRequest = {
  url: URL;
  method: SafeFetchMethod;
  headers: Record<string, string>;
  body?: string | Uint8Array;
  signal: AbortSignal;
  /** Адреса, прошедшие проверку: соединяться можно только с ними. */
  addresses: readonly ResolvedAddress[];
};
export type TransportResponse = {
  status: number;
  headers: Headers;
  body: ReadableStream<Uint8Array> | null;
  /** Освободить соединение; вызывается всегда, в том числе после ошибки. */
  close(): Promise<void>;
};
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

export type SafeFetchFactoryOptions = {
  /** Разрешение имён. По умолчанию — системное (все адреса A и AAAA). */
  lookup?: LookupFunction;
  /** Решает, можно ли соединяться с адресом. По умолчанию — правила из address-rules. */
  allowAddress?: (address: string) => boolean;
  /** Сетевой слой. По умолчанию — undici с соединением строго на проверенный адрес. */
  transport?: Transport;
};

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const DEFAULT_PORTS: readonly number[] = [80, 443];
const MAX_URL_LENGTH = 2048;
const CONNECT_TIMEOUT_MS = 10_000;
const METHODS: readonly SafeFetchMethod[] = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/** Заголовки, которыми управляет сам модуль или транспорт: от вызывающего кода не принимаются. */
const MANAGED_HEADERS: ReadonlySet<string> = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "upgrade",
  "te",
  "trailer",
  "keep-alive",
  "proxy-authorization",
  "proxy-connection",
  "user-agent",
]);
/** Не уходят на другой источник при перенаправлении. */
const CREDENTIAL_HEADERS: readonly string[] = ["authorization", "cookie"];
/** Теряют смысл, когда перенаправление превращает запрос в GET без тела. */
const BODY_HEADERS: readonly string[] = ["content-type", "content-encoding", "content-language", "content-location"];

const USER_AGENT = `${BRAND_NAME.replace(/[^A-Za-z0-9._-]+/g, "-") || "app"}/1.0`;

type Settings = {
  method: SafeFetchMethod;
  headers: Record<string, string>;
  body: string | Uint8Array | undefined;
  timeoutMs: number;
  maxBytes: number;
  maxRedirects: number;
  allowedPorts: ReadonlySet<number>;
  allowedContentTypes: readonly string[] | undefined;
  allowHttpsDowngrade: boolean;
};

function positiveInt(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) throw new TypeError(`safeFetch: ${name} должен быть числом больше нуля`);
  return Math.floor(value);
}

function normalizeOptions(options: SafeFetchOptions): Settings {
  const method = (options.method ?? "GET").toUpperCase() as SafeFetchMethod;
  if (!METHODS.includes(method)) throw new TypeError(`safeFetch: метод ${method} не поддерживается`);
  if (options.body !== undefined && (method === "GET" || method === "HEAD")) {
    throw new TypeError(`safeFetch: у запроса ${method} не может быть тела`);
  }

  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    const key = name.toLowerCase();
    if (!MANAGED_HEADERS.has(key)) headers[key] = value;
  }
  headers["user-agent"] = USER_AGENT;
  headers.accept ??= "*/*";

  const redirects = options.maxRedirects ?? MAX_REDIRECTS;
  if (!Number.isInteger(redirects) || redirects < 0) throw new TypeError("safeFetch: maxRedirects должен быть целым числом от 0 до 5");

  const ports = options.allowedPorts ?? DEFAULT_PORTS;
  for (const port of ports) {
    if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new TypeError("safeFetch: некорректный порт в allowedPorts");
  }

  return {
    method,
    headers,
    body: options.body,
    timeoutMs: positiveInt(options.timeoutMs, DEFAULT_TIMEOUT_MS, "timeoutMs"),
    maxBytes: positiveInt(options.maxBytes, DEFAULT_MAX_BYTES, "maxBytes"),
    maxRedirects: Math.min(redirects, MAX_REDIRECTS),
    allowedPorts: new Set(ports),
    allowedContentTypes: options.allowedContentTypes?.map((type) => type.trim().toLowerCase()),
    allowHttpsDowngrade: options.allowHttpsDowngrade ?? false,
  };
}

function parseUrl(input: string | URL): URL {
  const raw = typeof input === "string" ? input.trim() : input.href;
  if (raw.length === 0 || raw.length > MAX_URL_LENGTH) throw new SafeFetchError("invalid_url", "пустой или слишком длинный адрес");
  // Пробелы и управляющие символы разборщик адресов молча выбрасывает — считаем это ошибкой.
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) throw new SafeFetchError("invalid_url", "пробел или управляющий символ в адресе");
  try {
    return new URL(raw);
  } catch {
    throw new SafeFetchError("invalid_url", "адрес не разбирается");
  }
}

const systemLookup: LookupFunction = async (hostname) => {
  const records = await dnsLookup(hostname, { all: true, verbatim: true });
  return records.map((record) => ({ address: record.address, family: record.family === 6 ? 6 : 4 }));
};

const defaultAllowAddress = (address: string): boolean => classifyAddress(address).allowed;

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | Array<{ address: string; family: number }>,
  family?: number,
) => void;

/**
 * Разрешение имён для сокета: отдаёт только заранее проверенные адреса и только для того хоста,
 * под который создано соединение. Если адрес в ссылке — это IP, Node сюда не обращается вовсе.
 */
function pinnedLookup(expectedHost: string, addresses: readonly ResolvedAddress[]) {
  return (hostname: string, options: unknown, callback?: LookupCallback): void => {
    const done = (typeof options === "function" ? options : callback) as LookupCallback;
    const settings = (typeof options === "object" && options !== null ? options : {}) as { all?: boolean; family?: number | string };
    const requested = hostname.toLowerCase().replace(/\.$/, "");
    const family = settings.family === 4 || settings.family === "IPv4" ? 4 : settings.family === 6 || settings.family === "IPv6" ? 6 : 0;
    const matching = requested === expectedHost ? addresses.filter((item) => family === 0 || item.family === family) : [];
    if (matching.length === 0) {
      const error: NodeJS.ErrnoException = new Error("Адрес не входит в список проверенных");
      error.code = "ENOTFOUND";
      done(error, []);
      return;
    }
    if (settings.all) done(null, matching.map((item) => ({ address: item.address, family: item.family })));
    else done(null, matching[0].address, matching[0].family);
  };
}

const undiciTransport: Transport = async (request) => {
  const host = request.url.hostname.toLowerCase().replace(/\.$/, "");
  // Отдельный агент на каждый запрос: соединения не переиспользуются между проверками.
  const agent = new Agent({
    connect: { lookup: pinnedLookup(host, request.addresses), timeout: CONNECT_TIMEOUT_MS },
    pipelining: 0,
  });
  const close = async (): Promise<void> => {
    await agent.destroy().catch(() => {});
  };
  try {
    const response = await undiciFetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      redirect: "manual",
      signal: request.signal,
      dispatcher: agent,
    });
    return {
      status: response.status,
      headers: new Headers(Array.from(response.headers.entries())),
      body: response.body as ReadableStream<Uint8Array> | null,
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
};

function matchesContentType(header: string | null, allowed: readonly string[]): boolean {
  const type = (header ?? "").split(";")[0].trim().toLowerCase();
  if (type === "") return false;
  return allowed.some((pattern) => (pattern.endsWith("/*") ? type.startsWith(pattern.slice(0, -1)) : type === pattern));
}

function decodeText(bytes: Buffer, contentType: string | null): string {
  const charset = /charset\s*=\s*"?([^";\s]+)/i.exec(contentType ?? "")?.[1];
  if (charset) {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      // Неизвестная кодировка — читаем как UTF-8.
    }
  }
  return new TextDecoder("utf-8").decode(bytes);
}

async function readBody(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) throw new SafeFetchError("too_large", `получено больше ${maxBytes} байт`);
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  return Buffer.concat(chunks, total);
}

export type SafeFetch = (input: string | URL, options?: SafeFetchOptions) => Promise<SafeFetchResult>;

/**
 * Собрать свой вариант safeFetch. Нужен автотестам: подменить разрешение имён, правило
 * допустимых адресов или сетевой слой. В рабочем коде используйте готовый `safeFetch`.
 */
export function createSafeFetch(factoryOptions: SafeFetchFactoryOptions = {}): SafeFetch {
  const lookup = factoryOptions.lookup ?? systemLookup;
  const allowAddress = factoryOptions.allowAddress ?? defaultAllowAddress;
  const transport = factoryOptions.transport ?? undiciTransport;

  /** Все проверки одного адреса; возвращает адреса, с которыми можно соединяться. */
  async function resolveTarget(url: URL, settings: Settings): Promise<ResolvedAddress[]> {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new SafeFetchError("blocked_protocol", url.protocol);
    if (url.username !== "" || url.password !== "") throw new SafeFetchError("invalid_url", "логин или пароль в адресе");

    const host = inspectHostname(url.hostname);
    if (host.kind === "blocked") throw new SafeFetchError("blocked_host", host.reason);

    const port = url.port === "" ? (url.protocol === "https:" ? 443 : 80) : Number(url.port);
    if (!settings.allowedPorts.has(port)) throw new SafeFetchError("blocked_port", String(port));

    if (host.kind === "ip") {
      if (!allowAddress(host.address)) throw new SafeFetchError("blocked_address", host.address);
      return [{ address: host.address, family: host.address.includes(":") ? 6 : 4 }];
    }

    let records: ResolvedAddress[];
    try {
      records = await lookup(host.name);
    } catch (error) {
      throw new SafeFetchError("dns_failed", host.name, { cause: error });
    }
    if (records.length === 0) throw new SafeFetchError("dns_failed", host.name);
    // Один внутренний адрес среди публичных — уже отказ: иначе соединение может уйти на него.
    for (const record of records) {
      if (!allowAddress(record.address)) throw new SafeFetchError("blocked_address", `${host.name} → ${record.address}`);
    }
    const unique = new Map(records.map((record) => [record.address, record]));
    return [...unique.values()];
  }

  async function execute(input: string | URL, settings: Settings, signal: AbortSignal): Promise<SafeFetchResult> {
    let url = parseUrl(input);
    let method = settings.method;
    let body = settings.body;
    let headers = { ...settings.headers };

    for (let redirects = 0; ; redirects += 1) {
      const addresses = await resolveTarget(url, settings);
      signal.throwIfAborted();

      let response: TransportResponse;
      try {
        response = await transport({ url, method, headers, body, signal, addresses });
      } catch (error) {
        if (error instanceof SafeFetchError) throw error;
        throw new SafeFetchError("network", url.host, { cause: error });
      }

      try {
        const location = response.headers.get("location");
        if (REDIRECT_STATUSES.has(response.status) && location !== null) {
          if (redirects >= settings.maxRedirects) throw new SafeFetchError("too_many_redirects");
          let next: URL;
          try {
            next = new URL(location, url);
          } catch {
            throw new SafeFetchError("invalid_url", "некорректный адрес перенаправления");
          }
          if (next.href.length > MAX_URL_LENGTH) throw new SafeFetchError("invalid_url", "слишком длинный адрес перенаправления");
          if (url.protocol === "https:" && next.protocol === "http:" && !settings.allowHttpsDowngrade) {
            throw new SafeFetchError("blocked_protocol", "перенаправление с https на http");
          }

          const becomesGet = response.status === 303 ? method !== "HEAD" : (response.status === 301 || response.status === 302) && method === "POST";
          const nextHeaders = { ...headers };
          if (becomesGet) {
            method = "GET";
            body = undefined;
            for (const name of BODY_HEADERS) delete nextHeaders[name];
          }
          if (next.origin !== url.origin) {
            for (const name of CREDENTIAL_HEADERS) delete nextHeaders[name];
          }
          headers = nextHeaders;
          url = next;
          await response.body?.cancel().catch(() => {});
          continue;
        }

        if (settings.allowedContentTypes && !matchesContentType(response.headers.get("content-type"), settings.allowedContentTypes)) {
          throw new SafeFetchError("bad_content_type", response.headers.get("content-type") ?? "не указан");
        }
        const declared = Number(response.headers.get("content-length"));
        // У HEAD тела нет, а Content-Length описывает сам ресурс — предел к нему не относится.
        if (method !== "HEAD" && Number.isFinite(declared) && declared > settings.maxBytes) {
          throw new SafeFetchError("too_large", `Content-Length ${declared}`);
        }

        let bytes: Buffer;
        try {
          bytes = method === "HEAD" ? Buffer.alloc(0) : await readBody(response.body, settings.maxBytes);
        } catch (error) {
          if (error instanceof SafeFetchError) throw error;
          throw new SafeFetchError("network", url.host, { cause: error });
        }

        const contentType = response.headers.get("content-type");
        const text = (): string => decodeText(bytes, contentType);
        return {
          status: response.status,
          ok: response.status >= 200 && response.status < 300,
          url: url.href,
          headers: response.headers,
          bytes,
          text,
          json: <T = unknown>() => JSON.parse(text()) as T,
        };
      } finally {
        await response.body?.cancel().catch(() => {});
        await response.close().catch(() => {});
      }
    }
  }

  return async function safeFetchImpl(input, options = {}) {
    const settings = normalizeOptions(options);
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new SafeFetchError("timeout", `${settings.timeoutMs} мс`));
        // Прерываем запрос после отказа: вызывающий код уже получил «timeout», а не «network».
        controller.abort();
      }, settings.timeoutMs);
    });
    const work = execute(input, settings, controller.signal);
    // После таймаута незавершённая работа ещё отклонится сама — это не должно стать необработанной ошибкой.
    work.catch(() => {});
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Загрузка адреса, полученного от пользователя, по настоящим правилам. */
export const safeFetch: SafeFetch = createSafeFetch();

export default safeFetch;
