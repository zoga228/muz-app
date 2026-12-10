/**
 * Участники воркспейса. Только через `tenantDb`: участника чужого воркспейса не видно и не удалить.
 */
import { recordAudit } from "@/server/audit";
import { tenantDb } from "@/server/db/tenant";
import { WorkspaceError } from "./errors";
import { lockInTransaction } from "./lock";

export async function listMembers(workspaceId: string) {
  return tenantDb(workspaceId).membership.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      role: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

/**
 * Удалить участника из воркспейса (аккаунт пользователя остаётся).
 * Нельзя удалить себя и нельзя оставить воркспейс без владельца.
 */
export async function removeMember(workspaceId: string, actor: { id: string }, membershipId: string) {
  const removed = await tenantDb(workspaceId).$transaction(async (tx) => {
    // Иначе два владельца, удаляющие друг друга одновременно, оставили бы воркспейс без владельца.
    await lockInTransaction(tx, `members:${workspaceId}`);

    const target = await tx.membership.findFirst({
      where: { id: membershipId },
      select: { id: true, userId: true, role: true },
    });
    if (!target) throw new WorkspaceError("member_not_found");
    if (target.userId === actor.id) throw new WorkspaceError("cannot_remove_self");
    if (target.role === "OWNER") {
      const owners = await tx.membership.count({ where: { role: "OWNER" } });
      if (owners <= 1) throw new WorkspaceError("last_owner");
    }
    await tx.membership.delete({ where: { id: target.id } });
    return target;
  });

  await recordAudit({
    workspaceId,
    actorUserId: actor.id,
    action: "member.removed",
    target: `user:${removed.userId}`,
    meta: { role: removed.role },
  });
}
