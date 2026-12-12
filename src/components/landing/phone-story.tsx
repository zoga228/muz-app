"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Phone } from "./phone";
import { cx } from "./primitives";
import { RollingNumber } from "./rolling-number";

export type StoryStep = { key: string; title: string; text: string; screen: ReactNode };

/** Как часто телефон сам переключает шаг на узком экране, пока посетитель не выбрал шаг сам. */
const AUTO_ADVANCE_MS = 5200;
const WIDE = "(min-width: 64rem)";

/**
 * История запуска: телефон стоит на месте, а экран меняется по шагам.
 * На широком экране шаг выбирается прокруткой (текст слева, телефон прилип справа),
 * на узком — вкладками над телефоном; там же шаги листаются сами, пока посетитель их не трогает.
 */
export function PhoneStory({ steps }: { steps: StoryStep[] }) {
  const t = useTranslations("landing.how");
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState(false);
  const stepRefs = useRef<Array<HTMLElement | null>>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  // Широкий экран: активен тот шаг, что пересекает середину окна.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!window.matchMedia(WIDE).matches) return;
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-48% 0px -48% 0px" },
    );
    for (const element of stepRefs.current) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Узкий экран: шаги листаются сами, пока блок виден и посетитель ничего не выбрал.
  useEffect(() => {
    if (picked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), { threshold: 0.5 });
    if (rootRef.current) observer.observe(rootRef.current);
    const timer = window.setInterval(() => {
      if (visible && !window.matchMedia(WIDE).matches && !document.hidden) {
        setActive((index) => (index + 1) % steps.length);
      }
    }, AUTO_ADVANCE_MS);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [picked, steps.length]);

  const current = steps[active];

  const phone = (
    <Phone>
      {steps.map((step, index) => (
        <div
          key={step.key}
          aria-hidden
          data-active={index === active}
          className={cx(
            "group/screen absolute inset-0 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none",
            index === active ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0",
          )}
        >
          {step.screen}
        </div>
      ))}
    </Phone>
  );

  return (
    <div ref={rootRef} className="mt-9 overflow-x-clip md:mt-12">
      {/* Узкий экран: вкладки шагов, текст выбранного шага и телефон. */}
      <div className="lg:hidden">
        <div role="tablist" aria-label={t("eyebrow")} className="grid grid-cols-4 gap-1 rounded-full border border-border bg-muted p-1">
          {steps.map((step, index) => (
            <button
              key={step.key}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-controls="how-step-panel"
              onClick={() => {
                setPicked(true);
                setActive(index);
              }}
              className={cx(
                "relative h-11 overflow-hidden rounded-full text-sm font-medium transition-colors focus-visible:focus-ring",
                index === active ? "bg-card text-primary shadow-float" : "text-muted-foreground",
              )}
            >
              <RollingNumber value={index + 1} />
              {index === active && !picked ? (
                <span
                  key={active}
                  aria-hidden
                  className="absolute inset-x-3 bottom-1 h-0.5 origin-left animate-fill rounded-full bg-primary"
                  style={{ animationDuration: `${AUTO_ADVANCE_MS}ms`, animationTimingFunction: "linear" }}
                />
              ) : null}
            </button>
          ))}
        </div>
        <div id="how-step-panel" role="tabpanel" aria-live="polite" className="mt-5 flex min-h-[9rem] flex-col gap-2 px-1">
          <span className="text-small font-medium text-muted-foreground">
            {t("progress", { number: active + 1, total: steps.length })}
          </span>
          <h3 className="text-h2 text-balance text-foreground">{current.title}</h3>
          <p className="text-body text-pretty text-muted-foreground">{current.text}</p>
        </div>
        <div className="mt-5 px-1 py-5">{phone}</div>
      </div>

      {/* Широкий экран: шаги прокручиваются, телефон прилип. */}
      <div className="hidden lg:grid lg:grid-cols-2 lg:gap-12 xl:gap-18">
        <ol className="divide-y divide-border">
          {steps.map((step, index) => (
            <li
              key={step.key}
              ref={(element) => {
                stepRefs.current[index] = element;
              }}
              data-index={index}
              className="flex min-h-[clamp(15rem,36svh,22rem)] items-center py-6 first:min-h-[max(20rem,42svh)] last:min-h-[max(21rem,45svh)]"
            >
              <div
                className={cx(
                  "flex w-full flex-col gap-3 rounded-card border border-l-2 p-6 transition-colors duration-500 motion-reduce:transition-none",
                  index === active ? "border-border border-l-primary bg-background" : "border-transparent",
                )}
              >
                <span className="inline-flex items-center gap-3 text-small font-medium text-muted-foreground">
                  <span
                    className={cx(
                        "inline-flex size-9 items-center justify-center rounded-lg text-sm tabular-nums transition-colors duration-300",
                      index === active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    <RollingNumber value={index + 1} />
                  </span>
                  {t("progress", { number: index + 1, total: steps.length })}
                </span>
                <h3 className="text-h1 tracking-[-0.038em] text-balance text-foreground">{step.title}</h3>
                <p className="max-w-[28rem] text-lead text-pretty text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="relative">
          <div className="sticky top-[max(5.5rem,calc(50svh-18rem))] px-6 py-3">
            {phone}
            <div aria-hidden className="mx-auto mt-4 flex w-fit gap-1.5">
              {steps.map((step, index) => (
                <span
                  key={step.key}
                  className={cx(
                    "h-1.5 rounded-full transition-all duration-500",
                    index === active ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/35",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
