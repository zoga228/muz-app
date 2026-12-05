/**
 * Сервер для e2e-тестов: отдельная база (muz_e2e), отдельный порт и отдельная папка сборки,
 * чтобы тесты можно было запускать рядом с `npm run dev` и не трогать данные разработки.
 * Запускается Playwright'ом (см. playwright.config.ts).
 */
import { spawn, spawnSync } from "node:child_process";
import { startLocalDb } from "./local-db";

export const E2E_PORT = Number(process.env.E2E_PORT ?? 3100);
const isWindows = process.platform === "win32";
const npx = isWindows ? "npx.cmd" : "npx";

const db = await startLocalDb({ database: "muz_e2e", quiet: true });

const env: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: "development",
  DATABASE_URL: db.url,
  APP_PUBLIC_URL: `http://localhost:${E2E_PORT}`,
  // Тестовые секреты: используются только в базе muz_e2e.
  AUTH_SECRET: "e2e-auth-secret-e2e-auth-secret-0123456789",
  ENCRYPTION_KEYS: "e1:MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
  ENCRYPTION_ACTIVE_KEY_ID: "e1",
  EMAIL_PROVIDER: "console",
  NEXT_DIST_DIR: ".next-e2e",
};

const migrate = spawnSync(npx, ["prisma", "migrate", "deploy"], { stdio: "inherit", env, shell: isWindows });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const children = [
  spawn(npx, ["next", "dev", "--port", String(E2E_PORT)], { stdio: "inherit", env, shell: isWindows }),
  spawn(npx, ["tsx", "src/worker/index.ts"], { stdio: "inherit", env, shell: isWindows }),
];

let stopping = false;
async function shutdown(code: number): Promise<void> {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid === undefined || child.exitCode !== null) continue;
    if (isWindows) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  await db.stop().catch(() => {});
  process.exit(code);
}
children[0].on("exit", (code) => void shutdown(code ?? 0));
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
