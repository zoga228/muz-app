/**
 * Очереди фоновых задач (pg-boss). Импортируется и сайтом (ставит задачи), и воркером (выполняет).
 * При импорте ничего не подключается: база нужна только при первом вызове.
 *
 *   await enqueue("maintenance.cleanup", {});
 *   await enqueue("…", data, { uniqueKey: conversationId, startAfter: 30 });
 */
import { startQueue } from "./boss";
import { createQueueClient } from "./client";
import { QUEUES } from "./queues";

const client = createQueueClient(QUEUES, () => startQueue());

export const ensureQueues = client.ensureQueues;
export const enqueue = client.enqueue;
export const work = client.work;
export const applySchedules = client.applySchedules;
export const drain = client.drain;

export { queueRole, startQueue, stopQueue, QUEUE_SCHEMA, type QueueRole } from "./boss";
export { createQueueClient, QueueDataError, type EnqueueOptions, type QueueClient, type QueueHandler, type WorkOptions } from "./client";
export { defineQueue, type QueueDefinition, type QueueJob, type QueuePolicy, type QueueRegistry } from "./define";
export { QUEUE_NAMES, QUEUES, SCHEDULE_TIME_ZONE, type AppQueues, type QueueName } from "./queues";
export {
  listDueChecks,
  registerDueCheck,
  runDueChecks,
  type DueCheck,
  type DueCheckContext,
  type DueCheckResult,
} from "./due-checks";
