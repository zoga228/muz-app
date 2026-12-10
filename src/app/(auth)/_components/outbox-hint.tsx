import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { MailWarningIcon } from "lucide-react";
import { DEV_OUTBOX_PATH, isDevOutboxAvailable } from "@/app/dev/outbox/available";
import { authLinkClass } from "./auth-card";

/**
 * Подсказка на экранах «Проверьте почту»: пока почта не подключена, письмо никуда не уходит —
 * показываем, где его прочитать. В продакшене и с настоящей почтой подсказки нет.
 * Серверный компонент: решение принимается по настройкам сервера, а не в браузере.
 */
export async function OutboxHint() {
  if (!isDevOutboxAvailable()) return null;
  const t = await getTranslations("auth.devOutbox");
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-small text-muted-foreground">
      <MailWarningIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <span>
        {t.rich("hint", {
          link: (chunks) => (
            <Link href={DEV_OUTBOX_PATH} target="_blank" className={authLinkClass}>
              {chunks}
            </Link>
          ),
        })}
      </span>
    </p>
  );
}
