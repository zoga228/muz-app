/**
 * Приглашения в команду.
 *
 * В базе лежит только хеш секрета из ссылки: саму ссылку можно показать один раз, сразу после
 * создания. Все функции принимают явные аргументы (воркспейс, кто действует) и работают через
 * `tenantDb` — приглашение чужого воркспейса такой клиент не видит и не меняет.
 */
import { z } from "zod";
import { env } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { recordAudit } from "@/server/audit";
import { sendInvitationEmail } from "@/server/auth/emails";
import type { Role } from "@/server/auth/permissions";
import { now } from "@/server/clock";
import { generateToken, hashToken } from "@/server/crypto/tokens";
import { prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import { WorkspaceError } from "./errors";
import { lockInTransaction } from "./lock";

/** Приглашение действует 7 дней. */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const MAX_EMAIL_LENGTH = 254;
/** Секрет из ссылки — 43 символа; всё заметно длиннее заведомо не наше. */
const MAX_TOKEN_LENGTH = 128;

export type InvitationActor = { id: string; name: string; email: string };

export type InvitationState = "active" | "expired" | "revoked" | "used";

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function invitationState(
  invitation: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
  at: Date,
): InvitationState {
  if (invitation.revokedAt) return "revoked";
  if (invitation.acceptedAt) return "used";
  if (invitation.expiresAt.getTime() <= at.getTime()) return "expired";
  return "active";
}

function inviteUrl(token: string): string {
  return new URL(ROUTES.invite(token), env().APP_PUBLIC_URL).toString();
}

/**
 * Создать приглашение и отправить письмо. Прежнее действующее приглашение на ту же почту
 * отзывается: в воркспейсе не бывает двух рабочих ссылок для одного адреса.
 *
 * Возвращает ссылку — владелец может скопировать её сразу. Позже её не восстановить.
 * `emailSent: false` — письмо не ушло (сбой почты), но приглашение создано и ссылка рабочая.
 */
export async function createInvitation(
  workspaceId: string,
  actor: InvitationActor,
  rawEmail: string,
  role: Role = "MANAGER",
) {
  const email = normalizeEmail(rawEmail);
  if (email.length > MAX_EMAIL_LENGTH || !z.email().safeParse(email).success) {
    throw new WorkspaceError("invalid_email");
  }

  const token = generateToken();
  const issuedAt = now();

  const created = await tenantDb(workspaceId).$transaction(async (tx) => {
    await lockInTransaction(tx, `invitation:${workspaceId}:${email}`);

    const member = await tx.membership.findFirst({
      where: { user: { email: { equals: email, mode: "insensitive" } } },
      select: { id: true },
    });
    if (member) throw new WorkspaceError("already_member");

    await tx.invitation.updateMany({
      where: { email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: issuedAt },
    });
    const invitation = await tx.invitation.create({
      data: {
        workspaceId,
        email,
        role,
        tokenHash: hashToken(token),
        expiresAt: new Date(issuedAt.getTime() + INVITATION_TTL_MS),
        invitedById: actor.id,
      },
      select: { id: true, email: true, role: true, expiresAt: true },
    });
    const workspace = await tx.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { name: true } });
    return { invitation, workspaceName: workspace.name };
  });

  await recordAudit({
    workspaceId,
    actorUserId: actor.id,
    action: "invitation.created",
    target: `invitation:${created.invitation.id}`,
    meta: { email, role },
  });

  const url = inviteUrl(token);
  let emailSent = true;
  try {
    await sendInvitationEmail({
      to: email,
      url,
      workspaceName: created.workspaceName,
      inviterName: actor.name.trim() || actor.email,
    });
  } catch (error) {
    // Приглашение уже создано: владелец передаст ссылку сам. Адрес и ссылку в журнал не пишем.
    emailSent = false;
    console.error("Не удалось отправить письмо с приглашением", error instanceof Error ? error.message : error);
  }

  return { invitation: created.invitation, url, emailSent };
}

/** Отозвать приглашение, которое ещё не принято. */
export async function revokeInvitation(workspaceId: string, actor: { id: string }, invitationId: string) {
  const revoked = await tenantDb(workspaceId).invitation.updateMany({
    where: { id: invitationId, acceptedAt: null, revokedAt: null },
    data: { revokedAt: now() },
  });
  if (revoked.count !== 1) throw new WorkspaceError("invitation_not_found");
  await recordAudit({
    workspaceId,
    actorUserId: actor.id,
    action: "invitation.revoked",
    target: `invitation:${invitationId}`,
  });
}

/** Приглашения, которые ещё не приняты и не отозваны (истёкшие — с отметкой). Хеш ссылки не отдаём. */
export async function listInvitations(workspaceId: string) {
  const at = now();
  const rows = await tenantDb(workspaceId).invitation.findMany({
    where: { acceptedAt: null, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      createdAt: true,
      invitedBy: { select: { name: true, email: true } },
    },
  });
  return rows.map((row) => ({ ...row, expired: row.expiresAt.getTime() <= at.getTime() }));
}

export type InvitationPreview = {
  id: string;
  email: string;
  role: Role;
  expiresAt: Date;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
};

/**
 * Приглашение по секрету из ссылки — для страницы `/invite/<секрет>`.
 * Возвращает `null` для всего, что нельзя принять (нет такого, истекло, отозвано, уже принято):
 * страница показывает одно нейтральное сообщение и не раскрывает, существовало ли приглашение.
 *
 * Поиск идёт мимо `tenantDb`: воркспейс ещё не известен, его определяет сам секрет.
 */
export async function findActiveInvitationByToken(token: string): Promise<InvitationPreview | null> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      acceptedAt: true,
      revokedAt: true,
      workspaceId: true,
      workspace: { select: { name: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
  if (!invitation || invitationState(invitation, now()) !== "active") return null;
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    workspaceId: invitation.workspaceId,
    workspaceName: invitation.workspace.name,
    inviterName: invitation.invitedBy.name.trim() || invitation.invitedBy.email,
  };
}

/**
 * Действующие приглашения на почту пользователя — для экрана «Создайте воркспейс».
 * Показываем только тому, кто подтвердил эту почту: иначе чужой адрес раскрыл бы, куда его звали.
 */
export async function listPendingInvitationsForUser(userId: string): Promise<InvitationPreview[]> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (!user?.emailVerified) return [];
  const rows = await prisma.invitation.findMany({
    where: {
      email: { equals: normalizeEmail(user.email), mode: "insensitive" },
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: now() },
      // Туда, где пользователь уже состоит, не зовём повторно.
      workspace: { memberships: { none: { userId } } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      workspaceId: true,
      workspace: { select: { name: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role,
    expiresAt: row.expiresAt,
    workspaceId: row.workspaceId,
    workspaceName: row.workspace.name,
    inviterName: row.invitedBy.name.trim() || row.invitedBy.email,
  }));
}

export type AcceptedInvitation = {
  workspaceId: string;
  role: Role;
  /** Пользователь уже состоял в воркспейсе: приглашение погашено, роль не менялась. */
  alreadyMember: boolean;
};

type InvitationRow = {
  id: string;
  workspaceId: string;
  email: string;
  role: Role;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
};

const INVITATION_ROW = {
  id: true,
  workspaceId: true,
  email: true,
  role: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
} as const;

async function acceptFound(invitation: InvitationRow | null, userId: string): Promise<AcceptedInvitation> {
  if (!invitation) throw new WorkspaceError("invalid");
  const at = now();
  const state = invitationState(invitation, at);
  if (state !== "active") throw new WorkspaceError(state);

  // Почту и её подтверждение берём из базы, а не из переданных данных сессии.
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (!user) throw new WorkspaceError("invalid");
  if (normalizeEmail(user.email) !== normalizeEmail(invitation.email)) throw new WorkspaceError("email_mismatch");
  if (!user.emailVerified) throw new WorkspaceError("email_unverified");

  const result = await tenantDb(invitation.workspaceId).$transaction(async (tx) => {
    // Условное обновление: из двух одновременных попыток строку получит только одна.
    const claimed = await tx.invitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: at } },
      data: { acceptedAt: at },
    });
    if (claimed.count !== 1) {
      const fresh = await tx.invitation.findFirst({ where: { id: invitation.id }, select: INVITATION_ROW });
      const freshState = fresh ? invitationState(fresh, at) : "used";
      throw new WorkspaceError(freshState === "active" ? "used" : freshState);
    }
    // Уже участник — запись не дублируется и роль не понижается.
    const added = await tx.membership.createMany({
      data: [{ workspaceId: invitation.workspaceId, userId, role: invitation.role }],
      skipDuplicates: true,
    });
    if (added.count === 1) return { alreadyMember: false, role: invitation.role };
    const existing = await tx.membership.findFirst({ where: { userId }, select: { role: true } });
    return { alreadyMember: true, role: existing?.role ?? invitation.role };
  });

  await recordAudit({
    workspaceId: invitation.workspaceId,
    actorUserId: userId,
    action: "invitation.accepted",
    target: `invitation:${invitation.id}`,
    meta: { role: result.role, alreadyMember: result.alreadyMember },
  });

  return { workspaceId: invitation.workspaceId, ...result };
}

/**
 * Принять приглашение по секрету из ссылки.
 * Ошибки — `WorkspaceError` с кодом: invalid, expired, revoked, used, email_mismatch, email_unverified.
 */
export async function acceptInvitation(token: string, user: { id: string }): Promise<AcceptedInvitation> {
  if (!token || token.length > MAX_TOKEN_LENGTH) throw new WorkspaceError("invalid");
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    select: INVITATION_ROW,
  });
  return acceptFound(invitation, user.id);
}

/**
 * Принять приглашение из списка на экране «Создайте воркспейс» (секрета из письма там нет).
 * Проверки те же: почта вошедшего пользователя подтверждена и совпадает с почтой приглашения —
 * то есть он доказал владение ящиком так же, как доказал бы ссылкой из письма.
 */
export async function acceptInvitationById(invitationId: string, user: { id: string }): Promise<AcceptedInvitation> {
  const invitation = await prisma.invitation.findUnique({ where: { id: invitationId }, select: INVITATION_ROW });
  return acceptFound(invitation, user.id);
}
