/**
 * Заготовка сессии для автотестов и скриншотов: регистрирует пользователя через настоящий API входа
 * (cookie сессии попадает в контекст браузера) и добавляет его в воркспейс напрямую в базе.
 */
import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import pg from "pg";
import { LOCAL_DATABASE_URL } from "../../../scripts/local-db";

export type TestRole = "OWNER" | "MANAGER";

export type TestSession = {
  email: string;
  password: string;
  userId: string;
  workspaceId: string;
  role: TestRole;
};

export const TEST_PASSWORD = "test-password-123";

function databaseUrl(): string {
  return process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? LOCAL_DATABASE_URL;
}

async function withDb<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: databaseUrl() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/**
 * Зарегистрировать пользователя через API, подтвердить почту напрямую в базе (письмо в тестах не читаем)
 * и войти: cookie сессии остаётся в контексте браузера.
 */
export async function signUp(
  context: BrowserContext,
  baseURL: string,
  options: { email?: string; name?: string } = {},
): Promise<{ email: string; password: string; userId: string }> {
  const email = options.email ?? `e2e-${randomUUID()}@example.test`;
  const headers = { origin: baseURL };

  const signUpResponse = await context.request.post(`${baseURL}/api/auth/sign-up/email`, {
    headers,
    data: { email, password: TEST_PASSWORD, name: options.name ?? "Айгерим Тестова" },
  });
  if (!signUpResponse.ok()) {
    throw new Error(`Не удалось зарегистрировать тестового пользователя: ${signUpResponse.status()} ${await signUpResponse.text()}`);
  }

  const userId = await withDb(async (client) => {
    const result = await client.query<{ id: string }>(
      `UPDATE "user" SET "emailVerified" = true WHERE "email" = $1 RETURNING "id"`,
      [email],
    );
    if (result.rowCount !== 1) throw new Error("Тестовый пользователь не найден в базе");
    return result.rows[0].id;
  });

  const signInResponse = await context.request.post(`${baseURL}/api/auth/sign-in/email`, {
    headers,
    data: { email, password: TEST_PASSWORD },
  });
  if (!signInResponse.ok()) {
    throw new Error(`Не удалось войти тестовым пользователем: ${signInResponse.status()} ${await signInResponse.text()}`);
  }
  return { email, password: TEST_PASSWORD, userId };
}

/** Создать воркспейс напрямую в базе. */
export async function createWorkspace(name = "Салон «Айя»", plan = "start"): Promise<string> {
  const id = `ws_${randomUUID().replace(/-/g, "")}`;
  await withDb((client) =>
    client.query(
      `INSERT INTO "Workspace" ("id", "name", "plan", "timezone", "isDemo", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, 'Asia/Almaty', false, NOW(), NOW())`,
      [id, name, plan],
    ),
  );
  return id;
}

/** Добавить пользователя в воркспейс с ролью. */
export async function addMember(workspaceId: string, userId: string, role: TestRole): Promise<void> {
  await withDb((client) =>
    client.query(
      `INSERT INTO "Membership" ("id", "workspaceId", "userId", "role", "createdAt") VALUES ($1, $2, $3, $4::"Role", NOW())`,
      [`mb_${randomUUID().replace(/-/g, "")}`, workspaceId, userId, role],
    ),
  );
}

/** Пользователь с сессией и воркспейсом — самая частая заготовка. */
export async function signUpWithWorkspace(
  context: BrowserContext,
  baseURL: string,
  options: { role?: TestRole; workspaceId?: string; workspaceName?: string; name?: string } = {},
): Promise<TestSession> {
  const role = options.role ?? "OWNER";
  const user = await signUp(context, baseURL, { name: options.name });
  const workspaceId = options.workspaceId ?? (await createWorkspace(options.workspaceName));
  await addMember(workspaceId, user.userId, role);
  return { ...user, workspaceId, role };
}
