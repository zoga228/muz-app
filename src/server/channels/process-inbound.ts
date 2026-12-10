/**
 * Обработка одного входящего события: клиент → диалог → сообщение.
 * Повторный запуск той же задачи безопасен: сообщение уникально по (канал, внешний id),
 * клиент — по (канал, id пользователя), событие помечается обработанным в конце.
 */
import { now } from "@/server/clock";
import type { Prisma } from "@/server/db";
import { tenantDb, type TenantDb } from "@/server/db/tenant";
import { inboundItemSchema, type InboundEcho, type InboundMessage } from "./types";

const PREVIEW_LENGTH = 140;

export type ProcessResult = "processed" | "already_processed" | "missing";

function preview(text: string | undefined, mediaType: string | undefined): string | null {
  if (text) return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
  return mediaType ? `[${mediaType}]` : null;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

/** Клиент канала: найти по id пользователя или создать вместе с контактом. */
async function ensureIdentity(db: TenantDb, workspaceId: string, channelId: string, userId: string, name?: string, phone?: string) {
  const existing = await db.contactIdentity.findFirst({ where: { channelId, externalUserId: userId } });
  if (existing) {
    if (name && existing.displayName !== name) {
      await db.contactIdentity.update({ where: { id: existing.id }, data: { displayName: name } });
    }
    return existing;
  }
  const contact = await db.contact.create({ data: { workspaceId, name: name ?? null, phone: phone ?? null } });
  try {
    return await db.contactIdentity.create({
      data: { workspaceId, contactId: contact.id, channelId, externalUserId: userId, displayName: name ?? null },
    });
  } catch (error) {
    // Два первых сообщения нового клиента пришли одновременно: второй контакт лишний.
    if (!isUniqueViolation(error)) throw error;
    await db.contact.delete({ where: { id: contact.id } });
    return db.contactIdentity.findFirstOrThrow({ where: { channelId, externalUserId: userId } });
  }
}

async function ensureConversation(db: TenantDb, workspaceId: string, channelId: string, contactId: string, at: Date) {
  const existing = await db.conversation.findFirst({ where: { channelId, contactId } });
  if (existing) return existing;
  try {
    return await db.conversation.create({ data: { workspaceId, channelId, contactId, lastMessageAt: at } });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return db.conversation.findFirstOrThrow({ where: { channelId, contactId } });
  }
}

async function storeMessage(db: TenantDb, workspaceId: string, channelId: string, item: InboundMessage | InboundEcho): Promise<void> {
  const inbound = item.kind === "message";
  const userId = inbound ? item.from.id : item.to.id;
  const identity = await ensureIdentity(
    db,
    workspaceId,
    channelId,
    userId,
    inbound ? item.from.name : undefined,
    inbound ? item.from.phone : undefined,
  );
  const sentAt = new Date(item.sentAt);
  const conversation = await ensureConversation(db, workspaceId, channelId, identity.contactId, sentAt);

  const data: Prisma.MessageUncheckedCreateInput = {
    workspaceId,
    conversationId: conversation.id,
    channelId,
    direction: inbound ? "INBOUND" : "OUTBOUND",
    author: inbound ? "CLIENT" : "OUTSIDE",
    kind: item.text ? "TEXT" : item.mediaType ? "MEDIA" : "OTHER",
    text: item.text ?? null,
    mediaType: item.mediaType ?? null,
    externalId: item.externalId,
    sentAt,
  };
  const created = await db.message.createManyAndReturn({ data: [data], skipDuplicates: true, select: { id: true } });
  if (created.length === 0) return; // уже записано прошлой попыткой

  // Диалог показывает последнее сообщение; старое событие, пришедшее позже, его не перебивает.
  if (sentAt >= conversation.lastMessageAt || conversation.lastMessagePreview === null) {
    await db.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: sentAt,
        lastMessagePreview: preview(item.text, item.mediaType),
        ...(inbound ? { lastInboundAt: sentAt } : {}),
      },
    });
  } else if (inbound && (!conversation.lastInboundAt || sentAt > conversation.lastInboundAt)) {
    await db.conversation.update({ where: { id: conversation.id }, data: { lastInboundAt: sentAt } });
  }
}

export async function processInboundEvent(workspaceId: string, eventId: string): Promise<ProcessResult> {
  const db = tenantDb(workspaceId);
  const event = await db.webhookEvent.findFirst({ where: { id: eventId } });
  if (!event) return "missing";
  if (event.processedAt) return "already_processed";

  const parsed = inboundItemSchema.safeParse(event.payload);
  if (!parsed.success) {
    // Повтор не поможет: помечаем событие, чтобы не крутить его вечно.
    await db.webhookEvent.update({ where: { id: event.id }, data: { processedAt: now(), error: "invalid_payload" } });
    return "processed";
  }

  const item = parsed.data;
  if (item.kind === "message" || item.kind === "echo") {
    await storeMessage(db, workspaceId, event.channelId, item);
  }
  await db.webhookEvent.update({ where: { id: event.id }, data: { processedAt: now(), error: null } });
  return "processed";
}
