"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusScreen } from "@/components/app-shell/status-screen";
import { Logo } from "@/components/brand/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";

/** Сбой страницы вне кабинета: лендинг, вход, приглашение. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("errors");
  const tCommon = useTranslations("common");

  useEffect(() => {
    // Подробности — в консоли и журнале сервера; пользователю внутренности не показываем.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-svh flex-1 flex-col bg-background">
      <header className="flex h-14 items-center px-4 md:px-8">
        <Link href={ROUTES.landing} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 flex-col">
        <StatusScreen
          mark={<TriangleAlertIcon aria-hidden="true" />}
          title={t("unexpected")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" onClick={() => retry()}>
                {tCommon("actions.retry")}
              </Button>
              <Link href={ROUTES.landing} className={buttonVariants({ variant: "outline", size: "lg" })}>
                {t("toHome")}
              </Link>
            </div>
          }
        />
      </main>
    </div>
  );
}
