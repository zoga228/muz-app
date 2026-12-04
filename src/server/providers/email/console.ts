/**
 * Почта-заглушка для разработки: письмо печатается в терминал и сохраняется
 * в `.data/outbox/`, откуда его читают страница «Письма (разработка)» и автотесты.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { EmailMessage, EmailSender } from "./types";

export const OUTBOX_DIR = path.resolve(process.cwd(), ".data", "outbox");

export type StoredEmail = EmailMessage & { id: string; sentAt: string };

export class ConsoleEmailSender implements EmailSender {
  readonly kind = "console" as const;

  async send(message: EmailMessage): Promise<void> {
    const stored: StoredEmail = { ...message, id: randomUUID(), sentAt: new Date().toISOString() };
    await fs.mkdir(OUTBOX_DIR, { recursive: true });
    const file = path.join(OUTBOX_DIR, `${stored.sentAt.replace(/[:.]/g, "-")}-${stored.id}.json`);
    await fs.writeFile(file, JSON.stringify(stored, null, 2), "utf8");
    console.log(
      `\n[почта: не отправлено, почта не подключена]\nКому: ${message.to}\nТема: ${message.subject}\n${message.text}\n`,
    );
  }
}

/** Последние письма из `.data/outbox`, новые первыми. */
export async function readOutbox(limit = 50): Promise<StoredEmail[]> {
  let names: string[];
  try {
    names = await fs.readdir(OUTBOX_DIR);
  } catch {
    return [];
  }
  const files = names.filter((name) => name.endsWith(".json")).sort().reverse().slice(0, limit);
  const emails: StoredEmail[] = [];
  for (const name of files) {
    try {
      emails.push(JSON.parse(await fs.readFile(path.join(OUTBOX_DIR, name), "utf8")) as StoredEmail);
    } catch {
      // повреждённый файл пропускаем
    }
  }
  return emails;
}
