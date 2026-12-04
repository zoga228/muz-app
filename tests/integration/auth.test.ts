import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getAuth } from "@/server/auth/auth";
import { disconnectDb, prisma } from "@/server/db";

describe("вход: email и пароль", () => {
  const email = `auth-${randomUUID()}@example.test`;
  const password = "correct horse battery";

  afterAll(async () => {
    await disconnectDb();
  });

  it("регистрация создаёт пользователя и хранит пароль хешем", async () => {
    const result = await getAuth().api.signUpEmail({ body: { email, password, name: "Айгерим" } });
    expect(result.user.email).toBe(email);
    const account = await prisma.account.findFirstOrThrow({ where: { userId: result.user.id } });
    expect(account.providerId).toBe("credential");
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(password);
  });

  it("вход с верным паролем выдаёт сессию, с неверным — отказ", async () => {
    const ok = await getAuth().api.signInEmail({ body: { email, password } });
    expect(ok.token).toBeTruthy();
    const session = await getAuth().api.getSession({ headers: new Headers({ authorization: `Bearer ${ok.token}` }) });
    // Сессия читается из cookie, а не из заголовка: без cookie её нет.
    expect(session).toBeNull();
    await expect(getAuth().api.signInEmail({ body: { email, password: "wrong password" } })).rejects.toThrow();
  });

  it("слишком короткий пароль отклоняется", async () => {
    await expect(
      getAuth().api.signUpEmail({ body: { email: `short-${randomUUID()}@example.test`, password: "1234567", name: "x" } }),
    ).rejects.toThrow();
  });
});
