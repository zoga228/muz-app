/**
 * Права ролей (PLAN.md, раздел 4 «Роли»).
 *
 * Менеджер: инбокс, контакты, воронка, звонки, просмотр базы знаний, аналитики и отчётов,
 * свои уведомления. Только владелец: правка базы и обучение, каналы и интеграции,
 * рассылки и дожимы, тарифы, ключи API, команда, настройки воркспейса.
 *
 * Этот файл не зависит от сервера: его же использует меню кабинета, чтобы скрывать разделы.
 * Скрытый пункт меню — не защита: каждое серверное действие проверяет право само.
 */
export type Role = "OWNER" | "MANAGER";

export const PERMISSIONS = [
  "home.view",
  "inbox.use",
  "contacts.use",
  "pipeline.use",
  "calls.use",
  "knowledge.view",
  "knowledge.edit",
  "reports.view",
  "analytics.view",
  "notifications.self",
  "channels.manage",
  "integrations.manage",
  "broadcasts.manage",
  "followups.manage",
  "billing.manage",
  "api.manage",
  "team.manage",
  "workspace.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const MANAGER_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  "home.view",
  "inbox.use",
  "contacts.use",
  "pipeline.use",
  "calls.use",
  "knowledge.view",
  "reports.view",
  "analytics.view",
  "notifications.self",
]);

export function can(role: Role, permission: Permission): boolean {
  if (role === "OWNER") return true;
  return MANAGER_PERMISSIONS.has(permission);
}

/** Ошибка «нет прав». Серверные действия превращают её в понятное сообщение, страницы — в 404. */
export class ForbiddenError extends Error {
  readonly permission: Permission;
  constructor(permission: Permission) {
    super(`Недостаточно прав: ${permission}`);
    this.name = "ForbiddenError";
    this.permission = permission;
  }
}

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) throw new ForbiddenError(permission);
}
