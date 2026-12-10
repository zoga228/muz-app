/**
 * Воркспейс: создание и общие настройки.
 * Функции принимают явные аргументы и не знают о сессии — права проверяют серверные действия.
 */
import { DEFAULT_PLAN_ID } from "@/config/plans";
import { recordAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import { WorkspaceError } from "./errors";
import { isValidTimeZone } from "./timezones";

export const WORKSPACE_NAME_MIN = 2;
export const WORKSPACE_NAME_MAX = 80;

export function normalizeWorkspaceName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < WORKSPACE_NAME_MIN || name.length > WORKSPACE_NAME_MAX) {
    throw new WorkspaceError("invalid_name");
  }
  return name;
}

/**
 * Новый воркспейс и его владелец — одной записью: воркспейса без владельца не бывает.
 * Создание — единственное место, где воркспейс пишется мимо `tenantDb`: его id ещё не существует.
 */
export async function createWorkspace(owner: { id: string }, rawName: string) {
  const name = normalizeWorkspaceName(rawName);
  const workspace = await prisma.workspace.create({
    data: {
      name,
      plan: DEFAULT_PLAN_ID,
      memberships: { create: { userId: owner.id, role: "OWNER" } },
    },
    select: { id: true, name: true, plan: true, timezone: true },
  });
  await recordAudit({
    workspaceId: workspace.id,
    actorUserId: owner.id,
    action: "workspace.created",
    target: `workspace:${workspace.id}`,
  });
  return workspace;
}

export async function getWorkspaceSettings(workspaceId: string) {
  return tenantDb(workspaceId).workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { id: true, name: true, timezone: true, plan: true },
  });
}

export async function updateWorkspace(
  workspaceId: string,
  actor: { id: string },
  input: { name: string; timezone: string },
) {
  const name = normalizeWorkspaceName(input.name);
  if (!isValidTimeZone(input.timezone)) throw new WorkspaceError("invalid_timezone");

  const db = tenantDb(workspaceId);
  const before = await db.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { name: true, timezone: true },
  });
  const changed: Record<string, { from: string; to: string }> = {};
  if (before.name !== name) changed.name = { from: before.name, to: name };
  if (before.timezone !== input.timezone) changed.timezone = { from: before.timezone, to: input.timezone };
  if (Object.keys(changed).length === 0) return { name, timezone: input.timezone, changed: false };

  await db.workspace.update({ where: { id: workspaceId }, data: { name, timezone: input.timezone } });
  await recordAudit({
    workspaceId,
    actorUserId: actor.id,
    action: "workspace.updated",
    target: `workspace:${workspaceId}`,
    meta: changed,
  });
  return { name, timezone: input.timezone, changed: true };
}
