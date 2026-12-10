"use server";

/**
 * Серверные действия воркспейса — тонкие обёртки: проверка прав, проверка входных данных,
 * вызов сервиса, обновление страниц. Вся логика и её тесты — в соседних файлах сервисов.
 */
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { ROUTES } from "@/config/routes";
import { ForbiddenError, type Permission } from "@/server/auth/permissions";
import {
  getWorkspaceContext,
  requirePermission,
  requireUser,
  setActiveWorkspace,
  type WorkspaceContext,
} from "@/server/auth/session";
import { prisma } from "@/server/db";
import type { ActionErrorCode, ActionResult, CreatedInvitation, FormState } from "./action-types";
import { isWorkspaceError } from "./errors";
import { acceptInvitation, acceptInvitationById, createInvitation, revokeInvitation } from "./invitations";
import { removeMember } from "./members";
import { createWorkspace, updateWorkspace, WORKSPACE_NAME_MAX, WORKSPACE_NAME_MIN } from "./service";

const USER_NAME_MAX = 80;

function failure(error: unknown): { ok: false; error: ActionErrorCode } {
  // Переходы (redirect, notFound) устроены как исключения — их нельзя глотать.
  unstable_rethrow(error);
  if (isWorkspaceError(error)) return { ok: false, error: error.code };
  // Подробности остаются в журнале сервера, пользователю — общий текст.
  console.error("Серверное действие воркспейса завершилось ошибкой", error);
  return { ok: false, error: "unexpected" };
}

/** Право роли; «нет прав» превращается в понятный ответ, а переход на вход — пробрасывается дальше. */
async function permit(permission: Permission): Promise<WorkspaceContext | null> {
  try {
    return await requirePermission(permission);
  } catch (error) {
    if (error instanceof ForbiddenError) return null;
    throw error;
  }
}

// ───────────────────────── Первый воркспейс ─────────────────────────

const createWorkspaceInput = z.object({
  name: z.string().trim().min(WORKSPACE_NAME_MIN).max(WORKSPACE_NAME_MAX),
  userName: z.string().trim().min(1).max(USER_NAME_MAX).optional(),
});

export async function createWorkspaceAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  // Повторная отправка формы не должна плодить воркспейсы.
  if (await getWorkspaceContext()) redirect(ROUTES.home);

  const rawUserName = formData.get("userName");
  const parsed = createWorkspaceInput.safeParse({
    name: formData.get("name"),
    userName: typeof rawUserName === "string" ? rawUserName : undefined,
  });
  if (!parsed.success) return { error: "validation" };

  let workspaceId: string;
  try {
    // Имя спрашиваем только у тех, кто вошёл по ссылке и ещё не представился.
    if (parsed.data.userName && !user.name.trim()) {
      await prisma.user.update({ where: { id: user.id }, data: { name: parsed.data.userName } });
    }
    workspaceId = (await createWorkspace(user, parsed.data.name)).id;
    await setActiveWorkspace(workspaceId);
  } catch (error) {
    return { error: failure(error).error };
  }
  redirect(ROUTES.home);
}

// ───────────────────────── Принятие приглашения ─────────────────────────

const acceptByTokenInput = z.object({ token: z.string().min(1).max(128) });
const acceptByIdInput = z.object({ invitationId: z.string().min(1).max(64) });

/** Принятие — только отправкой формы (POST): открытие ссылки само ничего не меняет. */
export async function acceptInvitationAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = acceptByTokenInput.safeParse({ token: formData.get("token") });
  if (!parsed.success) return { error: "invalid" };
  try {
    const accepted = await acceptInvitation(parsed.data.token, user);
    await setActiveWorkspace(accepted.workspaceId);
  } catch (error) {
    return { error: failure(error).error };
  }
  redirect(ROUTES.home);
}

export async function acceptPendingInvitationAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = acceptByIdInput.safeParse({ invitationId: formData.get("invitationId") });
  if (!parsed.success) return { error: "invalid" };
  try {
    const accepted = await acceptInvitationById(parsed.data.invitationId, user);
    await setActiveWorkspace(accepted.workspaceId);
  } catch (error) {
    return { error: failure(error).error };
  }
  redirect(ROUTES.home);
}

// ───────────────────────── Команда ─────────────────────────

const inviteInput = z.object({ email: z.string().trim().min(3).max(254) });

export async function inviteMemberAction(input: { email: string }): Promise<ActionResult<CreatedInvitation>> {
  const ctx = await permit("team.manage");
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = inviteInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_email" };
  try {
    // Из интерфейса приглашаем только менеджеров: второго владельца этим путём не создать.
    const created = await createInvitation(ctx.workspace.id, ctx.user, parsed.data.email, "MANAGER");
    revalidatePath(ROUTES.settingsTeam);
    return { ok: true, data: { email: created.invitation.email, url: created.url, emailSent: created.emailSent } };
  } catch (error) {
    return failure(error);
  }
}

const idInput = z.object({ id: z.string().min(1).max(64) });

export async function revokeInvitationAction(input: { id: string }): Promise<ActionResult> {
  const ctx = await permit("team.manage");
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = idInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invitation_not_found" };
  try {
    await revokeInvitation(ctx.workspace.id, ctx.user, parsed.data.id);
    revalidatePath(ROUTES.settingsTeam);
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

export async function removeMemberAction(input: { id: string }): Promise<ActionResult> {
  const ctx = await permit("team.manage");
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = idInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "member_not_found" };
  try {
    await removeMember(ctx.workspace.id, ctx.user, parsed.data.id);
    revalidatePath(ROUTES.settingsTeam);
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}

// ───────────────────────── Настройки воркспейса ─────────────────────────

const updateWorkspaceInput = z.object({
  name: z.string().trim().min(WORKSPACE_NAME_MIN).max(WORKSPACE_NAME_MAX),
  timezone: z.string().min(1).max(64),
});

export async function updateWorkspaceAction(input: { name: string; timezone: string }): Promise<ActionResult> {
  const ctx = await permit("workspace.manage");
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = updateWorkspaceInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_name" };
  try {
    await updateWorkspace(ctx.workspace.id, ctx.user, parsed.data);
    // Название видно в оболочке кабинета на всех страницах.
    revalidatePath("/", "layout");
    return { ok: true, data: undefined };
  } catch (error) {
    return failure(error);
  }
}
