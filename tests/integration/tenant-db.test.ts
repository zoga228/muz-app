import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disconnectDb, prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";
import { createWorkspaceWithOwner } from "../setup/factories";

type Fixture = Awaited<ReturnType<typeof createWorkspaceWithOwner>>;

describe("изоляция воркспейсов в слое доступа", () => {
  let a: Fixture;
  let b: Fixture;

  beforeAll(async () => {
    a = await createWorkspaceWithOwner();
    b = await createWorkspaceWithOwner();
    await prisma.auditLog.create({ data: { workspaceId: a.workspace.id, action: "a.secret" } });
    await prisma.auditLog.create({ data: { workspaceId: b.workspace.id, action: "b.secret" } });
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it("требует workspaceId", () => {
    expect(() => tenantDb("")).toThrow();
    expect(() => tenantDb(undefined as unknown as string)).toThrow();
  });

  it("findMany и count видят только свой воркспейс", async () => {
    const db = tenantDb(a.workspace.id);
    const logs = await db.auditLog.findMany();
    expect(logs.map((log) => log.action)).toEqual(["a.secret"]);
    expect(await db.auditLog.count()).toBe(1);
    expect(await db.membership.count()).toBe(1);
  });

  it("условие по чужому workspaceId не расширяет выборку", async () => {
    const db = tenantDb(a.workspace.id);
    const logs = await db.auditLog.findMany({ where: { workspaceId: b.workspace.id } });
    expect(logs).toEqual([]);
    const viaOr = await db.auditLog.findMany({ where: { OR: [{ workspaceId: b.workspace.id }, { action: "b.secret" }] } });
    expect(viaOr).toEqual([]);
  });

  it("findUnique по id чужой записи возвращает null", async () => {
    const foreign = await prisma.auditLog.findFirstOrThrow({ where: { workspaceId: b.workspace.id } });
    const db = tenantDb(a.workspace.id);
    expect(await db.auditLog.findUnique({ where: { id: foreign.id } })).toBeNull();
    await expect(db.auditLog.findUniqueOrThrow({ where: { id: foreign.id } })).rejects.toThrow();
    expect(await db.membership.findUnique({ where: { id: b.membership.id } })).toBeNull();
  });

  it("чужую запись нельзя изменить или удалить", async () => {
    const foreign = await prisma.auditLog.findFirstOrThrow({ where: { workspaceId: b.workspace.id } });
    const db = tenantDb(a.workspace.id);
    await expect(db.auditLog.update({ where: { id: foreign.id }, data: { action: "hacked" } })).rejects.toThrow();
    await expect(db.auditLog.delete({ where: { id: foreign.id } })).rejects.toThrow();
    expect((await db.auditLog.updateMany({ where: { id: foreign.id }, data: { action: "hacked" } })).count).toBe(0);
    expect((await db.auditLog.deleteMany({ where: { id: foreign.id } })).count).toBe(0);
    const still = await prisma.auditLog.findUniqueOrThrow({ where: { id: foreign.id } });
    expect(still.action).toBe("b.secret");
  });

  it("create подставляет свой воркспейс и не даёт записать в чужой", async () => {
    const db = tenantDb(a.workspace.id);
    const created = await db.auditLog.create({ data: { action: "a.created" } as never });
    expect(created.workspaceId).toBe(a.workspace.id);
    await expect(
      db.auditLog.create({ data: { action: "x", workspaceId: b.workspace.id } }),
    ).rejects.toThrow(/другой воркспейс/);
    await expect(
      db.auditLog.create({ data: { action: "x", workspace: { connect: { id: b.workspace.id } } } }),
    ).rejects.toThrow();
    await expect(
      db.auditLog.createMany({ data: [{ action: "x", workspaceId: b.workspace.id }] }),
    ).rejects.toThrow(/другой воркспейс/);
  });

  it("запись нельзя перенести в другой воркспейс через update", async () => {
    const db = tenantDb(a.workspace.id);
    const own = await db.auditLog.findFirstOrThrow();
    await expect(
      db.auditLog.update({ where: { id: own.id }, data: { workspaceId: b.workspace.id } }),
    ).rejects.toThrow(/другой воркспейс/);
    await expect(
      db.auditLog.updateMany({ data: { workspaceId: b.workspace.id } }),
    ).rejects.toThrow(/другой воркспейс/);
  });

  it("upsert не трогает чужую запись", async () => {
    const period = new Date("2026-01-01T00:00:00Z");
    await prisma.usageCounter.create({
      data: { workspaceId: b.workspace.id, metric: "agent_messages", periodStart: period, value: 7 },
    });
    const db = tenantDb(a.workspace.id);
    const mine = await db.usageCounter.upsert({
      where: {
        workspaceId_metric_periodStart: { workspaceId: a.workspace.id, metric: "agent_messages", periodStart: period },
      },
      create: { metric: "agent_messages", periodStart: period, value: 1 } as never,
      update: { value: { increment: 1 } },
    });
    expect(mine.workspaceId).toBe(a.workspace.id);
    expect(mine.value).toBe(1);
    const foreign = await prisma.usageCounter.findFirstOrThrow({ where: { workspaceId: b.workspace.id } });
    expect(foreign.value).toBe(7);
  });

  it("Workspace: виден и меняется только свой, удалить нельзя", async () => {
    const db = tenantDb(a.workspace.id);
    expect((await db.workspace.findMany()).map((w) => w.id)).toEqual([a.workspace.id]);
    expect(await db.workspace.findUnique({ where: { id: b.workspace.id } })).toBeNull();
    await expect(db.workspace.update({ where: { id: b.workspace.id }, data: { name: "x" } })).rejects.toThrow();
    await expect(db.workspace.delete({ where: { id: a.workspace.id } })).rejects.toThrow(/запрещена/);
    await expect(db.workspace.create({ data: { name: "x" } })).rejects.toThrow(/запрещена/);
  });

  it("глобальные таблицы через слой доступа недоступны", async () => {
    const db = tenantDb(a.workspace.id);
    await expect(db.user.findMany()).rejects.toThrow(/не привязана к воркспейсу/);
    await expect(db.session.findMany()).rejects.toThrow(/не привязана к воркспейсу/);
  });
});
