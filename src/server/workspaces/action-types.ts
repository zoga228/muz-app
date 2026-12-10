/**
 * Результаты серверных действий воркспейса. Наружу уходит только код ошибки — ключ текста
 * в разделе `errors` файлов `messages/ru/auth.json` и `messages/ru/settings.json`.
 */
import type { WorkspaceErrorCode } from "./errors";

export type ActionErrorCode = WorkspaceErrorCode | "forbidden" | "validation" | "unexpected";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ActionErrorCode };

/** Состояние формы для `useActionState`: `null` — ещё не отправляли. */
export type FormState = { error: ActionErrorCode } | null;

export type CreatedInvitation = {
  email: string;
  /** Ссылка показывается один раз: в базе остаётся только её хеш. */
  url: string;
  emailSent: boolean;
};
