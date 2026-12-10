import { randomUUID } from "node:crypto";
import type { PgBoss } from "pg-boss";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { setClockForTests } from "@/server/clock";
import { prisma } from "@/server/db";
import {
  createQueueClient,
  defineQueue,
  enqueue,
  QUEUE_NAMES,
  QueueDataError,
  QUEUES,
  queueRole,
  registerDueCheck,
  runDueChecks,
  startQueue,
  listDueChecks,
  type QueueJob,
} from "@/server/queue";
import { clearDueChecksForTests } from "@/server/queue/due-checks";
import { HANDLERS } from "@/worker/handlers";
import { INVITATION_RETENTION_DAYS, runCleanup } from "@/worker/handlers/maintenance-cleanup";
import { startWorker, type RunningWorker } from "@/worker/runtime";
import { createWorkspaceWithOwner } from "../setup/factories";

/** Очереди только для тестов: тот же код постановки и выполнения, что у очередей приложения. */
const TEST_QUEUES = {
  "test.echo": defineQueue({
    description: "Обычная очередь",
    schema: z.object({ text: z.string().min(1), times: z.number().int().positive().default(1) }),
    policy: "standard",
    retryLimit: 0,
    retryDelaySeconds: 0,
    retryBackoff: false,
    expireInSeconds: 60,
  }),
  "test.flaky": defineQueue({
    description: "Очередь с повторами",
    schema: z.object({ run: z.string(), failTimes: z.number().int().min(0) }),
    policy: "standard",
    retryLimit: 2,
    retryDelaySeconds: 0,
    retryBackoff: false,
    expireInSeconds: 60,
  }),
  "test.unique": defineQueue({
    description: "Одна задача на ключ",
    schema: z.object({ key: z.string() }),
    policy: "exclusive",
    retryLimit: 0,
    retryDelaySeconds: 0,
    retryBackoff: false,
    expireInSeconds: 60,
  }),
  "test.deferred": defineQueue({
    description: "Отложенный запуск",
    schema: z.object({ id: z.string() }),
    policy: "standard",
    retryLimit: 0,
    retryDelaySeconds: 0,
    retryBackoff: false,
    expireInSeconds: 60,
  }),
};

const testQueue = createQueueClient(TEST_QUEUES, () => startQueue());
const FAST = { pollingIntervalSeconds: 0.5 };

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(condition: () => boolean | Promise<boolean>, what: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await delay(100);
  }
  throw new Error(`Не дождались: ${what}`);
}

async function jobState(boss: PgBoss, queue: string, id: string): Promise<string | undefined> {
  const [job] = await boss.findJobs(queue, { id });
  return job?.state;
}

let worker: RunningWorker;
let boss: PgBoss;

beforeAll(async () => {
  clearDueChecksForTests();
  // Настоящий запуск воркера: очереди приложения, обработчики, расписания.
  worker = await startWorker();
  boss = await startQueue();
  await testQueue.ensureQueues();
  // Схема pgboss переживает запуски тестов — убираем хвосты прошлых прогонов.
  for (const name of [...Object.keys(TEST_QUEUES), ...QUEUE_NAMES]) await boss.deleteAllJobs(name);
});

afterAll(async () => {
  setClockForTests(undefined);
  clearDueChecksForTests();
  // Останавливает pg-boss и закрывает базу; без этого vitest не завершится.
  await worker.stop();
});

afterEach(() => {
  setClockForTests(undefined);
});

describe("очереди: запуск", () => {
  it("воркер запущен в режиме worker и создал все очереди реестра", async () => {
    expect(queueRole()).toBe("worker");
    expect(worker.queues).toEqual(QUEUE_NAMES);
    for (const name of QUEUE_NAMES) {
      const queue = await boss.getQueue(name);
      expect(queue, name).not.toBeNull();
      expect(queue?.policy).toBe(QUEUES[name].policy);
      expect(queue?.retryLimit).toBe(QUEUES[name].retryLimit);
      expect(queue?.expireInSeconds).toBe(QUEUES[name].expireInSeconds);
    }
  });

  it("ensureQueues можно вызывать повторно", async () => {
    await testQueue.ensureQueues();
    await createQueueClient(TEST_QUEUES, () => startQueue()).ensureQueues();
    expect((await boss.getQueue("test.flaky"))?.retryLimit).toBe(2);
  });

  it("у каждой очереди реестра есть обработчик", () => {
    expect(Object.keys(HANDLERS).sort()).toEqual([...QUEUE_NAMES].sort());
  });

  it("расписания включены в часовом поясе Алматы", async () => {
    const schedules = await boss.getSchedules();
    const byName = new Map(schedules.map((schedule) => [schedule.name, schedule]));
    expect(byName.get("system.due-scan")).toMatchObject({ cron: "* * * * *", timezone: "Asia/Almaty" });
    expect(byName.get("maintenance.cleanup")).toMatchObject({ cron: "30 3 * * *", timezone: "Asia/Almaty" });
    // Ночная очистка — в 03:30 по Алматы, то есть в 22:30 UTC предыдущих суток.
    const [next] = boss.previewSchedule("30 3 * * *", { tz: "Asia/Almaty", from: new Date("2026-12-05T00:00:00Z"), count: 1 });
    expect(next.toISOString()).toBe("2026-12-05T22:30:00.000Z");
  });

  it("повторный startQueue возвращает тот же экземпляр, а не создаёт второе подключение", async () => {
    expect(await startQueue()).toBe(boss);
    expect(await startQueue({ role: "worker" })).toBe(boss);
    expect(await startQueue({ role: "web" })).toBe(boss);
  });
});

describe("очереди: постановка и выполнение", () => {
  it("задача ставится и выполняется; обработчик получает массив задач с проверенными данными", async () => {
    const received: Array<QueueJob<{ text: string; times: number }>[]> = [];
    await testQueue.work(
      "test.echo",
      async (jobs) => {
        received.push(jobs);
      },
      FAST,
    );

    const id = await testQueue.enqueue("test.echo", { text: "привет" });
    expect(id).toEqual(expect.any(String));

    await waitFor(() => received.length === 1, "обработчик test.echo");
    expect(Array.isArray(received[0])).toBe(true);
    expect(received[0]).toHaveLength(1);
    const [job] = received[0];
    expect(job.id).toBe(id);
    expect(job.name).toBe("test.echo");
    // Значение по умолчанию из схемы подставлено.
    expect(job.data).toEqual({ text: "привет", times: 1 });
    expect(job.retryCount).toBe(0);
    expect(job.signal).toBeInstanceOf(AbortSignal);

    await waitFor(async () => (await jobState(boss, "test.echo", id!)) === "completed", "завершение задачи");
  });

  it("данные, не прошедшие схему, отклоняются до постановки", async () => {
    const before = (await boss.findJobs("test.echo")).length;

    const bad: unknown[] = [{}, { text: "" }, { text: 5 }, { text: "ок", times: 0 }, { text: "ок", times: 1.5 }, null, "строка"];
    for (const data of bad) {
      await expect(testQueue.enqueue("test.echo", data as never)).rejects.toBeInstanceOf(QueueDataError);
    }
    expect((await boss.findJobs("test.echo")).length).toBe(before);

    const error = await testQueue.enqueue("test.echo", { text: 5, secret: "не должно попасть в ошибку" } as never).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(QueueDataError);
    expect((error as QueueDataError).queue).toBe("test.echo");
    expect((error as QueueDataError).issues[0].path).toBe("text");
    expect((error as QueueDataError).message).not.toContain("не должно попасть в ошибку");
  });

  it("неизвестная очередь — ошибка", async () => {
    await expect(testQueue.enqueue("test.missing" as never, {} as never)).rejects.toThrow(/не объявлена/);
    await expect(testQueue.enqueue("constructor" as never, {} as never)).rejects.toThrow(/не объявлена/);
    await expect(enqueue("test.echo" as never, {} as never)).rejects.toThrow(/не объявлена/);
  });

  it("задача повторяется после ошибки и завершается успешно", async () => {
    const attempts = new Map<string, number[]>();
    await testQueue.work(
      "test.flaky",
      async (jobs) => {
        for (const job of jobs) {
          const seen = attempts.get(job.data.run) ?? [];
          seen.push(job.retryCount);
          attempts.set(job.data.run, seen);
          if (job.retryCount < job.data.failTimes) throw new Error("временный сбой");
        }
      },
      FAST,
    );

    const run = randomUUID();
    const id = await testQueue.enqueue("test.flaky", { run, failTimes: 1 });
    await waitFor(async () => (await jobState(boss, "test.flaky", id!)) === "completed", "успех после повтора");
    expect(attempts.get(run)).toEqual([0, 1]);
  });

  it("после исчерпания повторов задача остаётся неудачной, а процесс жив", async () => {
    const run = randomUUID();
    const id = await testQueue.enqueue("test.flaky", { run, failTimes: 99 });
    await waitFor(async () => (await jobState(boss, "test.flaky", id!)) === "failed", "окончательный отказ", 20_000);

    const [job] = await boss.findJobs("test.flaky", { id: id! });
    // Первая попытка и два повтора (retryLimit: 2).
    expect(job.retryCount).toBe(2);
    expect(JSON.stringify(job.output)).toContain("временный сбой");

    // Очередь продолжает работать после сбоев.
    const next = await testQueue.enqueue("test.flaky", { run: randomUUID(), failTimes: 0 });
    await waitFor(async () => (await jobState(boss, "test.flaky", next!)) === "completed", "следующая задача");
  });

  it("задача с данными не по схеме (положенная в обход enqueue) не доходит до обработчика", async () => {
    let called = 0;
    const strict = createQueueClient(
      { "test.deferred": { ...TEST_QUEUES["test.deferred"], schema: z.object({ id: z.string().uuid() }) } },
      () => startQueue(),
    );
    await strict.work(
      "test.deferred",
      async () => {
        called += 1;
      },
      FAST,
    );
    const id = await boss.send("test.deferred", { id: "не uuid" });
    await waitFor(async () => (await jobState(boss, "test.deferred", id!)) === "failed", "отказ задачи с плохими данными");
    expect(called).toBe(0);
    await boss.offWork("test.deferred");
  });
});

describe("очереди: ключ уникальности и отложенный запуск", () => {
  it("ключ уникальности не даёт поставить вторую такую же задачу", async () => {
    // Обработчика у очереди пока нет: задачи остаются в ожидании.
    const key = `conversation:${randomUUID()}`;
    const first = await testQueue.enqueue("test.unique", { key }, { uniqueKey: key });
    const second = await testQueue.enqueue("test.unique", { key }, { uniqueKey: key });
    const third = await testQueue.enqueue("test.unique", { key }, { uniqueKey: key });
    expect(first).toEqual(expect.any(String));
    expect(second).toBeNull();
    expect(third).toBeNull();

    // Другой ключ — другая задача.
    const otherKey = `conversation:${randomUUID()}`;
    const other = await testQueue.enqueue("test.unique", { key: otherKey }, { uniqueKey: otherKey });
    expect(other).toEqual(expect.any(String));

    const queued = await boss.findJobs("test.unique", { key });
    expect(queued).toHaveLength(1);

    // После выполнения первой ключ снова свободен.
    const done: string[] = [];
    await testQueue.work(
      "test.unique",
      async (jobs) => {
        for (const job of jobs) done.push(job.data.key);
      },
      FAST,
    );
    await waitFor(() => done.includes(key) && done.includes(otherKey), "выполнение задач с ключами");
    await waitFor(async () => (await jobState(boss, "test.unique", first!)) === "completed", "завершение первой задачи");
    const again = await testQueue.enqueue("test.unique", { key }, { uniqueKey: key });
    expect(again).toEqual(expect.any(String));
  });

  it("одновременная постановка с одним ключом создаёт одну задачу", async () => {
    await boss.offWork("test.unique");
    const key = `burst:${randomUUID()}`;
    const ids = await Promise.all(Array.from({ length: 10 }, () => testQueue.enqueue("test.unique", { key }, { uniqueKey: key })));
    expect(ids.filter((id) => id !== null)).toHaveLength(1);
    await boss.deleteAllJobs("test.unique");
  });

  it("ключ уникальности в очереди без политики уникальности — ошибка программиста", async () => {
    await expect(testQueue.enqueue("test.echo", { text: "x" }, { uniqueKey: "k" })).rejects.toThrow(/ключ уникальности/);
    await expect(testQueue.enqueue("test.unique", { key: "k" }, { uniqueKey: "" })).rejects.toThrow(/пустой ключ/);
  });

  it("отложенная задача не выполняется раньше срока", async () => {
    const done: string[] = [];
    await testQueue.work(
      "test.deferred",
      async (jobs) => {
        for (const job of jobs) done.push(job.data.id);
      },
      FAST,
    );
    const later = randomUUID();
    const soon = randomUUID();
    await testQueue.enqueue("test.deferred", { id: later }, { startAfter: 3 });
    await testQueue.enqueue("test.deferred", { id: soon });

    await waitFor(() => done.includes(soon), "обычная задача");
    await delay(1000);
    expect(done).not.toContain(later);
    await waitFor(() => done.includes(later), "отложенная задача", 10_000);

    const far = await testQueue.enqueue("test.deferred", { id: randomUUID() }, { startAfter: new Date(Date.now() + 60 * 60 * 1000) });
    const [job] = await boss.findJobs("test.deferred", { id: far! });
    expect(job.state).toBe("created");
    expect(job.startAfter.getTime()).toBeGreaterThan(Date.now() + 50 * 60 * 1000);
    await boss.deleteJob("test.deferred", far!);
  });

  it("задача, поставленная в транзакции, появляется только после её фиксации", async () => {
    const committed = randomUUID();
    const rolledBack = randomUUID();

    await prisma.$transaction(async (tx) => {
      await testQueue.enqueue("test.unique", { key: committed }, { uniqueKey: committed, tx });
    });
    await expect(
      prisma.$transaction(async (tx) => {
        await testQueue.enqueue("test.unique", { key: rolledBack }, { uniqueKey: rolledBack, tx });
        throw new Error("откат");
      }),
    ).rejects.toThrow("откат");

    expect(await boss.findJobs("test.unique", { key: committed })).toHaveLength(1);
    expect(await boss.findJobs("test.unique", { key: rolledBack })).toHaveLength(0);
    await boss.deleteAllJobs("test.unique");
  });
});

describe("system.due-scan: проверки «что пора выполнить»", () => {
  afterEach(() => {
    clearDueChecksForTests();
  });

  it("на этапе 2 список проверок пуст и запуск ничего не делает", async () => {
    expect(listDueChecks()).toEqual([]);
    expect(await runDueChecks({ now: new Date() })).toEqual([]);
  });

  it("вызывает все зарегистрированные проверки и переживает падение одной из них", async () => {
    const calls: Array<{ name: string; now: Date }> = [];
    registerDueCheck("first", async ({ now }) => {
      calls.push({ name: "first", now });
    });
    registerDueCheck("broken", async () => {
      throw new Error("проверка сломалась");
    });
    registerDueCheck("last", async ({ now }) => {
      calls.push({ name: "last", now });
    });

    const at = new Date("2026-12-05T10:00:00Z");
    const results = await runDueChecks({ now: at });

    expect(calls.map((call) => call.name)).toEqual(["first", "last"]);
    expect(calls.every((call) => call.now.getTime() === at.getTime())).toBe(true);
    expect(results.map((result) => [result.name, result.ok])).toEqual([
      ["first", true],
      ["broken", false],
      ["last", true],
    ]);
    expect((results[1].error as Error).message).toBe("проверка сломалась");
  });

  it("повторная регистрация того же имени запрещена", () => {
    registerDueCheck("once", async () => {});
    expect(() => registerDueCheck("once", async () => {})).toThrow(/уже зарегистрирована/);
    expect(() => registerDueCheck(" ", async () => {})).toThrow();
  });

  it("задача из очереди запускает проверки с временем из общих часов и не падает из-за сломанной", async () => {
    const fixed = new Date("2027-01-15T07:30:00Z");
    setClockForTests(fixed);
    const seen: Date[] = [];
    registerDueCheck("broken", async () => {
      throw new Error("проверка сломалась");
    });
    registerDueCheck("followups", async ({ now }) => {
      seen.push(now);
    });

    // Расписание могло поставить такую же задачу само — тогда enqueue вернёт null, и это нормально.
    await enqueue("system.due-scan", {});
    await waitFor(() => seen.length > 0, "запуск проверки из очереди");
    expect(seen[0].getTime()).toBe(fixed.getTime());

    await waitFor(async () => {
      const jobs = await boss.findJobs("system.due-scan");
      return jobs.some((job) => job.state === "completed");
    }, "задача due-scan завершена успешно");
    const jobs = await boss.findJobs("system.due-scan");
    expect(jobs.some((job) => job.state === "failed")).toBe(false);
  });

  it("повторная постановка due-scan, пока первая ждёт, не создаёт вторую задачу", async () => {
    await boss.offWork("system.due-scan");
    await boss.deleteAllJobs("system.due-scan");
    const ids = await Promise.all([enqueue("system.due-scan", {}), enqueue("system.due-scan", {}), enqueue("system.due-scan", {})]);
    expect(ids.filter((id) => id !== null).length).toBeLessThanOrEqual(1);
    const waiting = (await boss.findJobs("system.due-scan")).filter((job) => job.state === "created");
    expect(waiting).toHaveLength(1);
    await boss.deleteAllJobs("system.due-scan");
  });
});

describe("maintenance.cleanup: ночная очистка", () => {
  const NOW = new Date("2026-12-05T22:30:00Z");
  const days = (count: number): Date => new Date(NOW.getTime() - count * 24 * 60 * 60 * 1000);
  const minutes = (count: number): Date => new Date(NOW.getTime() + count * 60 * 1000);

  async function verification(label: string, expiresAt: Date): Promise<string> {
    const id = `cleanup-${label}-${randomUUID()}`;
    await prisma.verification.create({ data: { id, identifier: `cleanup:${label}`, value: "x", expiresAt } });
    return id;
  }

  it("удаляет только истёкшие коды и только старые истёкшие или отозванные приглашения", async () => {
    setClockForTests(NOW);
    const a = await createWorkspaceWithOwner();
    const b = await createWorkspaceWithOwner();

    const expiredCode = await verification("expired", minutes(-1));
    const longExpiredCode = await verification("long-expired", days(90));
    const liveCode = await verification("live", minutes(1));
    const farCode = await verification("far", days(-7));

    const invite = (workspaceId: string, invitedById: string, label: string, fields: { expiresAt: Date; acceptedAt?: Date; revokedAt?: Date }) =>
      prisma.invitation.create({
        data: { workspaceId, invitedById, email: `${label}-${randomUUID()}@example.test`, tokenHash: randomUUID(), ...fields },
      });
    const inA = (label: string, fields: Parameters<typeof invite>[3]) => invite(a.workspace.id, a.user.id, label, fields);

    const keep = {
      pending: await inA("pending", { expiresAt: minutes(60 * 24 * 3) }),
      expiredRecently: await inA("expired-recently", { expiresAt: days(29) }),
      expiredJustUnderLimit: await inA("expired-under", { expiresAt: new Date(days(INVITATION_RETENTION_DAYS).getTime() + 1000) }),
      revokedRecently: await inA("revoked-recently", { expiresAt: days(-5), revokedAt: days(10) }),
      revokedRecentlyExpiredLongAgo: await inA("revoked-recently-old", { expiresAt: days(60), revokedAt: days(2) }),
      acceptedLongAgo: await inA("accepted", { expiresAt: days(200), acceptedAt: days(205) }),
      otherWorkspacePending: await invite(b.workspace.id, b.user.id, "b-pending", { expiresAt: minutes(60) }),
    };
    const remove = {
      expiredLongAgo: await inA("expired-old", { expiresAt: days(31) }),
      expiredJustOverLimit: await inA("expired-over", { expiresAt: new Date(days(INVITATION_RETENTION_DAYS).getTime() - 1000) }),
      revokedLongAgo: await inA("revoked-old", { expiresAt: days(-5), revokedAt: days(45) }),
      revokedAndExpiredLongAgo: await inA("revoked-expired-old", { expiresAt: days(100), revokedAt: days(99) }),
      otherWorkspaceExpired: await invite(b.workspace.id, b.user.id, "b-expired", { expiresAt: days(40) }),
    };

    const result = await runCleanup();
    expect(result.invitations).toBe(Object.keys(remove).length);
    expect(result.verifications).toBeGreaterThanOrEqual(2);

    const codes = await prisma.verification.findMany({ where: { id: { in: [expiredCode, longExpiredCode, liveCode, farCode] } } });
    expect(codes.map((code) => code.id).sort()).toEqual([liveCode, farCode].sort());

    const left = await prisma.invitation.findMany({ where: { workspaceId: { in: [a.workspace.id, b.workspace.id] } }, select: { id: true } });
    expect(left.map((row) => row.id).sort()).toEqual(
      Object.values(keep)
        .map((row) => row.id)
        .sort(),
    );

    // Повторный запуск ничего не удаляет.
    expect(await runCleanup()).toEqual({ verifications: 0, invitations: 0 });
    expect(await prisma.invitation.count({ where: { workspaceId: { in: [a.workspace.id, b.workspace.id] } } })).toBe(Object.keys(keep).length);
    // Сами воркспейсы и участники на месте.
    expect(await prisma.membership.count({ where: { workspaceId: { in: [a.workspace.id, b.workspace.id] } } })).toBe(2);
  });

  it("опирается на общие часы: то же приглашение удаляется, когда «сейчас» сдвинуто вперёд", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    const invitation = await prisma.invitation.create({
      data: { workspaceId: workspace.id, invitedById: user.id, email: `later-${randomUUID()}@example.test`, tokenHash: randomUUID(), expiresAt: NOW },
    });
    const code = await verification("clock", NOW);

    setClockForTests(new Date(NOW.getTime() + 29 * 24 * 60 * 60 * 1000));
    await runCleanup();
    expect(await prisma.invitation.findUnique({ where: { id: invitation.id } })).not.toBeNull();
    // Код подтверждения истёк — он удаляется сразу, без 30 дней ожидания.
    expect(await prisma.verification.findUnique({ where: { id: code } })).toBeNull();

    setClockForTests(new Date(NOW.getTime() + 31 * 24 * 60 * 60 * 1000));
    await runCleanup();
    expect(await prisma.invitation.findUnique({ where: { id: invitation.id } })).toBeNull();
  });

  it("выполняется как задача очереди", async () => {
    const { workspace, user } = await createWorkspaceWithOwner();
    const old = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
    const invitation = await prisma.invitation.create({
      data: { workspaceId: workspace.id, invitedById: user.id, email: `job-${randomUUID()}@example.test`, tokenHash: randomUUID(), expiresAt: old },
    });

    const id = await enqueue("maintenance.cleanup", {});
    expect(id).toEqual(expect.any(String));
    await waitFor(async () => (await jobState(boss, "maintenance.cleanup", id!)) === "completed", "задача очистки");
    expect(await prisma.invitation.findUnique({ where: { id: invitation.id } })).toBeNull();
  });
});
