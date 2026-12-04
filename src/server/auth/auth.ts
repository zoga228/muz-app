/**
 * Настройка входа (Better Auth): email + пароль и вход по ссылке из письма.
 * Остальной код не обращается к библиотеке напрямую — только через `./session`.
 */
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { BRAND_NAME } from "@/config/brand";
import { env } from "@/config/env";
import { prisma } from "@/server/db";
import { sendMagicLinkEmail, sendResetPasswordEmail } from "./emails";

export const MIN_PASSWORD_LENGTH = 8;
/** Ссылка для входа живёт 15 минут. */
export const MAGIC_LINK_TTL_SECONDS = 15 * 60;

function createAuth() {
  const config = env();
  return betterAuth({
    appName: BRAND_NAME,
    baseURL: config.APP_PUBLIC_URL,
    secret: config.AUTH_SECRET,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      autoSignIn: true,
      sendResetPassword: async ({ user, url }) => {
        await sendResetPasswordEmail(user.email, url);
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_TTL_SECONDS,
        sendMagicLink: async ({ email, url }) => {
          await sendMagicLinkEmail(email, url);
        },
      }),
      // Должен идти последним: записывает cookie сессии из серверных действий.
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __muzAuth?: Auth };

/** Экземпляр создаётся при первом обращении: импорт модуля не требует готового окружения. */
export function getAuth(): Auth {
  if (!globalForAuth.__muzAuth) globalForAuth.__muzAuth = createAuth();
  return globalForAuth.__muzAuth;
}
