"use server";

/**
 * Серверные действия раздела «Каналы» — тонкие обёртки: право роли, проверка данных, вызов сервиса.
 */
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { ROUTES } from "@/config/routes";
import { ForbiddenError } from "@/server/auth/permissions";
import { requirePermission, type WorkspaceContext } from "@/server/auth/session";
import { isChannelError, type ChannelErrorCode } from "./errors";
import {
  createSimulatorChannel,
  disconnectChannel,
  sendSimulatedMessage,
  SIMULATED_NAME_MAX,
  SIMULATED_TEXT_MAX,
} from "./service";
import { CHANNEL_TYPES } from "./types";
import { connectWhatsApp } from "./whatsapp/connect";

export type ChannelActionError = ChannelErrorCode | "forbidden" | "validation" | "unexpected";
export type ChannelActionResult = { ok: true } | { ok: false; error: ChannelActionError };

async function permit(): Promise<WorkspaceContext | null> {
  try {
    return await requirePermission("channels.manage");
  } catch (error) {
    if (error instanceof ForbiddenError) return null;
    throw error;
  }
}

function failure(error: unknown): { ok: false; error: ChannelActionError } {
  unstable_rethrow(error);
  if (isChannelError(error)) {
    if (error.code === "meta_failed") console.error("Подключение канала: ошибка Meta:", error.message);
    return { ok: false, error: error.code };
  }
  console.error("Действие раздела «Каналы» завершилось ошибкой", error);
  return { ok: false, error: "unexpected" };
}

function refresh() {
  revalidatePath(ROUTES.channels);
  revalidatePath(ROUTES.inbox);
}

export async function connectSimulatorAction(input: { type: string }): Promise<ChannelActionResult> {
  const ctx = await permit();
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = z.object({ type: z.enum(CHANNEL_TYPES) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  try {
    await createSimulatorChannel(ctx.workspace.id, parsed.data.type, ctx.user.id);
  } catch (error) {
    return failure(error);
  }
  refresh();
  return { ok: true };
}

export async function disconnectChannelAction(input: { channelId: string }): Promise<ChannelActionResult> {
  const ctx = await permit();
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = z.object({ channelId: z.string().min(1).max(64) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  try {
    await disconnectChannel(ctx.workspace.id, parsed.data.channelId, ctx.user.id);
  } catch (error) {
    return failure(error);
  }
  refresh();
  return { ok: true };
}

const simulatedInput = z.object({
  channelId: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(SIMULATED_NAME_MAX),
  text: z.string().trim().min(1).max(SIMULATED_TEXT_MAX),
});

export async function sendSimulatedMessageAction(input: { channelId: string; name: string; text: string }): Promise<ChannelActionResult> {
  const ctx = await permit();
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = simulatedInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  try {
    await sendSimulatedMessage(ctx.workspace.id, parsed.data.channelId, parsed.data.name, parsed.data.text);
  } catch (error) {
    return failure(error);
  }
  refresh();
  return { ok: true };
}

const whatsAppSignupInput = z.object({
  code: z.string().min(10).max(2048),
  phoneNumberId: z.string().regex(/^\d{5,25}$/),
  wabaId: z.string().regex(/^\d{5,25}$/),
});

export async function connectWhatsAppAction(input: { code: string; phoneNumberId: string; wabaId: string }): Promise<ChannelActionResult> {
  const ctx = await permit();
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = whatsAppSignupInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };
  try {
    await connectWhatsApp({ workspaceId: ctx.workspace.id, actorUserId: ctx.user.id, ...parsed.data });
  } catch (error) {
    return failure(error);
  }
  refresh();
  return { ok: true };
}
