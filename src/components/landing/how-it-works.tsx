import type { CSSProperties, ReactNode } from "react";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  BookOpenCheckIcon,
  GlobeIcon,
  MessagesSquareIcon,
  PlugIcon,
  RocketIcon,
  RouteIcon,
  SparklesIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/ui/status-badge";
import { PhoneHeader, TypingDots } from "./phone";
import { PhoneStory } from "./phone-story";
import { CenteredHeading, cx, markAccent, Section } from "./primitives";
import { RollingNumber } from "./rolling-number";
import { CHANNELS, SECTION_IDS } from "./sections";

/** Элемент экрана появляется, когда его шаг становится активным; задержка — порядок появления. */
const IN = "group-data-[active=true]/screen:animate-appear";
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

function Row({ label, value, style }: { label: ReactNode; value: ReactNode; style?: CSSProperties }) {
  return (
    <div
      className={cx(IN, "flex items-center justify-between gap-3 rounded-2xl bg-card px-3.5 py-3 text-sm")}
      style={style}
    >
      <span className="min-w-0 text-foreground">{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  );
}

function ChatBubble({ from, children, style }: { from: "client" | "agent"; children: ReactNode; style?: CSSProperties }) {
  const isAgent = from === "agent";
  return (
    <p
      className={cx(
        IN,
        "max-w-[86%] rounded-2xl px-3.5 py-2 text-sm text-pretty",
        isAgent ? "self-start rounded-bl-md bg-card text-foreground" : "self-end rounded-br-md bg-primary text-primary-foreground",
      )}
      style={style}
    >
      {children}
    </p>
  );
}

/** «Как это работает»: история запуска на экране телефона. */
export async function HowItWorks() {
  const t = await getTranslations("landing.how");
  const tChannels = await getTranslations("landing.channelNames");
  const channelIcon = (key: (typeof CHANNELS)[number]["key"]) => CHANNELS.find((channel) => channel.key === key)!.icon;

  const screens: Record<"site" | "draft" | "test" | "connect", ReactNode> = {
    site: (
      <div className="flex h-full flex-col bg-muted">
        <PhoneHeader icon={SparklesIcon} title={t("mock.appTitle")} />
        <div className="flex flex-col gap-3 p-4">
          <div className="flex h-11 items-center gap-2 rounded-full border border-input bg-card px-4 text-sm">
            <GlobeIcon className="size-4 text-muted-foreground" />
            <span className="group-data-[active=true]/screen:animate-type" style={delay(200)}>
              {t("mock.siteField")}
            </span>
            <span className="ml-auto inline-flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <ArrowRightIcon className="size-3.5" />
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-border">
            <div
              className="h-full origin-left rounded-full bg-primary group-data-[active=true]/screen:animate-fill"
              style={delay(1300)}
            />
          </div>
          <Row
            style={delay(1500)}
            label={t("mock.reading")}
            value={<StatusBadge tone="success">{t("mock.done")}</StatusBadge>}
          />
          <Row
            style={delay(2100)}
            label={t("mock.found")}
            value={<StatusBadge tone="success">{t("mock.done")}</StatusBadge>}
          />
          <Row
            style={delay(2700)}
            label={t("mock.script")}
            value={<StatusBadge tone="warning">{t("mock.inProgress")}</StatusBadge>}
          />
        </div>
      </div>
    ),
    draft: (
      <div className="flex h-full flex-col bg-muted">
        <PhoneHeader icon={BookOpenCheckIcon} title={t("mock.kbTitle")} />
        <div className="flex flex-col gap-3 p-4">
          <Row
            style={delay(100)}
            label={t("mock.kbInstallment")}
            value={<span className="font-medium">{t("mock.kbInstallmentValue")}</span>}
          />
          <Row
            style={delay(200)}
            label={t("mock.kbHours")}
            value={<RollingNumber className="font-medium" value={t("mock.kbHoursValue")} />}
          />
          <p
            className={cx(IN, "self-end rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground")}
            style={delay(700)}
          >
            {t("mock.kbEditRequest")}
          </p>
          <div className={cx(IN, "flex flex-col gap-3 rounded-2xl bg-card p-3.5 ring-1 ring-primary/30")} style={delay(1400)}>
            <span className="text-xs font-medium text-muted-foreground">{t("mock.kbChange")}</span>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-foreground">{t("mock.kbService")}</span>
              <span className="flex items-baseline gap-2 tabular-nums">
                <s className="text-muted-foreground"><RollingNumber value={t("mock.kbOldPrice")} /></s>
                <RollingNumber className="font-semibold text-foreground" value={t("mock.kbPrice")} />
              </span>
            </div>
            <span className="inline-flex h-9 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">
              {t("mock.apply")}
            </span>
          </div>
        </div>
      </div>
    ),
    test: (
      <div className="flex h-full flex-col bg-muted">
        <PhoneHeader icon={MessagesSquareIcon} title={t("mock.chatTitle")} />
        <div className="flex flex-1 flex-col gap-2.5 p-4">
          <span className="self-center rounded-full bg-card px-3 py-1 text-xs text-muted-foreground">{t("mock.chatHint")}</span>
          <ChatBubble from="client" style={delay(200)}>
            {t("mock.testQuestion")}
          </ChatBubble>
          <span
            className={cx(
              "self-start overflow-hidden rounded-2xl rounded-bl-md bg-card px-3.5 py-3 text-muted-foreground",
              "group-data-[active=true]/screen:animate-typing-bubble",
            )}
            style={delay(550)}
          >
            <TypingDots />
          </span>
          <ChatBubble from="agent" style={delay(1700)}>
            {t("mock.testAnswer")}
          </ChatBubble>
          <ChatBubble from="client" style={delay(2600)}>
            {t("mock.testQuestion2")}
          </ChatBubble>
          <ChatBubble from="agent" style={delay(3500)}>
            {t("mock.testAnswer2")}
          </ChatBubble>
        </div>
        <div className="m-3 mt-0 flex h-11 items-center justify-between rounded-full bg-card pr-1.5 pl-4 text-sm text-muted-foreground">
          {t("mock.composer")}
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ArrowUpIcon className="size-4" />
          </span>
        </div>
      </div>
    ),
    connect: (
      <div className="flex h-full flex-col bg-muted">
        <PhoneHeader icon={PlugIcon} title={t("mock.channelsTitle")} />
        <div className="flex flex-col gap-3 p-4">
          {(
            [
              { key: "telegram", connected: true },
              { key: "site", connected: true },
              { key: "whatsapp", connected: false },
              { key: "instagram", connected: false },
            ] as const
          ).map(({ key, connected }, index) => {
            const Icon = channelIcon(key);
            return (
              <Row
                key={key}
                style={delay(150 + index * 250)}
                label={
                  <span className="flex items-center gap-2.5">
                    <Icon className="size-4 text-muted-foreground" />
                    {tChannels(key)}
                  </span>
                }
                value={
                  <StatusBadge tone={connected ? "success" : "neutral"}>
                    {connected ? t("mock.connected") : t("mock.notConnected")}
                  </StatusBadge>
                }
              />
            );
          })}
          <div className={cx(IN, "mt-2 flex items-center gap-2.5 rounded-2xl bg-accent px-3.5 py-3 text-sm text-accent-foreground")} style={delay(1500)}>
            <RocketIcon className="size-4 shrink-0" />
            {t("mock.ready")}
          </div>
        </div>
      </div>
    ),
  };

  const steps = (["site", "draft", "test", "connect"] as const).map((key) => ({
    key,
    title: t(`steps.${key}.title`),
    text: t(`steps.${key}.text`),
    screen: screens[key],
  }));

  return (
    <Section id={SECTION_IDS.how} labelledBy="how-title" className="border-y border-border bg-card">
      <CenteredHeading
        id="how-title"
        eyebrow={t("eyebrow")}
        eyebrowIcon={RouteIcon}
        title={t.rich("title", { mark: markAccent })}
        lead={t("lead")}
      />
      <PhoneStory steps={steps} />
    </Section>
  );
}
