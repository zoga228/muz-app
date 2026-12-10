import type { ComponentType, ReactNode } from "react";
import { MailCheckIcon } from "lucide-react";

/**
 * Итоговый экран внутри карточки: «Проверьте почту», «Пароль изменён», «Ссылка не работает».
 * Помечен как «статус»: скринридер сам прочитает результат отправки формы.
 */
export function Notice({
  icon: Icon = MailCheckIcon,
  title,
  children,
  actions,
}: {
  icon?: ComponentType<{ className?: string }>;
  /** Не нужен, если заголовок уже есть у карточки. */
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4" role="status" aria-live="polite">
      <span className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col gap-2">
        {title ? <h2 className="text-h3">{title}</h2> : null}
        <div className="flex flex-col gap-3 text-body text-pretty text-muted-foreground">{children}</div>
      </div>
      {actions ? <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:flex-wrap">{actions}</div> : null}
    </div>
  );
}
