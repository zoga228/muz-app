import { ROUTES, safeNextPath } from "@/config/routes";

/**
 * Куда вести после входа. Поверх `safeNextPath` (только внутренние пути) убирает сами страницы
 * входа и регистрации: иначе «вернуться на /login» после входа зациклило бы переходы.
 * Файл не зависит от сервера: его читают и `proxy.ts`, и формы в браузере.
 */
export function postLoginPath(next: string | null | undefined): string {
  const path = safeNextPath(next);
  const pathname = path.split(/[?#]/)[0];
  return pathname === ROUTES.login || pathname === ROUTES.signup ? ROUTES.home : path;
}

/** Адрес страницы входа с возвратом — его же получают ссылки из писем (подтверждение, вход). */
export function loginHref(options: { next?: string; email?: string; method?: "password" | "link" } = {}): string {
  return authHref(ROUTES.login, options);
}

export function signupHref(options: { next?: string; email?: string } = {}): string {
  return authHref(ROUTES.signup, options);
}

function authHref(base: string, options: { next?: string; email?: string; method?: string }): string {
  const params = new URLSearchParams();
  const next = options.next ? postLoginPath(options.next) : undefined;
  if (next && next !== ROUTES.home) params.set("next", next);
  if (options.email) params.set("email", options.email);
  if (options.method) params.set("method", options.method);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** Первое значение параметра адреса (Next.js отдаёт строку или массив строк). */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
