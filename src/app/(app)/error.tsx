"use client";

import { useEffect } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusScreen } from "@/components/app-shell/status-screen";
import { Button } from "@/components/ui/button";

/** Сбой страницы кабинета: меню остаётся на месте, страницу можно запросить ещё раз. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("errors");
  const tCommon = useTranslations("common");

  useEffect(() => {
    // Подробности — в консоли и журнале сервера; пользователю внутренности не показываем.
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      mark={<TriangleAlertIcon aria-hidden="true" />}
      title={t("unexpected")}
      action={
        <Button size="lg" onClick={() => retry()}>
          {tCommon("actions.retry")}
        </Button>
      }
    />
  );
}
