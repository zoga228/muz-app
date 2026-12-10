/**
 * Меню кабинета, описанное данными. Сайдбар, шапка и пустые разделы читают его отсюда.
 *
 * Пункт виден, только если у роли есть его право (`can`). Скрытый пункт — не защита:
 * каждая страница сама начинается с `requirePermission(...)`.
 * Подписи пунктов и групп — в `messages/ru/app.json` (`nav.items.<key>`, `nav.groups.<group>`).
 */
import {
  AlarmClockCheckIcon,
  BookOpenIcon,
  CableIcon,
  ChartColumnIcon,
  CreditCardIcon,
  HouseIcon,
  InboxIcon,
  MegaphoneIcon,
  PhoneIcon,
  SettingsIcon,
  SquareKanbanIcon,
  TimerResetIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { ROUTES } from "@/config/routes";
import { can, type Permission, type Role } from "@/server/auth/permissions";

/** Группы меню сверху вниз. `account` прижата к низу сайдбара и не подписана. */
export const NAV_GROUPS = ["work", "agent", "results", "account"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const NAV_KEYS = [
  "home",
  "inbox",
  "contacts",
  "pipeline",
  "calls",
  "knowledge",
  "channels",
  "followups",
  "broadcasts",
  "reports",
  "analytics",
  "billing",
  "settings",
] as const;
export type NavKey = (typeof NAV_KEYS)[number];

export type NavItem = {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  /** Право, без которого пункт не показывается. */
  permission: Permission;
  group: NavGroup;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", href: ROUTES.home, icon: HouseIcon, permission: "home.view", group: "work" },
  { key: "inbox", href: ROUTES.inbox, icon: InboxIcon, permission: "inbox.use", group: "work" },
  { key: "contacts", href: ROUTES.contacts, icon: UsersIcon, permission: "contacts.use", group: "work" },
  { key: "pipeline", href: ROUTES.pipeline, icon: SquareKanbanIcon, permission: "pipeline.use", group: "work" },
  { key: "calls", href: ROUTES.calls, icon: PhoneIcon, permission: "calls.use", group: "work" },

  { key: "knowledge", href: ROUTES.knowledge, icon: BookOpenIcon, permission: "knowledge.view", group: "agent" },
  { key: "channels", href: ROUTES.channels, icon: CableIcon, permission: "channels.manage", group: "agent" },
  { key: "followups", href: ROUTES.followups, icon: TimerResetIcon, permission: "followups.manage", group: "agent" },
  { key: "broadcasts", href: ROUTES.broadcasts, icon: MegaphoneIcon, permission: "broadcasts.manage", group: "agent" },

  { key: "reports", href: ROUTES.reports, icon: AlarmClockCheckIcon, permission: "reports.view", group: "results" },
  { key: "analytics", href: ROUTES.analytics, icon: ChartColumnIcon, permission: "analytics.view", group: "results" },

  { key: "billing", href: ROUTES.billing, icon: CreditCardIcon, permission: "billing.manage", group: "account" },
  // «Настройки» видят все: менеджеру внутри доступен только блок «Мои уведомления».
  { key: "settings", href: ROUTES.settings, icon: SettingsIcon, permission: "notifications.self", group: "account" },
];

export function getNavItem(key: NavKey): NavItem {
  const item = NAV_ITEMS.find((candidate) => candidate.key === key);
  if (!item) throw new Error(`Нет пункта меню: ${key}`);
  return item;
}

/** Пункты меню, которые видит роль. */
export function visibleNavItems(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => can(role, item.permission));
}

/** Пункты, разложенные по группам в порядке `NAV_GROUPS`; пустые группы пропускаются. */
export function groupNavItems(items: readonly NavItem[]): Array<{ group: NavGroup; items: NavItem[] }> {
  return NAV_GROUPS.map((group) => ({ group, items: items.filter((item) => item.group === group) })).filter(
    (entry) => entry.items.length > 0,
  );
}

/** Относится ли адрес к разделу: сам раздел или страница внутри него. */
export function isNavItemActive(item: Pick<NavItem, "href">, pathname: string): boolean {
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Раздел, к которому относится адрес, — для заголовка в шапке. */
export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => isNavItemActive(item, pathname));
}
