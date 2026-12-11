/**
 * Разбор вебхука WhatsApp Cloud API (`object: "whatsapp_business_account"`).
 *
 * Поле `messages`: сообщения клиентов (`value.messages`) и статусы доставки (`value.statuses`).
 * Поле `smb_message_echoes`: ответы владельца из приложения WhatsApp Business (совместный режим).
 * Неизвестные поля и элементы без обязательных данных пропускаются: один кривой элемент
 * не должен ронять весь пакет.
 */
import { metaTime, type InboundItem } from "../types";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const str = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

/** Текст и вид сообщения: текст, подпись к вложению, кнопка или ответ из списка. */
function content(message: Json): { text?: string; mediaType?: string } {
  const type = str(message.type) ?? "unknown";
  if (type === "text") return { text: str((message.text as Json | undefined)?.body) };
  if (type === "button") return { text: str((message.button as Json | undefined)?.text) };
  if (type === "interactive") {
    const interactive = (message.interactive as Json | undefined) ?? {};
    const reply = (interactive.button_reply ?? interactive.list_reply) as Json | undefined;
    return { text: str(reply?.title) };
  }
  const media = message[type] as Json | undefined;
  return { mediaType: type, text: str(media?.caption) };
}

export function parseWhatsAppWebhook(body: unknown): InboundItem[] {
  if (!isObject(body) || body.object !== "whatsapp_business_account") return [];
  const items: InboundItem[] = [];

  for (const entry of list(body.entry)) {
    for (const change of list(entry.changes)) {
      const value = isObject(change.value) ? change.value : {};
      const channelExternalId = str((value.metadata as Json | undefined)?.phone_number_id);
      if (!channelExternalId) continue;

      if (change.field === "messages") {
        const contacts = list(value.contacts);
        for (const message of list(value.messages)) {
          const externalId = str(message.id);
          // С 2026 года WhatsApp может прислать сообщение без номера — тогда есть только id пользователя.
          const phone = str(message.from);
          const userId = phone ?? str(message.from_user_id) ?? str(message.user_id);
          const sentAt = metaTime(message.timestamp, "s");
          if (!externalId || !userId || !sentAt) continue;
          const profile = contacts.find((contact) => str(contact.wa_id) === phone || str(contact.user_id) === userId);
          items.push({
            kind: "message",
            channelExternalId,
            externalId,
            from: {
              id: userId,
              name: str((profile?.profile as Json | undefined)?.name),
              phone: phone && /^\d{6,16}$/.test(phone) ? phone : undefined,
            },
            ...content(message),
            sentAt,
          });
        }
        for (const status of list(value.statuses)) {
          const externalId = str(status.id);
          const state = str(status.status);
          const sentAt = metaTime(status.timestamp, "s");
          if (!externalId || !state || !sentAt) continue;
          items.push({ kind: "status", channelExternalId, externalId, status: state, sentAt });
        }
      }

      if (change.field === "smb_message_echoes") {
        for (const echo of list(value.message_echoes)) {
          const externalId = str(echo.id);
          const to = str(echo.to) ?? str(echo.to_user_id);
          const sentAt = metaTime(echo.timestamp, "s");
          if (!externalId || !to || !sentAt) continue;
          items.push({ kind: "echo", channelExternalId, externalId, to: { id: to }, ...content(echo), sentAt });
        }
      }
    }
  }
  return items;
}
