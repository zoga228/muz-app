/**
 * Входящие события каналов в нашем формате. Разборщики вебхуков WhatsApp и Instagram
 * превращают пакет Meta в список таких элементов; дальше код от канала не зависит.
 */
import { z } from "zod";

export const CHANNEL_TYPES = ["WHATSAPP", "INSTAGRAM"] as const;
export type ChannelTypeName = (typeof CHANNEL_TYPES)[number];

/** Сообщение клиента. */
const inboundMessage = z.object({
  kind: z.literal("message"),
  /** Внешний id нашего канала: phone_number_id или id аккаунта Instagram. */
  channelExternalId: z.string().min(1),
  externalId: z.string().min(1),
  from: z.object({
    id: z.string().min(1),
    name: z.string().optional(),
    /** Только номер, который подтвердил сам WhatsApp (wa_id). */
    phone: z.string().optional(),
  }),
  text: z.string().optional(),
  /** Вид вложения или неподдержанного сообщения: image, audio, sticker, story_mention… */
  mediaType: z.string().optional(),
  sentAt: z.iso.datetime(),
});

/** Ответ, который владелец отправил сам из приложения WhatsApp Business или Instagram. */
const inboundEcho = z.object({
  kind: z.literal("echo"),
  channelExternalId: z.string().min(1),
  externalId: z.string().min(1),
  to: z.object({ id: z.string().min(1) }),
  text: z.string().optional(),
  mediaType: z.string().optional(),
  sentAt: z.iso.datetime(),
});

/** Статус доставки исходящего сообщения (WhatsApp). Пока только записывается. */
const inboundStatus = z.object({
  kind: z.literal("status"),
  channelExternalId: z.string().min(1),
  externalId: z.string().min(1),
  status: z.string().min(1),
  sentAt: z.iso.datetime(),
});

export const inboundItemSchema = z.discriminatedUnion("kind", [inboundMessage, inboundEcho, inboundStatus]);
export type InboundItem = z.infer<typeof inboundItemSchema>;
export type InboundMessage = z.infer<typeof inboundMessage>;
export type InboundEcho = z.infer<typeof inboundEcho>;

/** Ключ события в таблице WebhookEvent: у статуса один id сообщения приходит несколько раз. */
export function eventKey(item: InboundItem): string {
  return item.kind === "status" ? `${item.externalId}:${item.status}` : item.externalId;
}

/** Время из Meta: секунды строкой (WhatsApp) или миллисекунды числом (Instagram). */
export function metaTime(value: unknown, unit: "s" | "ms"): string | null {
  const number = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  if (!Number.isFinite(number) || number <= 0) return null;
  const date = new Date(unit === "s" ? number * 1000 : number);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
