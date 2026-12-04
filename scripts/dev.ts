/**
 * `npm run dev` — одна команда для локального запуска:
 * .env (создаётся при первом запуске) → база (встроенная, если нет DATABASE_URL) →
 * миграции → начальные данные → сайт + воркер.
 *
 * `npm run dev:lan` — то же, но сайт доступен с телефона в той же сети Wi-Fi.
 */
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import dotenv from "dotenv";
import { ensureEnvFile } from "./ensure-env";
import { startLocalDb, type LocalDb } from "./local-db";

ensureEnvFile();
dotenv.config({ quiet: true });

const lan = process.argv.includes("--lan");
const isWindows = process.platform === "win32";
const npx = isWindows ? "npx.cmd" : "npx";
const port = process.env.PORT ?? "3000";

function lanAddress(): string | undefined {
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) return address.address;
    }
  }
  return undefined;
}

function run(label: string, args: string[]): void {
  const result = spawnSync(npx, args, { stdio: "inherit", env: process.env, shell: isWindows });
  if (result.status !== 0) {
    console.error(`[dev] шаг «${label}» завершился с ошибкой`);
    process.exit(result.status ?? 1);
  }
}

if (lan) {
  const address = lanAddress();
  if (address) {
    process.env.APP_PUBLIC_URL = `http://${address}:${port}`;
    console.log(`[dev] адрес для телефона в той же сети: ${process.env.APP_PUBLIC_URL}`);
  } else {
    console.warn("[dev] не нашёл адрес в локальной сети — сайт будет доступен только с этого компьютера");
  }
}

let db: LocalDb | undefined;
if (!process.env.DATABASE_URL) {
  db = await startLocalDb();
  process.env.DATABASE_URL = db.url;
} else {
  console.log("[dev] использую базу из DATABASE_URL");
}

run("клиент базы", ["prisma", "generate"]);
run("миграции", ["prisma", "migrate", "deploy"]);
run("начальные данные", ["tsx", "prisma/seed.ts"]);

const nextArgs = ["next", "dev", "--port", port, ...(lan ? ["--hostname", "0.0.0.0"] : [])];
const children = [
  spawn(npx, nextArgs, { stdio: "inherit", env: process.env, shell: isWindows }),
  spawn(npx, ["tsx", "watch", "--clear-screen=false", "src/worker/index.ts"], {
    stdio: "inherit",
    env: process.env,
    shell: isWindows,
  }),
];

let stopping = false;
async function shutdown(code: number): Promise<void> {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid === undefined || child.exitCode !== null) continue;
    if (isWindows) {
      // На Windows дочерние процессы npx не получают сигнал: завершаем дерево целиком.
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
  await db?.stop().catch(() => {});
  process.exit(code);
}

for (const child of children) {
  child.on("exit", (code) => void shutdown(code ?? 0));
}
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
