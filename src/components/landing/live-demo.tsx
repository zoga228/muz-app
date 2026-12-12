"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  CalendarClockIcon,
  CheckIcon,
  ArrowLeftIcon,
  ArrowUpRightIcon,
  HandIcon,
  InfoIcon,
  ReceiptTextIcon,
  RotateCcwIcon,
  SparklesIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/ui/status-badge";
import { TypingDots } from "./phone";
import { cx, pillClass } from "./primitives";
import { RollingNumber } from "./rolling-number";

/** Вопросы записанного примера и карточка, которую агент прикладывает к ответу. */
const SCRIPT = [
  { key: "price", card: null, logSize: 2 },
  { key: "discount", card: null, logSize: 2 },
  { key: "booking", card: "slots", logSize: 2 },
  { key: "pay", card: "invoice", logSize: 3 },
  { key: "human", card: "handoff", logSize: 2 },
] as const;

type ScriptKey = (typeof SCRIPT)[number]["key"];
type Message = { id: number; from: "client" | "agent"; key: ScriptKey };

/** Сколько агент «печатает» и с каким шагом появляются строки журнала. */
const TYPING_MS = 1100;
const LOG_STEP_MS = 380;
const AGENT_AVATAR = "/landing/demo-agent.webp";

/**
 * Живой пример: посетитель задаёт вопросы клиента, агент отвечает и прикладывает карточки
 * (свободное время, счёт, передача человеку), а журнал показывает, что агент сделал.
 * Ответы записаны заранее — блок прямо говорит об этом.
 */
export function LiveDemo() {
  const t = useTranslations("landing.demo");
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [log, setLog] = useState<Array<{ id: string; text: string }>>([]);
  const timers = useRef<number[]>([]);
  const chatRef = useRef<HTMLDivElement>(null);
  const chatWindowRef = useRef<HTMLDivElement>(null);
  const firstQuestionRef = useRef<HTMLButtonElement>(null);
  const nextId = useRef(0);
  const isEmpty = messages.length === 0;

  useEffect(
    () => () => timers.current.forEach((timer) => window.clearTimeout(timer)),
    [],
  );

  // Новая реплика — переписка прокручивается вниз (только сама переписка, не страница).
  useEffect(() => {
    const chat = chatRef.current;
    if (chat) chat.scrollTo({ top: chat.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  const asked = new Set(
    messages
      .filter((message) => message.from === "client")
      .map((message) => message.key),
  );

  function later(ms: number, run: () => void) {
    timers.current.push(window.setTimeout(run, ms));
  }

  function ask(item: (typeof SCRIPT)[number]) {
    if (typing || asked.has(item.key)) return;
    setMessages((list) => [
      ...list,
      { id: nextId.current++, from: "client", key: item.key },
    ]);
    later(350, () => setTyping(true));
    later(350 + TYPING_MS, () => {
      setTyping(false);
      setMessages((list) => [
        ...list,
        { id: nextId.current++, from: "agent", key: item.key },
      ]);
      for (let index = 0; index < item.logSize; index++) {
        later(250 + index * LOG_STEP_MS, () =>
          setLog((entries) => [
            {
              id: `${item.key}-${index}`,
              text: t(`items.${item.key}.log.${index}`),
            },
            ...entries,
          ]),
        );
      }
    });
  }

  function reset() {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    setMessages([]);
    setTyping(false);
    setLog([]);
  }

  return (
    <div className="grid gap-4 rounded-[1.25rem] bg-background p-3 text-foreground sm:p-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-x-5 lg:gap-y-0">
      <div className="order-1 flex min-w-0 flex-col gap-3 rounded-card border border-border bg-card p-3 sm:p-5 lg:order-none lg:col-start-1 lg:row-start-1">
        <h3 className="text-small font-semibold text-foreground">
          {t("questions")}
        </h3>
        <ul className="flex flex-col gap-2">
          {SCRIPT.map((item, index) => {
            const done = asked.has(item.key);
            return (
              <li key={item.key}>
                <button
                  ref={index === 0 ? firstQuestionRef : undefined}
                  type="button"
                  onClick={(event) => {
                    ask(item);
                    if (event.detail > 0 && window.matchMedia("(width < 64rem)").matches) {
                      chatWindowRef.current?.scrollIntoView({
                        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                        block: "start",
                      });
                    }
                  }}
                  disabled={done || typing}
                  className={cx(
                    "group flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-body transition-colors duration-200 focus-visible:focus-ring sm:px-3.5",
                    done
                      ? "border-transparent bg-transparent text-muted-foreground"
                      : "border-border/80 bg-background text-foreground enabled:hover:border-primary/30 enabled:hover:bg-accent",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    {t(`items.${item.key}.q`)}
                  </span>
                  {done ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-small">
                      <CheckIcon aria-hidden className="size-4 text-success" />
                      {t("asked")}
                    </span>
                  ) : (
                    <ArrowUpRightIcon aria-hidden className="size-4 shrink-0 text-accent-foreground motion-safe:transition-transform motion-safe:group-enabled:group-hover:translate-x-0.5 motion-safe:group-enabled:group-hover:-translate-y-0.5" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="order-3 flex min-w-0 flex-col gap-4 px-2 pb-2 sm:px-4 lg:order-none lg:col-start-1 lg:row-start-2 lg:pt-5">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-small font-medium text-muted-foreground">
              {t("log")}
            </h3>
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={reset}
                className={pillClass("ghost", "sm", "-my-1.5 -mr-2")}
              >
                <RotateCcwIcon aria-hidden />
                {t("reset")}
              </button>
            ) : null}
          </div>
          <ol
            role="log"
            aria-live="polite"
            className="flex min-h-[7.5rem] flex-col gap-1.5"
          >
            {log.length === 0 ? (
              <li className="text-body text-muted-foreground">
                {t("logEmpty")}
              </li>
            ) : (
              log.slice(0, 5).map((entry, index) => (
                <li
                  key={entry.id}
                  className={cx(
                    "flex animate-appear items-center gap-2.5 text-body text-foreground transition-opacity",
                    index > 2 && "opacity-50",
                  )}
                >
                  <SparklesIcon
                    aria-hidden
                    className="size-4 shrink-0 text-primary"
                  />
                  {entry.text}
                </li>
              ))
            )}
          </ol>
        </div>

        <p className="mt-auto flex items-start gap-2 text-small text-muted-foreground">
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("note")}
        </p>
      </div>

      {/* Окно переписки */}
      <div ref={chatWindowRef} className="order-2 flex h-[clamp(23rem,65svh,32rem)] min-w-0 scroll-mt-20 flex-col overflow-hidden rounded-card border border-border bg-card shadow-float lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="flex min-h-17 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border bg-card px-3 py-2.5 sm:px-5">
          <span className="text-sm font-semibold text-foreground">{t("chatTitle")}</span>
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-muted py-1 pr-3 pl-1 text-xs font-medium text-foreground">
            <Image src={AGENT_AVATAR} alt="" width={32} height={32} unoptimized className="size-8 shrink-0 rounded-full object-cover" />
            <span>{t("chatStatus")}</span>
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />
          </span>
        </div>

        <div
          ref={chatRef}
          aria-live="polite"
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-muted bg-linear-to-br from-background via-background to-accent/65 px-3 py-5 sm:px-6"
        >
          <div className={cx("flex flex-col items-start gap-3", isEmpty ? "m-auto w-full max-w-[21rem]" : "max-w-[86%] self-start")}>
            <div className="flex items-end gap-2.5">
              <Image src={AGENT_AVATAR} alt="" width={32} height={32} unoptimized className="size-8 shrink-0 rounded-full object-cover" />
              <p className="rounded-2xl rounded-bl-md border border-border bg-card px-3.5 py-2.5 text-body text-foreground sm:px-4">
                {t("greeting")}
              </p>
            </div>
            {isEmpty ? (
              <button
                type="button"
                onClick={() => firstQuestionRef.current?.focus()}
                className="group ml-[2.625rem] inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/15 bg-card px-3 py-2 text-left text-small font-medium text-accent-foreground transition-colors hover:bg-accent focus-visible:focus-ring"
              >
                <ArrowLeftIcon aria-hidden className="size-4 shrink-0 rotate-90 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 lg:rotate-0 lg:group-hover:-translate-x-0.5 lg:group-hover:translate-y-0" />
                {t("composer")}
              </button>
            ) : null}
          </div>
          {messages.map((message) =>
            message.from === "client" ? (
              <p
                key={message.id}
                className="max-w-[80%] animate-appear self-end rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-body text-primary-foreground"
              >
                {t(`items.${message.key}.q`)}
              </p>
            ) : (
              <div
                key={message.id}
                className="flex max-w-[86%] animate-appear flex-col gap-2 self-start"
              >
                <p className="rounded-2xl rounded-bl-md bg-card px-4 py-2.5 text-body text-foreground ring-1 ring-border">
                  {t(`items.${message.key}.a`)}
                </p>
                <AgentCard
                  kind={SCRIPT.find((item) => item.key === message.key)!.card}
                />
              </div>
            ),
          )}
          {typing ? (
            <span className="inline-flex animate-appear items-center gap-2 self-start rounded-2xl rounded-bl-md bg-card px-4 py-3 text-muted-foreground ring-1 ring-border">
              <TypingDots />
              <span className="sr-only">{t("typing")}</span>
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 border-t border-border px-4 py-3">
          <span
            aria-hidden
            className="flex h-10 flex-1 items-center rounded-full bg-muted px-4 text-sm text-muted-foreground"
          >
            {t("input")}
          </span>
        </div>
      </div>
    </div>
  );
}

function AgentCard({ kind }: { kind: (typeof SCRIPT)[number]["card"] }) {
  const t = useTranslations("landing.demo.cards");
  if (kind === "slots") {
    return (
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-card p-3 ring-1 ring-border">
        <CalendarClockIcon
          aria-hidden
          className="size-5 shrink-0 text-primary"
        />
        <span className="text-sm font-medium text-foreground">
          {t("slotsTitle")}
        </span>
        <span className="ml-auto flex gap-1.5">
          {[t("slot1"), t("slot2")].map((slot) => (
            <span
              key={slot}
              className="rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground tabular-nums"
            >
              <RollingNumber value={slot} />
            </span>
          ))}
        </span>
      </div>
    );
  }
  if (kind === "invoice") {
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <ReceiptTextIcon aria-hidden className="size-4 text-primary" />
          {t("invoiceTitle")}
        </div>
        <div className="flex items-end justify-between gap-3">
          <span className="text-h2 font-semibold text-foreground tabular-nums">
            <RollingNumber value={t("invoiceAmount")} />
          </span>
          <StatusBadge tone="warning">{t("invoiceStatus")}</StatusBadge>
        </div>
        <span className="inline-flex h-10 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">
          {t("invoicePay")}
        </span>
      </div>
    );
  }
  if (kind === "handoff") {
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-accent p-3.5 text-accent-foreground">
        <HandIcon aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">{t("handoffTitle")}</span>
          <span className="text-sm">{t("handoffText")}</span>
        </div>
      </div>
    );
  }
  return null;
}
