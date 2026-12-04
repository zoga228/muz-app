/**
 * Тарифы и лимиты. Единственное место, где они заданы.
 * Цифры — заглушки до решения владельца (PLAN.md, раздел 2.7): меняются здесь, код не трогаем.
 */

export const PLAN_IDS = ["start", "business", "enterprise"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/**
 * Метрики, которые ограничивает тариф.
 * - `agent_messages`, `voice_minutes` — накапливаются за календарный месяц (счётчик UsageCounter).
 * - `documents`, `channels` — количество «сейчас»; считается по таблицам там, где они появятся.
 */
export const USAGE_METRICS = ["agent_messages", "voice_minutes", "documents", "channels"] as const;
export type UsageMetric = (typeof USAGE_METRICS)[number];

/** Метрики, которые считаются за период (месяц), а не «сколько есть сейчас». */
export const PERIODIC_METRICS = ["agent_messages", "voice_minutes"] as const satisfies readonly UsageMetric[];
export type PeriodicMetric = (typeof PERIODIC_METRICS)[number];

/** `null` — без лимита. */
export type PlanLimits = Record<UsageMetric, number | null>;

export type Plan = {
  id: PlanId;
  /** Ключ названия в текстах интерфейса: `plans.<id>.name`. */
  nameKey: string;
  /** Цена в тенге за месяц. `null` — цена ещё не задана: интерфейс показывает «[₸]» и «цена уточняется». */
  priceKztMonthly: number | null;
  /** Тариф «по договорённости»: цена не показывается числом никогда. */
  custom: boolean;
  limits: PlanLimits;
};

export const PLANS: Record<PlanId, Plan> = {
  start: {
    id: "start",
    nameKey: "plans.start.name",
    priceKztMonthly: null,
    custom: false,
    limits: { agent_messages: 1_000, voice_minutes: 30, documents: 5, channels: 2 },
  },
  business: {
    id: "business",
    nameKey: "plans.business.name",
    priceKztMonthly: null,
    custom: false,
    limits: { agent_messages: 5_000, voice_minutes: 200, documents: 30, channels: 5 },
  },
  enterprise: {
    id: "enterprise",
    nameKey: "plans.enterprise.name",
    priceKztMonthly: null,
    custom: true,
    limits: { agent_messages: null, voice_minutes: null, documents: null, channels: null },
  },
};

/** Тариф нового воркспейса. */
export const DEFAULT_PLAN_ID: PlanId = "start";

/** Доля лимита, с которой показываем предупреждение «лимит близко». */
export const USAGE_WARNING_RATIO = 0.8;

export function isPlanId(value: string): value is PlanId {
  return (PLAN_IDS as readonly string[]).includes(value);
}

/** Тариф по идентификатору из базы; неизвестное значение трактуется как тариф по умолчанию. */
export function getPlan(planId: string): Plan {
  return PLANS[isPlanId(planId) ? planId : DEFAULT_PLAN_ID];
}

/**
 * Самый дешёвый тариф, в который помещается заданный объём.
 * Используется калькулятором на лендинге и подсказкой «пора перейти».
 */
export function recommendPlan(needs: Partial<Record<UsageMetric, number>>): Plan {
  for (const id of PLAN_IDS) {
    const plan = PLANS[id];
    const fits = USAGE_METRICS.every((metric) => {
      const limit = plan.limits[metric];
      const need = needs[metric] ?? 0;
      return limit === null || need <= limit;
    });
    if (fits) return plan;
  }
  return PLANS.enterprise;
}
