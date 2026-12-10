/**
 * Подключение WhatsApp кнопкой Meta (Embedded Signup).
 *
 * Браузер получает от Meta одноразовый `code`, а из окна регистрации — id номера и id бизнес-аккаунта
 * WhatsApp. Здесь код меняется на токен бизнеса, приложение подписывается на вебхуки аккаунта,
 * номер регистрируется в Cloud API, и канал записывается с зашифрованными токеном и PIN.
 */
import { randomInt } from "node:crypto";
import { env } from "@/config/env";
import { whatsAppRealConfig } from "../config";
import { ChannelError } from "../errors";
import { createMetaClient, graphUrl, MetaApiError, type MetaClient } from "../meta/graph";
import { saveRealChannel } from "../service";

export type WhatsAppSignupInput = {
  workspaceId: string;
  actorUserId: string | null;
  code: string;
  phoneNumberId: string;
  wabaId: string;
};

const META_ID = /^\d{5,25}$/;

export async function connectWhatsApp(input: WhatsAppSignupInput, client: MetaClient = createMetaClient()) {
  const config = whatsAppRealConfig();
  if (!config) throw new ChannelError("not_configured");
  // id уходят в путь запроса к Meta — только цифры.
  if (!META_ID.test(input.phoneNumberId) || !META_ID.test(input.wabaId) || input.code.length < 10) {
    throw new ChannelError("invalid_state");
  }

  try {
    const { access_token: token } = await client.request<{ access_token: string }>(graphUrl("facebook", "oauth/access_token"), {
      query: { client_id: config.appId, client_secret: env().META_APP_SECRET!, code: input.code },
    });
    if (!token) throw new ChannelError("meta_failed", "Meta не выдала токен");

    const phone = await client.request<{ display_phone_number?: string; verified_name?: string }>(
      graphUrl("facebook", input.phoneNumberId),
      { query: { fields: "display_phone_number,verified_name" }, token },
    );
    await client.request(graphUrl("facebook", `${input.wabaId}/subscribed_apps`), { method: "POST", token });

    // Регистрация номера в Cloud API. Номер, уже зарегистрированный раньше, Meta может не перерегистрировать —
    // это не мешает принимать сообщения, поэтому ошибка сохраняется как предупреждение, а не обрыв подключения.
    const pin = String(randomInt(0, 1_000_000)).padStart(6, "0");
    let lastError: string | null = null;
    try {
      await client.request(graphUrl("facebook", `${input.phoneNumberId}/register`), {
        method: "POST",
        json: { messaging_product: "whatsapp", pin },
        token,
      });
    } catch (error) {
      if (!(error instanceof MetaApiError)) throw error;
      lastError = `register: ${error.message}`;
    }

    return await saveRealChannel({
      workspaceId: input.workspaceId,
      actorUserId: input.actorUserId,
      type: "WHATSAPP",
      externalId: input.phoneNumberId,
      name: phone.display_phone_number ?? input.phoneNumberId,
      details: { wabaId: input.wabaId, verifiedName: phone.verified_name ?? null },
      secrets: { accessToken: token, pin },
      lastError,
    });
  } catch (error) {
    if (error instanceof MetaApiError) throw new ChannelError("meta_failed", error.message);
    throw error;
  }
}
