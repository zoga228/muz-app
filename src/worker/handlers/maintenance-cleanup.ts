/**
 * `maintenance.cleanup` — ночная очистка:
 *  - коды подтверждения и ссылки входа (таблица Verification), срок которых истёк;
 *  - приглашения, которые истекли без принятия или были отозваны больше 30 дней назад.
 * Принятые приглашения остаются: по ним видно, кто кого пригласил.
 * Повторный запуск ничего лишнего не удаляет.
 */
import { now } from "@/server/clock";
import { prisma, type Prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import type { QueueHandler } from "@/server/queue";

/** Сколько дней храним истёкшие и отозванные приглашения. */
export const INVITATION_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const WORKSPACE_BATCH = 200;

export type CleanupResult = { verifications: number; invitations: number };

export async function runCleanup(at: Date = now()): Promise<CleanupResult> {
  // Verification — глобальная таблица входа, к воркспейсу не привязана.
  const verifications = await prisma.verification.deleteMany({ where: { expiresAt: { lt: at } } });

  const cutoff = new Date(at.getTime() - INVITATION_RETENTION_DAYS * DAY_MS);
  const stale: Prisma.InvitationWhereInput = {
    OR: [{ acceptedAt: null, revokedAt: null, expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }],
  };

  let invitations = 0;
  for (;;) {
    // Через глобальный клиент узнаём только id воркспейсов; сами приглашения удаляет слой воркспейса.
    const workspaces = await prisma.workspace.findMany({
      where: { invitations: { some: stale } },
      select: { id: true },
      take: WORKSPACE_BATCH,
    });
    if (workspaces.length === 0) break;

    let deleted = 0;
    for (const workspace of workspaces) {
      const result = await tenantDb(workspace.id).invitation.deleteMany({ where: stale });
      deleted += result.count;
    }
    invitations += deleted;
    // Защита от бесконечного цикла, если удалить по какой-то причине не удалось.
    if (deleted === 0 || workspaces.length < WORKSPACE_BATCH) break;
  }

  return { verifications: verifications.count, invitations };
}

export const handleMaintenanceCleanup: QueueHandler<Record<string, never>> = async (jobs) => {
  // Очистка одна на всю пачку: сколько бы задач ни пришло, результат тот же.
  if (jobs.length === 0) return;
  const result = await runCleanup();
  console.log(`[worker] maintenance.cleanup: удалено кодов подтверждения — ${result.verifications}, приглашений — ${result.invitations}`);
};
