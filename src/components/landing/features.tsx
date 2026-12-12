import type { ReactNode } from "react";
import {
  BellRingIcon,
  BookOpenCheckIcon,
  BotIcon,
  CornerDownRightIcon,
  HandIcon,
  LanguagesIcon,
  LayersIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  SquareKanbanIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/ui/status-badge";
import { AmbientVideo } from "./ambient-video";
import { Bubble, cx, FeatureCard, IconDisc, markAccent, MiniCard, Section, SplitHeading } from "./primitives";
import { RollingNumber } from "./rolling-number";
import { RingingBell } from "./ringing-bell";
import { SECTION_IDS } from "./sections";
import { StudioObject } from "./studio-object";

function FeatureText({ title, text }: { title: ReactNode; text: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-h2 text-balance text-foreground">{title}</h3>
      <p className="max-w-[34rem] text-body text-pretty text-muted-foreground">{text}</p>
    </div>
  );
}

/** «Возможности»: bento из светлых фича-карточек и одной инверсной плитки. */
export async function Features() {
  const t = await getTranslations("landing.features");
  const tHero = await getTranslations("landing.hero.invoice");

  const stages = [
    { key: "stageNew", active: false },
    { key: "stageQualified", active: false },
    { key: "stageInvoice", active: true },
    { key: "stagePaid", active: false },
  ] as const;

  return (
    <Section id={SECTION_IDS.features} labelledBy="features-title">
      <SplitHeading
        id="features-title"
        eyebrow={t("eyebrow")}
        eyebrowIcon={LayersIcon}
        title={t.rich("title", { mark: markAccent })}
      />

      <div data-scroll-stagger className="mt-8 grid gap-3.5 md:mt-10 md:grid-cols-6 md:gap-5">
        {/* База знаний — широкая карточка */}
        <FeatureCard className="md:col-span-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center md:gap-7 lg:col-span-4">
          <div className="flex min-w-0 flex-col gap-4">
            <IconDisc icon={BookOpenCheckIcon} />
            <FeatureText title={t("items.knowledge.title")} text={t("items.knowledge.text")} />
          </div>
          <MiniCard className="flex flex-col gap-2.5">
            <Bubble from="client">{t("mock.question")}</Bubble>
            <Bubble from="agent">{t("mock.answer")}</Bubble>
            <div className="flex justify-end">
              <StatusBadge tone="info" icon={CornerDownRightIcon}>
                {t("mock.handoffNote")}
              </StatusBadge>
            </div>
          </MiniCard>
        </FeatureCard>

        {/* «Взять на себя» — инверсная плитка: заголовок сверху, описание прижато к низу */}
        <div data-scroll-card className="relative isolate flex flex-col gap-4 overflow-hidden rounded-hero bg-hero p-5 text-hero-foreground sm:p-7 md:col-span-6 lg:col-span-2">
          <AmbientVideo />
          <div className="flex items-start gap-3">
            <IconDisc icon={HandIcon} tone="onHero" />
            <h3 className="text-h2 text-balance">{t("items.handoff.title")}</h3>
          </div>
          <RingingBell label={t("mock.ringBell")} />
          <div
            aria-hidden="true"
            className="flex flex-wrap items-center justify-between gap-2 rounded-full bg-hero-foreground/10 py-1.5 pr-1.5 pl-4"
          >
            <span className="flex items-center gap-2 text-small">
              <BotIcon className="size-4" />
              {t("mock.agentAnswers")}
            </span>
            <span className="rounded-full bg-hero-foreground px-3 py-1.5 text-small font-medium text-hero">
              {t("mock.takeOver")}
            </span>
          </div>
          <p className="mt-auto text-body text-pretty text-hero-muted">{t("items.handoff.text")}</p>
        </div>

        {/* Обучение словами: «было / стало» подписано текстом, а не только цветом */}
        <FeatureCard className="md:col-span-3 lg:col-span-2">
          <IconDisc icon={PencilLineIcon} />
          <FeatureText title={t("items.learning.title")} text={t("items.learning.text")} />
          <MiniCard className="mt-auto flex flex-col gap-2.5">
            <Bubble from="client">{t("mock.ownerSays")}</Bubble>
            <div className="flex flex-col gap-1.5 text-body">
              <p className="flex items-baseline gap-2 rounded-lg bg-destructive/10 px-3 py-2">
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{t("mock.was")}</span>
                <span className="text-foreground line-through">{t("mock.wasText")}</span>
              </p>
              <p className="flex items-baseline gap-2 rounded-lg bg-success/12 px-3 py-2">
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{t("mock.now")}</span>
                <span className="font-medium text-foreground">{t("mock.nowText")}</span>
              </p>
            </div>
          </MiniCard>
        </FeatureCard>

        {/* Воронка */}
        <FeatureCard className="md:col-span-3 lg:col-span-2">
          <IconDisc icon={SquareKanbanIcon} />
          <FeatureText title={t("items.pipeline.title")} text={t("items.pipeline.text")} />
          <MiniCard className="mt-auto">
            <ol className="flex flex-col gap-1.5">
              {stages.map(({ key, active }) => (
                <li
                  key={key}
                  className={cx(
                    "flex h-9 items-center gap-2.5 rounded-lg px-3 text-body",
                    active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground",
                  )}
                >
                  <span
                    className={cx("size-2 shrink-0 rounded-full", active ? "bg-primary" : "border border-input")}
                  />
                  {t(`mock.${key}`)}
                </li>
              ))}
            </ol>
          </MiniCard>
        </FeatureCard>

        {/* Счёт и запись */}
        <FeatureCard className="md:col-span-6 lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <IconDisc icon={ReceiptTextIcon} />
            <StudioObject src="/landing/receipt.webp" className="-mt-4 -mr-3 -mb-10 size-32 sm:size-36" />
          </div>
          <FeatureText title={t("items.payment.title")} text={t("items.payment.text")} />
          <MiniCard className="mt-auto flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <span className="text-small text-muted-foreground">{tHero("item")}</span>
              <RollingNumber className="text-h3 whitespace-nowrap" value={tHero("amount")} />
            </div>
            <StatusBadge tone="warning" className="self-start">
              {t("mock.invoiceWaiting")}
            </StatusBadge>
          </MiniCard>
        </FeatureCard>

        {/* Языки */}
        <FeatureCard className="md:col-span-3">
          <IconDisc icon={LanguagesIcon} />
          <FeatureText title={t("items.languages.title")} text={t("items.languages.text")} />
          <MiniCard className="mt-auto flex flex-wrap gap-2">
            {(["langRu", "langKk", "langMix"] as const).map((key) => (
              <span key={key} lang={key === "langRu" ? "ru" : "kk"} className="rounded-full bg-muted px-3.5 py-2 text-body text-foreground">
                {t(`mock.${key}`)}
              </span>
            ))}
          </MiniCard>
        </FeatureCard>

        {/* Дожимы и согласие */}
        <FeatureCard className="md:col-span-3">
          <IconDisc icon={BellRingIcon} />
          <FeatureText title={t("items.followups.title")} text={t("items.followups.text")} />
          <MiniCard className="mt-auto flex flex-col">
            {(
              [
                { key: "followupDay1", ok: true },
                { key: "followupDay3", ok: false },
              ] as const
            ).map(({ key, ok }) => (
              <div
                key={key}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-border py-2.5 text-body first:pt-0 last:border-b-0 last:pb-0"
              >
                <span className="text-foreground">{t(`mock.${key}`)}</span>
                <StatusBadge tone={ok ? "success" : "neutral"}>{ok ? t("mock.consent") : t("mock.noConsent")}</StatusBadge>
              </div>
            ))}
          </MiniCard>
        </FeatureCard>
      </div>
    </Section>
  );
}
