export type EmailMessage = {
  to: string;
  subject: string;
  /** Текстовая версия письма — обязательна. */
  text: string;
  html?: string;
};

export interface EmailSender {
  /** Имя реализации: показывается на странице подключений и в журнале. */
  readonly kind: "console" | "smtp";
  send(message: EmailMessage): Promise<void>;
}
