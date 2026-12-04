/** Помощники для интеграционных тестов: создают пользователей и воркспейсы напрямую в базе. */
import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db";
import type { Role } from "@/server/auth/permissions";

export async function createTestUser(overrides: { email?: string; name?: string } = {}) {
  const id = randomUUID();
  return prisma.user.create({
    data: {
      id,
      email: overrides.email ?? `user-${id}@example.test`,
      name: overrides.name ?? "Тестовый пользователь",
    },
  });
}

export async function createTestWorkspace(overrides: { name?: string; plan?: string } = {}) {
  return prisma.workspace.create({
    data: { name: overrides.name ?? `Тестовый воркспейс ${randomUUID().slice(0, 8)}`, plan: overrides.plan ?? "start" },
  });
}

export async function addTestMember(workspaceId: string, userId: string, role: Role = "OWNER") {
  return prisma.membership.create({ data: { workspaceId, userId, role } });
}

/** Воркспейс с владельцем — самая частая заготовка. */
export async function createWorkspaceWithOwner() {
  const [user, workspace] = await Promise.all([createTestUser(), createTestWorkspace()]);
  const membership = await addTestMember(workspace.id, user.id, "OWNER");
  return { user, workspace, membership };
}
