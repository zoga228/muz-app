/**
 * Калькулятор лендинга: оклад менеджеров против стоимости агента.
 * Чистая логика без интерфейса. Пока цена тарифа не задана числом (`priceKztMonthly === null`),
 * результат честно сообщает «цена уточняется» и никакой экономии не считает.
 */
import { recommendPlan, type Plan } from "@/config/plans";

export const CALCULATOR_LIMITS = {
  salaryKzt: { min: 0, max: 5_000_000, step: 10_000 },
  managers: { min: 1, max: 50, step: 1 },
  messagesPerMonth: { min: 0, max: 1_000_000, step: 100 },
} as const;

export const CALCULATOR_DEFAULTS = {
  salaryKzt: 300_000,
  managers: 1,
  messagesPerMonth: 1_000,
} as const;

export type CalculatorInput = {
  /** Оклад одного менеджера в месяц, тенге. */
  salaryKzt: number;
  /** Сколько менеджеров отвечают на заявки. */
  managers: number;
  /** Сколько сообщений в месяц должен отправлять агент — по этому числу подбирается тариф. */
  messagesPerMonth: number;
};

type CalculatorBase = {
  /** Вход после приведения к допустимым границам. */
  input: CalculatorInput;
  /** Тариф, в который помещается объём сообщений. */
  plan: Plan;
  /** Оклад × число менеджеров, без налогов и отчислений. */
  managersCostKzt: number;
};

export type CalculatorResult =
  /** Цена тарифа ещё не задана: сравнивать не с чем. */
  | (CalculatorBase & { mode: "pending" })
  /** Тариф «по договорённости»: цена числом не показывается. */
  | (CalculatorBase & { mode: "custom" })
  | (CalculatorBase & {
      mode: "priced";
      agentCostKzt: number;
      /** Менеджеры минус агент. Отрицательное значение — агент дороже. */
      differenceKzt: number;
    });

/** Приводит ввод к целому числу в границах; мусор (NaN, бесконечность) — к нижней границе. */
export function clampToRange(value: number, range: { min: number; max: number }): number {
  if (!Number.isFinite(value)) return range.min;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

export function normalizeCalculatorInput(input: CalculatorInput): CalculatorInput {
  return {
    salaryKzt: clampToRange(input.salaryKzt, CALCULATOR_LIMITS.salaryKzt),
    managers: clampToRange(input.managers, CALCULATOR_LIMITS.managers),
    messagesPerMonth: clampToRange(input.messagesPerMonth, CALCULATOR_LIMITS.messagesPerMonth),
  };
}

/**
 * Сравнение стоимости. Тариф по умолчанию подбирается через `recommendPlan`;
 * второй аргумент нужен тестам и кабинету, чтобы посчитать для конкретного тарифа.
 */
export function compareCosts(rawInput: CalculatorInput, plan?: Plan): CalculatorResult {
  const input = normalizeCalculatorInput(rawInput);
  const chosen = plan ?? recommendPlan({ agent_messages: input.messagesPerMonth });
  const base: CalculatorBase = {
    input,
    plan: chosen,
    managersCostKzt: input.salaryKzt * input.managers,
  };

  if (chosen.custom) return { ...base, mode: "custom" };
  if (chosen.priceKztMonthly === null) return { ...base, mode: "pending" };

  return {
    ...base,
    mode: "priced",
    agentCostKzt: chosen.priceKztMonthly,
    differenceKzt: base.managersCostKzt - chosen.priceKztMonthly,
  };
}

/** Разбор поля ввода: «300 000», «300000 ₸» → 300000. Пустая строка и текст без цифр → `null`. */
export function parseAmount(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  if (digits === "") return null;
  const value = Number(digits.slice(0, 12));
  return Number.isFinite(value) ? value : null;
}
