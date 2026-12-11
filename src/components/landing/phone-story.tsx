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
    <div ref={rootRef} className="mt-12 overflow-x-clip md:mt-16">
      {/* Узкий экран: вкладки шагов, текст выбранного шага и телефон. */}
      <div className="lg:hidden">
        <div role="tablist" aria-label={t("eyebrow")} className="grid grid-cols-4 gap-1.5 rounded-full bg-muted p-1.5">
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
                "relative h-9 focus-visible:focus-ring overflow-hidden rounded-full text-sm font-medium transition-colors",
                index === active ? "bg-card text-foreground shadow-float" : "text-muted-foreground",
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
        <div id="how-step-panel" role="tabpanel" aria-live="polite" className="mt-6 flex min-h-[8.5rem] flex-col gap-2">
          <span className="text-small font-medium text-muted-foreground">
            {t("progress", { number: active + 1, total: steps.length })}
          </span>
          <h3 className="text-h2 text-balance text-foreground">{current.title}</h3>
          <p className="text-body text-pretty text-muted-foreground">{current.text}</p>
        </div>
        <div className="mt-8 rounded-hero bg-hero bg-linear-to-br from-hero to-hero-2 px-2 py-6 sm:px-5">{phone}</div>
      </div>

      {/* Широкий экран: шаги прокручиваются, телефон прилип. */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
        <ol className="divide-y divide-border border-y border-border">
          {steps.map((step, index) => (
            <li
              key={step.key}
              ref={(element) => {
                stepRefs.current[index] = element;
              }}
              data-index={index}
              className="flex min-h-[max(15rem,40vh)] items-center py-8 first:min-h-[max(19rem,45vh)] last:min-h-[max(20rem,50vh)]"
            >
              <div
                className={cx(
                  "flex max-w-[30rem] flex-col gap-3 border-l-2 py-2 pl-6 transition-colors duration-500 motion-reduce:transition-none",
                  index === active ? "border-primary" : "border-transparent",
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
                <h3 className="text-h1 text-balance text-foreground">{step.title}</h3>
                <p className="text-lead text-pretty text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="relative">
          <div className="sticky top-[max(6rem,calc(50vh-18rem))] rounded-hero bg-hero bg-linear-to-br from-hero to-hero-2 px-6 py-6">
            {phone}
            <div aria-hidden className="mx-auto mt-6 flex w-fit gap-1.5">
              {steps.map((step, index) => (
                <span
                  key={step.key}
                  className={cx(
                    "h-1.5 rounded-full transition-all duration-500",
                    index === active ? "w-6 bg-hero-foreground" : "w-1.5 bg-hero-foreground/40",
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
