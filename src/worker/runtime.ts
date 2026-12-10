/**
 * Запуск и остановка воркера. Вынесено из `index.ts`, чтобы точка входа осталась короткой.
 */
import { disconnectDb } from "@/server/db";
import { applySchedules, ensureQueues, QUEUE_NAMES, startQueue, stopQueue, work, type QueueName } from "@/server/queue";
import { HANDLERS } from "./handlers";

/** Сколько ждём текущие задачи при остановке. */
const SHUTDOWN_TIMEOUT_MS = 30_000;

export type RunningWorker = {
  queues: QueueName[];
  /** Дождаться текущих задач, остановить очереди и закрыть базу. */
  stop(): Promise<void>;
};

async function register<N extends QueueName>(name: N): Promise<void> {
  const entry = HANDLERS[name];
  await work(name, entry.handler, entry.options);
}

export async function startWorker(): Promise<RunningWorker> {
  await startQueue({ role: "worker" });
  await ensureQueues();
  for (const name of QUEUE_NAMES) await register(name);
  await applySchedules();

  let stopping: Promise<void> | undefined;
  return {
    queues: QUEUE_NAMES,
    stop() {
      stopping ??= (async () => {
        await stopQueue({ timeoutMs: SHUTDOWN_TIMEOUT_MS });
        await disconnectDb();
      })();
      return stopping;
    },
  };
}
