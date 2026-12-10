/**
 * Письма входа: ссылка для входа, сброс пароля, приглашение в команду.
 * Тексты лежат в `messages/ru/emails.json`.
 */
import { createTranslator } from "next-intl";
import { BRAND_NAME } from "@/config/brand";
import { DEFAULT_LOCALE } from "@/i18n/config";
import messages from "../../../messages/ru";
import { sendEmail } from "@/server/providers/email";

function translator() {
  return createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "emails" });
}

export async function sendMagicLinkEmail(to: string, url: string): Promise<void> {
  const t = translator();
  await sendEmail({
    to,
    subject: t("magicLink.subject", { brand: BRAND_NAME }),
    text: t("magicLink.text", { brand: BRAND_NAME, url }),
  });
}

export async function sendVerificationEmail(to: string, url: string): Promise<void> {
  const t = translator();
  await sendEmail({
    to,
    subject: t("verifyEmail.subject", { brand: BRAND_NAME }),
    text: t("verifyEmail.text", { brand: BRAND_NAME, url }),
  });
}

/** Регистрация на уже занятый адрес: владельцу аккаунта уходит подсказка, экран при этом ничего не раскрывает. */
export async function sendExistingAccountEmail(to: string, loginUrl: string, resetUrl: string): Promise<void> {
  const t = translator();
  await sendEmail({
    to,
    subject: t("existingAccount.subject", { brand: BRAND_NAME }),
    text: t("existingAccount.text", { brand: BRAND_NAME, loginUrl, resetUrl }),
  });
}

export async function sendResetPasswordEmail(to: string, url: string): Promise<void> {
  const t = translator();
  await sendEmail({
    to,
    subject: t("resetPassword.subject", { brand: BRAND_NAME }),
    text: t("resetPassword.text", { brand: BRAND_NAME, url }),
  });
}

export async function sendInvitationEmail(input: {
  to: string;
  url: string;
  workspaceName: string;
  inviterName: string;
}): Promise<void> {
  const t = translator();
  await sendEmail({
    to: input.to,
    subject: t("invitation.subject", { brand: BRAND_NAME, workspace: input.workspaceName }),
    text: t("invitation.text", {
      brand: BRAND_NAME,
      workspace: input.workspaceName,
      inviter: input.inviterName,
      url: input.url,
    }),
  });
}
