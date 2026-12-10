/**
 * Обработчики задач воркера: по одному на каждую очередь из реестра.
 * Тип требует обработчик для каждой очереди — забыть его нельзя.
 */
import type { z } from "zod";
import type { AppQueues, QueueHandler, QueueName, WorkOptions } from "@/server/queue";
import { handleDueScan } from "./due-scan";
import { handleMaintenanceCleanup } from "./maintenance-cleanup";

type HandlerEntry<N extends QueueName> = {
  handler: QueueHandler<z.output<AppQueues[N]["schema"]>>;
  options?: WorkOptions;
};

export const HANDLERS: { [N in QueueName]: HandlerEntry<N> } = {
  "system.due-scan": { handler: handleDueScan },
  "maintenance.cleanup": { handler: handleMaintenanceCleanup },
};
