"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties } from "react";
import { cx } from "./primitives";

const REEL_STEPS = [3, 2, 1, 0];

/**
 * Сохраняет готовую строку для читалок. На экране прокручиваются только цифры,
 * остальные знаки и форматирование остаются такими, какими их передал переводчик.
 */
export function RollingNumber({ value, className }: { value: number | string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { once: true });
  const text = String(value);
  const parts = text.match(/\d|\D+/g) ?? [];

  return (
    <span ref={ref} className={cx("relative", className)} data-rolling-active={visible ? "" : undefined}>
      <span className="sr-only">{text}</span>
      <span key={text} aria-hidden="true" className="landing-number-face">
        {parts.map((part, index) => {
          if (!/^\d$/.test(part)) return <span key={index} className="landing-number-literal" data-glyph={part} />;

          return (
            <span key={index} className="landing-digit" style={{ "--digit-delay": `${index * 36}ms` } as CSSProperties}>
              <span className="landing-digit-reel">
                {REEL_STEPS.map((step) => (
                  <span key={step} className="landing-digit-glyph" data-glyph={(Number(part) + 10 - step) % 10} />
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
