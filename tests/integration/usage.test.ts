import { afterAll, afterEach, describe, expect, it } from "vitest";
import { PLANS, USAGE_METRICS } from "@/config/plans";
import { setClockForTests } from "@/server/clock";
import { disconnectDb, prisma } from "@/server/db";
import { getPeriodicUsage, getUsageState, getUsageSummary, hasCapacity, recordUsage } from "@/server/usage";
import { createTestWorkspace } from "../setup/factories";

const iso = (value: string): Date => new Date(value);

async function workspaceIn(timezone: string, plan = "start") {
  const workspace = await createTestWorkspace({ plan });
  return prisma.workspace.update({ where: { id: workspace.id }, data: { timezone } });
}

afterEach(() => {
  setClockForTests(undefined);
});

afterAll(async () => {
  await disconnectDb();
});

describe("recordUsage", () => {
  it("возвращает новое значение счётчика и копит его", async () => {
    const workspace = await createTestWorkspace();
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(0);
    expect(await recordUsage(workspace.id, "agent_messages")).toBe(1);
    expect(await recordUsage(workspace.id, "agent_messages")).toBe(2);
    expect(await recordUsage(workspace.id, "agent_messages", 5)).toBe(7);
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(7);
    // Метрики считаются независимо.
    expect(await recordUsage(workspace.id, "voice_minutes", 3)).toBe(3);
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(7);
  });

  it("атомарность: 50 одновременных вызовов дают ровно 50", async () => {
    const workspace = await createTestWorkspace();
    const values = await Promise.all(Array.from({ length: 50 }, () => recordUsage(workspace.id, "agent_messages")));

    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(50);
    // Каждый вызов увидел своё значение: от 1 до 50 без пропусков и повторов.
    expect([...values].sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_unused, index) => index + 1));
    // И всё это — одна строка счётчика, а не пятьдесят.
    expect(await prisma.usageCounter.count({ where: { workspaceId: workspace.id } })).toBe(1);
  });

  it("атомарность при разном количестве за вызов и двух метриках сразу", async () => {
    const workspace = await createTestWorkspace();
    await Promise.all([
      ...Array.from({ length: 20 }, () => recordUsage(workspace.id, "agent_messages", 3)),
      ...Array.from({ length: 20 }, () => recordUsage(workspace.id, "voice_minutes", 2)),
    ]);
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(60);
    expect(await getPeriodicUsage(workspace.id, "voice_minutes")).toBe(40);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("количество %s отклоняется и счётчик не меняется", async (amount) => {
    const workspace = await createTestWorkspace();
    await expect(recordUsage(workspace.id, "agent_messages", amount)).rejects.toThrow();
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(0);
  });

  it("несуществующий воркспейс — ошибка, запись не создаётся", async () => {
    await expect(recordUsage("нет-такого-воркспейса", "agent_messages")).rejects.toThrow();
    expect(await prisma.usageCounter.count({ where: { workspaceId: "нет-такого-воркспейса" } })).toBe(0);
  });
});

describe("изоляция воркспейсов", () => {
  it("расход одного воркспейса не виден в другом", async () => {
    const a = await createTestWorkspace();
    const b = await createTestWorkspace();
    await recordUsage(a.id, "agent_messages", 10);
    await recordUsage(b.id, "agent_messages", 3);
    await recordUsage(a.id, "voice_minutes", 4);

    expect(await getPeriodicUsage(a.id, "agent_messages")).toBe(10);
    expect(await getPeriodicUsage(b.id, "agent_messages")).toBe(3);
    expect(await getPeriodicUsage(b.id, "voice_minutes")).toBe(0);

    const summaryB = await getUsageSummary(b.id);
    expect(summaryB.find((state) => state.metric === "agent_messages")?.used).toBe(3);
    expect(summaryB.find((state) => state.metric === "voice_minutes")?.used).toBe(0);
  });

  it("исчерпанный лимит одного воркспейса не мешает другому", async () => {
    const a = await createTestWorkspace();
    const b = await createTestWorkspace();
    await recordUsage(a.id, "voice_minutes", PLANS.start.limits.voice_minutes!);
    expect(await hasCapacity(a.id, "voice_minutes")).toBe(false);
    expect(await hasCapacity(b.id, "voice_minutes")).toBe(true);
  });
});

describe("getUsageSummary и getUsageState", () => {
  it("возвращает все метрики тарифа по порядку", async () => {
    const workspace = await createTestWorkspace();
    await recordUsage(workspace.id, "agent_messages", 800);
    await recordUsage(workspace.id, "voice_minutes", 30);

    const summary = await getUsageSummary(workspace.id, { documents: 2, channels: 2 });
    expect(summary.map((state) => state.metric)).toEqual([...USAGE_METRICS]);
    const byMetric = Object.fromEntries(summary.map((state) => [state.metric, state]));
    const limits = PLANS.start.limits;

    expect(byMetric.agent_messages).toMatchObject({ used: 800, limit: limits.agent_messages, status: "warning" });
    expect(byMetric.voice_minutes).toMatchObject({ used: 30, limit: limits.voice_minutes, status: "exceeded" });
    expect(byMetric.documents).toMatchObject({ used: 2, limit: limits.documents, status: "ok" });
    expect(byMetric.channels).toMatchObject({ used: 2, limit: limits.channels, status: "exceeded" });
  });

  it("без расхода и без текущих количеств — нули", async () => {
    const workspace = await createTestWorkspace();
    const summary = await getUsageSummary(workspace.id);
    expect(summary).toHaveLength(USAGE_METRICS.length);
    for (const state of summary) expect(state).toMatchObject({ used: 0, status: "ok" });
  });

  it("лимиты берутся из тарифа воркспейса; у тарифа без лимитов доли нет", async () => {
    const business = await createTestWorkspace({ plan: "business" });
    const enterprise = await createTestWorkspace({ plan: "enterprise" });
    await recordUsage(business.id, "agent_messages", 1000);
    await recordUsage(enterprise.id, "agent_messages", 1_000_000);

    expect(await getUsageState(business.id, "agent_messages")).toMatchObject({
      used: 1000,
      limit: PLANS.business.limits.agent_messages,
      status: "ok",
    });
    expect(await getUsageState(enterprise.id, "agent_messages")).toEqual({
      metric: "agent_messages",
      used: 1_000_000,
      limit: null,
      ratio: null,
      status: "ok",
    });
    for (const state of await getUsageSummary(enterprise.id, { documents: 10_000, channels: 500 })) {
      expect(state.limit).toBeNull();
      expect(state.status).toBe("ok");
    }
  });

  it("неизвестный тариф в базе трактуется как тариф по умолчанию", async () => {
    const workspace = await createTestWorkspace({ plan: "legacy-plan" });
    const state = await getUsageState(workspace.id, "agent_messages");
    expect(state.limit).toBe(PLANS.start.limits.agent_messages);
  });

  it("для метрик «сколько есть сейчас» используется переданное количество, а не счётчик", async () => {
    const workspace = await createTestWorkspace();
    expect(await getUsageState(workspace.id, "documents", 4)).toMatchObject({ used: 4, status: "warning" });
    expect(await getUsageState(workspace.id, "documents")).toMatchObject({ used: 0, status: "ok" });
    // Для метрик за период переданное количество не учитывается.
    expect(await getUsageState(workspace.id, "agent_messages", 999)).toMatchObject({ used: 0 });
  });
});

describe("hasCapacity на границе лимита", () => {
  it("метрика за период: до лимита можно, ровно на лимите — нельзя", async () => {
    const workspace = await createTestWorkspace();
    const limit = PLANS.start.limits.voice_minutes!;

    await recordUsage(workspace.id, "voice_minutes", limit - 2);
    expect(await hasCapacity(workspace.id, "voice_minutes")).toBe(true);
    expect(await hasCapacity(workspace.id, "voice_minutes", 2)).toBe(true);
    expect(await hasCapacity(workspace.id, "voice_minutes", 3)).toBe(false);

    await recordUsage(workspace.id, "voice_minutes");
    // Остался ровно один: одну минуту ещё можно, две — уже нет.
    expect(await hasCapacity(workspace.id, "voice_minutes", 1)).toBe(true);
    expect(await hasCapacity(workspace.id, "voice_minutes", 2)).toBe(false);
    expect((await getUsageState(workspace.id, "voice_minutes")).status).toBe("warning");

    await recordUsage(workspace.id, "voice_minutes");
    expect(await hasCapacity(workspace.id, "voice_minutes")).toBe(false);
    expect((await getUsageState(workspace.id, "voice_minutes")).status).toBe("exceeded");

    // Учёт не блокирует запись сверх лимита (звонок уже состоялся) — но ёмкости по-прежнему нет.
    expect(await recordUsage(workspace.id, "voice_minutes", 5)).toBe(limit + 5);
    expect(await hasCapacity(workspace.id, "voice_minutes")).toBe(false);
  });

  it("сообщения агента: 999 из 1000 — можно, 1000 из 1000 — нельзя", async () => {
    const workspace = await createTestWorkspace();
    const limit = PLANS.start.limits.agent_messages!;
    await recordUsage(workspace.id, "agent_messages", limit - 1);
    expect(await hasCapacity(workspace.id, "agent_messages")).toBe(true);
    await recordUsage(workspace.id, "agent_messages");
    expect(await hasCapacity(workspace.id, "agent_messages")).toBe(false);
  });

  it("метрика «сколько есть сейчас»: решает переданное количество", async () => {
    const workspace = await createTestWorkspace();
    const documents = PLANS.start.limits.documents!;
    const channels = PLANS.start.limits.channels!;

    expect(await hasCapacity(workspace.id, "documents", 1, documents - 1)).toBe(true);
    expect(await hasCapacity(workspace.id, "documents", 1, documents)).toBe(false);
    expect(await hasCapacity(workspace.id, "documents", 2, documents - 1)).toBe(false);
    expect(await hasCapacity(workspace.id, "channels", 1, channels - 1)).toBe(true);
    expect(await hasCapacity(workspace.id, "channels", 1, channels)).toBe(false);
  });

  it("тариф без лимитов — ёмкость есть всегда", async () => {
    const workspace = await createTestWorkspace({ plan: "enterprise" });
    await recordUsage(workspace.id, "agent_messages", 500_000);
    expect(await hasCapacity(workspace.id, "agent_messages", 1_000_000)).toBe(true);
    expect(await hasCapacity(workspace.id, "channels", 1, 10_000)).toBe(true);
  });
});

describe("смена месяца по часовому поясу воркспейса", () => {
  it("Asia/Almaty: сообщение в 23:30 UTC 31-го числа относится уже к следующему месяцу", async () => {
    const workspace = await workspaceIn("Asia/Almaty");

    // 31 декабря, 18:30 UTC = 23:30 по Алматы: ещё декабрь.
    setClockForTests(iso("2026-12-31T18:30:00Z"));
    expect(await recordUsage(workspace.id, "agent_messages", 7)).toBe(7);
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(7);

    // 31 декабря, 23:30 UTC = 04:30 1 января по Алматы: новый месяц, счётчик с нуля.
    setClockForTests(iso("2026-12-31T23:30:00Z"));
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(0);
    expect(await recordUsage(workspace.id, "agent_messages")).toBe(1);
    expect((await getUsageState(workspace.id, "agent_messages")).used).toBe(1);

    // 1 января по UTC — тот же январь по Алматы: счётчик продолжается.
    setClockForTests(iso("2027-01-01T00:30:00Z"));
    expect(await recordUsage(workspace.id, "agent_messages")).toBe(2);

    const counters = await prisma.usageCounter.findMany({
      where: { workspaceId: workspace.id, metric: "agent_messages" },
      orderBy: { periodStart: "asc" },
    });
    expect(counters.map((counter) => [counter.periodStart.toISOString(), counter.value])).toEqual([
      ["2026-11-30T19:00:00.000Z", 7],
      ["2026-12-31T19:00:00.000Z", 2],
    ]);

    // Декабрьский расход никуда не делся: если вернуть часы назад, он на месте.
    setClockForTests(iso("2026-12-15T12:00:00Z"));
    expect(await getPeriodicUsage(workspace.id, "agent_messages")).toBe(7);
  });

  it("граница месяца — ровно в полночь по Алматы (19:00 UTC)", async () => {
    const workspace = await workspaceIn("Asia/Almaty");

    setClockForTests(iso("2026-06-30T18:59:59.999Z"));
    await recordUsage(workspace.id, "voice_minutes", 10);
    setClockForTests(iso("2026-06-30T19:00:00.000Z"));
    expect(await getPeriodicUsage(workspace.id, "voice_minutes")).toBe(0);
    expect(await recordUsage(workspace.id, "voice_minutes", 4)).toBe(4);

    const summary = await getUsageSummary(workspace.id);
    expect(summary.find((state) => state.metric === "voice_minutes")?.used).toBe(4);
  });

  it("исчерпанный лимит восстанавливается с началом нового месяца", async () => {
    const workspace = await workspaceIn("Asia/Almaty");
    setClockForTests(iso("2026-09-30T18:00:00Z"));
    await recordUsage(workspace.id, "voice_minutes", PLANS.start.limits.voice_minutes!);
    expect(await hasCapacity(workspace.id, "voice_minutes")).toBe(false);

    setClockForTests(iso("2026-09-30T19:00:00Z"));
    expect(await hasCapacity(workspace.id, "voice_minutes")).toBe(true);
    expect((await getUsageState(workspace.id, "voice_minutes")).status).toBe("ok");
  });

  it("у воркспейсов в разных поясах месяц сменяется в разное время", async () => {
    const almaty = await workspaceIn("Asia/Almaty");
    const utc = await workspaceIn("UTC");
    const newYork = await workspaceIn("America/New_York");

    // 31 декабря 23:30 UTC: в Алматы январь, в UTC и Нью-Йорке ещё декабрь.
    setClockForTests(iso("2026-12-31T23:30:00Z"));
    for (const workspace of [almaty, utc, newYork]) await recordUsage(workspace.id, "agent_messages");

    const periodOf = async (workspaceId: string): Promise<string> => {
      const counter = await prisma.usageCounter.findFirstOrThrow({ where: { workspaceId } });
      return counter.periodStart.toISOString();
    };
    expect(await periodOf(almaty.id)).toBe("2026-12-31T19:00:00.000Z");
    expect(await periodOf(utc.id)).toBe("2026-12-01T00:00:00.000Z");
    expect(await periodOf(newYork.id)).toBe("2026-12-01T05:00:00.000Z");

    // 1 января 02:00 UTC: в UTC тоже январь, в Нью-Йорке всё ещё декабрь.
    setClockForTests(iso("2027-01-01T02:00:00Z"));
    expect(await getPeriodicUsage(almaty.id, "agent_messages")).toBe(1);
    expect(await getPeriodicUsage(utc.id, "agent_messages")).toBe(0);
    expect(await getPeriodicUsage(newYork.id, "agent_messages")).toBe(1);
  });
});
