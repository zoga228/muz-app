import type { ReactNode } from "react";

/**
 * Экран «не найдено» и «что-то пошло не так»: крупный код или значок, одна фраза, подсказка и действие.
 * Без хуков — подходит и серверным, и клиентским страницам ошибок.
 */
export function StatusScreen({
  mark,
  title,
  hint,
  action,
}: {
  /** Короткая отметка над заголовком: код ответа или иконка. */
  mark: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-accent text-base font-semibold text-accent-foreground tabular-nums [&_svg]:size-6">
        {mark}
      </div>
      <div className="flex max-w-md flex-col gap-2">
        <h1 className="text-h2 text-balance text-foreground">{title}</h1>
        {hint ? <p className="text-body text-balance text-muted-foreground">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}
