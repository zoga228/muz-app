/**
 * Разбор вебхука Instagram API с входом через Instagram (`object: "instagram"`).
 *
 * `entry[].id` — id нашего профессионального аккаунта; `entry[].messaging[]` — сообщения.
 * Сообщение с `is_echo` отправил сам аккаунт (владелец из приложения Instagram или наш API):
 * получатель в нём — клиент. Время в миллисекундах.
 */
import { metaTime, type InboundItem } from "../types";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const str = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : typeof value === "number" ? String(value) : undefined;

function content(message: Json): { text?: string; mediaType?: string } {
  const text = str(message.text);
  const attachment = list(message.attachments)[0];
  return { text, mediaType: attachment ? (str(attachment.type) ?? "attachment") : undefined };
}

export function parseInstagramWebhook(body: unknown): InboundItem[] {
  if (!isObject(body) || body.object !== "instagram") return [];
  const items: InboundItem[] = [];

  for (const entry of list(body.entry)) {
    const channelExternalId = str(entry.id);
    if (!channelExternalId) continue;

    for (const event of list(entry.messaging)) {
      const message = isObject(event.message) ? event.message : null;
      if (!message) continue; // реакции, прочтения и т. п. пока не нужны
      const externalId = str(message.mid);
      const sender = str((event.sender as Json | undefined)?.id);
      const recipient = str((event.recipient as Json | undefined)?.id);
      const sentAt = metaTime(event.timestamp, "ms");
      if (!externalId || !sender || !recipient || !sentAt) continue;
      if (message.is_deleted === true) continue;

      if (message.is_echo === true) {
        items.push({ kind: "echo", channelExternalId, externalId, to: { id: recipient }, ...content(message), sentAt });
      } else {
        items.push({ kind: "message", channelExternalId, externalId, from: { id: sender }, ...content(message), sentAt });
      }
    }
  }
  return items;
}
