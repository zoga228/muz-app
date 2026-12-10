/**
 * Приём вебхука канала. Только проверка подписи, разбор, запись событий и постановка задач:
 * сама обработка (клиент, диалог, сообщение) — в очереди `channels.inbound`.
 *
 * Канал ищется по внешнему id глобальным клиентом — единственное разрешённое место (AGENTS.md);
 * дальше всё идёт через `tenantDb` найденного воркспейса.
 */
import { prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import { enqueue } from "@/server/queue";
import { parseInstagramWebhook } from "./instagram/parse";
import { signatureOrigin } from "./signature";
import { eventKey, type ChannelTypeName, type InboundItem } from "./types";
import { parseWhatsAppWebhook } from "./whatsapp/parse";

/** Больше Meta не присылает; всё крупнее — не вебхук. */
export const MAX_WEBHOOK_BYTES = 1024 * 1024;

export type IngestResult =
  | { ok: true; accepted: number; duplicates: number; unknownChannel: number; eventIds: string[] }
  | { ok: false; reason: "signature" | "too_large" | "invalid_json" };

export function parseWebhook(type: ChannelTypeName, body: unknown): InboundItem[] {
  return type === "WHATSAPP" ? parseWhatsAppWebhook(body) : parseInstagramWebhook(body);
}

export type EnqueueInbound = (workspaceId: string, eventId: string) => Promise<unknown>;

const defaultEnqueue: EnqueueInbound = (workspaceId, eventId) =>
  enqueue("channels.inbound", { workspaceId, eventId }, { uniqueKey: eventId });

export async function ingestWebhook(
  type: ChannelTypeName,
  rawBody: string,
  signature: string | null,
  options: { enqueue?: EnqueueInbound } = {},
): Promise<IngestResult> {
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) return { ok: false, reason: "too_large" };

  const origin = signatureOrigin(type, rawBody, signature);
  if (!origin) return { ok: false, reason: "signature" };

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { ok: false, reason: "invalid_json" };
  }

  const items = parseWebhook(type, body);
  const externalIds = [...new Set(items.map((item) => item.channelExternalId))];
  const channels =
    externalIds.length === 0
      ? []
      : await prisma.channel.findMany({
          where: { type, impl: origin, externalId: { in: externalIds }, status: { not: "DISCONNECTED" } },
          select: { id: true, workspaceId: true, externalId: true },
        });
  const byExternalId = new Map(channels.map((channel) => [channel.externalId, channel]));

  let accepted = 0;
  let duplicates = 0;
  let unknownChannel = 0;
  const eventIds: string[] = [];
  const push = options.enqueue ?? defaultEnqueue;

  for (const item of items) {
    const channel = byExternalId.get(item.channelExternalId);
    if (!channel) {
      unknownChannel += 1;
      continue;
    }
    const created = await tenantDb(channel.workspaceId).webhookEvent.createManyAndReturn({
      data: [{ workspaceId: channel.workspaceId, channelId: channel.id, kind: item.kind, externalId: eventKey(item), payload: item }],
      skipDuplicates: true,
      select: { id: true },
    });
    if (created.length === 0) {
      duplicates += 1;
      continue;
    }
    accepted += 1;
    eventIds.push(created[0].id);
    await push(channel.workspaceId, created[0].id);
  }

  return { ok: true, accepted, duplicates, unknownChannel, eventIds };
}
