/**
 * Первый запуск: если файла .env нет, создаём его из .env.example
 * и генерируем секреты, чтобы проект запускался одной командой.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

export function ensureEnvFile(root: string = process.cwd()): boolean {
  const envPath = path.join(root, ".env");
  if (fs.existsSync(envPath)) return false;

  const examplePath = path.join(root, ".env.example");
  let content = fs.existsSync(examplePath) ? fs.readFileSync(examplePath, "utf8") : "";

  const generated: Record<string, string> = {
    AUTH_SECRET: randomBytes(32).toString("base64"),
    ENCRYPTION_KEYS: `k1:${randomBytes(32).toString("base64")}`,
    ENCRYPTION_ACTIVE_KEY_ID: "k1",
  };

  for (const [key, value] of Object.entries(generated)) {
    const line = new RegExp(`^${key}=.*$`, "m");
    content = line.test(content) ? content.replace(line, `${key}=${value}`) : `${content}\n${key}=${value}\n`;
  }

  fs.writeFileSync(envPath, content, "utf8");
  console.log("[dev] создан файл .env с новыми секретами (он не попадает в git)");
  return true;
}
