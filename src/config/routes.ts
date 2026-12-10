/**
 * Адреса страниц. Ссылки в коде берутся отсюда, а не пишутся строками.
 */
export const ROUTES = {
  landing: "/",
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

/** Куда вести после входа. Принимает только внутренние пути — защита от открытого перенаправления. */
export function safeNextPath(next: string | null | undefined, fallback: string = ROUTES.home): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
