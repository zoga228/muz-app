/**
 * Встроенная локальная база для разработки без Docker.
 *
 * Если DATABASE_URL не задан, `npm run dev` и тесты поднимают настоящий PostgreSQL
 * из пакета embedded-postgres. Данные лежат в `.data/pg`, порт нестандартный,
 * чтобы не конфликтовать с PostgreSQL, который уже может стоять на машине.
 */
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

export const LOCAL_DB_PORT = Number(process.env.LOCAL_DB_PORT ?? 54329);
export const LOCAL_DB_USER = "muz";
export const LOCAL_DB_PASSWORD = "muz";
export const LOCAL_DB_NAME = "muz_dev";
export const LOCAL_DATABASE_URL = `postgresql://${LOCAL_DB_USER}:${LOCAL_DB_PASSWORD}@127.0.0.1:${LOCAL_DB_PORT}/${LOCAL_DB_NAME}`;

const DATA_DIR = path.resolve(process.cwd(), ".data", "pg");

function portIsOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    const done = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(1500);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

export type LocalDb = {
  url: string;
  /** true, если базу запустил этот процесс (а не нашёл уже работающую). */
  started: boolean;
  stop: () => Promise<void>;
};

/**
 * Запускает встроенный PostgreSQL или подключается к уже запущенному на том же порту.
 * Создаёт базу, если её ещё нет.
 */
export async function startLocalDb(options: { database?: string; quiet?: boolean } = {}): Promise<LocalDb> {
  const database = options.database ?? LOCAL_DB_NAME;
  const url = `postgresql://${LOCAL_DB_USER}:${LOCAL_DB_PASSWORD}@127.0.0.1:${LOCAL_DB_PORT}/${database}`;
  const { default: EmbeddedPostgres } = await import("embedded-postgres");

  const log = (message: unknown) => {
    if (!options.quiet) console.log(`[db] ${String(message).trim()}`);
  };

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    port: LOCAL_DB_PORT,
    user: LOCAL_DB_USER,
    password: LOCAL_DB_PASSWORD,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
    onError: (message) => {
      const text = String(message);
      // PostgreSQL пишет обычный журнал в stderr; показываем только настоящие ошибки.
      if (/\b(FATAL|PANIC)\b/.test(text)) console.error(`[db] ${text.trim()}`);
    },
  });

  let started = false;
  if (await portIsOpen(LOCAL_DB_PORT)) {
    log(`порт ${LOCAL_DB_PORT} уже занят — использую работающую базу`);
  } else {
    if (!fs.existsSync(path.join(DATA_DIR, "PG_VERSION"))) {
      log("первый запуск: создаю локальную базу в .data/pg");
      fs.mkdirSync(DATA_DIR, { recursive: true });
      await pg.initialise();
    }
    // После аварийного завершения мог остаться файл блокировки от мёртвого процесса.
    const pidFile = path.join(DATA_DIR, "postmaster.pid");
    if (fs.existsSync(pidFile)) fs.rmSync(pidFile, { force: true });
    await pg.start();
    started = true;
    log(`PostgreSQL запущен на порту ${LOCAL_DB_PORT}`);
  }

  const admin = pg.getPgClient("postgres", "127.0.0.1");
  await admin.connect();
  try {
    const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (exists.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
      log(`создана база ${database}`);
    }
  } finally {
    await admin.end();
  }

  return {
    url,
    started,
    stop: async () => {
      if (started) await pg.stop();
    },
  };
}
