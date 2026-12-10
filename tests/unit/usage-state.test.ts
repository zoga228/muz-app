import { describe, expect, it } from "vitest";
import { PLANS, USAGE_METRICS, USAGE_WARNING_RATIO } from "@/config/plans";
import { toUsageState } from "@/server/usage";

describe("toUsageState", () => {
  it.each([
    [0, 1000, "ok", 0],
    [1, 1000, "ok", 0.001],
    [799, 1000, "ok", 0.799],
    // Ровно 80 % — уже предупреждение.
    [800, 1000, "warning", 0.8],
    [801, 1000, "warning", 0.801],
    [999, 1000, "warning", 0.999],
    // Ровно 100 % — лимит исчерпан.
    [1000, 1000, "exceeded", 1],
    [1001, 1000, "exceeded", 1.001],
    [5000, 1000, "exceeded", 5],
  ] as const)("использовано %d из %d → %s", (used, limit, status, ratio) => {
    const state = toUsageState("agent_messages", used, limit);
    expect(state.status).toBe(status);
    expect(state.ratio).toBeCloseTo(ratio, 10);
    expect(state.used).toBe(used);
    expect(state.limit).toBe(limit);
    expect(state.metric).toBe("agent_messages");
  });

  it.each([
    // Маленькие лимиты, где 80 % попадает ровно на целое или между целыми.
    [3, 5, "ok"],
    [4, 5, "warning"],
    [5, 5, "exceeded"],
    [1, 2, "ok"],
    [2, 2, "exceeded"],
    [0, 1, "ok"],
    [1, 1, "exceeded"],
    [23, 30, "ok"],
    [24, 30, "warning"],
    [29, 30, "warning"],
    [30, 30, "exceeded"],
    [159, 200, "ok"],
    [160, 200, "warning"],
  ] as const)("граница на малых числах: %d из %d → %s", (used, limit, status) => {
    expect(toUsageState("voice_minutes", used, limit).status).toBe(status);
  });

  it("порог предупреждения берётся из настроек тарифов", () => {
    const limit = 1000;
    const edge = limit * USAGE_WARNING_RATIO;
    expect(toUsageState("agent_messages", edge - 1, limit).status).toBe("ok");
    expect(toUsageState("agent_messages", edge, limit).status).toBe("warning");
  });

  it("лимит null — без ограничений: всегда ok, доли нет", () => {
    for (const used of [0, 1, 1_000_000, Number.MAX_SAFE_INTEGER]) {
      expect(toUsageState("agent_messages", used, null)).toEqual({ metric: "agent_messages", used, limit: null, ratio: null, status: "ok" });
    }
  });

  it("лимит 0 — действие запрещено тарифом: исчерпан даже без расхода", () => {
    const empty = toUsageState("channels", 0, 0);
    expect(empty.status).toBe("exceeded");
    expect(empty.ratio).toBe(1);
    expect(Number.isNaN(empty.ratio)).toBe(false);

    const used = toUsageState("channels", 3, 0);
    expect(used.status).toBe("exceeded");
    expect(used.ratio).toBe(Number.POSITIVE_INFINITY);
  });

  it("работает для всех метрик и настоящих лимитов тарифов", () => {
    for (const plan of Object.values(PLANS)) {
      for (const metric of USAGE_METRICS) {
        const limit = plan.limits[metric];
        const state = toUsageState(metric, 0, limit);
        expect(state.metric).toBe(metric);
        if (limit === null) expect(state.status).toBe("ok");
        else {
          expect(toUsageState(metric, limit, limit).status).toBe("exceeded");
          expect(toUsageState(metric, limit - 1, limit).status).not.toBe("exceeded");
          expect(toUsageState(metric, Math.ceil(limit * USAGE_WARNING_RATIO), limit).status).not.toBe("ok");
        }
      }
    }
  });
});
