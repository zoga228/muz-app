import type { ComponentType, ReactNode } from "react";
import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, ClockIcon, InfoIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "destructive" | "neutral" | "info";

const TONE_ICON: Record<StatusTone, ComponentType<{ className?: string }>> = {
  success: CircleCheckIcon,
  warning: ClockIcon,
  destructive: CircleXIcon,
  neutral: CircleDashedIcon,
  info: InfoIcon,
};

const TONE_SURFACE: Record<StatusTone, string> = {
  success: "bg-success/12",
  warning: "bg-warning/14",
  destructive: "bg-destructive/12",
  neutral: "bg-muted",
  info: "bg-accent",
};

const TONE_ICON_COLOR: Record<StatusTone, string> = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
  neutral: "text-muted-foreground",
  info: "text-accent-foreground",
};

/**
 * Статус = иконка + слово (DESIGN.md, раздел 3): цвет только у иконки и бледной подложки,
 * слово пишется основным цветом текста. Одним цветом статус не передаётся никогда.
 */
export function StatusBadge({
  tone = "neutral",
  icon: Icon,
  children,
  className,
}: {
  tone?: StatusTone;
  /** Своя иконка вместо стандартной для тона. */
  icon?: ComponentType<{ className?: string }>;
  children: ReactNode;
  className?: string;
}) {
  const ToneIcon = Icon ?? TONE_ICON[tone];
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[0.8125rem] leading-none font-medium whitespace-nowrap text-foreground",
        TONE_SURFACE[tone],
        className,
      )}
    >
      <ToneIcon className={cn("size-3.5 shrink-0", TONE_ICON_COLOR[tone])} />
      {children}
    </span>
  );
}
