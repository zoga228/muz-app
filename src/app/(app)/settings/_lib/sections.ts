import { ROUTES } from "@/config/routes";
import type { Permission } from "@/server/auth/permissions";

/** Подразделы настроек. Пункт виден, только если у роли есть его право; страница проверяет право сама. */
export const SETTINGS_SECTIONS = [
  { key: "notifications", href: ROUTES.settingsNotifications, permission: "notifications.self" },
  { key: "team", href: ROUTES.settingsTeam, permission: "team.manage" },
  { key: "workspace", href: ROUTES.settingsWorkspace, permission: "workspace.manage" },
  { key: "api", href: ROUTES.settingsApi, permission: "api.manage" },
] as const satisfies ReadonlyArray<{ key: string; href: string; permission: Permission }>;

export type SettingsSectionKey = (typeof SETTINGS_SECTIONS)[number]["key"];

export function getSettingsSection(key: SettingsSectionKey) {
  const section = SETTINGS_SECTIONS.find((candidate) => candidate.key === key);
  if (!section) throw new Error(`Нет подраздела настроек: ${key}`);
  return section;
}
