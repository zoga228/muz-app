"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

/** Общие обёртки всего приложения: тема (светлая, тёмная, как в системе), подсказки, всплывающие сообщения. */
export function AppProviders({ children }: { children: ReactNode }) {
  const t = useTranslations("common.a11y");
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster containerAriaLabel={t("notifications")} />
    </ThemeProvider>
  );
}
