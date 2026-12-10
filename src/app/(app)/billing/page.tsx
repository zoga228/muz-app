import { BadgeCheckIcon, HandCoinsIcon, InfoIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { PageHeader } from "@/components/app-shell/page-header";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { UsageMeters } from "@/components/app-shell/usage-meters";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { getPlan, PLAN_IDS, PLANS, USAGE_METRICS, type Plan } from "@/config/plans";
import { now } from "@/server/clock";
import { getUsageSummary } from "@/server/usage";

export const generateMetadata = () => sectionMetadata("billing");

/**
 * Оплаченные счета, выставленные агентом. Счетов в продукте ещё нет (они появятся вместе с оплатой),
 * поэтому счётчик равен нулю; расчётов по «оплате за результат» нет (PLAN.md, 2.7).
 */
const PAID_AGENT_INVOICES = 0;

async function PlanPrice({ plan }: { plan: Plan }) {
  const tCommon = await getTranslations("common");
  const tPlans = await getTranslations("plans");
  const format = await getFormatter();

  if (plan.custom) {
    return <p className="text-h3 text-foreground">{tPlans("custom")}</p>;
  }
  if (plan.priceKztMonthly === null) {
    return (
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-h2 text-foreground">{tCommon("currency.pricePending")}</span>
        <span className="text-sm text-muted-foreground">{tCommon("currency.pricePendingHint")}</span>
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="text-h2 text-foreground tabular-nums">
        {format.number(plan.priceKztMonthly)} {tCommon("currency.kzt")}
      </span>
      <span className="text-sm text-muted-foreground">{tCommon("currency.perMonth")}</span>
    </p>
  );
}

export default async function BillingPage() {
  const ctx = await requirePagePermission("billing.manage");
  const t = await getTranslations("app.billing");
  const tApp = await getTranslations("app");
  const tPlans = await getTranslations("plans");
  const format = await getFormatter();

  const usage = await getUsageSummary(ctx.workspace.id);
  const currentPlan = getPlan(ctx.workspace.plan);
  const month = format.dateTime(now(), { month: "long", timeZone: ctx.workspace.timezone });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={tApp("nav.items.billing")} description={t("description")} />

      <section aria-labelledby="billing-plans" className="flex flex-col gap-4">
        <h2 id="billing-plans" className="sr-only">
          {t("plansTitle")}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {PLAN_IDS.map((id) => {
            const plan = PLANS[id];
            const name = tPlans(`${id}.name`);
            const isCurrent = plan.id === currentPlan.id;
            return (
              <li key={id} className="flex">
                {/* Текущий тариф выделен рамкой core-цвета и словом с иконкой, а не заливкой. */}
                <Card className={isCurrent ? "w-full ring-2 ring-primary" : "w-full"}>
                  <CardHeader>
                    <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <h3 className="text-h3 text-foreground">{name}</h3>
                      {isCurrent ? (
                        <StatusBadge tone="success" icon={BadgeCheckIcon}>
                          {t("current")}
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">{tPlans(`${id}.summary`)}</p>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-5">
                    <PlanPrice plan={plan} />
                    <dl
                      aria-label={t("limitsLabel", { plan: name })}
                      className="mt-auto flex flex-col gap-2.5 border-t border-border pt-4"
                    >
                      {USAGE_METRICS.map((metric) => {
                        const limit = plan.limits[metric];
                        return (
                          <div key={metric} className="flex items-baseline justify-between gap-4 text-sm">
                            <dt className="text-muted-foreground">{tPlans(`metrics.${metric}`)}</dt>
                            <dd className="shrink-0 font-medium text-foreground tabular-nums">
                              {limit === null ? tPlans("unlimited") : format.number(limit)}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("changeUnavailable")}
        </p>
      </section>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-h3 text-foreground">{t("usageTitle", { month })}</h2>
            <p className="text-sm text-muted-foreground">{tApp("usage.plan", { plan: tPlans(`${currentPlan.id}.name`) })}</p>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <UsageMeters usage={usage} columns={2} />
          <div className="flex flex-col gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
            <p className="max-w-3xl">{t("usageRules")}</p>
            <p className="max-w-3xl">{t("usageLimitRule")}</p>
          </div>
        </CardContent>
      </Card>

      <section
        aria-labelledby="billing-pay-for-result"
        className="rounded-card flex flex-wrap items-center justify-between gap-x-8 gap-y-5 bg-muted p-5 md:p-6"
      >
        <div className="flex min-w-0 flex-1 basis-72 items-start gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <HandCoinsIcon aria-hidden="true" className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="billing-pay-for-result" className="text-h3 text-foreground">
              {t("payForResult.title")}
            </h2>
            <p className="text-sm text-foreground">{t("payForResult.text")}</p>
            <p className="text-sm text-muted-foreground">{t("payForResult.note")}</p>
          </div>
        </div>
        <dl className="flex flex-col gap-0.5 pl-14 md:pl-0 md:text-right">
          <dt className="text-sm text-muted-foreground">{t("payForResult.counterLabel")}</dt>
          <dd className="text-h1 text-foreground tabular-nums">{format.number(PAID_AGENT_INVOICES)}</dd>
        </dl>
      </section>
    </div>
  );
}
