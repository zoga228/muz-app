import type { ActionErrorCode } from "@/server/workspaces/action-types";

const INVITE_ERROR_KEYS = [
  "invalid",
  "expired",
  "revoked",
  "used",
  "email_mismatch",
  "email_unverified",
  "validation",
  "invalid_name",
  "unexpected",
] as const;

export type InviteErrorKey = (typeof INVITE_ERROR_KEYS)[number];

/** Ключ текста в `auth.inviteErrors` для кода ошибки действия; незнакомый код — общий текст. */
export function inviteErrorKey(code: ActionErrorCode): InviteErrorKey {
  return (INVITE_ERROR_KEYS as readonly string[]).includes(code) ? (code as InviteErrorKey) : "unexpected";
}
