/**
 * Один раз перед всеми тестами: поднять встроенный PostgreSQL (или найти работающий),
 * создать тестовую базу, применить миграции и очистить таблицы от прошлого запуска.
 */
import { spawnSync } from "node:child_process";
import pg from "pg";
import { startLocalDb, type LocalDb } from "../../scripts/local-db";
import { TEST_DATABASE_URL, TEST_DB_NAME } from "./test-db";

let db: LocalDb | undefined;

export async function setup(): Promise<void> {
  if (!process.env.TEST_DATABASE_URL) {
    db = await startLocalDb({ database: TEST_DB_NAME, quiet: true });
  }

  const isWindows = process.platform === "win32";
  const result = spawnSync(isWindows ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    encoding: "utf8",
    shell: isWindows,
  });
  if (result.status !== 0) {
    throw new Error(`Не удалось применить миграции к тестовой базе:\n${result.stdout}\n${result.stderr}`);
  }

  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    const tables = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (tables.rows.length > 0) {
      const list = tables.rows.map((row) => `"public"."${row.tablename}"`).join(", ");
      await client.query(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await client.end();
  }
}

export async function teardown(): Promise<void> {
  await db?.stop().catch(() => {});
}
