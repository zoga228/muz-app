import { BRAND_NAME } from "@/config/brand";
import { cn } from "@/lib/utils";

/**
 * Логотип: знак + название. Название берётся из конфига — смена `BRAND_NAME` меняет логотип везде.
 * Знак собственный и не привязан к буквам названия: реплика в диалоге с тремя точками «агент отвечает».
 * Цвета — токены, поэтому знак перекрашивается вместе с брендом и темой
 * (тот же рисунок с числами бренда — в значке вкладки src/app/icon.svg).
 * Размер знака следует за размером шрифта: `className="text-xl"` увеличит логотип целиком.
 */
export function Logo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[0.45em] text-[1.0625rem] leading-none font-semibold tracking-[-0.01em] text-foreground",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="size-[1.5em] shrink-0">
        <rect width="24" height="24" rx="7.5" className="fill-primary" />
        <path
          d="M8.6 6.2h6.8a3.1 3.1 0 0 1 3.1 3.1v4.1a3.1 3.1 0 0 1-3.1 3.1h-3.3l-2.9 2.3a.55.55 0 0 1-.9-.43V16.4a3.1 3.1 0 0 1-2.8-3.08V9.3a3.1 3.1 0 0 1 3.1-3.1Z"
          className="fill-primary-foreground"
        />
        <g className="fill-primary">
          <circle cx="8.9" cy="11.35" r="1.1" />
          <circle cx="12" cy="11.35" r="1.1" />
          <circle cx="15.1" cy="11.35" r="1.1" />
        </g>
      </svg>
      {showName ? <span>{BRAND_NAME}</span> : <span className="sr-only">{BRAND_NAME}</span>}
    </span>
  );
}
