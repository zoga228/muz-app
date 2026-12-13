/**
 * Каналы воркспейса: список, симуляторы, сохранение настоящего подключения, отключение,
 * отправка сообщения «от клиента» в симулятор. Права проверяют серверные действия.
 */
import { recordAudit } from "@/server/audit";
import { now } from "@/server/clock";
import { encryptJson } from "@/server/crypto/secrets";
import type { Prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import { drain } from "@/server/queue";
import { handleChannelsInbound } from "@/worker/handlers/channels-inbound";
import { ChannelError } from "./errors";
import { ingestWebhook } from "./ingest";
import { signBody, simulatorSecret, SIGNATURE_HEADER } from "./signature";
import {
  buildInstagramPayload,
  buildWhatsAppPayload,
  simulatorClientId,
  simulatorExternalId,
} from "./simulator";
import type { ChannelTypeName } from "./types";

export { SIGNATURE_HEADER };

export const SIMULATED_TEXT_MAX = 1000;
export const SIMULATED_NAME_MAX = 60;

export type ChannelView = {
  id: string;
  type: ChannelTypeName;
  impl: "REAL" | "MOCK";
  status: "ACTIVE" | "ERROR" | "DISCONNECTED";
  name: string;
  lastError: string | null;
  connectedAt: Date;
};

export async function listChannels(workspaceId: string): Promise<ChannelView[]> {
  return tenantDb(workspaceId).channel.findMany({
    where: { status: { not: "DISCONNECTED" } },
    orderBy: { connectedAt: "asc" },
    select: { id: true, type: true, impl: true, status: true, name: true, lastError: true, connectedAt: true },
  });
}

export async function createSimulatorChannel(workspaceId: string, type: ChannelTypeName, actorUserId: string | null) {
  const db = tenantDb(workspaceId);
  const count = await db.channel.count({ where: { type, impl: "MOCK", status: { not: "DISCONNECTED" } } });
  const channel = await db.channel.create({
    data: {
      workspaceId,
      type,
      impl: "MOCK",
      externalId: simulatorExternalId(type),
      name: type === "WHATSAPP" ? `+7 700 000 00 0${count}` : `@simulator_${count + 1}`,
    },
  });
  await recordAudit({ workspaceId, actorUserId, action: "channel.connected", target: `channel:${channel.id}`, meta: { type, impl: "MOCK" } });
  return channel;
}

export type RealChannelInput = {
  workspaceId: string;
  actorUserId: string | null;
  type: ChannelTypeName;
  externalId: string;
  name: string;
  details: Prisma.InputJsonValue;
  secrets: Record<string, string>;
  lastError?: string | null;
};

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

/**
 * Записать настоящий канал. Тот же номер или аккаунт в этом воркспейсе — обновляется (переподключение);
 * в другом воркспейсе — `already_connected` (уникальный ключ в базе).
 */
export async function saveRealChannel(input: RealChannelInput) {
  const [channel] = await saveRealChannels(input.workspaceId, [input]);
  return channel;
}

/** Все выбранные при входе аккаунты сохраняются вместе с записями журнала. */
export async function saveRealChannels(workspaceId: string, inputs: Omit<RealChannelInput, "workspaceId">[]) {
  const db = tenantDb(workspaceId);
  const persist = () => db.$transaction(async (tx) => {
    const channels = [];
    for (const input of inputs) {
      const existing = await tx.channel.findFirst({
        where: { type: input.type, impl: "REAL", externalId: input.externalId },
        select: { id: true },
      });
      const { id: channelId } = existing ?? await tx.channel.create({
        data: {
          workspaceId,
          type: input.type,
          impl: "REAL",
          externalId: input.externalId,
          name: input.name,
        },
        select: { id: true },
      });

      // Контекст шифрования привязывает токены к этому каналу: в другую запись их не перенести.
      const channel = await tx.channel.update({
        where: { id: channelId },
        data: {
          status: "ACTIVE",
          name: input.name,
          details: input.details,
          secrets: encryptJson(input.secrets, `channel:${channelId}`),
          lastError: input.lastError ?? null,
          connectedAt: now(),
        },
      });
      await recordAudit({
        workspaceId,
        actorUserId: input.actorUserId,
        action: existing ? "channel.reconnected" : "channel.connected",
        target: `channel:${channelId}`,
        meta: { type: input.type, impl: "REAL" },
      }, tx);
      channels.push(channel);
    }
    return channels;
  });

  try {
    return await persist();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
  // Параллельное подключение своего канала могло успеть создать запись. Перечитываем в новой транзакции.
  try {
    return await persist();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ChannelError("already_connected");
    throw error;
  }
}

/**
 * Отключить канал: токены стираются, переписка остаётся. Внешний id освобождается,
 * чтобы номер или аккаунт можно было подключить заново (в том числе в другом воркспейсе).
 */
export async function disconnectChannel(workspaceId: string, channelId: string, actorUserId: string | null) {
  const db = tenantDb(workspaceId);
  const channel = await db.channel.findFirst({ where: { id: channelId, status: { not: "DISCONNECTED" } } });
  if (!channel) throw new ChannelError("not_found");
  await db.channel.update({
    where: { id: channel.id },
    data: {
      status: "DISCONNECTED",
      externalId: `${channel.externalId}~off~${channel.id}`,
      secrets: null,
      details: { ...((channel.details as Record<string, unknown> | null) ?? {}), externalId: channel.externalId },
    },
  });
  await recordAudit({ workspaceId, actorUserId, action: "channel.disconnected", target: `channel:${channel.id}`, meta: { type: channel.type, impl: channel.impl } });
}

/**
 * Сообщение «от клиента» в канал-симулятор. Пакет в формате Meta, подписанный секретом симулятора,
 * идёт через тот же приём вебхука; затем задачи сразу выполняются здесь же, чтобы сообщение
 * было видно без ожидания воркера.
 */
export async function sendSimulatedMessage(workspaceId: string, channelId: string, clientName: string, text: string) {
  const channel = await tenantDb(workspaceId).channel.findFirst({
    where: { id: channelId, impl: "MOCK", status: "ACTIVE" },
    select: { type: true, externalId: true },
  });
  if (!channel) throw new ChannelError("not_found");

  const message = {
    channelExternalId: channel.externalId,
    clientId: simulatorClientId(channel.type, clientName),
    clientName,
    text,
  };
  if (channel.type === "INSTAGRAM") await rememberSimulatedProfile(workspaceId, channelId, message.clientId, clientName);
  const body = JSON.stringify(channel.type === "WHATSAPP" ? buildWhatsAppPayload(message) : buildInstagramPayload(message));
  const result = await ingestWebhook(channel.type, body, signBody(body, simulatorSecret()));
  if (!result.ok || result.accepted === 0) throw new Error(`Симулятор: событие не принято (${result.ok ? "нет канала" : result.reason})`);
  await drainInbound();
}

/**
 * Instagram не присылает имя клиента в вебхуке: настоящий канал запросит профиль у Meta.
 * Симулятор заранее записывает «профиль» — имя, которое ввёл владелец.
 */
async function rememberSimulatedProfile(workspaceId: string, channelId: string, clientId: string, name: string) {
  const db = tenantDb(workspaceId);
  if (await db.contactIdentity.findFirst({ where: { channelId, externalUserId: clientId }, select: { id: true } })) return;
  const contact = await db.contact.create({ data: { workspaceId, name } });
  try {
    await db.contactIdentity.create({ data: { workspaceId, contactId: contact.id, channelId, externalUserId: clientId, displayName: name } });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await db.contact.delete({ where: { id: contact.id } });
  }
}

/** Сразу выполнить ждущие задачи входящих событий (там, где воркера нет или он далеко). */
export async function drainInbound(limit = 20): Promise<number> {
  return drain("channels.inbound", handleChannelsInbound, { limit });
}
