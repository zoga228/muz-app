/**
 * `system.due-scan` — раз в минуту запускает все проверки «что пора выполнить».
 * Сами проверки регистрируются через `registerDueCheck` (сейчас их нет).
 * Задача не падает из-за одной проверки: сбой записан в журнал, следующая минута повторит попытку.
 */
import { now } from "@/server/clock";
import type { QueueHandler } from "@/server/queue";
import { runDueChecks } from "@/server/queue/due-checks";

export const handleDueScan: QueueHandler<Record<string, never>> = async (jobs) => {
  for (const job of jobs) {
    const results = await runDueChecks({ now: now(), signal: job.signal });
    const failed = results.filter((result) => !result.ok).map((result) => result.name);
    if (failed.length > 0) {
      console.error(`[worker] system.due-scan: не выполнены проверки: ${failed.join(", ")}`);
    }
  }
};
