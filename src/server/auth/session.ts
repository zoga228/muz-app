/**
 * Кто вошёл и в каком воркспейсе он работает.
 *
 * Все страницы кабинета и серверные действия начинают с одной из функций:
 *   - `requireUser()`        — нужен вошедший пользователь (иначе на страницу входа);
 *   - `requireWorkspace()`   — нужен пользователь и его воркспейс (иначе вход или «Создайте воркспейс»);
 *   - `requirePermission(p)` — то же плюс право роли (иначе ForbiddenError).
 * Данные воркспейса после этого читаются через `tenantDb(ctx.workspace.id)`.
 */
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ROUTES } from "@/config/routes";
import { prisma } from "@/server/db";
import { getAuth } from "./auth";
import { assertCan, can, type Permission, type Role } from "./permissions";

/** Cookie с выбранным воркспейсом (у пользователя их может быть несколько). */
export const ACTIVE_WORKSPACE_COOKIE = "muz_ws";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
};

export type WorkspaceSummary = {
  id: string;
  name: string;
  plan: string;
  timezone: string;
  isDemo: boolean;
};

export type WorkspaceContext = {
  user: SessionUser;
  workspace: WorkspaceSummary;
  role: Role;
  /** Все воркспейсы пользователя — для переключателя. */
  memberships: Array<{ workspace: WorkspaceSummary; role: Role }>;
  can: (permission: Permission) => boolean;
};

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Заголовки читаем первыми: при сборке этот вызов помечает страницу как динамическую,
  // и до настроек окружения (которых на сборке может не быть) дело не доходит.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session?.user) return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(ROUTES.login);
  return user;
}

export const getWorkspaceContext = cache(async (): Promise<WorkspaceContext | null> => {
  const user = await getSessionUser();
  if (!user) return null;

  const rows = await prisma.membership.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      workspace: { select: { id: true, name: true, plan: true, timezone: true, isDemo: true } },
    },
  });
  if (rows.length === 0) return null;

  const memberships = rows.map((row) => ({ workspace: row.workspace, role: row.role as Role }));
  const preferred = (await cookies()).get(ACTIVE_WORKSPACE_COOKIE)?.value;
  const active = memberships.find((m) => m.workspace.id === preferred) ?? memberships[0];

  return {
    user,
    workspace: active.workspace,
    role: active.role,
    memberships,
    can: (permission) => can(active.role, permission),
  };
});

export async function requireWorkspace(): Promise<WorkspaceContext> {
  const user = await requireUser();
  const context = await getWorkspaceContext();
  if (!context) {
    // Пользователь есть, воркспейса ещё нет: первый вход после регистрации.
    void user;
    redirect(ROUTES.welcome);
  }
  return context;
}

export async function requirePermission(permission: Permission): Promise<WorkspaceContext> {
  const context = await requireWorkspace();
  assertCan(context.role, permission);
  return context;
}

/**
 * Запомнить выбранный воркспейс. Вызывается только из серверного действия или обработчика маршрута
 * (cookie нельзя менять при отрисовке страницы). Чужой воркспейс выбрать нельзя.
 */
export async function setActiveWorkspace(workspaceId: string): Promise<void> {
  const user = await requireUser();
  const membership = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: user.id } },
    select: { id: true },
  });
  if (!membership) throw new Error("Воркспейс недоступен");
  (await cookies()).set(ACTIVE_WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
