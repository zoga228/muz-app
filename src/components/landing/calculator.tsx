"use client";

import { useId, useState } from "react";
import { CalculatorIcon, InfoIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  CALCULATOR_DEFAULTS,
  CALCULATOR_LIMITS,
  clampToRange,
  compareCosts,
  parseAmount,
} from "@/lib/calculator";
import { AmbientVideo } from "./ambient-video";
import { Container, Eyebrow } from "./primitives";
import { RollingNumber } from "./rolling-number";
import { SECTION_IDS } from "./sections";

/** Верхняя граница ползунка: оклады выше вводятся в поле. */
const SLIDER_MAX = 1_500_000;

const FIELD = "h-12 rounded-lg bg-card px-4 font-landing-numbers text-base tabular-nums md:text-base";

/**
 * Калькулятор: оклад менеджеров против тарифа, которого хватит на объём сообщений.
 * Пока цена тарифа не задана в plans.ts, показывает «[₸]» и «цена уточняется» — без выдуманной экономии.
 */
export function Calculator() {
  const t = useTranslations("landing.calculator");
  const tPlans = useTranslations("plans");
  const tCurrency = useTranslations("common.currency");
  const format = useFormatter();
  const id = useId();

  // Поля хранятся строками: человек может стереть значение и набрать заново.
  const [salaryText, setSalaryText] = useState(() => format.number(CALCULATOR_DEFAULTS.salaryKzt));
  const [managersText, setManagersText] = useState(String(CALCULATOR_DEFAULTS.managers));
  const [messagesText, setMessagesText] = useState(() => format.number(CALCULATOR_DEFAULTS.messagesPerMonth));

  const result = compareCosts({
    salaryKzt: parseAmount(salaryText) ?? 0,
    managers: parseAmount(managersText) ?? CALCULATOR_LIMITS.managers.min,
    messagesPerMonth: parseAmount(messagesText) ?? 0,
  });
  const { input, plan } = result;
  const planName = tPlans(`${plan.id}.name`);
  const money = (value: number) => t("result.amount", { amount: format.number(value) });

  const salaryId = `${id}-salary`;
  const salaryLabelId = `${id}-salary-label`;
  const managersId = `${id}-managers`;
  const messagesId = `${id}-messages`;
  const messagesHintId = `${id}-messages-hint`;

  return (
    <section id={SECTION_IDS.calculator} aria-labelledby="calculator-title" className="scroll-mt-24 pb-16 md:pb-24 lg:pb-28">
      <Container>
        <div className="grid gap-8 rounded-hero bg-muted p-6 sm:p-8 lg:grid-cols-2 lg:gap-12 lg:p-12">
          <div className="flex flex-col gap-8">
            <div className="flex flex-col items-start gap-4">
              <Eyebrow icon={CalculatorIcon}>{t("eyebrow")}</Eyebrow>
              <h2 id="calculator-title" className="text-h1 text-balance text-foreground">
                {t("title")}
              </h2>
              <p className="max-w-[34rem] text-body text-pretty text-muted-foreground">{t("lead")}</p>
            </div>

            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <label id={salaryLabelId} htmlFor={salaryId} className="text-body font-medium text-foreground">
                  {t("fields.salary")}
                </label>
                <Input
                  id={salaryId}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={salaryText}
                  onChange={(event) => setSalaryText(event.target.value)}
                  onBlur={() => setSalaryText(format.number(input.salaryKzt))}
                  className={FIELD}
                />
                <Slider
                  aria-labelledby={salaryLabelId}
                  value={[Math.min(input.salaryKzt, SLIDER_MAX)]}
                  min={CALCULATOR_LIMITS.salaryKzt.min}
                  max={SLIDER_MAX}
                  step={CALCULATOR_LIMITS.salaryKzt.step}
                  onValueChange={(value) => {
                    const next = Array.isArray(value) ? value[0] : value;
                    setSalaryText(format.number(clampToRange(next, CALCULATOR_LIMITS.salaryKzt)));
                  }}
                  className="py-2"
                />
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <label htmlFor={managersId} className="text-body font-medium text-foreground">
                    {t("fields.managers")}
                  </label>
                  <Input
                    id={managersId}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={managersText}
                    onChange={(event) => setManagersText(event.target.value)}
                    onBlur={() => setManagersText(String(input.managers))}
                    className={FIELD}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <label htmlFor={messagesId} className="text-body font-medium text-foreground">
                    {t("fields.messages")}
                  </label>
                  <Input
                    id={messagesId}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    aria-describedby={messagesHintId}
                    value={messagesText}
                    onChange={(event) => setMessagesText(event.target.value)}
                    onBlur={() => setMessagesText(format.number(input.messagesPerMonth))}
                    className={FIELD}
                  />
                  <p id={messagesHintId} className="text-small text-muted-foreground">
                    {t("fields.messagesHint")}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Результат объявляется читалкам экрана при изменении ввода */}
          <div
            role="group"
            aria-label={t("result.label")}
            aria-live="polite"
            data-nav-surface="dark"
            className="relative isolate flex min-w-0 flex-col gap-6 overflow-hidden rounded-card border border-hero-foreground/15 bg-hero p-6 text-hero-foreground sm:p-8"
          >
            <AmbientVideo />
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-hero/95 via-hero/80 to-hero/62" />
            <dl className="flex flex-col gap-6">
              <div className="flex flex-col gap-1.5">
                <dt className="text-body text-hero-muted">{t("result.managers", { count: input.managers })}</dt>
                <dd className="text-[clamp(1.25rem,5.4vw,2.6rem)] font-medium tracking-tight">
                  <RollingNumber value={money(result.managersCostKzt)} />
                </dd>
                <dd className="text-small text-hero-muted">{t("result.managersNote")}</dd>
              </div>
              <div className="flex flex-col gap-1.5 border-t border-hero-foreground/20 pt-6">
                <dt className="text-body text-hero-muted">{t("result.agent", { plan: planName })}</dt>
                {result.mode === "priced" ? (
                  <>
                    <dd className="text-[clamp(1.25rem,5.4vw,2.6rem)] font-medium tracking-tight">
                      <RollingNumber value={money(result.agentCostKzt)} />
                    </dd>
                    <dd className="text-small text-hero-muted">{t("result.perMonth")}</dd>
                  </>
                ) : result.mode === "custom" ? (
                  <dd className="text-h2">{tPlans("custom")}</dd>
                ) : (
                  <>
                    <dd className="text-h1">{tCurrency("pricePending")}</dd>
                    <dd className="text-small text-hero-muted">{tCurrency("pricePendingHint")}</dd>
                  </>
                )}
              </div>
            </dl>

            <p className="border-t border-hero-foreground/20 pt-6 text-lead text-pretty">
              {result.mode === "pending"
                ? t("result.pendingText")
                : result.mode === "custom"
                  ? t("result.customText")
                  : result.differenceKzt > 0
                    ? t("result.cheaper", { amount: format.number(result.differenceKzt) })
                    : result.differenceKzt < 0
                      ? t("result.pricier", { amount: format.number(-result.differenceKzt) })
                      : t("result.equal")}
            </p>

            <p className="mt-auto flex items-start gap-2 text-small text-pretty text-hero-muted">
              <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("disclaimer")}
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
