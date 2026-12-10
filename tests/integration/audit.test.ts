import { afterAll, describe, expect, it } from "vitest";
import { listAudit, recordAudit } from "@/server/audit";
import { disconnectDb, prisma } from "@/server/db";
import { createWorkspaceWithOwner } from "../setup/factories";

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

afterAll(async () => {
  await disconnectDb();
});

describe("журнал действий: запись и чтение", () => {
  it("записывает действие со всеми полями", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    const before = Date.now();
    await recordAudit({
      workspaceId: workspace.id,
      actorUserId: user.id,
      action: "invitation.created",
      target: "invitation:123",
      meta: { email: "manager@example.test", role: "MANAGER", nested: { list: [1, 2, 3], flag: true }, text: "Қазақша мәтін" },
    });

    const entries = await listAudit(workspace.id);
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry).toMatchObject({
      workspaceId: workspace.id,
      actorUserId: user.id,
      action: "invitation.created",
      target: "invitation:123",
      meta: { email: "manager@example.test", role: "MANAGER", nested: { list: [1, 2, 3], flag: true }, text: "Қазақша мәтін" },
    });
    expect(entry.id).toEqual(expect.any(String));
    expect(entry.createdAt).toBeInstanceOf(Date);
    expect(Math.abs(entry.createdAt.getTime() - before)).toBeLessThan(60_000);
  });

  it("действие системы: без пользователя, цели и подробностей", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    await recordAudit({ workspaceId: workspace.id, actorUserId: null, action: "maintenance.cleanup" });

    const [entry] = await listAudit(workspace.id);
    expect(entry.actorUserId).toBeNull();
    expect(entry.target).toBeNull();
    expect(entry.meta).toBeNull();
  });

  it("возвращает записи от новых к старым", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    for (const action of ["first", "second", "third"]) {
      await recordAudit({ workspaceId: workspace.id, actorUserId: user.id, action });
      // Время записи хранится с точностью до миллисекунды — разводим записи во времени.
      await delay(5);
    }
    const entries = await listAudit(workspace.id);
    expect(entries.map((entry) => entry.action)).toEqual(["third", "second", "first"]);
  });

  it("фильтр по виду действия", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    for (const action of ["member.removed", "invitation.created", "member.removed", "workspace.renamed"]) {
      await recordAudit({ workspaceId: workspace.id, actorUserId: user.id, action });
    }
    const removed = await listAudit(workspace.id, { action: "member.removed" });
    expect(removed).toHaveLength(2);
    expect(removed.every((entry) => entry.action === "member.removed")).toBe(true);
    expect(await listAudit(workspace.id, { action: "нет такого" })).toEqual([]);
    // Фильтр точный, а не «начинается с».
    expect(await listAudit(workspace.id, { action: "member" })).toEqual([]);
  });

  it("ограничение количества: по умолчанию 50, не больше 200", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    await prisma.auditLog.createMany({
      data: Array.from({ length: 230 }, (_unused, index) => ({ workspaceId: workspace.id, action: `bulk.${index}` })),
    });

    expect(await listAudit(workspace.id)).toHaveLength(50);
    expect(await listAudit(workspace.id, { limit: 10 })).toHaveLength(10);
    expect(await listAudit(workspace.id, { limit: 200 })).toHaveLength(200);
    expect(await listAudit(workspace.id, { limit: 5000 })).toHaveLength(200);
  });

  it("пустой журнал — пустой список", async () => {
    const { workspace } = await createWorkspaceWithOwner();
    expect(await listAudit(workspace.id)).toEqual([]);
  });

  it("запись в несуществующий воркспейс отклоняется", async () => {
    await expect(recordAudit({ workspaceId: "нет-такого-воркспейса", actorUserId: null, action: "x" })).rejects.toThrow();
    await expect(recordAudit({ workspaceId: "", actorUserId: null, action: "x" })).rejects.toThrow();
  });
});

describe("журнал действий: изоляция воркспейсов", () => {
  it("чужой воркспейс не виден ни в списке, ни через фильтр", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();
    await recordAudit({ workspaceId: a.workspace.id, actorUserId: a.user.id, action: "channel.connected", target: "channel:a" });
    await recordAudit({ workspaceId: a.workspace.id, actorUserId: a.user.id, action: "plan.changed" });
    await recordAudit({ workspaceId: b.workspace.id, actorUserId: b.user.id, action: "channel.connected", target: "channel:b" });

    const logA = await listAudit(a.workspace.id);
    const logB = await listAudit(b.workspace.id);
    expect(logA.map((entry) => entry.action).sort()).toEqual(["channel.connected", "plan.changed"]);
    expect(logB.map((entry) => entry.target)).toEqual(["channel:b"]);
    expect(logA.every((entry) => entry.workspaceId === a.workspace.id)).toBe(true);
    expect(logB.every((entry) => entry.workspaceId === b.workspace.id)).toBe(true);

    const filteredB = await listAudit(b.workspace.id, { action: "plan.changed" });
    expect(filteredB).toEqual([]);
    const connectedA = await listAudit(a.workspace.id, { action: "channel.connected" });
    expect(connectedA.map((entry) => entry.target)).toEqual(["channel:a"]);
  });

  it("запись одного воркспейса не меняет журнал другого", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();
    await recordAudit({ workspaceId: a.workspace.id, actorUserId: a.user.id, action: "only.a" });
    expect(await listAudit(b.workspace.id)).toEqual([]);
    expect(await prisma.auditLog.count({ where: { workspaceId: b.workspace.id } })).toBe(0);
  });

  it("удаление воркспейса удаляет его журнал и не трогает чужой", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();
    await recordAudit({ workspaceId: a.workspace.id, actorUserId: a.user.id, action: "a.entry" });
    await recordAudit({ workspaceId: b.workspace.id, actorUserId: b.user.id, action: "b.entry" });

    await prisma.workspace.delete({ where: { id: a.workspace.id } });
    expect(await prisma.auditLog.count({ where: { workspaceId: a.workspace.id } })).toBe(0);
    expect((await listAudit(b.workspace.id)).map((entry) => entry.action)).toEqual(["b.entry"]);
  });
});
