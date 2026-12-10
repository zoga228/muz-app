import type { ActionErrorCode } from "@/server/workspaces/action-types";

const SETTINGS_ERROR_KEYS = [
  "forbidden",
  "validation",
  "invalid_email",
  "already_member",
  "invitation_not_found",
  "member_not_found",
  "cannot_remove_self",
  "last_owner",
  "invalid_name",
  "invalid_timezone",
  "unexpected",
] as const;

export type SettingsErrorKey = (typeof SETTINGS_ERROR_KEYS)[number];

/** Ключ текста в `settings.errors` для кода ошибки действия; незнакомый код — общий текст. */
export function settingsErrorKey(code: ActionErrorCode): SettingsErrorKey {
  return (SETTINGS_ERROR_KEYS as readonly string[]).includes(code) ? (code as SettingsErrorKey) : "unexpected";
}
