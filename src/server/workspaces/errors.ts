/**
 * Ошибки сервисов воркспейса. Код — ключ текста в `messages/ru/*.json` (раздел `errors`),
 * поэтому наружу уходит только он: без текста исключения и без подробностей базы.
 */
export const WORKSPACE_ERROR_CODES = [
  // принятие приглашения
  "invalid",
  "expired",
  "revoked",
  "used",
  "email_mismatch",
  "email_unverified",
  // приглашения и участники
  "invalid_email",
  "already_member",
  "invitation_not_found",
  "member_not_found",
  "cannot_remove_self",
  "last_owner",
  // настройки воркспейса
  "invalid_name",
  "invalid_timezone",
] as const;

export type WorkspaceErrorCode = (typeof WORKSPACE_ERROR_CODES)[number];

export class WorkspaceError extends Error {
  readonly code: WorkspaceErrorCode;
  constructor(code: WorkspaceErrorCode) {
    super(`Ошибка воркспейса: ${code}`);
    this.name = "WorkspaceError";
    this.code = code;
  }
}

export function isWorkspaceError(error: unknown): error is WorkspaceError {
  return error instanceof WorkspaceError;
}
