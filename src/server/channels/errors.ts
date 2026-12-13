/** Ошибки каналов. Наружу уходит только код — ключ текста в `messages/ru/channels.json` (`errors`). */
export type ChannelErrorCode =
  | "not_configured"
  | "already_connected"
  | "meta_failed"
  | "no_instagram_accounts"
  | "not_found"
  | "invalid_state"
  | "cancelled";

export class ChannelError extends Error {
  constructor(
    readonly code: ChannelErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "ChannelError";
  }
}

export function isChannelError(error: unknown): error is ChannelError {
  return error instanceof ChannelError;
}
