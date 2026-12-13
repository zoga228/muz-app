/** Код ошибки (из действия или из адреса) → ключ текста в `channels.errors`. Неизвестный код — общий текст. */
import type channels from "../../../../../messages/ru/channels.json";

export type ChannelErrorKey = keyof (typeof channels)["errors"];

const KNOWN: ReadonlySet<string> = new Set<ChannelErrorKey>([
  "not_configured",
  "already_connected",
  "meta_failed",
  "no_instagram_accounts",
  "not_found",
  "invalid_state",
  "cancelled",
  "forbidden",
  "validation",
  "unexpected",
  "sdk",
]);

export function channelErrorKey(code: string): ChannelErrorKey {
  return KNOWN.has(code) ? (code as ChannelErrorKey) : "unexpected";
}
