"use client";

/**
 * Пока вкладка открыта, инбокс перечитывается каждые 5 секунд — новые сообщения видны без перезагрузки.
 * Живой поток событий заменит это на этапе 4.
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const INTERVAL_MS = 5000;

export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
