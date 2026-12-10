import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Progress } from "@/components/ui/progress";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import type { UsageState, UsageStatus } from "@/server/usage";

const STATUS_TONE: Record<UsageStatus, StatusTone> = {
  ok: "success",
  warning: "warning",
  exceeded: "destructive",
};

/** Цвет полосы — дополнение к статусу: сам статус передан иконкой и словом. */
const INDICATOR_CLASS: Record<UsageStatus, string> = {
  ok: "",
  warning: "[&_[data-slot=progress-indicator]]:bg-warning",
  exceeded: "[&_[data-slot=progress-indicator]]:bg-destructive",
};

/**
 * Счётчики использования по лимитам тарифа: название метрики, «использовано из лимита»
 * или «Без лимита», полоса и статус словом. Используется на главной и на странице тарифов.
 */
export async function UsageMeters({ usage, columns = 1 }: { usage: UsageState[]; columns?: 1 | 2 }) {
  const t = await getTranslations("app.usage");
  const tPlans = await getTranslations("plans");
  const format = await getFormatter();
  // Язык задаём явно: иначе сервер и браузер по-разному пишут проценты для скринридера.
  const locale = await getLocale();

  return (
    <ul
      aria-label={t("listLabel")}
      className={columns === 2 ? "grid gap-x-10 gap-y-6 sm:grid-cols-2" : "flex flex-col gap-5"}
    >
      {usage.map((state) => {
        const name = tPlans(`metrics.${state.metric}`);
        const percent = state.ratio === null ? null : Math.max(0, Math.min(100, Math.round(state.ratio * 100)));
        return (
          <li key={state.metric} className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
              <span className="text-sm font-medium text-foreground">{name}</span>
              <StatusBadge tone={STATUS_TONE[state.status]}>{t(`status.${state.status}`)}</StatusBadge>
            </div>
            {state.limit === null ? (
              <p className="text-sm text-muted-foreground tabular-nums">
                {format.number(state.used)} · {tPlans("unlimited")}
              </p>
            ) : (
              <>
                <Progress value={percent} locale={locale} aria-label={name} className={INDICATOR_CLASS[state.status]} />
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t("ofLimit", { used: format.number(state.used), limit: format.number(state.limit) })}
                </p>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
