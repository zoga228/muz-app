/**
 * Адреса страниц. Ссылки в коде берутся отсюда, а не пишутся строками.
 */
export const ROUTES = {
  landing: "/",
  privacy: "/privacy",
  /** Мастер создания агента (этап 3). */
  start: "/start",

  login: "/login",
  signup: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  /** Создание первого воркспейса после регистрации. */
  welcome: "/welcome",
  invite: (token: string) => `/invite/${token}`,

  home: "/home",
  inbox: "/inbox",
  contacts: "/contacts",
  pipeline: "/pipeline",
  knowledge: "/knowledge",
  channels: "/channels",
  broadcasts: "/broadcasts",
  followups: "/followups",
  calls: "/calls",
  /** «Час закрытия»: сводки, архив, недельный отчёт. */
  reports: "/reports",
  analytics: "/analytics",
  billing: "/billing",
  settings: "/settings",
  settingsNotifications: "/settings/notifications",
  settingsTeam: "/settings/team",
  settingsWorkspace: "/settings/workspace",
  settingsApi: "/settings/api",

  /** Письма почты-заглушки. Существует только в разработке. */
  devOutbox: "/dev/outbox",
} as const;

/** Разделы кабинета: всё, что начинается с этих путей, требует входа. */
export const CABINET_PREFIXES = [
  ROUTES.home,
  ROUTES.inbox,
  ROUTES.contacts,
  ROUTES.pipeline,
  ROUTES.knowledge,
  ROUTES.channels,
  ROUTES.broadcasts,
  ROUTES.followups,
  ROUTES.calls,
  ROUTES.reports,
  ROUTES.analytics,
  ROUTES.billing,
  ROUTES.settings,
  ROUTES.welcome,
] as const;

export function isCabinetPath(pathname: string): boolean {
  return CABINET_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Служебный адрес-основа: с ним проверяем, что путь не уводит на другой сайт. */
const PROBE_ORIGIN = "http://muz.invalid";

/**
 * Куда вести после входа. Принимает только внутренние пути — защита от открытого перенаправления.
 * Пробелы и управляющие символы отклоняются: браузер выбрасывает из адреса табуляцию и переводы
 * строки, и `/\t/evil.example` превратился бы в `//evil.example`. Затем путь разбирается как адрес
 * и обязан остаться на нашем сайте; возвращается уже нормализованный путь. Нормализованный путь
 * проверяется ещё раз: точки в пути (`/.//evil.example`, `/%2e//evil.example`) после разбора
 * схлопываются в `//evil.example`.
 */
export function safeNextPath(next: string | null | undefined, fallback: string = ROUTES.home): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\s\u0000-\u001f\u007f]/.test(next)) return fallback;
  let url: URL;
  try {
    url = new URL(next, PROBE_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PROBE_ORIGIN) return fallback;
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return fallback;
  return path;
}
