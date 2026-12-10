import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Карточка экрана входа: заголовок, пояснение, содержимое и строка под карточкой. */
export function AuthCard({
  title,
  description,
  children,
  footer,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      <section className={cn("rounded-card border border-border bg-card p-6 text-card-foreground sm:p-8", className)}>
        <header className="mb-6 flex flex-col gap-2">
          <h1 className="text-h2 text-balance">{title}</h1>
          {description ? <p className="text-body text-pretty text-muted-foreground">{description}</p> : null}
        </header>
        {children}
      </section>
      {footer ? <p className="text-center text-small text-pretty break-words text-muted-foreground">{footer}</p> : null}
    </div>
  );
}

/** Ссылка внутри текста экранов входа. */
export const authLinkClass =
  "rounded-sm font-medium text-foreground underline underline-offset-4 hover:text-primary";
