/**
 * `npm run db` — только встроенная база, без сайта и воркера.
 * Нужна, чтобы выполнять команды Prisma (например, `npx prisma migrate dev`), когда `npm run dev` не запущен.
 */
import { startLocalDb } from "./local-db";

const db = await startLocalDb();
console.log(`[db] готово: ${db.url}`);
console.log("[db] остановить — Ctrl+C");

async function shutdown(): Promise<void> {
  await db.stop().catch(() => {});
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
setInterval(() => {}, 1 << 30);
