import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listAudit } from "@/server/audit";
import { setClockForTests } from "@/server/clock";
import { hashToken } from "@/server/crypto/tokens";
import { disconnectDb, prisma } from "@/server/db";
import { setEmailSenderForTests, type EmailMessage } from "@/server/providers/email";
import { WorkspaceError, type WorkspaceErrorCode } from "@/server/workspaces/errors";
import {
  acceptInvitation,
  acceptInvitationById,
  createInvitation,
  findActiveInvitationByToken,
  INVITATION_TTL_MS,
  listInvitations,
  listPendingInvitationsForUser,
  revokeInvitation,
} from "@/server/workspaces/invitations";
import { listMembers } from "@/server/workspaces/members";
import { addTestMember, createTestUser, createWorkspaceWithOwner } from "../setup/factories";

type Fixture = Awaited<ReturnType<typeof createWorkspaceWithOwner>>;

const sent: EmailMessage[] = [];

function tokenFromUrl(url: string): string {
  const token = new URL(url).pathname.split("/").pop();
  if (!token) throw new Error("В ссылке нет секрета");
  return token;
}

/** Пользователь с подтверждённой почтой — как после входа по ссылке или подтверждения регистрации. */
async function verifiedUser(email?: string) {
  const user = await createTestUser(email ? { email } : {});
  return prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
}

async function expectCode(promise: Promise<unknown>, code: WorkspaceErrorCode) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(WorkspaceError);
  expect((error as WorkspaceError).code).toBe(code);
}

describe("приглашения в команду", () => {
  let ws: Fixture;
  let actor: { id: string; name: string; email: string };

  beforeAll(() => {
    setEmailSenderForTests({
      kind: "console",
      send: async (message) => {
        sent.push(message);
      },
    });
  });

  beforeEach(async () => {
    sent.length = 0;
    ws = await createWorkspaceWithOwner();
    actor = { id: ws.user.id, name: "Айгерим", email: ws.user.email };
  });

  afterEach(() => {
    setClockForTests(undefined);
  });

  afterAll(async () => {
    setEmailSenderForTests(undefined);
    await disconnectDb();
  });

  it("создание: почта нормализуется, в базе только хеш, срок 7 дней, письмо со ссылкой, запись в журнале", async () => {
    const at = new Date("2026-12-05T06:00:00.000Z");
    setClockForTests(at);
    const created = await createInvitation(ws.workspace.id, actor, "  New.Manager@Example.TEST ");

    expect(created.invitation.email).toBe("new.manager@example.test");
    expect(created.invitation.role).toBe("MANAGER");
    expect(created.invitation.expiresAt.getTime()).toBe(at.getTime() + INVITATION_TTL_MS);
    expect(created.emailSent).toBe(true);

    const token = tokenFromUrl(created.url);
    expect(created.url).toBe(`http://localhost:3000/invite/${token}`);
    const row = await prisma.invitation.findUniqueOrThrow({ where: { id: created.invitation.id } });
    expect(row.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.invitedById).toBe(actor.id);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("new.manager@example.test");
    expect(sent[0].text).toContain(created.url);
    expect(sent[0].text).toContain(ws.workspace.name);

    const audit = await listAudit(ws.workspace.id, { action: "invitation.created" });
    expect(audit).toHaveLength(1);
    expect(audit[0].actorUserId).toBe(actor.id);
    expect(JSON.stringify(audit[0])).not.toContain(token);
  });

  it("некорректная почта отклоняется", async () => {
    await expectCode(createInvitation(ws.workspace.id, actor, "не почта"), "invalid_email");
    await expectCode(createInvitation(ws.workspace.id, actor, ""), "invalid_email");
    expect(sent).toHaveLength(0);
  });

  it("сбой почты не отменяет приглашение: ссылка возвращается, emailSent = false", async () => {
    setEmailSenderForTests({
      kind: "console",
      send: async () => {
        throw new Error("smtp down");
      },
    });
    try {
      const created = await createInvitation(ws.workspace.id, actor, "fail@example.test");
      expect(created.emailSent).toBe(false);
      expect(await findActiveInvitationByToken(tokenFromUrl(created.url))).not.toBeNull();
    } finally {
      setEmailSenderForTests({
        kind: "console",
        send: async (message) => {
          sent.push(message);
        },
      });
    }
  });

  it("действующего участника пригласить нельзя (почта без учёта регистра)", async () => {
    const member = await verifiedUser("member-case@example.test");
    await addTestMember(ws.workspace.id, member.id, "MANAGER");
    await expectCode(createInvitation(ws.workspace.id, actor, "Member-Case@Example.test"), "already_member");
    expect(await listInvitations(ws.workspace.id)).toHaveLength(0);
  });

  it("принятие: создаётся членство с ролью из приглашения, приглашение гасится", async () => {
    const invitee = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);

    const preview = await findActiveInvitationByToken(tokenFromUrl(created.url));
    expect(preview).toMatchObject({ workspaceName: ws.workspace.name, inviterName: ws.user.name, role: "MANAGER" });

    const accepted = await acceptInvitation(tokenFromUrl(created.url), invitee);
    expect(accepted).toEqual({ workspaceId: ws.workspace.id, role: "MANAGER", alreadyMember: false });

    const members = await listMembers(ws.workspace.id);
    expect(members.map((m) => [m.user.id, m.role])).toEqual([
      [ws.user.id, "OWNER"],
      [invitee.id, "MANAGER"],
    ]);
    expect(await listInvitations(ws.workspace.id)).toHaveLength(0);
    expect(await findActiveInvitationByToken(tokenFromUrl(created.url))).toBeNull();
    expect(await listAudit(ws.workspace.id, { action: "invitation.accepted" })).toHaveLength(1);
  });

  it("почта приглашения сравнивается с почтой пользователя без учёта регистра", async () => {
    const invitee = await verifiedUser("Mixed.Case@Example.test");
    const created = await createInvitation(ws.workspace.id, actor, "mixed.case@example.test");
    const accepted = await acceptInvitation(tokenFromUrl(created.url), invitee);
    expect(accepted.alreadyMember).toBe(false);
  });

  it("неизвестный, пустой и слишком длинный секрет — invalid", async () => {
    const invitee = await verifiedUser();
    await expectCode(acceptInvitation("no-such-token", invitee), "invalid");
    await expectCode(acceptInvitation("", invitee), "invalid");
    await expectCode(acceptInvitation("x".repeat(500), invitee), "invalid");
    expect(await findActiveInvitationByToken("no-such-token")).toBeNull();
  });

  it("истёкшее приглашение принять нельзя", async () => {
    const invitee = await verifiedUser();
    const start = new Date("2026-12-05T06:00:00.000Z");
    setClockForTests(start);
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);
    const token = tokenFromUrl(created.url);

    // За секунду до конца срока ссылка ещё видна, в момент окончания — уже нет.
    setClockForTests(new Date(start.getTime() + INVITATION_TTL_MS - 1000));
    expect(await findActiveInvitationByToken(token)).not.toBeNull();
    setClockForTests(new Date(start.getTime() + INVITATION_TTL_MS));
    expect(await findActiveInvitationByToken(token)).toBeNull();
    await expectCode(acceptInvitation(token, invitee), "expired");

    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id } })).toBe(1);
    const pending = await listInvitations(ws.workspace.id);
    expect(pending).toHaveLength(1);
    expect(pending[0].expired).toBe(true);
  });

  it("отозванное приглашение принять нельзя", async () => {
    const invitee = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);
    await revokeInvitation(ws.workspace.id, actor, created.invitation.id);

    await expectCode(acceptInvitation(tokenFromUrl(created.url), invitee), "revoked");
    expect(await findActiveInvitationByToken(tokenFromUrl(created.url))).toBeNull();
    expect(await listInvitations(ws.workspace.id)).toHaveLength(0);
    // Повторный отзыв — уже нечего отзывать.
    await expectCode(revokeInvitation(ws.workspace.id, actor, created.invitation.id), "invitation_not_found");
  });

  it("повторное использование ссылки — used", async () => {
    const invitee = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);
    const token = tokenFromUrl(created.url);
    await acceptInvitation(token, invitee);
    await expectCode(acceptInvitation(token, invitee), "used");
    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id, userId: invitee.id } })).toBe(1);
  });

  it("чужая почта — email_mismatch, приглашение остаётся действующим", async () => {
    const invitee = await verifiedUser();
    const stranger = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);
    const token = tokenFromUrl(created.url);

    await expectCode(acceptInvitation(token, stranger), "email_mismatch");
    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id, userId: stranger.id } })).toBe(0);
    // Настоящий адресат после этого всё ещё может принять.
    await expect(acceptInvitation(token, invitee)).resolves.toMatchObject({ alreadyMember: false });
  });

  it("неподтверждённая почта — email_unverified", async () => {
    const unverified = await createTestUser();
    const created = await createInvitation(ws.workspace.id, actor, unverified.email);
    const token = tokenFromUrl(created.url);

    await expectCode(acceptInvitation(token, unverified), "email_unverified");
    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id, userId: unverified.id } })).toBe(0);
    // Подтверждение читается из базы, а не из переданного объекта.
    await expectCode(acceptInvitation(token, { ...unverified, emailVerified: true } as { id: string }), "email_unverified");
  });

  it("уже участник: членство не дублируется, роль не понижается, приглашение гасится", async () => {
    const invitee = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);
    // Пока письмо шло, пользователя добавили владельцем другим путём.
    await addTestMember(ws.workspace.id, invitee.id, "OWNER");

    const accepted = await acceptInvitation(tokenFromUrl(created.url), invitee);
    expect(accepted).toEqual({ workspaceId: ws.workspace.id, role: "OWNER", alreadyMember: true });
    const rows = await prisma.membership.findMany({ where: { workspaceId: ws.workspace.id, userId: invitee.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe("OWNER");
    expect(await listInvitations(ws.workspace.id)).toHaveLength(0);
  });

  it("повторное приглашение на ту же почту отзывает прежнее", async () => {
    const invitee = await verifiedUser();
    const first = await createInvitation(ws.workspace.id, actor, invitee.email);
    const second = await createInvitation(ws.workspace.id, actor, invitee.email.toUpperCase());

    const pending = await listInvitations(ws.workspace.id);
    expect(pending.map((p) => p.id)).toEqual([second.invitation.id]);
    await expectCode(acceptInvitation(tokenFromUrl(first.url), invitee), "revoked");
    await expect(acceptInvitation(tokenFromUrl(second.url), invitee)).resolves.toMatchObject({ alreadyMember: false });
  });

  it("два одновременных приглашения на одну почту оставляют одно действующее", async () => {
    const results = await Promise.all([
      createInvitation(ws.workspace.id, actor, "race@example.test"),
      createInvitation(ws.workspace.id, actor, "race@example.test"),
    ]);
    expect(results).toHaveLength(2);
    const active = await prisma.invitation.count({
      where: { workspaceId: ws.workspace.id, email: "race@example.test", revokedAt: null, acceptedAt: null },
    });
    expect(active).toBe(1);
  });

  it("приглашение чужого воркспейса нельзя ни увидеть, ни отозвать", async () => {
    const other = await createWorkspaceWithOwner();
    const otherActor = { id: other.user.id, name: "Чужой владелец", email: other.user.email };
    const invitee = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);

    expect(await listInvitations(other.workspace.id)).toEqual([]);
    await expectCode(revokeInvitation(other.workspace.id, otherActor, created.invitation.id), "invitation_not_found");

    // Приглашение не пострадало и по-прежнему принимается.
    expect((await listInvitations(ws.workspace.id)).map((p) => p.id)).toEqual([created.invitation.id]);
    await expect(acceptInvitation(tokenFromUrl(created.url), invitee)).resolves.toMatchObject({
      workspaceId: ws.workspace.id,
    });
    expect(await prisma.membership.count({ where: { workspaceId: other.workspace.id } })).toBe(1);
  });

  it("две одновременные попытки принять дают одно членство и одну ошибку used", async () => {
    const invitee = await verifiedUser();
    const created = await createInvitation(ws.workspace.id, actor, invitee.email);
    const token = tokenFromUrl(created.url);

    const results = await Promise.allSettled([acceptInvitation(token, invitee), acceptInvitation(token, invitee)]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(WorkspaceError);
    expect((rejected[0].reason as WorkspaceError).code).toBe("used");

    expect(await prisma.membership.count({ where: { workspaceId: ws.workspace.id, userId: invitee.id } })).toBe(1);
    expect(await listAudit(ws.workspace.id, { action: "invitation.accepted" })).toHaveLength(1);
  });

  it("список приглашений для пользователя: только на его подтверждённую почту и только действующие", async () => {
    const invitee = await verifiedUser();
    const other = await createWorkspaceWithOwner();
    const otherActor = { id: other.user.id, name: "", email: other.user.email };

    const mine = await createInvitation(ws.workspace.id, actor, invitee.email);
    const revoked = await createInvitation(other.workspace.id, otherActor, invitee.email);
    await revokeInvitation(other.workspace.id, otherActor, revoked.invitation.id);
    await createInvitation(ws.workspace.id, actor, "someone-else@example.test");

    const pending = await listPendingInvitationsForUser(invitee.id);
    expect(pending.map((p) => p.id)).toEqual([mine.invitation.id]);
    expect(pending[0].workspaceName).toBe(ws.workspace.name);

    // Неподтверждённая почта списка не получает.
    const unverified = await createTestUser();
    await createInvitation(ws.workspace.id, actor, unverified.email);
    expect(await listPendingInvitationsForUser(unverified.id)).toEqual([]);

    // Принятие из списка: те же проверки, что и по ссылке.
    const stranger = await verifiedUser();
    await expectCode(acceptInvitationById(mine.invitation.id, stranger), "email_mismatch");
    await expectCode(acceptInvitationById("no-such-id", invitee), "invalid");
    await expect(acceptInvitationById(mine.invitation.id, invitee)).resolves.toMatchObject({
      workspaceId: ws.workspace.id,
      alreadyMember: false,
    });
    expect(await listPendingInvitationsForUser(invitee.id)).toEqual([]);
  });
});
