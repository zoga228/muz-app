/**
 * Работа с очередями поверх реестра: создание, постановка задач, обработчики, расписания.
 * Приложение пользуется готовым экземпляром из `./index`; фабрика нужна автотестам,
 * чтобы проверить тот же код на своих очередях.
 */
import { fromPrisma, type PgBoss, type PrismaTransactionLike } from "pg-boss";
import type { z } from "zod";
import type { QueueDefinition, QueueInput, QueueJob, QueueOutput, QueueRegistry } from "./define";

/** Данные задачи не прошли схему очереди. Значения данных в текст ошибки не попадают. */
export class QueueDataError extends Error {
  readonly queue: string;
  readonly issues: ReadonlyArray<{ path: string; message: string }>;

  constructor(queue: string, error: z.ZodError) {
    const issues = error.issues.map((issue) => ({ path: issue.path.join(".") || "(данные)", message: issue.message }));
    super(`Очередь ${queue}: данные задачи не прошли проверку — ${issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")}`);
    this.name = "QueueDataError";
    this.queue = queue;
    this.issues = issues;
  }
}

export type EnqueueOptions = {
  /**
   * Ключ уникальности: пока задача с таким ключом ждёт или выполняется (по политике очереди),
   * вторая не ставится и `enqueue` возвращает `null`. Только для очередей с политикой не `standard`.
   */
  uniqueKey?: string;
  /** Отложенный запуск: момент времени или число секунд от текущего. */
  startAfter?: Date | number;
  /** Чем больше, тем раньше задача будет взята. */
  priority?: number;
  /** Поставить задачу в той же транзакции Prisma, что и запись данных (`prisma.$transaction`). */
  tx?: PrismaTransactionLike;
};

export type WorkOptions = {
  /** Сколько задач обработчик получает за раз. По умолчанию 1: ошибка задевает только одну задачу. */
  batchSize?: number;
  /** Как часто проверять очередь, в секундах (не меньше 0.5). По умолчанию 2. */
  pollingIntervalSeconds?: number;
  /** Сколько обработчиков очереди работает одновременно в этом процессе. По умолчанию 1. */
  concurrency?: number;
};

/** Обработчик получает МАССИВ задач (так устроен pg-boss 12), данные уже проверены по схеме. */
export type QueueHandler<Data> = (jobs: QueueJob<Data>[]) => Promise<void>;

export type QueueClient<R extends QueueRegistry> = {
  /** Создать все очереди реестра. Повторный вызов ничего не ломает. */
  ensureQueues(): Promise<void>;
  /**
   * Поставить задачу. Данные проверяются по схеме ДО постановки (`QueueDataError`).
   * Возвращает id задачи или `null`, если такая задача уже есть (ключ уникальности).
   */
  enqueue<N extends keyof R & string>(name: N, data: QueueInput<R, N>, options?: EnqueueOptions): Promise<string | null>;
  /** Подключить обработчик очереди. Ошибка обработчика помечает задачу неудачной (с повтором по настройкам). */
  work<N extends keyof R & string>(name: N, handler: QueueHandler<QueueOutput<R, N>>, options?: WorkOptions): Promise<void>;
  /** Включить расписания из реестра и снять те, которых в нём больше нет. Только в воркере. */
  applySchedules(): Promise<void>;
  /**
   * Выполнить в этом процессе до `limit` ждущих задач очереди тем же обработчиком, что и воркер.
   * Нужен там, где воркера нет (сайт на Vercel): вебхук сразу разбирает свои события.
   * Задачу забирает кто-то один — сайт или воркер; ошибка помечает её неудачной с повтором.
   * Возвращает число выполненных задач.
   */
  drain<N extends keyof R & string>(name: N, handler: QueueHandler<QueueOutput<R, N>>, options?: { limit?: number; timeoutMs?: number }): Promise<number>;
};

function queueOptions(definition: QueueDefinition) {
  return {
    retryLimit: definition.retryLimit,
    retryDelay: definition.retryDelaySeconds,
    retryBackoff: definition.retryBackoff,
    expireInSeconds: definition.expireInSeconds,
    ...(definition.deleteAfterSeconds !== undefined ? { deleteAfterSeconds: definition.deleteAfterSeconds } : {}),
  };
}

export function createQueueClient<R extends QueueRegistry>(registry: R, getBoss: () => Promise<PgBoss>): QueueClient<R> {
  let ensured: Promise<void> | undefined;

  function definitionOf(name: string): QueueDefinition {
    const definition = Object.hasOwn(registry, name) ? registry[name] : undefined;
    if (!definition) throw new Error(`Очередь ${name} не объявлена в реестре`);
    return definition;
  }

  async function createAll(): Promise<void> {
    const boss = await getBoss();
    for (const [name, definition] of Object.entries(registry)) {
      const options = queueOptions(definition);
      await boss.createQueue(name, {
        ...options,
        policy: definition.policy,
        ...(definition.retryDelayMaxSeconds !== undefined ? { retryDelayMax: definition.retryDelayMaxSeconds } : {}),
      });
      // Очередь могла быть создана раньше с другими настройками: приводим к реестру (политику менять нельзя).
      await boss.updateQueue(name, { ...options, retryDelayMax: definition.retryDelayMaxSeconds ?? null });
    }
  }

  function ensureQueues(): Promise<void> {
    ensured ??= createAll().catch((error: unknown) => {
      ensured = undefined;
      throw error;
    });
    return ensured;
  }

  return {
    ensureQueues,

    async enqueue(name, data, options = {}) {
      const definition = definitionOf(name);
      const parsed = definition.schema.safeParse(data);
      if (!parsed.success) throw new QueueDataError(name, parsed.error);
      if (options.uniqueKey !== undefined) {
        if (options.uniqueKey === "") throw new Error(`Очередь ${name}: пустой ключ уникальности`);
        if (definition.policy === "standard") {
          throw new Error(`Очередь ${name}: ключ уникальности работает только с политикой очереди не standard`);
        }
      }

      await ensureQueues();
      const boss = await getBoss();
      return boss.send(name, parsed.data, {
        ...(options.uniqueKey !== undefined ? { singletonKey: options.uniqueKey } : {}),
        ...(options.startAfter !== undefined ? { startAfter: options.startAfter } : {}),
        ...(options.priority !== undefined ? { priority: options.priority } : {}),
        ...(options.tx ? { db: fromPrisma(options.tx) } : {}),
      });
    },

    async work(name, handler, options = {}) {
      const definition = definitionOf(name);
      await ensureQueues();
      const boss = await getBoss();
      await boss.work<unknown>(
        name,
        {
          batchSize: options.batchSize ?? 1,
          pollingIntervalSeconds: options.pollingIntervalSeconds ?? 2,
          localConcurrency: options.concurrency ?? 1,
        },
        async (jobs) => {
          try {
            const typed = jobs.map((job) => {
              // Задачи по расписанию могут прийти без данных.
              const parsed = definition.schema.safeParse(job.data ?? {});
              if (!parsed.success) throw new QueueDataError(name, parsed.error);
              return { id: job.id, name: job.name, data: parsed.data, retryCount: job.retryCount, signal: job.signal };
            });
            await handler(typed as QueueJob<QueueOutput<R, typeof name>>[]);
          } catch (error) {
            // Данные задач в журнал не пишем: в них могут быть персональные данные.
            const ids = jobs.map((job) => `${job.id} (попытка ${job.retryCount + 1})`).join(", ");
            console.error(`[queue] ${name}: задача ${ids} завершилась ошибкой:`, error);
            throw error;
          }
        },
      );
    },

    async drain(name, handler, options = {}) {
      const definition = definitionOf(name);
      await ensureQueues();
      const boss = await getBoss();
      const jobs = await boss.fetch<unknown>(name, { batchSize: options.limit ?? 10 });
      let done = 0;
      for (const job of jobs) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? definition.expireInSeconds * 1000);
        try {
          const parsed = definition.schema.safeParse(job.data ?? {});
          if (!parsed.success) throw new QueueDataError(name, parsed.error);
          const typed = { id: job.id, name: job.name, data: parsed.data, retryCount: job.retryCount, signal: controller.signal };
          await handler([typed as QueueJob<QueueOutput<R, typeof name>>]);
          await boss.complete(name, job.id);
          done += 1;
        } catch (error) {
          console.error(`[queue] ${name}: задача ${job.id} (попытка ${job.retryCount + 1}) завершилась ошибкой:`, error);
          await boss.fail(name, job.id, { message: error instanceof Error ? error.message : String(error) });
        } finally {
          clearTimeout(timer);
        }
      }
      return done;
    },

    async applySchedules() {
      await ensureQueues();
      const boss = await getBoss();
      for (const [name, definition] of Object.entries(registry)) {
        if (definition.schedule) {
          await boss.schedule(name, definition.schedule.cron, {}, { tz: definition.schedule.tz });
        } else if (await boss.getSchedule(name)) {
          await boss.unschedule(name);
        }
      }
    },
  };
}
