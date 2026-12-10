/**
 * Фоновый процесс: `npm run worker` (в разработке его запускает `npm run dev`).
 * Выполняет задачи из очередей и запускает расписания. Сайт задачи только ставит.
 */
import "dotenv/config";
import { env } from "@/config/env";
import { assertSecretKeysConfigured } from "@/server/crypto/secrets";
import { disconnectDb } from "@/server/db";
import { SCHEDULE_TIME_ZONE, stopQueue } from "@/server/queue";
import { startWorker, type RunningWorker } from "./runtime";

function fail(message: string, error: unknown): never {
  console.error(`[worker] ${message}`);
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

// Настройки проверяются до подключения к базе: понятная ошибка лучше падения в середине задачи.
try {
  env();
  assertSecretKeysConfigured();
} catch (error) {
  fail("не запущен: проверьте настройки в .env", error);
}

let worker: RunningWorker;
try {
  worker = await startWorker();
} catch (error) {
  await stopQueue({ timeoutMs: 1000 }).catch(() => {});
  await disconnectDb().catch(() => {});
  fail("не запущен: не удалось подключиться к очередям", error);
}

console.log(`[worker] запущен, очереди: ${worker.queues.join(", ")}; расписания по времени ${SCHEDULE_TIME_ZONE}`);

let stopping = false;
async function shutdown(reason: string, exitCode: number): Promise<void> {
  if (stopping) {
    // Повторный сигнал — выходим немедленно, не дожидаясь задач.
    process.exit(exitCode || 1);
  }
  stopping = true;
  console.log(`[worker] останавливаюсь (${reason}): жду текущие задачи…`);
  try {
    await worker.stop();
    console.log("[worker] остановлен");
  } catch (error) {
    console.error("[worker] ошибка при остановке:", error);
    exitCode = exitCode || 1;
  }
  process.exit(exitCode);
}

process.on("SIGINT", () => void shutdown("SIGINT", 0));
process.on("SIGTERM", () => void shutdown("SIGTERM", 0));

// Ошибку внутри обработчика pg-boss ловит сам и помечает задачу неудачной. Сюда попадает только то,
// что «убежало» мимо него: записываем и продолжаем работать.
process.on("unhandledRejection", (reason) => {
  console.error("[worker] необработанная ошибка в фоне:", reason);
});
// После необработанного исключения состояние процесса неизвестно: аккуратно завершаемся,
// а перезапуск — дело того, кто запускает воркер (tsx watch, Docker, systemd).
process.on("uncaughtException", (error) => {
  console.error("[worker] необработанное исключение:", error);
  void shutdown("необработанное исключение", 1);
});
