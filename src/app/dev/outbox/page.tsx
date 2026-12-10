import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { InboxIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { StatusBadge } from "@/components/ui/status-badge";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { readOutbox } from "@/server/providers/email/console";
import { isDevOutboxAvailable } from "./available";

// Страница только для разработки: тексты здесь не переводятся и в messages не выносятся.
export const metadata: Metadata = { title: "Письма (разработка)", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;

/** Текст письма со ссылками, которые можно открыть. Ссылками становятся только адреса http(s). */
function withLinks(text: string): ReactNode[] {
  return text.split(URL_PATTERN).map((part, index) =>
    index % 2 === 1 ? (
      <a
        key={index}
        href={part}
        className="break-all font-medium text-primary underline underline-offset-4 hover:no-underline"
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export default async function DevOutboxPage() {
  if (!isDevOutboxAvailable()) notFound();

  const emails = await readOutbox(50);
  const time = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "medium", timeZone: DEFAULT_TIME_ZONE });

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex items-center justify-between">
        <Logo />
        <ThemeToggle />
      </header>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-h2">Письма (разработка)</h1>
          <StatusBadge tone="warning">Почта не подключена</StatusBadge>
        </div>
        <p className="max-w-prose text-body text-pretty text-muted-foreground">
          Письма не отправляются: они сохраняются на этом компьютере и видны только здесь. Новые сверху, показаны
          последние 50. Чтобы письма уходили по-настоящему, задайте EMAIL_PROVIDER=smtp и SMTP_URL в файле .env — эта
          страница тогда исчезнет.
        </p>
      </div>

      {emails.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-12 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <InboxIcon className="size-5" aria-hidden="true" />
          </span>
          <p className="text-body text-muted-foreground">
            Писем пока нет. Зарегистрируйтесь или запросите вход по ссылке — письмо появится здесь.
          </p>
        </div>
      ) : (
        <ol className="flex flex-col gap-4">
          {emails.map((email) => (
            <li key={email.id}>
              <article className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 text-card-foreground">
                <header className="flex flex-col gap-1">
                  <h2 className="text-h3 text-balance">{email.subject}</h2>
                  <p className="flex flex-wrap gap-x-3 gap-y-1 text-small text-muted-foreground">
                    <span>
                      Кому: <span className="break-all text-foreground">{email.to}</span>
                    </span>
                    <time dateTime={email.sentAt} className="tabular-nums">
                      {time.format(new Date(email.sentAt))}
                    </time>
                  </p>
                </header>
                <p className="text-body break-words whitespace-pre-wrap">{withLinks(email.text)}</p>
              </article>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
