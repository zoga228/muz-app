import { ArrowRightIcon, BotIcon, CalendarDaysIcon, ClockIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";
import { PillLink, Section, SplitHeading } from "./primitives";
import { SECTION_IDS } from "./sections";
import { StudioObject } from "./studio-object";

const GROUPS = [
  { key: "ready", tone: "success", items: ["a", "b", "c"] },
  { key: "thinking", tone: "warning", items: ["a", "b"] },
  { key: "lost", tone: "destructive", items: ["a", "b"] },
] as const satisfies ReadonlyArray<{ key: string; tone: StatusTone; items: readonly string[] }>;

/** «Час закрытия» — наша фишка: макет вечерней сводки в Telegram и две инверсные плитки-тезиса. */
export async function ClosingHour() {
  const t = await getTranslations("landing.closingHour");

  // Ключи строк сводки перечислены явно, чтобы тексты проверялись типами.
  const lines = {
    ready: [t("summary.readyItems.a"), t("summary.readyItems.b"), t("summary.readyItems.c")],
    thinking: [t("summary.thinkingItems.a"), t("summary.thinkingItems.b")],
    lost: [t("summary.lostItems.a"), t("summary.lostItems.b")],
  };

  return (
    <Section id={SECTION_IDS.closingHour} labelledBy="closing-hour-title">
      <SplitHeading
        id="closing-hour-title"
        eyebrow={t("eyebrow")}
        eyebrowIcon={ClockIcon}
        title={t("title")}
        lead={t("lead")}
        action={
          <PillLink href={ROUTES.start} variant="inverse" className="mt-2">
            {t("cta")}
            <ArrowRightIcon aria-hidden />
          </PillLink>
        }
      />

      <div className="mt-12 grid gap-4 md:mt-16 md:gap-6 lg:grid-cols-4">
        {/* Широкая карточка: сообщение бота, как оно выглядит в Telegram */}
        <figure className="flex flex-col gap-4 rounded-hero bg-muted p-4 sm:p-8 lg:col-span-2">
          <figcaption className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <BotIcon aria-hidden className="size-5" />
              </span>
              <span className="text-body font-medium text-foreground">{t("summary.bot", { brand: BRAND_NAME })}</span>
            </span>
            <span className="rounded-full bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {t("summary.sample")}
            </span>
          </figcaption>

          <div className="flex flex-col gap-5 rounded-card rounded-tl-md bg-card p-4 text-card-foreground sm:p-5">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="text-h3 text-foreground">{t("summary.heading")}</span>
              <span className="text-small text-muted-foreground">{t("summary.date")}</span>
            </p>

            {GROUPS.map((group) => (
              <div key={group.key} className="flex flex-col gap-2">
                <p className="flex items-center gap-2">
                  <StatusBadge tone={group.tone}>{t(`summary.${group.key}`)}</StatusBadge>
                  <span className="text-small font-medium text-muted-foreground tabular-nums">
                    {lines[group.key].length}
                  </span>
                </p>
                <ul className="flex flex-col gap-1.5 pl-1">
                  {lines[group.key].map((line) => (
                    <li key={line} className="flex gap-2.5 text-body text-pretty text-foreground">
                      <span aria-hidden="true" className="mt-[0.6em] size-1 shrink-0 rounded-full bg-muted-foreground" />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <p className="flex items-center gap-1.5 border-t border-border pt-4 text-small font-medium text-primary">
              {t("summary.open")}
              <ArrowRightIcon aria-hidden className="size-3.5" />
            </p>
          </div>
        </figure>

        {/* Время сводки: на витрине — часы с перекидными цифрами */}
        <div className="flex flex-col gap-2 overflow-hidden rounded-hero bg-muted p-6 text-foreground sm:p-8">
          <StudioObject src="/landing/clock.webp" className="mx-auto -mt-4 mb-1 size-44 sm:size-48" />
          <p className="text-h1 whitespace-nowrap">{t("tiles.time.value")}</p>
          <p className="text-lead text-muted-foreground">{t("tiles.time.title")}</p>
          <p className="mt-auto pt-6 text-body text-pretty text-muted-foreground">{t("tiles.time.text")}</p>
        </div>
        <div className="flex flex-col gap-2 rounded-hero bg-inverse p-6 text-inverse-foreground sm:p-8">
          <p className="text-h1 whitespace-nowrap">{t("tiles.lists.value")}</p>
          <p className="text-lead text-inverse-foreground/75">{t("tiles.lists.title")}</p>
          <p className="mt-auto pt-6 text-body text-pretty text-inverse-foreground/75">{t("tiles.lists.text")}</p>
        </div>
      </div>

      <p className="mt-6 flex items-start gap-2.5 text-body text-pretty text-muted-foreground">
        <CalendarDaysIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t("weekly")}
      </p>
    </Section>
  );
}
