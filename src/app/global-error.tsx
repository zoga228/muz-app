"use client";

import { useEffect } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { StatusScreen } from "@/components/app-shell/status-screen";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { BRAND_NAME } from "@/config/brand";
import { DEFAULT_LOCALE } from "@/i18n/config";
import common from "../../messages/ru/common.json";
import errors from "../../messages/ru/errors.json";
import "./globals.css";

/**
 * Сбой в корневом макете. Эта страница заменяет макет целиком, поэтому сама рисует <html> и <body>
 * и берёт тексты прямо из файлов: провайдера переводов и темы здесь уже нет.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  useEffect(() => {
    // Тему выбирает next-themes в корневом макете; здесь повторяем его выбор по сохранённому значению.
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem("theme");
    } catch {
      // Хранилище недоступно — остаётся тема системы.
    }
    const dark = stored === "dark" || (stored !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  }, []);

  return (
    <html lang={DEFAULT_LOCALE} className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <title>{`${errors.unexpected} · ${BRAND_NAME}`}</title>
        <header className="flex h-14 items-center px-4 md:px-8">
          <Logo />
        </header>
        <main className="flex flex-1 flex-col">
          <StatusScreen
            mark={<TriangleAlertIcon aria-hidden="true" />}
            title={errors.unexpected}
            action={
              <Button size="lg" onClick={() => retry()}>
                {common.actions.retry}
              </Button>
            }
          />
        </main>
      </body>
    </html>
  );
}
