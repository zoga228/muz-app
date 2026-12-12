import { InfoIcon, PercentIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PLAN_IDS, PLANS, USAGE_METRICS, type PlanId } from "@/config/plans";
import { ROUTES } from "@/config/routes";
import { CenteredHeading, cx, PillLink, Section } from "./primitives";
import { RollingNumber } from "./rolling-number";
import { SECTION_IDS } from "./sections";

/** Тариф, выделенный в сравнении. */
const HIGHLIGHTED_PLAN: PlanId = "business";

/** Три тарифные карточки из `plans.ts`. */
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
        <p className="mx-auto mt-5 flex w-fit max-w-[40rem] items-start gap-2 rounded-card bg-muted px-3.5 py-2.5 text-small text-pretty text-muted-foreground">
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
          {t("pendingNote")}
        </p>
      ) : null}

      <ul data-scroll-stagger className="mt-8 grid gap-4 md:mt-10 lg:grid-cols-3 lg:gap-5">
        {PLAN_IDS.map((id) => {
          const plan = PLANS[id];
          const name = tPlans(`${id}.name`);
          const highlighted = id === HIGHLIGHTED_PLAN;

          return (
            <li key={id} data-scroll-card>
              <article
                aria-labelledby={`plan-${id}`}
                className={cx(
                  "flex h-full min-w-0 flex-col gap-5 rounded-hero border p-5 sm:p-7",
                  highlighted ? "border-primary/35 bg-accent/65" : "border-border bg-card",
                )}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <h3 id={`plan-${id}`} className="text-h2 text-foreground">
                      {name}
                    </h3>
                    {highlighted ? (
                      <p className="rounded-full bg-card px-2.5 py-1 text-small font-medium text-accent-foreground">
                        {t("highlighted")}
                      </p>
                    ) : null}
                  </div>
                  <p className="text-body text-pretty text-muted-foreground">{tPlans(`${id}.summary`)}</p>
                </div>

                {/* Цена: число из plans.ts, «[₸]» пока не задана, «По договорённости» у Enterprise */}
                <div className="flex min-h-[5.5rem] flex-col justify-center gap-1">
                  {plan.custom ? (
                    <p className="text-h2 text-foreground">{tPlans("custom")}</p>
                  ) : plan.priceKztMonthly === null ? (
                    <>
                      <p className="font-landing-numbers text-h1 text-foreground">{tCurrency("pricePending")}</p>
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

    </Section>
  );
}
