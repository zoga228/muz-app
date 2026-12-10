import type { ReactNode } from "react";

/** Заголовок страницы кабинета: название, одна фраза о разделе и место под одно главное действие. */
export function PageHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 space-y-1">
        <h1 className="text-h2 text-foreground">{title}</h1>
        {description ? <p className="text-body max-w-2xl text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
