/** Языки интерфейса. Сейчас один; второй добавляется файлами в `messages/<язык>/`. */
export const LOCALES = ["ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";
/** Часовой пояс для дат в интерфейсе, когда воркспейс ещё не известен (лендинг, вход). */
export const DEFAULT_TIME_ZONE = "Asia/Almaty";
