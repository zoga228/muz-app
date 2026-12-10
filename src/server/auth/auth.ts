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
import { ROUTES } from "@/config/routes";
import { prisma } from "@/server/db";
import { sendExistingAccountEmail, sendMagicLinkEmail, sendResetPasswordEmail, sendVerificationEmail } from "./emails";

export const MIN_PASSWORD_LENGTH = 8;
/** Ссылка для входа живёт 15 минут. */
export const MAGIC_LINK_TTL_SECONDS = 15 * 60;
/** Ссылка подтверждения почты живёт сутки. */
export const EMAIL_VERIFICATION_TTL_SECONDS = 24 * 60 * 60;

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
      // Пароль начинает работать только после подтверждения почты. Иначе чужой адрес можно
      // «занять» заранее: зарегистрироваться на него со своим паролем и дождаться, пока
      // настоящий владелец войдёт по ссылке или примет приглашение.
      requireEmailVerification: true,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendResetPasswordEmail(user.email, url);
      },
      // Экран регистрации не говорит, занят ли адрес; настоящий владелец узнаёт об этом из письма.
      onExistingUserSignUp: async ({ user }) => {
        await sendExistingAccountEmail(
          user.email,
          new URL(ROUTES.login, config.APP_PUBLIC_URL).toString(),
          new URL(ROUTES.forgotPassword, config.APP_PUBLIC_URL).toString(),
        );
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // Попытка войти с неподтверждённой почтой отправляет письмо ещё раз.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: EMAIL_VERIFICATION_TTL_SECONDS,
      sendVerificationEmail: async ({ user, url }) => {
        await sendVerificationEmail(user.email, url);
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    plugins: [
      // Вход по ссылке подтверждает почту. Если аккаунт до этого не был подтверждён, библиотека
      // удаляет его пароль и сессии — тест tests/integration/auth.test.ts закрепляет это поведение.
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
