/**
 * Подключение к очередям (pg-boss в схеме `pgboss` той же базы). Один экземпляр на процесс.
 *
 * Роли:
 *  - `web`    — только ставит задачи: без обслуживания таблиц и без расписаний;
 *  - `worker` — выполняет задачи, обслуживает таблицы, запускает расписания.
 * Экземпляр создаётся при первом обращении, а не при импорте.
 */
import { PgBoss } from "pg-boss";

export type QueueRole = "web" | "worker";

export const QUEUE_SCHEMA = "pgboss";

type QueueState = { boss: PgBoss; role: QueueRole; ready: Promise<PgBoss> };

// На globalThis — чтобы горячая перезагрузка Next в разработке не плодила подключения.
const globalForQueue = globalThis as unknown as { __muzQueue?: QueueState };

/**
 * Запустить очереди (или вернуть уже запущенные). Без `role` — то, что уже запущено, иначе `web`.
 * Воркер вызывает `startQueue({ role: "worker" })` первым делом.
 */
export function startQueue(options: { role?: QueueRole } = {}): Promise<PgBoss> {
  const existing = globalForQueue.__muzQueue;
  if (existing) {
    if (options.role === "worker" && existing.role !== "worker") {
      return Promise.reject(new Error("Очереди уже запущены в режиме web: воркер должен вызвать startQueue первым"));
    }
    return existing.ready;
  }

  // Очереди — прямое подключение, если оно задано отдельно (у Neon DATABASE_URL идёт через пул соединений).
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    return Promise.reject(new Error("DATABASE_URL не задан. Запустите проект через `npm run dev` или заполните .env."));
  }

  const role = options.role ?? "web";
  const boss = new PgBoss({
    connectionString,
    schema: QUEUE_SCHEMA,
    application_name: `queue-${role}`,
    max: role === "worker" ? 10 : 4,
    supervise: role === "worker",
    schedule: role === "worker",
  });
  // Без обработчика событие error уронило бы процесс.
  boss.on("error", (error) => console.error("[queue] ошибка очереди:", error));

  const state: QueueState = {
    boss,
    role,
    ready: boss.start().then(
      () => boss,
      (error: unknown) => {
        // Неудачный запуск не запоминаем: следующая попытка начнёт заново.
        if (globalForQueue.__muzQueue === state) globalForQueue.__muzQueue = undefined;
        throw error;
      },
    ),
  };
  globalForQueue.__muzQueue = state;
  return state.ready;
}

/**
 * Остановить очереди: новые задачи не берутся, текущие дорабатывают (не дольше `timeoutMs`),
 * подключение закрывается. Повторный вызов безопасен.
 */
export async function stopQueue(options: { timeoutMs?: number } = {}): Promise<void> {
  const state = globalForQueue.__muzQueue;
  if (!state) return;
  globalForQueue.__muzQueue = undefined;
  await state.ready.catch(() => {});
  await state.boss.stop({ graceful: true, close: true, timeout: options.timeoutMs ?? 30_000 });
}

/** Роль запущенного экземпляра или `undefined`, если очереди не запущены. */
export function queueRole(): QueueRole | undefined {
  return globalForQueue.__muzQueue?.role;
}
