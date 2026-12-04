import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getAuth } from "@/server/auth/auth";
import { disconnectDb, prisma } from "@/server/db";
import { setEmailSenderForTests, type EmailMessage } from "@/server/providers/email";

const sent: EmailMessage[] = [];

function lastLinkTo(email: string): string {
  const message = [...sent].reverse().find((m) => m.to === email);
  if (!message) throw new Error(`Письма для ${email} нет`);
  const link = message.text.match(/https?:\/\/\S+/)?.[0];
  if (!link) throw new Error("В письме нет ссылки");
  return link;
}

/** Открыть ссылку из письма так, как это сделал бы браузер. */
async function openLink(url: string): Promise<Response> {
  return getAuth().handler(new Request(url, { method: "GET", redirect: "manual" }));
}

describe("вход: email и пароль", () => {
  const password = "correct horse battery";

  beforeAll(() => {
    setEmailSenderForTests({
      kind: "console",
      send: async (message) => {
        sent.push(message);
      },
    });
  });

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    setEmailSenderForTests(undefined);
    await disconnectDb();
  });

  it("регистрация хранит пароль хешем и отправляет письмо с подтверждением", async () => {
    const email = `auth-${randomUUID()}@example.test`;
    const result = await getAuth().api.signUpEmail({ body: { email, password, name: "Айгерим" } });
    expect(result.token).toBeNull();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerified).toBe(false);
    const account = await prisma.account.findFirstOrThrow({ where: { userId: user.id } });
    expect(account.providerId).toBe("credential");
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(password);
    expect(lastLinkTo(email)).toContain("/api/auth/verify-email");
  });

  it("до подтверждения почты пароль не работает, после — работает", async () => {
    const email = `auth-${randomUUID()}@example.test`;
    await getAuth().api.signUpEmail({ body: { email, password, name: "Айгерим" } });
    await expect(getAuth().api.signInEmail({ body: { email, password } })).rejects.toThrow();

    const response = await openLink(lastLinkTo(email));
    expect(response.status).toBeLessThan(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerified).toBe(true);

    const ok = await getAuth().api.signInEmail({ body: { email, password } });
    expect(ok.token).toBeTruthy();
    await expect(getAuth().api.signInEmail({ body: { email, password: "wrong password" } })).rejects.toThrow();
  });

  it("слишком короткий пароль отклоняется", async () => {
    await expect(
      getAuth().api.signUpEmail({ body: { email: `short-${randomUUID()}@example.test`, password: "1234567", name: "x" } }),
    ).rejects.toThrow();
  });

  it("чужой адрес нельзя занять заранее: вход владельца по ссылке стирает пароль захватчика", async () => {
    const victim = `victim-${randomUUID()}@example.test`;
    const attackerPassword = "attacker password 1";

    // Захватчик регистрирует чужой адрес со своим паролем. Почту подтвердить он не может.
    await getAuth().api.signUpEmail({ body: { email: victim, password: attackerPassword, name: "Не я" } });
    await expect(getAuth().api.signInEmail({ body: { email: victim, password: attackerPassword } })).rejects.toThrow();
    const before = await prisma.user.findUniqueOrThrow({ where: { email: victim }, include: { accounts: true } });
    expect(before.accounts).toHaveLength(1);

    // Настоящий владелец почты входит по ссылке.
    sent.length = 0;
    await getAuth().api.signInMagicLink({ body: { email: victim }, headers: new Headers() });
    const link = lastLinkTo(victim);
    expect(link).toContain("/api/auth/magic-link/verify");
    const response = await openLink(link);
    expect(response.status).toBeLessThan(400);
    expect(response.headers.get("set-cookie")).toContain("session_token");

    // Почта подтверждена, пароль захватчика удалён, его вход не работает.
    const after = await prisma.user.findUniqueOrThrow({ where: { email: victim }, include: { accounts: true } });
    expect(after.emailVerified).toBe(true);
    expect(after.accounts).toHaveLength(0);
    await expect(getAuth().api.signInEmail({ body: { email: victim, password: attackerPassword } })).rejects.toThrow();
  });

  it("ссылка для входа одноразовая", async () => {
    const email = `magic-${randomUUID()}@example.test`;
    await getAuth().api.signInMagicLink({ body: { email }, headers: new Headers() });
    const link = lastLinkTo(email);
    const first = await openLink(link);
    expect(first.headers.get("set-cookie")).toContain("session_token");
    const second = await openLink(link);
    expect(second.headers.get("set-cookie") ?? "").not.toContain("session_token");
  });
});
