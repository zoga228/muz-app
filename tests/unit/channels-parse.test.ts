import { describe, expect, it } from "vitest";
import { parseInstagramWebhook } from "@/server/channels/instagram/parse";
import { signBody, verifySignature } from "@/server/channels/signature";
import { buildInstagramPayload, buildWhatsAppPayload, simulatorClientId } from "@/server/channels/simulator";
import { eventKey, inboundItemSchema, metaTime } from "@/server/channels/types";
import { parseWhatsAppWebhook } from "@/server/channels/whatsapp/parse";

describe("подпись вебхука Meta", () => {
  const body = JSON.stringify({ object: "instagram", entry: [] });

  it("своя подпись проходит, чужой секрет и изменённое тело — нет", () => {
    const header = signBody(body, "secret-a");
    expect(header).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(verifySignature(body, header, "secret-a")).toBe(true);
    expect(verifySignature(body, header, "secret-b")).toBe(false);
    expect(verifySignature(`${body} `, header, "secret-a")).toBe(false);
  });

  it("пустой или кривой заголовок не проходит", () => {
    expect(verifySignature(body, null, "secret-a")).toBe(false);
    expect(verifySignature(body, "", "secret-a")).toBe(false);
    expect(verifySignature(body, "sha256=00", "secret-a")).toBe(false);
    expect(verifySignature(body, signBody(body, "secret-a"), "")).toBe(false);
  });
});

describe("время из Meta", () => {
  it("секунды строкой и миллисекунды числом", () => {
    expect(metaTime("1765000000", "s")).toBe("2025-12-06T05:46:40.000Z");
    expect(metaTime(1765000000000, "ms")).toBe("2025-12-06T05:46:40.000Z");
  });
  it("мусор — null", () => {
    expect(metaTime("abc", "s")).toBeNull();
    expect(metaTime(undefined, "ms")).toBeNull();
    expect(metaTime(-1, "ms")).toBeNull();
  });
});

describe("разбор вебхука WhatsApp", () => {
  const waPayload = (value: Record<string, unknown>, field = "messages") => ({
    object: "whatsapp_business_account",
    entry: [{ id: "WABA", changes: [{ field, value: { metadata: { phone_number_id: "111" }, ...value } }] }],
  });

  it("текст клиента с именем и подтверждённым номером", () => {
    const items = parseWhatsAppWebhook(
      waPayload({
        contacts: [{ profile: { name: "Айгерим" }, wa_id: "77011234567" }],
        messages: [{ from: "77011234567", id: "wamid.1", timestamp: "1765000000", type: "text", text: { body: "Привет" } }],
      }),
    );
    expect(items).toEqual([
      {
        kind: "message",
        channelExternalId: "111",
        externalId: "wamid.1",
        from: { id: "77011234567", name: "Айгерим", phone: "77011234567" },
        text: "Привет",
        sentAt: "2025-12-06T05:46:40.000Z",
      },
    ]);
    expect(inboundItemSchema.safeParse(items[0]).success).toBe(true);
  });

  it("вложение с подписью, кнопка и ответ из списка", () => {
    const items = parseWhatsAppWebhook(
      waPayload({
        messages: [
          { from: "7701", id: "m1", timestamp: "1765000000", type: "image", image: { id: "media", caption: "Вот фото" } },
          { from: "7701", id: "m2", timestamp: "1765000001", type: "audio", audio: { id: "media" } },
          { from: "7701", id: "m3", timestamp: "1765000002", type: "interactive", interactive: { button_reply: { title: "Да" } } },
        ],
      }),
    );
    expect(items.map((item) => (item.kind === "message" ? [item.text, item.mediaType] : null))).toEqual([
      ["Вот фото", "image"],
      [undefined, "audio"],
      ["Да", undefined],
    ]);
  });

  it("сообщение без номера (только id пользователя) — номер не придумывается", () => {
    const [item] = parseWhatsAppWebhook(
      waPayload({ messages: [{ from_user_id: "KZ.abc123", id: "m1", timestamp: "1765000000", type: "text", text: { body: "x" } }] }),
    );
    expect(item).toMatchObject({ kind: "message", from: { id: "KZ.abc123" } });
    expect(item.kind === "message" && item.from.phone).toBeFalsy();
  });

  it("статусы доставки и эхо из приложения WhatsApp Business", () => {
    const statuses = parseWhatsAppWebhook(
      waPayload({ statuses: [{ id: "wamid.9", status: "delivered", timestamp: "1765000000", recipient_id: "7701" }] }),
    );
    expect(statuses).toEqual([
      { kind: "status", channelExternalId: "111", externalId: "wamid.9", status: "delivered", sentAt: "2025-12-06T05:46:40.000Z" },
    ]);
    expect(eventKey(statuses[0])).toBe("wamid.9:delivered");

    const echoes = parseWhatsAppWebhook(
      waPayload({ message_echoes: [{ from: "111", to: "7701", id: "e1", timestamp: "1765000000", type: "text", text: { body: "Ответ" } }] }, "smb_message_echoes"),
    );
    expect(echoes).toEqual([
      { kind: "echo", channelExternalId: "111", externalId: "e1", to: { id: "7701" }, text: "Ответ", sentAt: "2025-12-06T05:46:40.000Z" },
    ]);
  });

  it("чужой объект, пустые и битые элементы пропускаются без ошибки", () => {
    expect(parseWhatsAppWebhook({ object: "page", entry: [] })).toEqual([]);
    expect(parseWhatsAppWebhook(null)).toEqual([]);
    expect(parseWhatsAppWebhook("строка")).toEqual([]);
    expect(
      parseWhatsAppWebhook(waPayload({ messages: [{ id: "m1", type: "text" }, { from: "7701", timestamp: "x", id: "m2" }, 5] })),
    ).toEqual([]);
  });
});

describe("разбор вебхука Instagram", () => {
  const igPayload = (messaging: unknown[]) => ({ object: "instagram", entry: [{ id: "IG1", time: 1, messaging }] });

  it("сообщение клиента и эхо владельца", () => {
    const items = parseInstagramWebhook(
      igPayload([
        { sender: { id: "U1" }, recipient: { id: "IG1" }, timestamp: 1765000000000, message: { mid: "mid.1", text: "Сколько стоит?" } },
        { sender: { id: "IG1" }, recipient: { id: "U1" }, timestamp: 1765000001000, message: { mid: "mid.2", text: "5000", is_echo: true } },
      ]),
    );
    expect(items).toEqual([
      { kind: "message", channelExternalId: "IG1", externalId: "mid.1", from: { id: "U1" }, text: "Сколько стоит?", sentAt: "2025-12-06T05:46:40.000Z" },
      { kind: "echo", channelExternalId: "IG1", externalId: "mid.2", to: { id: "U1" }, text: "5000", sentAt: "2025-12-06T05:46:41.000Z" },
    ]);
  });

  it("вложение, удалённое сообщение и события без message", () => {
    const items = parseInstagramWebhook(
      igPayload([
        { sender: { id: "U1" }, recipient: { id: "IG1" }, timestamp: 1765000000000, message: { mid: "a", attachments: [{ type: "image", payload: {} }] } },
        { sender: { id: "U1" }, recipient: { id: "IG1" }, timestamp: 1765000000000, message: { mid: "b", is_deleted: true } },
        { sender: { id: "U1" }, recipient: { id: "IG1" }, timestamp: 1765000000000, read: { mid: "a" } },
      ]),
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ externalId: "a", mediaType: "image" });
  });
});

describe("симулятор собирает пакеты в формате Meta", () => {
  it("WhatsApp и Instagram разбираются теми же разборщиками", () => {
    const message = { channelExternalId: "sim-1", clientId: simulatorClientId("WHATSAPP", "Айгерим"), clientName: "Айгерим", text: "Привет" };
    const [wa] = parseWhatsAppWebhook(buildWhatsAppPayload(message));
    expect(wa).toMatchObject({ kind: "message", channelExternalId: "sim-1", from: { name: "Айгерим" }, text: "Привет" });
    expect(wa.kind === "message" && wa.from.phone).toMatch(/^7700\d{7}$/);

    const [ig] = parseInstagramWebhook(buildInstagramPayload({ ...message, clientId: "sim-user-1" }));
    expect(ig).toMatchObject({ kind: "message", channelExternalId: "sim-1", from: { id: "sim-user-1" }, text: "Привет" });
  });

  it("один и тот же клиент по имени — один id, разные — разные", () => {
    expect(simulatorClientId("WHATSAPP", "Айгерим")).toBe(simulatorClientId("WHATSAPP", " айгерим "));
    expect(simulatorClientId("WHATSAPP", "Айгерим")).not.toBe(simulatorClientId("WHATSAPP", "Данияр"));
  });
});

describe("тело вебхука читается с ограничением размера", () => {
  it("обычное тело читается, слишком большое — обрывается без сборки целиком", async () => {
    const { readBodyLimited } = await import("@/server/channels/webhook-route");
    expect(await readBodyLimited(new Request("http://x", { method: "POST", body: "привет" }), 100)).toBe("привет");

    // Заявленная длина больше лимита — отказ до чтения.
    const declared = new Request("http://x", { method: "POST", body: "x", headers: { "content-length": "5000" } });
    expect(await readBodyLimited(declared, 100)).toBeNull();

    // Поток без заявленной длины: чтение обрывается на превышении, остаток не запрашивается.
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(64));
        if (pulled > 1000) controller.close();
      },
    });
    const streamed = new Request("http://x", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    expect(await readBodyLimited(streamed, 100)).toBeNull();
    expect(pulled).toBeLessThan(10);
  });
});
