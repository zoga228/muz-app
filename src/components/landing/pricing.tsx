import { HandCoinsIcon, InfoIcon, PercentIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PLAN_IDS, PLANS, USAGE_METRICS, type PlanId } from "@/config/plans";
import { ROUTES } from "@/config/routes";
import { CenteredHeading, cx, IconDisc, PillLink, Section } from "./primitives";
import { RollingNumber } from "./rolling-number";
import { SECTION_IDS } from "./sections";

/** Тариф, выделенный рамкой core-цвета (DESIGN.md, раздел 6). */
const HIGHLIGHTED_PLAN: PlanId = "business";

/** Тарифы: три карточки из `plans.ts` и плашка «Оплата за результат». */
export async function Pricing() {
  const t = await getTranslations("landing.pricing");
  const tPlans = await getTranslations("plans");
  const tCurrency = await getTranslations("common.currency");
  const format = await getFormatter();

  const hasPendingPrice = PLAN_IDS.some((id) => !PLANS[id].custom && PLANS[id].priceKztMonthly === null);

  return (
    <Section id={SECTION_IDS.pricing} labelledBy="pricing-title" spacing="tightBottom">
      <CenteredHeading id="pricing-title" eyebrow={t("eyebrow")} eyebrowIcon={PercentIcon} title={t("title")} lead={t("lead")} />

      {hasPendingPrice ? (
        <p className="mx-auto mt-6 flex max-w-[40rem] items-start justify-center gap-2 text-center text-small text-pretty text-muted-foreground">
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("pendingNote")}
        </p>
      ) : null}

      <ul data-scroll-stagger className="mt-12 grid gap-7 md:mt-16 lg:grid-cols-3 lg:gap-6">
        {PLAN_IDS.map((id) => {
          const plan = PLANS[id];
          const name = tPlans(`${id}.name`);
          const highlighted = id === HIGHLIGHTED_PLAN;

          return (
            <li key={id} data-scroll-card>
              <article
                aria-labelledby={`plan-${id}`}
                className={cx(
                  "relative flex h-full flex-col gap-6 rounded-hero bg-card p-6 sm:p-8",
                  highlighted ? "border-2 border-primary" : "border border-border",
                )}
              >
                {/* Выделение — рамка core-цвета и подпись на ней, а не заливка карточки */}
                {highlighted ? (
                  <p className="absolute -top-3.5 left-6 inline-flex h-7 items-center rounded-full bg-primary px-3 text-small font-medium text-primary-foreground sm:left-8">
                    {t("highlighted")}
                  </p>
                ) : null}
                <div className="flex flex-col gap-3">
                  <h3 id={`plan-${id}`} className="text-h2 text-foreground">
                    {name}
                  </h3>
                  <p className="text-body text-pretty text-muted-foreground">{tPlans(`${id}.summary`)}</p>
                </div>

                {/* Цена: число из plans.ts, «[₸]» пока не задана, «По договорённости» у Enterprise */}
                <div className="flex min-h-20 flex-col justify-end gap-1">
                  {plan.custom ? (
                    <p className="text-h2 text-foreground">{tPlans("custom")}</p>
                  ) : plan.priceKztMonthly === null ? (
                    <>
                      <p className="text-h1 text-foreground">{tCurrency("pricePending")}</p>
                      <p className="text-small text-muted-foreground">{tCurrency("pricePendingHint")}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-h1 whitespace-nowrap text-foreground tabular-nums">
                        <RollingNumber value={format.number(plan.priceKztMonthly)} /> {tCurrency("kzt")}
                      </p>
                      <p className="text-small text-muted-foreground">{tCurrency("perMonth")}</p>
                    </>
                  )}
                </div>

                <dl aria-label={t("limitsLabel", { plan: name })} className="flex flex-col border-t border-border">
                  {USAGE_METRICS.map((metric) => {
                    const limit = plan.limits[metric];
                    return (
                      <div key={metric} className="flex items-baseline justify-between gap-4 border-b border-border py-3 text-body">
                        <dt className="text-muted-foreground">{tPlans(`metrics.${metric}`)}</dt>
                        <dd className="shrink-0 font-medium whitespace-nowrap text-foreground tabular-nums">
                          {limit === null ? tPlans("unlimited") : <RollingNumber value={format.number(limit)} />}
                        </dd>
                      </div>
                    );
                  })}
                </dl>

                <PillLink href={ROUTES.start} variant={highlighted ? "primary" : "outline"} className="mt-auto w-full">
                  {t("cta")}
                </PillLink>
              </article>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-col gap-4 rounded-hero bg-muted p-6 sm:flex-row sm:items-start sm:gap-5 sm:p-8 lg:mt-6">
        <IconDisc icon={HandCoinsIcon} />
        <div className="flex flex-col gap-1.5">
          <h3 className="text-h3 text-foreground">{t("payForResult.title")}</h3>
          <p className="max-w-[46rem] text-body text-pretty text-muted-foreground">{t("payForResult.text")}</p>
        </div>
      </div>
    </Section>
  );
}
