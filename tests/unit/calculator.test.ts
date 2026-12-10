import { describe, expect, it } from "vitest";
import { parseSiteAddress } from "@/components/landing/site-address";
import { PLANS, type Plan } from "@/config/plans";
import {
  CALCULATOR_LIMITS,
  clampToRange,
  compareCosts,
  normalizeCalculatorInput,
  parseAmount,
} from "@/lib/calculator";

/** Тариф с ценой: в plans.ts цены пока не заданы, поэтому режим «с ценой» проверяем на копии. */
function pricedPlan(priceKztMonthly: number): Plan {
  return { ...PLANS.start, priceKztMonthly };
}

describe("калькулятор: подбор тарифа", () => {
  it("берёт самый младший тариф, в который помещаются сообщения", () => {
    expect(compareCosts({ salaryKzt: 300_000, managers: 1, messagesPerMonth: 800 }).plan.id).toBe("start");
    expect(compareCosts({ salaryKzt: 300_000, managers: 1, messagesPerMonth: 1_000 }).plan.id).toBe("start");
    expect(compareCosts({ salaryKzt: 300_000, managers: 1, messagesPerMonth: 1_001 }).plan.id).toBe("business");
    expect(compareCosts({ salaryKzt: 300_000, managers: 1, messagesPerMonth: 5_001 }).plan.id).toBe("enterprise");
  });
});

describe("калькулятор: цена не задана", () => {
  it("не считает экономию и сообщает, что цена уточняется", () => {
    const result = compareCosts({ salaryKzt: 300_000, managers: 2, messagesPerMonth: 500 }, { ...PLANS.start, priceKztMonthly: null });
    expect(result.mode).toBe("pending");
    expect(result.managersCostKzt).toBe(600_000);
    expect(result).not.toHaveProperty("agentCostKzt");
    expect(result).not.toHaveProperty("differenceKzt");
  });

  it("тариф «по договорённости» не показывает цену числом, даже если она задана", () => {
    const result = compareCosts(
      { salaryKzt: 300_000, managers: 1, messagesPerMonth: 100_000 },
      { ...PLANS.enterprise, priceKztMonthly: 1_000_000 },
    );
    expect(result.mode).toBe("custom");
    expect(result).not.toHaveProperty("differenceKzt");
  });

  it("с текущим plans.ts результат соответствует тому, задана ли цена", () => {
    // Тест не ломается, когда владелец впишет цены: проверяет согласованность, а не конкретный режим.
    const result = compareCosts({ salaryKzt: 300_000, managers: 1, messagesPerMonth: 500 });
    const price = PLANS[result.plan.id].priceKztMonthly;
    expect(result.mode).toBe(price === null ? "pending" : "priced");
  });
});

describe("калькулятор: цена задана", () => {
  it("считает разницу между окладами и тарифом", () => {
    const result = compareCosts({ salaryKzt: 300_000, managers: 2, messagesPerMonth: 500 }, pricedPlan(90_000));
    expect(result).toMatchObject({
      mode: "priced",
      managersCostKzt: 600_000,
      agentCostKzt: 90_000,
      differenceKzt: 510_000,
    });
  });

  it("не прячет случай, когда агент дороже менеджера", () => {
    const result = compareCosts({ salaryKzt: 50_000, managers: 1, messagesPerMonth: 500 }, pricedPlan(90_000));
    expect(result.mode).toBe("priced");
    if (result.mode === "priced") expect(result.differenceKzt).toBe(-40_000);
  });

  it("нулевой оклад даёт отрицательную разницу, а не деление на ноль", () => {
    const result = compareCosts({ salaryKzt: 0, managers: 1, messagesPerMonth: 0 }, pricedPlan(90_000));
    expect(result).toMatchObject({ mode: "priced", managersCostKzt: 0, differenceKzt: -90_000 });
  });
});

describe("калькулятор: границы ввода", () => {
  it("приводит ввод к допустимым значениям", () => {
    expect(normalizeCalculatorInput({ salaryKzt: -5, managers: 0, messagesPerMonth: -1 })).toEqual({
      salaryKzt: CALCULATOR_LIMITS.salaryKzt.min,
      managers: CALCULATOR_LIMITS.managers.min,
      messagesPerMonth: CALCULATOR_LIMITS.messagesPerMonth.min,
    });
    expect(normalizeCalculatorInput({ salaryKzt: 1e12, managers: 999, messagesPerMonth: 1e12 })).toEqual({
      salaryKzt: CALCULATOR_LIMITS.salaryKzt.max,
      managers: CALCULATOR_LIMITS.managers.max,
      messagesPerMonth: CALCULATOR_LIMITS.messagesPerMonth.max,
    });
  });

  it("NaN и бесконечность не попадают в расчёт", () => {
    expect(clampToRange(Number.NaN, { min: 1, max: 50 })).toBe(1);
    expect(clampToRange(Number.POSITIVE_INFINITY, { min: 1, max: 50 })).toBe(1);
    const result = compareCosts({ salaryKzt: Number.NaN, managers: Number.NaN, messagesPerMonth: Number.NaN });
    expect(result.managersCostKzt).toBe(0);
    expect(result.plan.id).toBe("start");
  });

  it("округляет дробные значения", () => {
    expect(normalizeCalculatorInput({ salaryKzt: 250_000.6, managers: 2.4, messagesPerMonth: 10.5 })).toEqual({
      salaryKzt: 250_001,
      managers: 2,
      messagesPerMonth: 11,
    });
  });
});

describe("калькулятор: разбор поля ввода", () => {
  it("понимает пробелы и знак валюты", () => {
    expect(parseAmount("300 000")).toBe(300_000);
    expect(parseAmount("300 000 ₸")).toBe(300_000);
    expect(parseAmount("0")).toBe(0);
  });

  it("пустая строка и текст без цифр — это отсутствие значения", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("много")).toBeNull();
  });

  it("очень длинное число не превращается в бесконечность", () => {
    const value = parseAmount("9".repeat(40));
    expect(value).not.toBeNull();
    expect(Number.isFinite(value)).toBe(true);
  });
});

// Проверка адреса из формы лендинга живёт здесь же: отдельного файла тестов у лендинга нет.
describe("форма лендинга: адрес сайта", () => {
  it("принимает домен, адрес со схемой и страницу в Instagram", () => {
    expect(parseSiteAddress("salon.kz")).toEqual({ ok: true, url: "https://salon.kz/", host: "salon.kz" });
    expect(parseSiteAddress("  https://www.Salon.kz/price?x=1  ")).toMatchObject({ ok: true, host: "salon.kz" });
    expect(parseSiteAddress("http://salon.kz")).toMatchObject({ ok: true, url: "http://salon.kz/" });
    expect(parseSiteAddress("instagram.com/salon")).toMatchObject({ ok: true, host: "instagram.com" });
    expect(parseSiteAddress("salon.kz:8080/price")).toMatchObject({ ok: true, host: "salon.kz" });
  });

  it("принимает кириллический домен и показывает его как ввели", () => {
    expect(parseSiteAddress("салон.қаз")).toMatchObject({ ok: true, host: "салон.қаз" });
  });

  it("пустой ввод — отдельная причина", () => {
    expect(parseSiteAddress("")).toEqual({ ok: false, reason: "empty" });
    expect(parseSiteAddress("   ")).toEqual({ ok: false, reason: "empty" });
    expect(parseSiteAddress(undefined)).toEqual({ ok: false, reason: "empty" });
  });

  it("отклоняет то, что не похоже на публичный сайт", () => {
    for (const value of [
      "salon",
      "мой салон.kz",
      "localhost",
      "javascript:alert(1)",
      "ftp://salon.kz",
      "mailto:owner@salon.kz",
      "https://user:pass@salon.kz",
      "192.168.0.1",
      "salon.k",
      "-salon.kz",
      "salon..kz",
      "<script>.kz",
      `${"a".repeat(250)}.kz`,
    ]) {
      expect(parseSiteAddress(value), value).toEqual({ ok: false, reason: "invalid" });
    }
  });
});
