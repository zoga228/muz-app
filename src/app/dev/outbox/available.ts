import { ROUTES } from "@/config/routes";

/**
 * Страница «Письма (разработка)» существует только там, где письма не отправляются по-настоящему:
 * почта-заглушка и не продакшен. В остальных случаях её как будто нет.
 *
 * Две настройки читаются напрямую, без полной проверки окружения: подсказка стоит на статических
 * экранах входа, а при сборке остальных переменных (базы, секретов) может ещё не быть.
 */
export function isDevOutboxAvailable(): boolean {
  const provider = process.env.EMAIL_PROVIDER?.trim() || "console";
  return process.env.NODE_ENV !== "production" && provider === "console";
}

export const DEV_OUTBOX_PATH = ROUTES.devOutbox;
