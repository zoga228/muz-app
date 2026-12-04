import { BRAND_NAME } from "@/config/brand";
import { cn } from "@/lib/utils";

/**
 * Словесный знак продукта. Название берётся из конфига: смена `BRAND_NAME` меняет логотип везде.
 * Знак — круг core-цвета с «вырезом»-репликой; собственный, без заимствований.
 */
export function Logo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight text-foreground", className)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0">
        <circle cx="12" cy="12" r="11" className="fill-primary" />
        <path
          d="M7.5 15.5v-5a2 2 0 0 1 3.6-1.2L12 10.5l.9-1.2a2 2 0 0 1 3.6 1.2v5"
          className="stroke-primary-foreground"
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showName ? <span>{BRAND_NAME}</span> : <span className="sr-only">{BRAND_NAME}</span>}
    </span>
  );
}
