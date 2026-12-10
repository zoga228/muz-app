import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Блок настроек: карточка с заголовком, пояснением и местом под статус или действие справа. */
export function SettingsCard({
  title,
  description,
  aside,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-card flex flex-col gap-5 border border-border bg-card p-5 text-card-foreground md:p-6", className)}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <h2 className="text-h3 text-foreground">{title}</h2>
          {description ? <p className="max-w-2xl text-sm text-pretty text-muted-foreground">{description}</p> : null}
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </header>
      {children}
    </section>
  );
}
