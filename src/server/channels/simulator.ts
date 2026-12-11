/**
 * Симулятор каналов: собирает пакеты в настоящем формате Meta и подписывает их секретом симулятора.
 * Пакет проходит тот же путь, что и настоящий: проверка подписи → разбор → WebhookEvent → очередь.
 */
import { randomBytes } from "node:crypto";
import { now } from "@/server/clock";
import type { ChannelTypeName } from "./types";

export type SimulatedMessage = {
  /** Внешний id канала-симулятора. */
  channelExternalId: string;
  /** Постоянный id «клиента» в симуляторе, чтобы его сообщения склеивались в один диалог. */
  clientId: string;
  clientName: string;
  text: string;
};

const randomId = (prefix: string) => `${prefix}${randomBytes(12).toString("hex")}`;

/** Внешний id нового канала-симулятора. */
export function simulatorExternalId(type: ChannelTypeName): string {
  return type === "WHATSAPP" ? `sim-wa-${randomBytes(6).toString("hex")}` : `sim-ig-${randomBytes(6).toString("hex")}`;
}

/** Номер «клиента» WhatsApp в симуляторе: из имени, чтобы один и тот же человек был одним контактом. */
export function simulatorClientId(type: ChannelTypeName, name: string): string {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  const digits = String(hash).padStart(10, "0").slice(0, 10);
  return type === "WHATSAPP" ? `7700${digits.slice(0, 7)}` : `sim-user-${digits}`;
}

export function buildWhatsAppPayload(message: SimulatedMessage): object {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "sim-waba",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "77000000000", phone_number_id: message.channelExternalId },
              contacts: [{ profile: { name: message.clientName }, wa_id: message.clientId }],
              messages: [
                {
                  from: message.clientId,
                  id: randomId("wamid.SIM"),
                  timestamp: String(Math.floor(now().getTime() / 1000)),
                  type: "text",
                  text: { body: message.text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

export function buildInstagramPayload(message: SimulatedMessage): object {
  const at = now().getTime();
  return {
    object: "instagram",
    entry: [
      {
        id: message.channelExternalId,
        time: at,
        messaging: [
          {
            sender: { id: message.clientId },
            recipient: { id: message.channelExternalId },
            timestamp: at,
            message: { mid: randomId("aWdfZAG1faWQ.SIM"), text: message.text },
          },
        ],
      },
    ],
  };
}
