/**
 * Настоящая отправка писем через SMTP. Включается `EMAIL_PROVIDER=smtp` и `SMTP_URL`.
 * 🔌 Код написан по документации nodemailer; на настоящем почтовом сервере не запускался.
 */
import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, EmailSender } from "./types";

export class SmtpEmailSender implements EmailSender {
  readonly kind = "smtp" as const;
  private readonly transporter: Transporter;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transporter = nodemailer.createTransport(smtpUrl);
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }
}
