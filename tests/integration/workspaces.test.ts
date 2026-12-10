import { afterAll, describe, expect, it } from "vitest";
import { DEFAULT_PLAN_ID } from "@/config/plans";
import { listAudit } from "@/server/audit";
import { disconnectDb, prisma } from "@/server/db";
import { WorkspaceError, type WorkspaceErrorCode } from "@/server/workspaces/errors";
import { listMembers, removeMember } from "@/server/workspaces/members";
import { createWorkspace, getWorkspaceSettings, updateWorkspace } from "@/server/workspaces/service";
import { addTestMember, createTestUser, createWorkspaceWithOwner } from "../setup/factories";

async function expectCode(promise: Promise<unknown>, code: WorkspaceErrorCode) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(WorkspaceError);
  expect((error as WorkspaceError).code).toBe(code);
}

describe("воркспейс: создание, настройки, участники", () => {
  afterAll(async () => {
    await disconnectDb();
  });

  it("создание: тариф по умолчанию, создатель — владелец, запись в журнале", async () => {
    const user = await createTestUser();
    const workspace = await createWorkspace(user, "  Салон   «Айя»  ");

    expect(workspace.name).toBe("Салон «Айя»");
    expect(workspace.plan).toBe(DEFAULT_PLAN_ID);
    expect(workspace.timezone).toBe("Asia/Almaty");

    const members = await listMembers(workspace.id);
    expect(members).toHaveLength(1);
    expect(members[0].user.id).toBe(user.id);
    expect(members[0].role).toBe("OWNER");

    const audit = await listAudit(workspace.id, { action: "workspace.created" });
    expect(audit).toHaveLength(1);
    expect(audit[0].actorUserId).toBe(user.id);
  });

  it("слишком короткое и слишком длинное название отклоняются, воркспейс не создаётся", async () => {
    const user = await createTestUser();
    await expectCode(createWorkspace(user, " я "), "invalid_name");
    await expectCode(createWorkspace(user, "х".repeat(81)), "invalid_name");
    expect(await prisma.membership.count({ where: { userId: user.id } })).toBe(0);
  });

  it("переименование и часовой пояс: меняется только свой воркспейс, изменения попадают в журнал", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();

    const result = await updateWorkspace(a.workspace.id, a.user, { name: "Новое имя", timezone: "Asia/Aqtau" });
    expect(result.changed).toBe(true);
    expect(await getWorkspaceSettings(a.workspace.id)).toMatchObject({ name: "Новое имя", timezone: "Asia/Aqtau" });
    expect((await getWorkspaceSettings(b.workspace.id)).name).toBe(b.workspace.name);

    const audit = await listAudit(a.workspace.id, { action: "workspace.updated" });
    expect(audit).toHaveLength(1);
    expect(audit[0].meta).toMatchObject({ name: { from: a.workspace.name, to: "Новое имя" } });

    // Сохранение без изменений в журнал не пишется.
    const same = await updateWorkspace(a.workspace.id, a.user, { name: "Новое имя", timezone: "Asia/Aqtau" });
    expect(same.changed).toBe(false);
    expect(await listAudit(a.workspace.id, { action: "workspace.updated" })).toHaveLength(1);
  });

  it("несуществующий часовой пояс отклоняется", async () => {
    const a = await createWorkspaceWithOwner();
    await expectCode(updateWorkspace(a.workspace.id, a.user, { name: "Имя", timezone: "Mars/Olympus" }), "invalid_timezone");
    expect((await getWorkspaceSettings(a.workspace.id)).timezone).toBe("Asia/Almaty");
  });

  it("последнего владельца удалить нельзя", async () => {
    const ws = await createWorkspaceWithOwner();
    const manager = await createTestUser();
    await addTestMember(ws.workspace.id, manager.id, "MANAGER");

    await expectCode(removeMember(ws.workspace.id, manager, ws.membership.id), "last_owner");
    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id, role: "OWNER" } })).toBe(1);
  });

  it("себя удалить нельзя, даже если владельцев двое", async () => {
    const ws = await createWorkspaceWithOwner();
    const second = await createTestUser();
    await addTestMember(ws.workspace.id, second.id, "OWNER");

    await expectCode(removeMember(ws.workspace.id, ws.user, ws.membership.id), "cannot_remove_self");
    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id } })).toBe(2);
  });

  it("менеджера удалить можно; второго владельца — тоже, пока остаётся хотя бы один", async () => {
    const ws = await createWorkspaceWithOwner();
    const manager = await createTestUser();
    const managerMembership = await addTestMember(ws.workspace.id, manager.id, "MANAGER");
    const second = await createTestUser();
    const secondMembership = await addTestMember(ws.workspace.id, second.id, "OWNER");

    await removeMember(ws.workspace.id, ws.user, managerMembership.id);
    await removeMember(ws.workspace.id, ws.user, secondMembership.id);

    const members = await listMembers(ws.workspace.id);
    expect(members.map((m) => m.user.id)).toEqual([ws.user.id]);
    // Аккаунты пользователей остаются.
    expect(await prisma.user.count({ where: { id: { in: [manager.id, second.id] } } })).toBe(2);
    expect(await listAudit(ws.workspace.id, { action: "member.removed" })).toHaveLength(2);
  });

  it("два владельца, удаляющие друг друга одновременно, не оставляют воркспейс без владельца", async () => {
    const ws = await createWorkspaceWithOwner();
    const second = await createTestUser();
    const secondMembership = await addTestMember(ws.workspace.id, second.id, "OWNER");

    const results = await Promise.allSettled([
      removeMember(ws.workspace.id, ws.user, secondMembership.id),
      removeMember(ws.workspace.id, second, ws.membership.id),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id, role: "OWNER" } })).toBe(1);
  });

  it("участника чужого воркспейса нельзя ни увидеть, ни удалить", async () => {
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();
    const manager = await createTestUser();
    const foreign = await addTestMember(b.workspace.id, manager.id, "MANAGER");

    expect((await listMembers(a.workspace.id)).map((m) => m.user.id)).toEqual([a.user.id]);
    await expectCode(removeMember(a.workspace.id, a.user, foreign.id), "member_not_found");
    expect(await prisma.membership.count({ where: { workspaceId: b.workspace.id } })).toBe(2);
  });
});
