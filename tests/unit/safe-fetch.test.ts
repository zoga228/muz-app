import http from "node:http";
import { gzipSync } from "node:zlib";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BRAND_NAME } from "@/config/brand";
import defaultSafeFetch, {
  createSafeFetch,
  safeFetch,
  SafeFetchError,
  type LookupFunction,
  type SafeFetchErrorCode,
  type SafeFetchOptions,
  type Transport,
} from "@/server/net/safe-fetch";

/**
 * Локальный сервер слушает 127.0.0.1 — адрес, который настоящие правила запрещают.
 * Тесты ходят к нему только через фабрику с явно подменённым `allowAddress`.
 */
let server: http.Server;
let port: number;

const DNS: Record<string, Array<{ address: string; family: 4 | 6 }>> = {
  "site.example.com": [{ address: "127.0.0.1", family: 4 }],
  "other.example.com": [{ address: "127.0.0.1", family: 4 }],
  "internal.example.com": [{ address: "10.0.0.5", family: 4 }],
  "metadata.example.com": [{ address: "169.254.169.254", family: 4 }],
  "mixed.example.com": [
    { address: "93.184.216.34", family: 4 },
    { address: "192.168.1.10", family: 4 },
  ],
  "mixed6.example.com": [
    { address: "93.184.216.34", family: 4 },
    { address: "::1", family: 6 },
  ],
  "mapped.example.com": [{ address: "::ffff:127.0.0.1", family: 6 }],
  "public.example.com": [{ address: "93.184.216.34", family: 4 }],
  "empty.example.com": [],
};

const lookupCalls: string[] = [];
const fakeLookup: LookupFunction = async (hostname) => {
  lookupCalls.push(hostname);
  const records = DNS[hostname];
  if (!records) throw Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" });
  return records;
};

/** Тестовый вариант: разрешён только локальный сервер, всё остальное — как в настоящих правилах. */
const localFetch = createSafeFetch({ lookup: fakeLookup, allowAddress: (address) => address === "127.0.0.1" });
/** Настоящие правила адресов, подменено только разрешение имён. */
const strictFetch = createSafeFetch({ lookup: fakeLookup });

const local = (path: string, host = "site.example.com"): string => `http://${host}:${port}${path}`;
const withPort = (options: SafeFetchOptions = {}): SafeFetchOptions => ({ allowedPorts: [port], ...options });

async function expectCode(promise: Promise<unknown>, code: SafeFetchErrorCode): Promise<SafeFetchError> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught, `ожидалась ошибка ${code}`).toBeInstanceOf(SafeFetchError);
  expect((caught as SafeFetchError).code).toBe(code);
  return caught as SafeFetchError;
}

function readRequestBody(request: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

beforeAll(async () => {
  server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
    const route = url.pathname;

    if (route === "/ok") {
      response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      response.end("привет");
    } else if (route === "/json") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true, items: [1, 2] }));
    } else if (route === "/html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end("<p>страница</p>");
    } else if (route === "/no-type") {
      response.writeHead(200);
      response.end("без типа");
    } else if (route === "/cp1251") {
      response.writeHead(200, { "content-type": "text/html; charset=windows-1251" });
      // «Привет» в windows-1251.
      response.end(Buffer.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]));
    } else if (route === "/not-found") {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("нет такой страницы");
    } else if (route === "/redirect") {
      response.writeHead(Number(url.searchParams.get("status") ?? 302), { location: url.searchParams.get("to") ?? "/ok" });
      response.end("перенаправление");
    } else if (route === "/redirect-no-location") {
      response.writeHead(302);
      response.end("без адреса");
    } else if (route === "/chain") {
      const left = Number(url.searchParams.get("left") ?? 0);
      if (left > 0) {
        response.writeHead(302, { location: `/chain?left=${left - 1}` });
        response.end();
      } else {
        response.writeHead(200, { "content-type": "text/plain" });
        response.end("конец цепочки");
      }
    } else if (route === "/big") {
      // Без Content-Length: размер становится известен только при чтении.
      response.writeHead(200, { "content-type": "application/octet-stream" });
      const chunk = Buffer.alloc(64 * 1024, 1);
      let sent = 0;
      const total = Number(url.searchParams.get("kb") ?? 2048) * 1024;
      const send = (): void => {
        while (sent < total) {
          sent += chunk.length;
          if (!response.write(chunk)) {
            response.once("drain", send);
            return;
          }
        }
        response.end();
      };
      response.on("error", () => {});
      send();
    } else if (route === "/declared") {
      const size = Number(url.searchParams.get("bytes") ?? 0);
      response.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(size) });
      response.end(Buffer.alloc(size, 2));
    } else if (route === "/gzip") {
      // Сжатый ответ: по сети идёт несколько килобайт, после распаковки — мегабайты.
      const packed = gzipSync(Buffer.alloc(Number(url.searchParams.get("kb") ?? 1) * 1024, 0x61));
      response.writeHead(200, { "content-type": "text/plain", "content-encoding": "gzip", "content-length": String(packed.length) });
      response.end(packed);
    } else if (route === "/slow") {
      // Заголовки не приходят никогда; соединение закроет клиент.
    } else if (route === "/slow-body") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.write("начало");
    } else if (route === "/echo") {
      void readRequestBody(request).then((body) => {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ method: request.method, headers: request.headers, body }));
      });
    } else {
      response.writeHead(500);
      response.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("safeFetch: проверка адреса до любого запроса (настоящие правила)", () => {
  it.each<[string, string, SafeFetchErrorCode]>([
    ["не адрес", "не адрес", "invalid_url"],
    ["пустая строка", "", "invalid_url"],
    ["относительный путь", "/admin", "invalid_url"],
    ["пробел внутри адреса", "http://example.com/a b", "invalid_url"],
    ["перевод строки в адресе", "http://exa\nmple.com/", "invalid_url"],
    ["табуляция в адресе", "http://example.com/a\tb", "invalid_url"],
    ["слишком длинный адрес", `http://example.com/${"a".repeat(2100)}`, "invalid_url"],
    ["логин и пароль", "http://user:pass@example.com/", "invalid_url"],
    ["только логин", "https://admin@example.com/", "invalid_url"],
    ["ftp", "ftp://example.com/file", "blocked_protocol"],
    ["file", "file:///etc/passwd", "blocked_protocol"],
    ["gopher", "gopher://example.com/", "blocked_protocol"],
    ["javascript", "javascript:alert(1)", "blocked_protocol"],
    ["data", "data:text/plain,hi", "blocked_protocol"],
    ["localhost", "http://localhost/", "blocked_host"],
    ["localhost с точкой", "http://localhost./", "blocked_host"],
    ["поддомен localhost", "http://app.localhost/", "blocked_host"],
    ["*.local", "http://printer.local/", "blocked_host"],
    ["*.internal", "http://metadata.google.internal/", "blocked_host"],
    ["имя без домена", "http://intranet/", "blocked_host"],
    ["порт 8080", "http://example.com:8080/", "blocked_port"],
    ["порт 22", "http://example.com:22/", "blocked_port"],
    ["порт 6379", "https://example.com:6379/", "blocked_port"],
    ["127.0.0.1", "http://127.0.0.1/", "blocked_address"],
    ["метаданные облака", "http://169.254.169.254/latest/meta-data/", "blocked_address"],
    ["частная сеть", "http://10.0.0.1/", "blocked_address"],
    ["192.168", "https://192.168.1.1/", "blocked_address"],
    ["0.0.0.0", "http://0.0.0.0/", "blocked_address"],
    ["десятичная запись", "http://2130706433/", "blocked_address"],
    ["восьмеричная запись", "http://0177.0.0.1/", "blocked_address"],
    ["шестнадцатеричная запись", "http://0x7f.1/", "blocked_address"],
    ["короткая запись", "http://127.1/", "blocked_address"],
    ["IPv6 локальный", "http://[::1]/", "blocked_address"],
    ["IPv4-mapped", "http://[::ffff:127.0.0.1]/", "blocked_address"],
    ["IPv6 частная сеть", "http://[fd00::1]/", "blocked_address"],
    ["IPv6 link-local", "http://[fe80::1]/", "blocked_address"],
    ["NAT64 на локальный", "http://[64:ff9b::7f00:1]/", "blocked_address"],
  ])("%s → %s", async (_name, url, code) => {
    await expectCode(safeFetch(url, { timeoutMs: 2000 }), code);
  });

  it("экспорт по умолчанию — тот же safeFetch с настоящими правилами", () => {
    expect(defaultSafeFetch).toBe(safeFetch);
  });

  it("в запросе нет опции, которая разрешает внутренний адрес", async () => {
    const sneaky = { allowAddress: () => true, lookup: fakeLookup, allowPrivate: true, allowedPorts: [port] } as SafeFetchOptions;
    await expectCode(safeFetch(`http://127.0.0.1:${port}/ok`, sneaky), "blocked_address");
  });

  it("переменные окружения не отключают проверку", async () => {
    const names = ["SAFE_FETCH_ALLOW_PRIVATE", "ALLOW_INTERNAL_ADDRESSES", "NODE_TLS_REJECT_UNAUTHORIZED", "NO_PROXY"];
    for (const name of names) process.env[name] = "1";
    try {
      await expectCode(safeFetch(`http://127.0.0.1:${port}/ok`, { allowedPorts: [port] }), "blocked_address");
    } finally {
      for (const name of names) delete process.env[name];
    }
  });

  it("некорректные опции — ошибка программиста, а не сетевой сбой", async () => {
    await expect(safeFetch("http://example.com/", { timeoutMs: 0 })).rejects.toThrow(TypeError);
    await expect(safeFetch("http://example.com/", { maxBytes: -1 })).rejects.toThrow(TypeError);
    await expect(safeFetch("http://example.com/", { maxRedirects: -1 })).rejects.toThrow(TypeError);
    await expect(safeFetch("http://example.com/", { allowedPorts: [0] })).rejects.toThrow(TypeError);
    await expect(safeFetch("http://example.com/", { method: "GET", body: "x" })).rejects.toThrow(TypeError);
    await expect(safeFetch("http://example.com/", { method: "TRACE" as never })).rejects.toThrow(TypeError);
  });
});

describe("safeFetch: проверка адресов из DNS", () => {
  it.each([
    ["внутренний адрес", "internal.example.com"],
    ["метаданные облака", "metadata.example.com"],
    ["публичный и внутренний вместе", "mixed.example.com"],
    ["публичный IPv4 и локальный IPv6", "mixed6.example.com"],
    ["IPv4-mapped на локальный", "mapped.example.com"],
    ["имя, которое ведёт на 127.0.0.1", "site.example.com"],
  ])("DNS вернул %s — запрос не выполняется", async (_name, host) => {
    const transport = vi.fn<Transport>();
    const guarded = createSafeFetch({ lookup: fakeLookup, transport });
    await expectCode(guarded(`http://${host}/`), "blocked_address");
    expect(transport).not.toHaveBeenCalled();
  });

  it("имя не найдено или адресов нет — dns_failed", async () => {
    await expectCode(strictFetch("http://nodns.example.com/"), "dns_failed");
    await expectCode(strictFetch("http://empty.example.com/"), "dns_failed");
  });

  it("транспорт получает только проверенные адреса", async () => {
    const transport = vi.fn<Transport>(async () => ({
      status: 200,
      headers: new Headers({ "content-type": "text/plain" }),
      body: null,
      close: async () => {},
    }));
    const guarded = createSafeFetch({ lookup: fakeLookup, transport });
    const result = await guarded("https://public.example.com/path?x=1");
    expect(result.status).toBe(200);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0].addresses).toEqual([{ address: "93.184.216.34", family: 4 }]);
  });

  it("соединение идёт на проверенный адрес, а не на повторный ответ DNS", async () => {
    // У site.example.com нет настоящей записи в DNS: запрос удаётся только потому,
    // что сокет получает адрес, проверенный на первом шаге. Имя разрешается ровно один раз.
    lookupCalls.length = 0;
    const result = await localFetch(local("/ok"), withPort());
    expect(result.status).toBe(200);
    expect(result.text()).toBe("привет");
    expect(lookupCalls).toEqual(["site.example.com"]);
  });

  it("подмена DNS между проверкой и соединением не срабатывает", async () => {
    // Первый ответ — разрешённый адрес, все следующие — «внутренний». Вторых обращений нет.
    let calls = 0;
    const rebinding: LookupFunction = async () => {
      calls += 1;
      return calls === 1 ? [{ address: "127.0.0.1", family: 4 }] : [{ address: "10.0.0.5", family: 4 }];
    };
    const guarded = createSafeFetch({ lookup: rebinding, allowAddress: (address) => address === "127.0.0.1" });
    const first = await guarded(local("/ok", "rebind.example.com"), withPort());
    expect(first.status).toBe(200);
    expect(calls).toBe(1);
    // Следующий запрос снова проходит полную проверку и получает отказ.
    await expectCode(guarded(local("/ok", "rebind.example.com"), withPort()), "blocked_address");
  });
});

describe("safeFetch: ответ", () => {
  it("возвращает статус, итоговый адрес, заголовки и тело", async () => {
    const result = await localFetch(local("/json"), withPort());
    expect(result.status).toBe(200);
    expect(result.ok).toBe(true);
    expect(result.url).toBe(local("/json"));
    expect(result.headers.get("content-type")).toBe("application/json");
    expect(Buffer.isBuffer(result.bytes)).toBe(true);
    expect(result.json()).toEqual({ ok: true, items: [1, 2] });
    expect(result.text()).toBe('{"ok":true,"items":[1,2]}');
  });

  it("ответ с ошибкой сайта — не исключение", async () => {
    const result = await localFetch(local("/not-found"), withPort());
    expect(result.status).toBe(404);
    expect(result.ok).toBe(false);
    expect(result.text()).toBe("нет такой страницы");
  });

  it("читает текст в кодировке из заголовка", async () => {
    const result = await localFetch(local("/cp1251"), withPort());
    expect(result.text()).toBe("Привет");
  });

  it("HEAD не читает тело", async () => {
    const result = await localFetch(local("/declared?bytes=100000"), withPort({ method: "HEAD", maxBytes: 10 }));
    expect(result.status).toBe(200);
    expect(result.bytes).toHaveLength(0);
  });

  it("передаёт метод, тело и свои заголовки; служебные заголовки задаёт сам", async () => {
    const result = await localFetch(
      local("/echo"),
      withPort({
        method: "POST",
        body: JSON.stringify({ event: "тест" }),
        headers: { "Content-Type": "application/json", "X-Signature": "abc", "User-Agent": "evil/1.0", Host: "internal.example.com" },
      }),
    );
    const echo = result.json<{ method: string; headers: Record<string, string>; body: string }>();
    expect(echo.method).toBe("POST");
    expect(echo.body).toBe('{"event":"тест"}');
    expect(echo.headers["content-type"]).toBe("application/json");
    expect(echo.headers["x-signature"]).toBe("abc");
    expect(echo.headers.host).toBe(`site.example.com:${port}`);
    expect(echo.headers["user-agent"]).not.toContain("evil");
    expect(echo.headers["user-agent"]).toContain(BRAND_NAME.replace(/[^A-Za-z0-9._-]+/g, "-"));
    expect(echo.headers["user-agent"]).toMatch(/^[\x21-\x7e]+$/);
  });

  it("недоступный порт — network", async () => {
    const closed = await new Promise<number>((resolve) => {
      const probe = http.createServer();
      probe.listen(0, "127.0.0.1", () => {
        const free = (probe.address() as AddressInfo).port;
        probe.close(() => resolve(free));
      });
    });
    const error = await expectCode(localFetch(`http://site.example.com:${closed}/`, { allowedPorts: [closed] }), "network");
    // Подробности сети — в cause для журнала, а не в тексте для пользователя.
    expect(error.message).not.toMatch(/ECONNREFUSED|127\.0\.0\.1/);
  });
});

describe("safeFetch: перенаправления", () => {
  it("следует за перенаправлением и сообщает итоговый адрес", async () => {
    const result = await localFetch(local("/redirect?to=/html"), withPort());
    expect(result.status).toBe(200);
    expect(result.url).toBe(local("/html"));
    expect(result.text()).toBe("<p>страница</p>");
  });

  it("пять перенаправлений допустимы, шестое — too_many_redirects", async () => {
    const five = await localFetch(local("/chain?left=5"), withPort());
    expect(five.text()).toBe("конец цепочки");
    await expectCode(localFetch(local("/chain?left=6"), withPort()), "too_many_redirects");
    await expectCode(localFetch(local("/chain?left=50"), withPort()), "too_many_redirects");
  });

  it("предел можно только уменьшить", async () => {
    await expectCode(localFetch(local("/chain?left=1"), withPort({ maxRedirects: 0 })), "too_many_redirects");
    await expectCode(localFetch(local("/chain?left=3"), withPort({ maxRedirects: 2 })), "too_many_redirects");
    await expectCode(localFetch(local("/chain?left=6"), withPort({ maxRedirects: 100 })), "too_many_redirects");
  });

  it.each<[string, () => string, SafeFetchErrorCode]>([
    ["имя с внутренним адресом", () => `http://internal.example.com:${port}/ok`, "blocked_address"],
    ["метаданные облака", () => "http://169.254.169.254/latest/meta-data/", "blocked_address"],
    ["10.0.0.1 в десятичной записи", () => "http://167772161/", "blocked_address"],
    ["10.0.0.1 в шестнадцатеричной записи", () => "http://0x0a.0.0.1/", "blocked_address"],
    ["IPv6 локальный", () => "http://[::1]/", "blocked_address"],
    ["localhost", () => `http://localhost:${port}/ok`, "blocked_host"],
    ["запрещённый порт", () => "http://site.example.com:8080/ok", "blocked_port"],
    ["другой протокол", () => "ftp://site.example.com/file", "blocked_protocol"],
    ["file", () => "file:///etc/passwd", "blocked_protocol"],
    ["адрес с паролем", () => `http://user:pass@site.example.com:${port}/ok`, "invalid_url"],
    ["имя, которого нет", () => `http://nodns.example.com:${port}/ok`, "dns_failed"],
  ])("перенаправление на %s блокируется", async (_name, target, code) => {
    const url = local(`/redirect?to=${encodeURIComponent(target())}`);
    await expectCode(localFetch(url, { allowedPorts: [port, 80] }), code);
  });

  it("настоящие правила: перенаправление на внутренний адрес блокируется после публичного первого шага", async () => {
    const transport = vi.fn<Transport>(async () => ({
      status: 302,
      headers: new Headers({ location: "http://169.254.169.254/latest/meta-data/iam/" }),
      body: null,
      close: async () => {},
    }));
    const guarded = createSafeFetch({ lookup: fakeLookup, transport });
    await expectCode(guarded("https://public.example.com/"), "blocked_protocol");
    await expectCode(guarded("http://public.example.com/"), "blocked_address");
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("https → http запрещён по умолчанию и разрешается явной опцией", async () => {
    const closed = vi.fn(async () => {});
    const transport = vi.fn<Transport>(async (request) =>
      request.url.protocol === "https:"
        ? { status: 301, headers: new Headers({ location: "http://public.example.com/plain" }), body: null, close: closed }
        : { status: 200, headers: new Headers({ "content-type": "text/plain" }), body: null, close: closed },
    );
    const guarded = createSafeFetch({ lookup: fakeLookup, transport });

    await expectCode(guarded("https://public.example.com/secure"), "blocked_protocol");
    expect(transport).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);

    const allowed = await guarded("https://public.example.com/secure", { allowHttpsDowngrade: true });
    expect(allowed.url).toBe("http://public.example.com/plain");

    // http → https — обычное дело и разрешено всегда.
    const upgrade = vi.fn<Transport>(async (request) =>
      request.url.protocol === "http:"
        ? { status: 301, headers: new Headers({ location: "https://public.example.com/" }), body: null, close: closed }
        : { status: 200, headers: new Headers(), body: null, close: closed },
    );
    const upgraded = await createSafeFetch({ lookup: fakeLookup, transport: upgrade })("http://public.example.com/");
    expect(upgraded.url).toBe("https://public.example.com/");
  });

  it("Authorization и Cookie не уходят на другой хост, но остаются на том же", async () => {
    const headers = { Authorization: "Bearer secret", Cookie: "session=1", "X-Trace": "keep" };
    type Echo = { headers: Record<string, string> };

    const same = await localFetch(local("/redirect?to=/echo"), withPort({ headers }));
    const sameEcho = same.json<Echo>();
    expect(sameEcho.headers.authorization).toBe("Bearer secret");
    expect(sameEcho.headers.cookie).toBe("session=1");

    const target = encodeURIComponent(local("/echo", "other.example.com"));
    const cross = await localFetch(local(`/redirect?to=${target}`), withPort({ headers }));
    const crossEcho = cross.json<Echo>();
    expect(cross.url).toBe(local("/echo", "other.example.com"));
    expect(crossEcho.headers.authorization).toBeUndefined();
    expect(crossEcho.headers.cookie).toBeUndefined();
    expect(crossEcho.headers["x-trace"]).toBe("keep");
  });

  it("302 после POST превращается в GET без тела, 307 сохраняет метод и тело", async () => {
    type Echo = { method: string; body: string; headers: Record<string, string> };
    const options = withPort({ method: "POST", body: "данные", headers: { "content-type": "text/plain" } });

    const found = await localFetch(local("/redirect?status=302&to=/echo"), options);
    expect(found.json<Echo>()).toMatchObject({ method: "GET", body: "" });
    expect(found.json<Echo>().headers["content-type"]).toBeUndefined();

    const seeOther = await localFetch(local("/redirect?status=303&to=/echo"), options);
    expect(seeOther.json<Echo>()).toMatchObject({ method: "GET", body: "" });

    const temporary = await localFetch(local("/redirect?status=307&to=/echo"), options);
    expect(temporary.json<Echo>()).toMatchObject({ method: "POST", body: "данные" });

    const permanent = await localFetch(local("/redirect?status=308&to=/echo"), options);
    expect(permanent.json<Echo>()).toMatchObject({ method: "POST", body: "данные" });
  });

  it("ответ 3xx без Location возвращается как есть", async () => {
    const result = await localFetch(local("/redirect-no-location"), withPort());
    expect(result.status).toBe(302);
    expect(result.ok).toBe(false);
  });
});

describe("safeFetch: пределы", () => {
  it("ответ больше предела обрывается при чтении", async () => {
    const started = Date.now();
    await expectCode(localFetch(local("/big?kb=20480"), withPort({ maxBytes: 100_000 })), "too_large");
    // 20 МБ целиком не скачиваются: отказ приходит сразу после превышения.
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("предел по умолчанию — 5 МБ", async () => {
    const fits = await localFetch(local("/big?kb=4096"), withPort());
    expect(fits.bytes).toHaveLength(4096 * 1024);
    await expectCode(localFetch(local("/big?kb=5184"), withPort()), "too_large");
  });

  it("Content-Length больше предела — отказ до чтения тела", async () => {
    await expectCode(localFetch(local("/declared?bytes=200000"), withPort({ maxBytes: 100_000 })), "too_large");
  });

  it("ответ ровно в предел проходит", async () => {
    const result = await localFetch(local("/declared?bytes=1000"), withPort({ maxBytes: 1000 }));
    expect(result.bytes).toHaveLength(1000);
    await expectCode(localFetch(local("/declared?bytes=1001"), withPort({ maxBytes: 1000 })), "too_large");
  });

  it("предел считается по распакованным данным: сжатая «бомба» обрывается", async () => {
    const small = await localFetch(local("/gzip?kb=64"), withPort({ maxBytes: 100_000 }));
    expect(small.bytes).toHaveLength(64 * 1024);
    expect(small.text().startsWith("aaaa")).toBe(true);
    // 20 МБ нулей сжимаются в ~20 КБ: Content-Length мал, но после распаковки предел превышен.
    await expectCode(localFetch(local("/gzip?kb=20480"), withPort()), "too_large");
  });

  it("сайт не отвечает — timeout", async () => {
    const started = Date.now();
    await expectCode(localFetch(local("/slow"), withPort({ timeoutMs: 300 })), "timeout");
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("сайт начал отвечать и замолчал — timeout", async () => {
    await expectCode(localFetch(local("/slow-body"), withPort({ timeoutMs: 300 })), "timeout");
  });

  it("зависшее разрешение имени — timeout", async () => {
    const hanging = createSafeFetch({ lookup: () => new Promise(() => {}) });
    await expectCode(hanging("http://public.example.com/", { timeoutMs: 200 }), "timeout");
  });

  it("таймаут общий для всей цепочки перенаправлений", async () => {
    const target = encodeURIComponent("/slow");
    await expectCode(localFetch(local(`/redirect?to=${target}`), withPort({ timeoutMs: 300 })), "timeout");
  });

  it("список допустимых типов содержимого", async () => {
    await expectCode(localFetch(local("/json"), withPort({ allowedContentTypes: ["text/html"] })), "bad_content_type");
    await expectCode(localFetch(local("/no-type"), withPort({ allowedContentTypes: ["text/html"] })), "bad_content_type");

    const exact = await localFetch(local("/html"), withPort({ allowedContentTypes: ["TEXT/HTML"] }));
    expect(exact.status).toBe(200);
    const wildcard = await localFetch(local("/ok"), withPort({ allowedContentTypes: ["image/*", "text/*"] }));
    expect(wildcard.status).toBe(200);
    // Без списка тип не проверяется.
    expect((await localFetch(local("/no-type"), withPort())).text()).toBe("без типа");
  });
});
