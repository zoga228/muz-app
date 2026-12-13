/**
 * Каналы: приём вебхука → событие → очередь → клиент, диалог, сообщение.
 * Подключение WhatsApp и Instagram — на подставном Graph API (без сети).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetEnvCache } from "@/config/env";
import { decryptJson } from "@/server/crypto/secrets";
import { prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import { ChannelError } from "@/server/channels/errors";
import { listConversations, listMessages } from "@/server/channels/inbox";
import { connectInstagram, instagramAuthorizeUrl } from "@/server/channels/instagram/connect";
import { ingestWebhook } from "@/server/channels/ingest";
import type { MetaClient } from "@/server/channels/meta/graph";
import { MetaApiError } from "@/server/channels/meta/graph";
import { processInboundEvent } from "@/server/channels/process-inbound";
import {
  createSimulatorChannel,
  disconnectChannel,
  listChannels,
  saveRealChannel,
  sendSimulatedMessage,
} from "@/server/channels/service";
import { signBody, simulatorSecret } from "@/server/channels/signature";
import { buildWhatsAppPayload } from "@/server/channels/simulator";
import { connectWhatsApp } from "@/server/channels/whatsapp/connect";
import { createWorkspaceWithOwner } from "../setup/factories";

const META_SECRET = "meta-app-secret-for-tests";
const IG_SECRET = "instagram-app-secret-for-tests";

/** События сразу обрабатываются в тесте — без очереди и воркера. */
async function ingestAndProcess(type: "WHATSAPP" | "INSTAGRAM", body: string, signature: string | null) {
  const queued: Array<[string, string]> = [];
  const result = await ingestWebhook(type, body, signature, {
    enqueue: async (workspaceId, eventId) => {
      queued.push([workspaceId, eventId]);
    },
  });
  for (const [workspaceId, eventId] of queued) await processInboundEvent(workspaceId, eventId);
  return result;
}

function waBody(phoneNumberId: string, from: string, id: string, text: string, name = "Айгерим") {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA",
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: phoneNumberId },
              contacts: [{ profile: { name }, wa_id: from }],
              messages: [{ from, id, timestamp: "1765000000", type: "text", text: { body: text } }],
            },
          },
        ],
      },
    ],
  });
}

/** Подставной Graph API: отвечает по началу пути, запоминает вызовы. */
function fakeMeta(routes: Record<string, unknown | Error>) {
  const calls: Array<{ url: string; method?: string; query?: Record<string, string>; form?: Record<string, string> }> = [];
  const client: MetaClient = {
    async request<T>(url: string, init: NonNullable<Parameters<MetaClient["request"]>[1]> = {}) {
      calls.push({ url, method: init.method, query: init.query, form: init.form });
      const key = Object.keys(routes).find((prefix) => url.includes(prefix));
      if (!key) throw new Error(`неожиданный запрос ${url}`);
      const value = routes[key];
      if (value instanceof Error) throw value;
      return value as T;
    },
  };
  return { client, calls };
}

beforeEach(() => {
  process.env.META_APP_ID = "1234567890";
  process.env.META_APP_SECRET = META_SECRET;
  process.env.META_WA_CONFIG_ID = "9876543210";
  process.env.META_IG_CONFIG_ID = "5555555555";
  process.env.INSTAGRAM_APP_SECRET = IG_SECRET;
  resetEnvCache();
});

afterEach(() => {
  for (const name of ["META_APP_ID", "META_APP_SECRET", "META_WA_CONFIG_ID", "META_IG_CONFIG_ID", "INSTAGRAM_APP_SECRET"]) {
    delete process.env[name];
  }
  resetEnvCache();
});

describe("приём вебхука WhatsApp", () => {
  it("сообщение клиента становится клиентом, диалогом и сообщением", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    const phoneId = `1${Date.now()}`;
    await saveRealChannel({
      workspaceId: workspace.id,
      actorUserId: user.id,
      type: "WHATSAPP",
      externalId: phoneId,
      name: "+7 700 111 22 33",
      details: {},
      secrets: { accessToken: "token" },
    });

    const body = waBody(phoneId, "77011234567", `wamid.${phoneId}.1`, "Сколько стоит стрижка?");
    const result = await ingestAndProcess("WHATSAPP", body, signBody(body, META_SECRET));
    expect(result).toMatchObject({ ok: true, accepted: 1, duplicates: 0, unknownChannel: 0 });

    const conversations = await listConversations(workspace.id);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({
      preview: "Сколько стоит стрижка?",
      contact: { name: "Айгерим", phone: "77011234567" },
      channel: { type: "WHATSAPP", impl: "REAL" },
    });
    const messages = await listMessages(workspace.id, conversations[0].id);
    expect(messages).toMatchObject([{ direction: "INBOUND", author: "CLIENT", kind: "TEXT", text: "Сколько стоит стрижка?" }]);
  });

  it("повтор того же пакета от Meta не создаёт дубль; повторная обработка события безопасна", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const phoneId = `2${Date.now()}`;
    await saveRealChannel({ workspaceId: workspace.id, actorUserId: null, type: "WHATSAPP", externalId: phoneId, name: "n", details: {}, secrets: {} });
    const body = waBody(phoneId, "77019990000", `wamid.${phoneId}.dup`, "Привет");

    const first = await ingestAndProcess("WHATSAPP", body, signBody(body, META_SECRET));
    const second = await ingestAndProcess("WHATSAPP", body, signBody(body, META_SECRET));
    expect(first).toMatchObject({ ok: true, accepted: 1 });
    expect(second).toMatchObject({ ok: true, accepted: 0, duplicates: 1 });

    const db = tenantDb(workspace.id);
    const event = await db.webhookEvent.findFirstOrThrow({ where: { externalId: `wamid.${phoneId}.dup` } });
    expect(await processInboundEvent(workspace.id, event.id)).toBe("already_processed");
    await db.webhookEvent.update({ where: { id: event.id }, data: { processedAt: null } });
    expect(await processInboundEvent(workspace.id, event.id)).toBe("processed");

    expect(await db.message.count()).toBe(1);
    expect(await db.contact.count()).toBe(1);
  });

  it("второе сообщение того же клиента — в тот же диалог", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const phoneId = `3${Date.now()}`;
    await saveRealChannel({ workspaceId: workspace.id, actorUserId: null, type: "WHATSAPP", externalId: phoneId, name: "n", details: {}, secrets: {} });
    for (const [index, text] of ["Первое", "Второе"].entries()) {
      const body = waBody(phoneId, "77015550000", `wamid.${phoneId}.${index}`, text);
      await ingestAndProcess("WHATSAPP", body, signBody(body, META_SECRET));
    }
    const conversations = await listConversations(workspace.id);
    expect(conversations).toHaveLength(1);
    expect((await listMessages(workspace.id, conversations[0].id)).map((message) => message.text)).toEqual(["Первое", "Второе"]);
  });

  it("без подписи или с чужой подписью — отказ, в базу ничего не пишется", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const phoneId = `4${Date.now()}`;
    await saveRealChannel({ workspaceId: workspace.id, actorUserId: null, type: "WHATSAPP", externalId: phoneId, name: "n", details: {}, secrets: {} });
    const body = waBody(phoneId, "77010000000", `wamid.${phoneId}`, "x");

    expect(await ingestAndProcess("WHATSAPP", body, null)).toEqual({ ok: false, reason: "signature" });
    expect(await ingestAndProcess("WHATSAPP", body, signBody(body, "чужой-секрет"))).toEqual({ ok: false, reason: "signature" });
    expect(await tenantDb(workspace.id).webhookEvent.count()).toBe(0);
  });

  it("подпись симулятора не открывает настоящий канал, а настоящая — симулятор", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const phoneId = `5${Date.now()}`;
    await saveRealChannel({ workspaceId: workspace.id, actorUserId: null, type: "WHATSAPP", externalId: phoneId, name: "n", details: {}, secrets: {} });
    const body = waBody(phoneId, "77010000000", `wamid.${phoneId}`, "подделка");
    expect(await ingestAndProcess("WHATSAPP", body, signBody(body, simulatorSecret()))).toMatchObject({ ok: true, accepted: 0, unknownChannel: 1 });

    const simulator = await createSimulatorChannel(workspace.id, "WHATSAPP", null);
    const fake = waBody(simulator.externalId, "77010000000", `wamid.sim.${phoneId}`, "подделка");
    expect(await ingestAndProcess("WHATSAPP", fake, signBody(fake, META_SECRET))).toMatchObject({ ok: true, accepted: 0, unknownChannel: 1 });
    expect(await tenantDb(workspace.id).message.count()).toBe(0);
  });

  it("слишком большое тело и не JSON — отказ", async () => {
    const big = "x".repeat(1024 * 1024 + 1);
    expect(await ingestWebhook("WHATSAPP", big, signBody(big, META_SECRET))).toEqual({ ok: false, reason: "too_large" });
    expect(await ingestWebhook("WHATSAPP", "{", signBody("{", META_SECRET))).toEqual({ ok: false, reason: "invalid_json" });
  });
});

describe("симулятор", () => {
  it("сообщение от клиента проходит через вебхук и очередь и видно в инбоксе только своего воркспейса", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const other = await createWorkspaceWithOwner();
    const channel = await createSimulatorChannel(workspace.id, "INSTAGRAM", null);

    await sendSimulatedMessage(workspace.id, channel.id, "Данияр", "Есть запись на завтра?");

    const conversations = await listConversations(workspace.id);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ preview: "Есть запись на завтра?", channel: { impl: "MOCK", type: "INSTAGRAM" } });
    expect(await listConversations(other.workspace.id)).toEqual([]);
    await expect(sendSimulatedMessage(other.workspace.id, channel.id, "x", "y")).rejects.toBeInstanceOf(ChannelError);
  });

  it("пакет симулятора, подписанный секретом симулятора, принимается", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const channel = await createSimulatorChannel(workspace.id, "WHATSAPP", null);
    const body = JSON.stringify(buildWhatsAppPayload({ channelExternalId: channel.externalId, clientId: "77001234567", clientName: "Тест", text: "ок" }));
    expect(await ingestAndProcess("WHATSAPP", body, signBody(body, simulatorSecret()))).toMatchObject({ ok: true, accepted: 1 });
  });
});

describe("подключение и отключение", () => {
  it("номер, подключённый в одном воркспейсе, нельзя подключить в другом; после отключения — можно", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();
    const phoneId = `6${Date.now()}`;
    const input = { actorUserId: null, type: "WHATSAPP" as const, externalId: phoneId, name: "n", details: {}, secrets: { accessToken: "t" } };

    const channel = await saveRealChannel({ ...input, workspaceId: a.workspace.id });
    // Переподключение в том же воркспейсе — тот же канал.
    expect((await saveRealChannel({ ...input, workspaceId: a.workspace.id })).id).toBe(channel.id);
    await expect(saveRealChannel({ ...input, workspaceId: b.workspace.id })).rejects.toMatchObject({ code: "already_connected" });

    await disconnectChannel(a.workspace.id, channel.id, null);
    expect(await listChannels(a.workspace.id)).toEqual([]);
    const stored = await prisma.channel.findUniqueOrThrow({ where: { id: channel.id } });
    expect(stored).toMatchObject({ status: "DISCONNECTED", secrets: null });

    await expect(saveRealChannel({ ...input, workspaceId: b.workspace.id })).resolves.toMatchObject({ externalId: phoneId });
  });

  it("чужой канал отключить нельзя", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();
    const channel = await createSimulatorChannel(a.workspace.id, "WHATSAPP", null);
    await expect(disconnectChannel(b.workspace.id, channel.id, null)).rejects.toMatchObject({ code: "not_found" });
  });

  it("WhatsApp кнопкой Meta: код → токен, подписка, регистрация номера; токен и PIN зашифрованы", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    const phoneId = `7${Date.now()}`;
    const { client, calls } = fakeMeta({
      "oauth/access_token": { access_token: "business-token" },
      [`${phoneId}/register`]: { success: true },
      [`/${phoneId}`]: { display_phone_number: "+7 701 000 00 00", verified_name: "Салон" },
      "subscribed_apps": { success: true },
    });

    const channel = await connectWhatsApp(
      { workspaceId: workspace.id, actorUserId: user.id, code: "code-from-meta-1234", phoneNumberId: phoneId, wabaId: "4444444444" },
      client,
    );
    expect(channel).toMatchObject({ type: "WHATSAPP", impl: "REAL", status: "ACTIVE", externalId: phoneId, name: "+7 701 000 00 00", lastError: null });
    expect(channel.secrets).not.toContain("business-token");
    const secrets = decryptJson<{ accessToken: string; pin: string }>(channel.secrets!, `channel:${channel.id}`);
    expect(secrets.accessToken).toBe("business-token");
    expect(secrets.pin).toMatch(/^\d{6}$/);
    expect(calls.map((call) => call.url)).toEqual([
      expect.stringContaining("oauth/access_token"),
      expect.stringContaining(`/${phoneId}`),
      expect.stringContaining("4444444444/subscribed_apps"),
      expect.stringContaining(`${phoneId}/register`),
    ]);
  });

  it("WhatsApp: ошибка регистрации номера — предупреждение, а не обрыв; отказ обмена кода — meta_failed", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const phoneId = `8${Date.now()}`;
    const ok = fakeMeta({
      "oauth/access_token": { access_token: "t" },
      [`${phoneId}/register`]: new MetaApiError(400, 133005, "PIN mismatch"),
      [`/${phoneId}`]: { display_phone_number: "+7 701" },
      "subscribed_apps": { success: true },
    });
    const channel = await connectWhatsApp({ workspaceId: workspace.id, actorUserId: null, code: "code-1234567890", phoneNumberId: phoneId, wabaId: "4444444444" }, ok.client);
    expect(channel.lastError).toBe("register: PIN mismatch");

    const bad = fakeMeta({ "oauth/access_token": new MetaApiError(400, 100, "Invalid code") });
    await expect(
      connectWhatsApp({ workspaceId: workspace.id, actorUserId: null, code: "code-1234567890", phoneNumberId: `9${phoneId}`, wabaId: "4444444444" }, bad.client),
    ).rejects.toMatchObject({ code: "meta_failed" });
  });

  it("WhatsApp: id не из цифр и отсутствие ключей отклоняются до запросов в Meta", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const { client, calls } = fakeMeta({});
    await expect(
      connectWhatsApp({ workspaceId: workspace.id, actorUserId: null, code: "code-1234567890", phoneNumberId: "../me", wabaId: "1" }, client),
    ).rejects.toMatchObject({ code: "invalid_state" });
    delete process.env.META_APP_SECRET;
    resetEnvCache();
    await expect(
      connectWhatsApp({ workspaceId: workspace.id, actorUserId: null, code: "code-1234567890", phoneNumberId: "123456", wabaId: "123456" }, client),
    ).rejects.toMatchObject({ code: "not_configured" });
    expect(calls).toEqual([]);
  });

  it("Instagram Unified Login подключает все выбранные аккаунты; сообщения Direct приходят в инбокс", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    const accountId = `17841${Date.now()}`;
    const secondAccountId = `${accountId}2`;
    const { client, calls } = fakeMeta({
      "oauth/access_token": { access_token: "system-user-token" },
      "me/assigned_instagram_accounts": { data: [{ id: accountId, username: "salon.almaty" }, { id: secondAccountId }] },
      "/me": { client_business_id: "8888888888", id: "app-scoped" },
      "subscribed_apps": { success: true },
    });
    const url = new URL(instagramAuthorizeUrl("oauth-state"));
    expect(`${url.origin}${url.pathname}`).toBe("https://www.facebook.com/dialog/oauth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: "1234567890", config_id: "5555555555", state: "oauth-state", prompt: "login" });

    const [channel, second] = await connectInstagram({ workspaceId: workspace.id, actorUserId: user.id, code: "AQB-code" }, client);
    expect(channel).toMatchObject({
      type: "INSTAGRAM", impl: "REAL", externalId: accountId, name: "@salon.almaty",
      details: { businessId: "8888888888", configId: "5555555555", tokenExpiresAt: null },
    });
    expect(second.externalId).toBe(secondAccountId);
    expect(decryptJson<{ accessToken: string }>(channel.secrets!, `channel:${channel.id}`).accessToken).toBe("system-user-token");
    expect(calls.every((call) => call.url.startsWith("https://graph.facebook.com/v27.0/"))).toBe(true);
    expect(calls.filter((call) => call.method === "POST")).toEqual([accountId, secondAccountId].map((id) => expect.objectContaining({
      url: expect.stringContaining(`/${id}/subscribed_apps`), form: { subscribed_fields: "messages,comments" },
    })));

    const body = JSON.stringify({
      object: "instagram",
      entry: [
        {
          id: accountId,
          time: 1,
          messaging: [{ sender: { id: "IGSID1" }, recipient: { id: accountId }, timestamp: 1765000000000, message: { mid: `mid.${accountId}`, text: "Здравствуйте" } }],
        },
      ],
    });
    expect(await ingestAndProcess("INSTAGRAM", body, signBody(body, META_SECRET))).toMatchObject({ ok: true, accepted: 1 });
    const [conversation] = await listConversations(workspace.id);
    expect(conversation).toMatchObject({ preview: "Здравствуйте", contact: { handle: "IGSID1" } });
  });

  it("Instagram сохраняет прежнее подключение, если Meta отклонила подписку одного из аккаунтов", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    const accountId = `17842${Date.now()}`;
    const existing = await saveRealChannel({
      workspaceId: workspace.id, actorUserId: null, type: "INSTAGRAM", externalId: accountId,
      name: "@old", details: {}, secrets: { accessToken: "old-token" },
    });
    const secondAccountId = `${accountId}2`;
    const { client } = fakeMeta({
      "oauth/access_token": { access_token: "new-token" },
      "me/assigned_instagram_accounts": { data: [{ id: accountId, username: "new" }, { id: secondAccountId }] },
      "/me": { client_business_id: "8888888888" },
      [`${accountId}/subscribed_apps`]: { success: true },
      [`${secondAccountId}/subscribed_apps`]: { success: false },
    });

    await expect(connectInstagram({ workspaceId: workspace.id, actorUserId: null, code: "AQB-code" }, client))
      .rejects.toMatchObject({ code: "meta_failed" });
    expect(await listChannels(workspace.id)).toMatchObject([{ id: existing.id, name: "@old" }]);
    const stored = await prisma.channel.findUniqueOrThrow({ where: { id: existing.id } });
    expect(stored.secrets).toBe(existing.secrets);
  });
});
