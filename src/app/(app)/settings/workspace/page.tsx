import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowRightIcon } from "lucide-react";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { buttonVariants } from "@/components/ui/button";
import { getPlan, USAGE_METRICS } from "@/config/plans";
import { ROUTES } from "@/config/routes";
import { now } from "@/server/clock";
import { getWorkspaceSettings, WORKSPACE_NAME_MAX, WORKSPACE_NAME_MIN } from "@/server/workspaces/service";
import { formatUtcOffset, WORKSPACE_TIME_ZONES } from "@/server/workspaces/timezones";
import { SettingsCard } from "../_components/settings-card";
import { settingsMetadata } from "../_lib/metadata";
import { WorkspaceForm } from "./workspace-form";

export const generateMetadata = () => settingsMetadata("workspace");

export default async function WorkspaceSettingsPage() {
  const ctx = await requirePagePermission("workspace.manage");
  const [t, tPlans, format, workspace] = await Promise.all([
    getTranslations("settings.workspace"),
    getTranslations("plans"),
    getFormatter(),
    getWorkspaceSettings(ctx.workspace.id),
  ]);

  const at = now();
  const timeZones: Array<{ value: string; label: string }> = WORKSPACE_TIME_ZONES.map((zone) => ({
    value: zone.id,
    label: `${t(`timezones.${zone.key}`)} (${formatUtcOffset(zone.id, at)})`,
  }));
  // Пояс, заданный не через эту форму (например, при импорте), не должен пропасть из списка.
  if (!timeZones.some((zone) => zone.value === workspace.timezone)) {
    timeZones.unshift({ value: workspace.timezone, label: `${workspace.timezone} (${formatUtcOffset(workspace.timezone, at)})` });
  }

  const plan = getPlan(workspace.plan);

  return (
    <>
      <SettingsCard title={t("title")} description={t("description")}>
        <WorkspaceForm
          initialName={workspace.name}
          initialTimeZone={workspace.timezone}
          timeZones={timeZones}
          nameMin={WORKSPACE_NAME_MIN}
          nameMax={WORKSPACE_NAME_MAX}
        />
      </SettingsCard>

      <SettingsCard
        title={t("planTitle")}
        description={t("planDescription")}
        aside={
          ctx.can("billing.manage") ? (
            <Link href={ROUTES.billing} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {t("toBilling")}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          ) : null
        }
      >
        <div className="flex flex-col gap-4 border-t border-border pt-5">
          <div className="space-y-1">
            <p className="text-h3 text-foreground">{tPlans(`${plan.id}.name`)}</p>
            <p className="text-sm text-pretty text-muted-foreground">{tPlans(`${plan.id}.summary`)}</p>
          </div>
          <dl className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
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
        </div>
      </SettingsCard>
    </>
  );
}
