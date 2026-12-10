import Link from "next/link";
import { ArrowRightIcon, CircleXIcon, HandCoinsIcon, HourglassIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { PageHeader } from "@/components/app-shell/page-header";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { UsageMeters } from "@/components/app-shell/usage-meters";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { getPlan } from "@/config/plans";
import { ROUTES } from "@/config/routes";
import { now } from "@/server/clock";
import { tenantDb } from "@/server/db/tenant";
import { getUsageSummary } from "@/server/usage";

export const generateMetadata = () => sectionMetadata("home");

type StepKey = "agent" | "test" | "channel" | "team" | "closingHour";

type Step = {
  key: StepKey;
  done: boolean;
  /** Шаг ещё нельзя выполнить: раздел, где он делается, не собран. */
  soon: boolean;
};

/** Смещение часового пояса словами («GMT+5») — чтобы «19:00 по времени воркспейса» было однозначным. */
function timeZoneLabel(timeZone: string): string {
  try {
    const offset = new Intl.DateTimeFormat("ru", { timeZone, timeZoneName: "shortOffset" })
      .formatToParts(now())
      .find((part) => part.type === "timeZoneName")?.value;
    return offset ? `${timeZone}, ${offset}` : timeZone;
  } catch {
    return timeZone;
  }
}

export default async function HomePage() {
  const ctx = await requirePagePermission("home.view");
  const t = await getTranslations("app.home");
  const tApp = await getTranslations("app");
  const tCommon = await getTranslations("common");
  const tPlans = await getTranslations("plans");
  const locale = await getLocale();

  const [memberCount, usage] = await Promise.all([
    tenantDb(ctx.workspace.id).membership.count(),
    getUsageSummary(ctx.workspace.id),
  ]);
  const canInvite = ctx.can("team.manage");
  const plan = getPlan(ctx.workspace.plan);

  // Агент, тестовый чат, каналы и «Час закрытия» появятся на следующих этапах: пока эти шаги честно «не начаты».
  const steps: Step[] = [
    { key: "agent", done: false, soon: true },
    { key: "test", done: false, soon: true },
    { key: "channel", done: false, soon: true },
    // Приглашать может только владелец — менеджеру шаг не показываем.
    ...(canInvite ? [{ key: "team", done: memberCount > 1, soon: false } satisfies Step] : []),
    { key: "closingHour", done: false, soon: true },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  const firstName = ctx.user.name.trim().split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={firstName ? t("greeting", { name: firstName }) : t("greetingNoName")}
        description={t("subtitle")}
      />

      <div className="grid items-start gap-4 lg:grid-cols-5 lg:gap-6">
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <h2 className="text-h3 text-foreground">{t("checklist.title")}</h2>
              <p className="text-sm text-muted-foreground tabular-nums">
                {t("checklist.progress", { done: doneCount, total: steps.length })}
              </p>
            </div>
            <Progress
              value={Math.round((doneCount / steps.length) * 100)}
              locale={locale}
              aria-label={t("checklist.progressLabel")}
              className="mt-2"
            />
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col divide-y divide-border">
              {steps.map((step, index) => (
                <li key={step.key} className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4 first:pt-1 last:pb-0">
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                    <p className={step.soon ? "text-sm font-medium text-muted-foreground" : "text-sm font-medium text-foreground"}>
                      {t(`checklist.steps.${step.key}.title`)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {step.key === "team" && step.done
                        ? t("checklist.steps.team.members", { count: memberCount })
                        : t(`checklist.steps.${step.key}.text`)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-12 sm:pl-0">
                    <StatusBadge tone={step.done ? "success" : "neutral"}>
                      {step.done ? t("checklist.statusDone") : t("checklist.statusTodo")}
                    </StatusBadge>
                    {step.soon ? (
                      <span className="text-small text-muted-foreground">{tCommon("status.soon")}</span>
                    ) : step.key === "team" ? (
                      <Link
                        href={ROUTES.settingsTeam}
                        className={buttonVariants({ variant: step.done ? "outline" : "default", size: "sm" })}
                      >
                        {step.done ? t("checklist.steps.team.actionDone") : t("checklist.steps.team.action")}
                        <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4 lg:col-span-2 lg:gap-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 className="text-h3 text-foreground">{t("closingHour.title")}</h2>
                <StatusBadge tone="neutral">{t("closingHour.status")}</StatusBadge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="text-sm text-foreground">{t("closingHour.text")}</p>
              <ul aria-label={t("closingHour.groupsLabel")} className="flex flex-col gap-2.5 text-sm text-foreground">
                <li className="flex items-center gap-2.5">
                  <HandCoinsIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  {t("closingHour.ready")}
                </li>
                <li className="flex items-center gap-2.5">
                  <HourglassIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  {t("closingHour.thinking")}
                </li>
                <li className="flex items-center gap-2.5">
                  <CircleXIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  {t("closingHour.lost")}
                </li>
              </ul>
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                <p>{t("closingHour.timezone", { timezone: timeZoneLabel(ctx.workspace.timezone) })}</p>
                <p>{t("closingHour.note")}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-h3 text-foreground">{t("usage.title")}</h2>
                <p className="text-sm text-muted-foreground">{tApp("usage.plan", { plan: tPlans(`${plan.id}.name`) })}</p>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <UsageMeters usage={usage} />
              {ctx.can("billing.manage") ? (
                <Link
                  href={ROUTES.billing}
                  className="inline-flex items-center gap-1.5 self-start rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t("usage.billingLink")}
                  <ArrowRightIcon aria-hidden="true" className="size-4" />
                </Link>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
