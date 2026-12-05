/** Письма, которые почта-заглушка сложила в `.data/outbox` (см. src/server/providers/email/console.ts). */
import fs from "node:fs/promises";
import path from "node:path";

const OUTBOX_DIR = path.resolve(process.cwd(), ".data", "outbox");

export type OutboxEmail = { to: string; subject: string; text: string; sentAt: string };

/** Дождаться письма на адрес и вернуть первую ссылку из него. */
export async function waitForEmailLink(to: string, options: { contains?: string; timeoutMs?: number } = {}): Promise<string> {
  const deadline = Date.now() + (options.timeoutMs ?? 20_000);
  for (;;) {
    const names = await fs.readdir(OUTBOX_DIR).catch(() => [] as string[]);
    for (const name of names.filter((n) => n.endsWith(".json")).sort().reverse()) {
      const email = JSON.parse(await fs.readFile(path.join(OUTBOX_DIR, name), "utf8")) as OutboxEmail;
      if (email.to.toLowerCase() !== to.toLowerCase()) continue;
      const links = email.text.match(/https?:\/\/\S+/g) ?? [];
      const link = links.find((l) => !options.contains || l.includes(options.contains));
      if (link) return link;
    }
    if (Date.now() > deadline) throw new Error(`Письмо для ${to} не пришло за отведённое время`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}
