/**
 * Журнал действий в воркспейсе: кто, что и над чем сделал.
 * Пишем сюда всё, что меняет доступ и настройки (приглашения, роли, каналы, тариф, ключи API).
 * В `meta` не кладём секреты и тексты переписки.
 */
import type { Prisma } from "@/server/db";
import { tenantDb, type TenantDb } from "@/server/db/tenant";

export type AuditEntry = {
  workspaceId: string;
  /** `null` — действие системы (воркер, вебхук). */
  actorUserId: string | null;
  /** Вид действия через точку: `invitation.created`, `member.removed`, `workspace.renamed`. */
  action: string;
  /** Над чем: `invitation:<id>`, `user:<id>`. */
  target?: string;
  meta?: Prisma.InputJsonValue;
};

export async function recordAudit(entry: AuditEntry, db: Pick<TenantDb, "auditLog"> = tenantDb(entry.workspaceId)): Promise<void> {
  await db.auditLog.create({
    data: {
      workspaceId: entry.workspaceId,
      actorUserId: entry.actorUserId,
      action: entry.action,
      target: entry.target ?? null,
      meta: entry.meta,
    },
  });
}

export async function listAudit(workspaceId: string, options: { limit?: number; action?: string } = {}) {
  return tenantDb(workspaceId).auditLog.findMany({
    where: options.action ? { action: options.action } : undefined,
    orderBy: { createdAt: "desc" },
    take: Math.min(options.limit ?? 50, 200),
  });
}
