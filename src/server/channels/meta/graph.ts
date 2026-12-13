/**
 * Запросы к Graph API Meta (graph.facebook.com, graph.instagram.com, api.instagram.com).
 * Адреса фиксированные, не от пользователя, поэтому обычный `fetch`, а не `safeFetch`.
 * `fetch` подменяется в тестах. Токены не попадают ни в журнал, ни в текст ошибки.
 */
import { env } from "@/config/env";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 15_000;

/** Ошибка Meta: код и текст для владельца — без токенов и секретов. */
export class MetaApiError extends Error {
  constructor(
    readonly status: number,
    readonly metaCode: number | undefined,
    message: string,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

export type MetaClient = {
  request<T>(url: string, init?: { method?: "GET" | "POST"; query?: Record<string, string>; json?: unknown; form?: Record<string, string>; token?: string }): Promise<T>;
};

export function graphUrl(host: "facebook" | "instagram", path: string, version = env().META_GRAPH_VERSION): string {
  const base = host === "facebook" ? "https://graph.facebook.com" : "https://graph.instagram.com";
  return `${base}/${version}/${path.replace(/^\//, "")}`;
}

export function createMetaClient(fetchImpl: FetchLike = fetch): MetaClient {
  return {
    async request<T>(url: string, init: Parameters<MetaClient["request"]>[1] = {}) {
      const target = new URL(url);
      for (const [key, value] of Object.entries(init.query ?? {})) target.searchParams.set(key, value);

      const headers: Record<string, string> = {};
      let body: string | undefined;
      if (init.token) headers.authorization = `Bearer ${init.token}`;
      if (init.json !== undefined) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(init.json);
      } else if (init.form) {
        headers["content-type"] = "application/x-www-form-urlencoded";
        body = new URLSearchParams(init.form).toString();
      }

      let response: Response;
      try {
        response = await fetchImpl(target.toString(), {
          method: init.method ?? (body ? "POST" : "GET"),
          headers,
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        throw new MetaApiError(0, undefined, "Meta не ответила");
      }

      const text = await response.text();
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (!response.ok) {
        const error = (data as { error?: { message?: string; code?: number; error_user_msg?: string } } | null)?.error;
        const message = error?.error_user_msg ?? error?.message ?? `Meta ответила ${response.status}`;
        throw new MetaApiError(response.status, error?.code, message.slice(0, 300));
      }
      return data as T;
    },
  };
}
