/**
 * Окружение автотестов. Выполняется в каждом тестовом процессе до импорта кода.
 * Секреты здесь тестовые и нигде больше не используются.
 */
import { TEST_DATABASE_URL } from "./test-db";

(process.env as Record<string, string>).NODE_ENV = "test";
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.APP_PUBLIC_URL = "http://localhost:3000";
process.env.AUTH_SECRET = "test-auth-secret-test-auth-secret-0123456789";
process.env.ENCRYPTION_KEYS =
  "t1:MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=,t2:ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA=";
process.env.ENCRYPTION_ACTIVE_KEY_ID = "t1";
process.env.EMAIL_PROVIDER = "console";
