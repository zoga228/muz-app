/**
 * Проверка переменных окружения. Секреты живут только в `.env` (см. `.env.example`).
 *
 * Читается лениво: модуль можно импортировать в тестах и скриптах без полного окружения,
 * ошибка появится только при первом обращении к `env()`.
 */
import { z } from "zod";

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== "" ? value.trim() : undefined));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  /** Публичный адрес приложения. Если начинается с https — включаются вебхуки вместо опроса. */
  APP_PUBLIC_URL: z.url().default("http://localhost:3000"),

  /** Строка подключения к PostgreSQL. Локально её подставляет `npm run dev` (встроенная база). */
  DATABASE_URL: optionalString,
  /** Прямое подключение без пула соединений (Neon). Его берут миграции и очередь задач; без него — DATABASE_URL. */
  DATABASE_URL_UNPOOLED: optionalString,
  /** Адрес сеансового пула Supabase. При наличии заменяет DATABASE_URL и DATABASE_URL_UNPOOLED. */
  SUPABASE_DATABASE_URL: optionalString,

  /** Секрет подписи сессий, не короче 32 символов. */
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET должен быть не короче 32 символов"),

  /**
   * Ключи шифрования секретов каналов: `id:base64(32 байта)`, через запятую.
   * Старые ключи остаются в списке, пока ими зашифрованы данные.
   */
  ENCRYPTION_KEYS: z.string().min(1, "ENCRYPTION_KEYS не задан"),
  /** Каким ключом шифровать новые данные. */
  ENCRYPTION_ACTIVE_KEY_ID: z.string().min(1, "ENCRYPTION_ACTIVE_KEY_ID не задан"),

  /** Почта: `console` печатает письма в терминал и складывает в `.data/outbox`, `smtp` отправляет по-настоящему. */
  EMAIL_PROVIDER: z.enum(["console", "smtp"]).default("console"),
  SMTP_URL: optionalString,
  EMAIL_FROM: optionalString,

  /**
   * Meta (WhatsApp и Instagram). Без ключей каналы работают через симулятор, настоящее подключение скрыто.
   * App ID и Configuration ID — не секреты (видны в браузере); App Secret — секрет.
   */
  META_APP_ID: optionalString,
  META_APP_SECRET: optionalString,
  /** Configuration ID из Facebook Login for Business — кнопка «Подключить WhatsApp». */
  META_WA_CONFIG_ID: optionalString,
  /** Configuration ID из настройки Instagram API with Unified Login. */
  META_IG_CONFIG_ID: optionalString,
  /** Версия Graph API для WhatsApp, например v25.0. */
  META_GRAPH_VERSION: z
    .string()
    .regex(/^v\d+\.\d+$/, "META_GRAPH_VERSION в виде v25.0")
    .default("v25.0"),
  /** Строка, которую Meta присылает при проверке адреса вебхука. Задаёте её же в настройках приложения. */
  META_WEBHOOK_VERIFY_TOKEN: optionalString,
  /** Секрет прежнего Instagram Login для уже подключённых вебхуков. */
  INSTAGRAM_APP_SECRET: optionalString,
}).refine((config) => Boolean(config.DATABASE_URL || config.SUPABASE_DATABASE_URL), {
  path: ["DATABASE_URL"],
  message: "Укажите DATABASE_URL или SUPABASE_DATABASE_URL",
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => `  • ${issue.path.join(".") || "(env)"}: ${issue.message}`);
    throw new Error(
      `Не хватает настроек в .env:\n${lines.join("\n")}\nСм. .env.example. При запуске через \`npm run dev\` файл .env создаётся сам.`,
    );
  }
  if (parsed.data.EMAIL_PROVIDER === "smtp" && !parsed.data.SMTP_URL) {
    throw new Error("EMAIL_PROVIDER=smtp требует SMTP_URL (см. .env.example).");
  }
  cached = parsed.data;
  return cached;
}

/** Только для тестов: сбросить кэш после изменения process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}

export function isProduction(): boolean {
  return env().NODE_ENV === "production";
}
