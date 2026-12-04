/**
 * Учёт использования и лимиты тарифа — одна точка для всего продукта.
 *
 * Каждый этап вызывает `recordUsage` там, где возникает расход (сообщение агента, минута голоса),
 * и `hasCapacity` перед действием, которое тариф может запретить. Числа лимитов — в `src/config/plans.ts`.
 * Тестовые диалоги (тестовый чат, симулятор) в учёт не попадают — вызывающий код их просто не записывает.
 */
import { randomUUID } from "node:crypto";
import {
  getPlan,
  PERIODIC_METRICS,
  USAGE_METRICS,
  USAGE_WARNING_RATIO,
  type PeriodicMetric,
  type UsageMetric,
} from "@/config/plans";
import { now, startOfMonthInTimeZone } from "@/server/clock";
import { prisma } from "@/server/db";
import { tenantDb } from "@/server/db/tenant";

export type UsageStatus = "ok" | "warning" | "exceeded";

export type UsageState = {
  metric: UsageMetric;
  used: number;
  /** `null` — без лимита. */
  limit: number | null;
  /** Доля лимита от 0 и выше; `null`, если лимита нет. */
  ratio: number | null;
  status: UsageStatus;
};

/** Количество «сейчас» для метрик, которые не копятся за месяц (документы, каналы). */
export type CurrentCounts = Partial<Record<Exclude<UsageMetric, PeriodicMetric>, number>>;

function isPeriodic(metric: UsageMetric): metric is PeriodicMetric {
  return (PERIODIC_METRICS as readonly string[]).includes(metric);
}

async function workspacePlanAndZone(workspaceId: string): Promise<{ plan: string; timezone: string }> {
  const workspace = await tenantDb(workspaceId).workspace.findFirst({ select: { plan: true, timezone: true } });
  if (!workspace) throw new Error("Воркспейс не найден");
  return workspace;
}

export function toUsageState(metric: UsageMetric, used: number, limit: number | null): UsageState {
  if (limit === null) return { metric, used, limit, ratio: null, status: "ok" };
  const ratio = limit === 0 ? (used > 0 ? Number.POSITIVE_INFINITY : 1) : used / limit;
  const status: UsageStatus = used >= limit ? "exceeded" : ratio >= USAGE_WARNING_RATIO ? "warning" : "ok";
  return { metric, used, limit, ratio, status };
}

/**
 * Записать расход. Возвращает новое значение счётчика за текущий месяц.
 * Увеличение атомарное: два одновременных вызова не теряют друг друга.
 */
export async function recordUsage(workspaceId: string, metric: PeriodicMetric, amount = 1): Promise<number> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("recordUsage: amount должен быть целым числом больше нуля");
  const { timezone } = await workspacePlanAndZone(workspaceId);
  const periodStart = startOfMonthInTimeZone(now(), timezone);
  // Сырой SQL нужен ради атомарного «вставить или прибавить»; условие по воркспейсу задано явно.
  const rows = await prisma.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "UsageCounter" ("id", "workspaceId", "metric", "periodStart", "value", "updatedAt")
    VALUES (${randomUUID()}, ${workspaceId}, ${metric}, ${periodStart}, ${amount}, NOW())
    ON CONFLICT ("workspaceId", "metric", "periodStart")
    DO UPDATE SET "value" = "UsageCounter"."value" + ${amount}, "updatedAt" = NOW()
    RETURNING "value"`;
  return rows[0].value;
}

/** Сколько израсходовано за текущий месяц. */
export async function getPeriodicUsage(workspaceId: string, metric: PeriodicMetric): Promise<number> {
  const { timezone } = await workspacePlanAndZone(workspaceId);
  const periodStart = startOfMonthInTimeZone(now(), timezone);
  const counter = await tenantDb(workspaceId).usageCounter.findFirst({ where: { metric, periodStart }, select: { value: true } });
  return counter?.value ?? 0;
}

/**
 * Состояние одной метрики. Для метрик «сколько есть сейчас» (документы, каналы)
 * вызывающий код передаёт текущее количество сам.
 */
export async function getUsageState(workspaceId: string, metric: UsageMetric, currentCount = 0): Promise<UsageState> {
  const { plan } = await workspacePlanAndZone(workspaceId);
  const limit = getPlan(plan).limits[metric];
  const used = isPeriodic(metric) ? await getPeriodicUsage(workspaceId, metric) : currentCount;
  return toUsageState(metric, used, limit);
}

/**
 * Можно ли выполнить действие, которое израсходует ещё `amount` единиц.
 * При 100 % лимита — нельзя (агент перестаёт отвечать, новый документ или канал не добавляется).
 */
export async function hasCapacity(workspaceId: string, metric: UsageMetric, amount = 1, currentCount = 0): Promise<boolean> {
  const state = await getUsageState(workspaceId, metric, currentCount);
  return state.limit === null || state.used + amount <= state.limit;
}

/** Все метрики тарифа сразу — для экрана «Тарифы» и главной. */
export async function getUsageSummary(workspaceId: string, counts: CurrentCounts = {}): Promise<UsageState[]> {
  const { plan, timezone } = await workspacePlanAndZone(workspaceId);
  const limits = getPlan(plan).limits;
  const periodStart = startOfMonthInTimeZone(now(), timezone);
  const counters = await tenantDb(workspaceId).usageCounter.findMany({ where: { periodStart }, select: { metric: true, value: true } });
  const periodic = new Map(counters.map((counter) => [counter.metric, counter.value]));
  return USAGE_METRICS.map((metric) => {
    const used = isPeriodic(metric) ? (periodic.get(metric) ?? 0) : (counts[metric] ?? 0);
    return toUsageState(metric, used, limits[metric]);
  });
}
