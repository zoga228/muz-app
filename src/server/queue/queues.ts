/**
 * Реестр очередей приложения — единственное место, где они объявлены.
 *
 * Новая очередь: добавить запись сюда и обработчик в `src/worker/handlers`
 * (без обработчика проект не соберётся — список обработчиков типизирован по этому реестру).
 * Очереди будущих этапов заводятся вместе с кодом, который их выполняет.
 */
import { z } from "zod";
import { defineQueue, type QueueRegistry } from "./define";

/** Часовой пояс расписаний платформы. */
export const SCHEDULE_TIME_ZONE = "Asia/Almaty";

export const QUEUES = {
  /**
   * Проверка «что пора выполнить» (дожимы, истечение счетов, брони слотов — с этапов 6–7).
   * Раз в минуту. Пропущенный запуск не повторяется: следующая минута сделает ту же работу.
   */
  "system.due-scan": defineQueue({
    description: "Проверка «что пора выполнить», раз в минуту",
    schema: z.object({}),
    policy: "exclusive",
    retryLimit: 0,
    retryDelaySeconds: 0,
    retryBackoff: false,
    expireInSeconds: 55,
    deleteAfterSeconds: 60 * 60,
    schedule: { cron: "* * * * *", tz: SCHEDULE_TIME_ZONE },
  }),

  /** Ночная очистка: истёкшие коды подтверждения и старые приглашения. */
  "maintenance.cleanup": defineQueue({
    description: "Ночная очистка устаревших данных",
    schema: z.object({}),
    policy: "exclusive",
    retryLimit: 3,
    retryDelaySeconds: 60,
    retryBackoff: true,
    retryDelayMaxSeconds: 15 * 60,
    expireInSeconds: 10 * 60,
    deleteAfterSeconds: 14 * 24 * 60 * 60,
    schedule: { cron: "30 3 * * *", tz: SCHEDULE_TIME_ZONE },
  }),
} satisfies QueueRegistry;

export type AppQueues = typeof QUEUES;
export type QueueName = keyof AppQueues;
export const QUEUE_NAMES = Object.keys(QUEUES) as QueueName[];
