import { BRAND_EMAIL_FROM } from "@/config/brand";
import { env } from "@/config/env";
import { ConsoleEmailSender } from "./console";
import { SmtpEmailSender } from "./smtp";
import type { EmailMessage, EmailSender } from "./types";

let sender: EmailSender | undefined;

/** Реализация почты выбирается по `.env`: нет настроек SMTP — работает заглушка. */
export function getEmailSender(): EmailSender {
  if (sender) return sender;
  const config = env();
  sender =
    config.EMAIL_PROVIDER === "smtp" && config.SMTP_URL
      ? new SmtpEmailSender(config.SMTP_URL, config.EMAIL_FROM ?? BRAND_EMAIL_FROM)
      : new ConsoleEmailSender();
  return sender;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  await getEmailSender().send(message);
}

/** Только для тестов. */
export function setEmailSenderForTests(next: EmailSender | undefined): void {
  sender = next;
}

export type { EmailMessage, EmailSender } from "./types";
