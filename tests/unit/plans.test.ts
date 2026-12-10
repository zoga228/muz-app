import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLAN_ID,
  getPlan,
  isPlanId,
  PERIODIC_METRICS,
  PLAN_IDS,
  PLANS,
  recommendPlan,
  USAGE_METRICS,
  USAGE_WARNING_RATIO,
} from "@/config/plans";
import planMessages from "../../messages/ru/plans.json";

describe("тарифы: состав", () => {
  it("каждый тариф содержит все метрики и ничего лишнего", () => {
    for (const id of PLAN_IDS) {
      expect(Object.keys(PLANS[id].limits).sort(), id).toEqual([...USAGE_METRICS].sort());
    }
  });

  it("лимит — целое неотрицательное число или null (без лимита)", () => {
    for (const id of PLAN_IDS) {
      for (const metric of USAGE_METRICS) {
        const limit = PLANS[id].limits[metric];
        if (limit !== null) {
          expect(Number.isInteger(limit), `${id}.${metric}`).toBe(true);
          expect(limit, `${id}.${metric}`).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("ключ в списке совпадает с id тарифа, а список — с PLAN_IDS", () => {
    expect(Object.keys(PLANS).sort()).toEqual([...PLAN_IDS].sort());
    for (const id of PLAN_IDS) {
      expect(PLANS[id].id).toBe(id);
      expect(PLANS[id].nameKey).toBe(`plans.${id}.name`);
    }
  });

  it("у каждого тарифа и каждой метрики есть название в текстах", () => {
    const messages = planMessages as Record<string, unknown>;
    for (const id of PLAN_IDS) {
      expect((messages[id] as { name?: string } | undefined)?.name, id).toEqual(expect.any(String));
    }
    for (const metric of USAGE_METRICS) {
      expect((messages.metrics as Record<string, string>)[metric], metric).toEqual(expect.any(String));
    }
  });

  it("каждый следующий тариф не меньше предыдущего по каждой метрике", () => {
    for (let index = 1; index < PLAN_IDS.length; index += 1) {
      const lower = PLANS[PLAN_IDS[index - 1]];
      const higher = PLANS[PLAN_IDS[index]];
      for (const metric of USAGE_METRICS) {
        const low = lower.limits[metric];
        const high = higher.limits[metric];
        // null (без лимита) больше любого числа; после «без лимита» ограничение появиться не может.
        if (low === null) expect(high, `${higher.id}.${metric}`).toBeNull();
        else if (high !== null) expect(high, `${higher.id}.${metric}`).toBeGreaterThanOrEqual(low);
      }
    }
  });

  it("цена — положительное число или null; у тарифа «по договорённости» цены нет", () => {
    for (const id of PLAN_IDS) {
      const plan = PLANS[id];
      if (plan.priceKztMonthly !== null) expect(plan.priceKztMonthly).toBeGreaterThan(0);
      if (plan.custom) expect(plan.priceKztMonthly).toBeNull();
    }
  });

  it("тариф по умолчанию существует, метрики за период входят в общий список, порог предупреждения — 80 %", () => {
    expect(PLAN_IDS).toContain(DEFAULT_PLAN_ID);
    for (const metric of PERIODIC_METRICS) expect(USAGE_METRICS).toContain(metric);
    expect(USAGE_WARNING_RATIO).toBe(0.8);
  });
});

describe("getPlan", () => {
  it("возвращает тариф по id", () => {
    for (const id of PLAN_IDS) expect(getPlan(id)).toBe(PLANS[id]);
  });

  it.each(["", "unknown", "START", " start", "start ", "pro", "__proto__", "constructor", "toString", "hasOwnProperty", "0"])(
    "неизвестный id «%s» трактуется как тариф по умолчанию",
    (id) => {
      expect(isPlanId(id)).toBe(false);
      expect(getPlan(id)).toBe(PLANS[DEFAULT_PLAN_ID]);
    },
  );

  it("не падает на значениях не того типа из базы", () => {
    for (const value of [null, undefined, 5, {}]) {
      expect(getPlan(value as unknown as string)).toBe(PLANS[DEFAULT_PLAN_ID]);
    }
  });
});

describe("recommendPlan", () => {
  const start = PLANS.start.limits;
  const business = PLANS.business.limits;

  it("без потребностей — самый дешёвый тариф", () => {
    expect(recommendPlan({}).id).toBe("start");
    expect(recommendPlan({ agent_messages: 0, voice_minutes: 0, documents: 0, channels: 0 }).id).toBe("start");
  });

  it.each(USAGE_METRICS)("граница по метрике %s: ровно лимит — тариф подходит, на единицу больше — следующий", (metric) => {
    const startLimit = start[metric]!;
    const businessLimit = business[metric]!;
    expect(recommendPlan({ [metric]: startLimit }).id).toBe("start");
    expect(recommendPlan({ [metric]: startLimit + 1 }).id).toBe("business");
    expect(recommendPlan({ [metric]: businessLimit }).id).toBe("business");
    expect(recommendPlan({ [metric]: businessLimit + 1 }).id).toBe("enterprise");
  });

  it("тариф выбирается по самой требовательной метрике", () => {
    expect(recommendPlan({ agent_messages: 10, channels: start.channels! + 1 }).id).toBe("business");
    expect(recommendPlan({ agent_messages: start.agent_messages!, documents: business.documents! + 1 }).id).toBe("enterprise");
    expect(
      recommendPlan({
        agent_messages: business.agent_messages!,
        voice_minutes: business.voice_minutes!,
        documents: business.documents!,
        channels: business.channels!,
      }).id,
    ).toBe("business");
  });

  it("очень большие объёмы — тариф без лимитов", () => {
    expect(recommendPlan({ agent_messages: Number.MAX_SAFE_INTEGER }).id).toBe("enterprise");
    expect(recommendPlan({ voice_minutes: Number.POSITIVE_INFINITY }).id).toBe("enterprise");
  });

  it("дробные значения сравниваются как есть", () => {
    expect(recommendPlan({ voice_minutes: start.voice_minutes! + 0.5 }).id).toBe("business");
    expect(recommendPlan({ voice_minutes: start.voice_minutes! - 0.5 }).id).toBe("start");
  });

  it("возвращает сам объект тарифа из списка", () => {
    expect(recommendPlan({})).toBe(PLANS.start);
  });
});
