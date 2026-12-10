/**
 * Описание очереди: что лежит в задаче и как очередь себя ведёт.
 * Сами очереди приложения перечислены в `queues.ts`.
 */
import type { z } from "zod";

/**
 * Политика уникальности (как в pg-boss):
 *  - `standard`  — без ограничений;
 *  - `exclusive` — одна задача на ключ, пока она ждёт или выполняется;
 *  - `short`     — одна ожидающая задача на ключ, выполняться может сколько угодно;
 *  - `singleton` — одна выполняющаяся на ключ, ждать может сколько угодно;
 *  - `stately`   — по одной ожидающей и одной выполняющейся на ключ.
 * Без ключа ограничение действует на всю очередь.
 */
export type QueuePolicy = "standard" | "exclusive" | "short" | "singleton" | "stately";

/** Данные задачи — объект, который без потерь сериализуется в JSON. */
export type QueueDataSchema = z.ZodType<object>;

export type QueueDefinition<Schema extends QueueDataSchema = QueueDataSchema> = {
  /** Для чего очередь — одной строкой. */
  description: string;
  /** Схема данных задачи. Проверяется и при постановке, и перед выполнением. */
  schema: Schema;
  policy: QueuePolicy;
  /** Сколько раз повторить задачу после ошибки. */
  retryLimit: number;
  /** Пауза перед первым повтором, в секундах. */
  retryDelaySeconds: number;
  /** Нарастающая пауза: каждый следующий повтор ждёт примерно вдвое дольше. */
  retryBackoff: boolean;
  /** Верхняя граница паузы при нарастании, в секундах. */
  retryDelayMaxSeconds?: number;
  /** Сколько задача может выполняться, прежде чем будет считаться зависшей. */
  expireInSeconds: number;
  /** Сколько хранить выполненные задачи. По умолчанию 7 дней. */
  deleteAfterSeconds?: number;
  /** Расписание (cron, 5 полей) и часовой пояс. Включает воркер. */
  schedule?: { cron: string; tz: string };
};

export type QueueRegistry = Record<string, QueueDefinition>;

/** Помощник для вывода типов: схема остаётся точной, а не расширяется до общей. */
export function defineQueue<Schema extends QueueDataSchema>(definition: QueueDefinition<Schema>): QueueDefinition<Schema> {
  return definition;
}

/** Что передаёт вызывающий код в `enqueue`. */
export type QueueInput<R extends QueueRegistry, N extends keyof R> = z.input<R[N]["schema"]>;
/** Что получает обработчик после проверки по схеме. */
export type QueueOutput<R extends QueueRegistry, N extends keyof R> = z.output<R[N]["schema"]>;

export type QueueJob<Data> = {
  id: string;
  name: string;
  data: Data;
  /** Номер повтора: 0 — первая попытка. */
  retryCount: number;
  /** Срабатывает, когда задача превысила срок или воркер останавливается. */
  signal: AbortSignal;
};
