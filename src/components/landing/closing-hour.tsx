import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { ROUTES } from "@/config/routes";
import { AmbientVideo } from "./ambient-video";
import styles from "./closing-clock.module.css";
import { ClosingClock } from "./closing-clock";
import { PillLink, Section } from "./primitives";
import { RollingNumber } from "./rolling-number";
import { SECTION_IDS } from "./sections";

const GROUPS = [
  { key: "ready", tone: "success", items: ["a", "b", "c"] },
  { key: "thinking", tone: "warning", items: ["a", "b"] },
  { key: "lost", tone: "destructive", items: ["a", "b"] },
] as const satisfies ReadonlyArray<{ key: string; tone: StatusTone; items: readonly string[] }>;

/** Макет вечерней сводки в Telegram и время её отправки. */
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
      <div data-scroll-stagger className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:grid-rows-[auto_1fr]">
        <div className="reveal flex flex-col items-start gap-4 lg:col-start-1 lg:row-start-1">
          <h2 id="closing-hour-title" className="text-h1 tracking-[-0.038em] text-balance text-foreground">
            {t("title")}
          </h2>
          <PillLink href={ROUTES.start} className="mt-2">
            {t("cta")}
            <ArrowRightIcon aria-hidden />
          </PillLink>
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <p className="reveal max-w-[35rem] text-lead text-pretty text-muted-foreground">{t("lead")}</p>
          <ClosingClock />
          <div data-scroll-card className="relative isolate mt-auto overflow-hidden rounded-hero border border-hero-foreground/15 bg-hero p-5 text-hero-foreground sm:p-7">
            <AmbientVideo />
            <p className={`${styles.scheduleTime} text-h1 whitespace-nowrap text-landing-action`}><RollingNumber value={t("tiles.time.value")} /></p>
            <p className="mt-1 text-lead">{t("tiles.time.title")}</p>
            <p className="mt-4 text-body text-pretty text-hero-muted">{t("tiles.time.text")}</p>
          </div>
        </div>

        <figure data-scroll-card className="min-w-0 rounded-hero border border-border bg-background p-5 text-foreground sm:p-7 lg:col-start-1 lg:row-start-2 lg:self-end">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border pb-4">
            <span className="text-h2">{t("summary.heading")}</span>
            <span className="text-small text-muted-foreground">{t("summary.date")}</span>
          </figcaption>

          {GROUPS.map((group) => (
            <div key={group.key} className="flex flex-col gap-2 border-b border-border py-4">
              <p className="flex items-center gap-2.5">
                <StatusBadge tone={group.tone}>{t(`summary.${group.key}`)}</StatusBadge>
                <span className="text-small font-medium text-muted-foreground tabular-nums">
                  <RollingNumber value={lines[group.key].length} />
                </span>
              </p>
              <ul className="flex flex-col gap-1.5 pl-1">
                {lines[group.key].map((line) => (
                  <li key={line} className="flex gap-2.5 text-body text-pretty">
                    <span aria-hidden="true" className="mt-[0.6em] size-1 shrink-0 rounded-full bg-muted-foreground" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <p className="flex items-center gap-1.5 pt-4 text-small font-medium text-primary">
            {t("summary.open")}
            <ArrowRightIcon aria-hidden className="size-3.5" />
          </p>
        </figure>

      </div>
    </Section>
  );
}
