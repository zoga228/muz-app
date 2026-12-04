import "dotenv/config";
import { PgBoss } from "pg-boss";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL не задан");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const boss = new PgBoss({ connectionString, schema: "pgboss" });
boss.on("error", (error) => console.error("[worker] ошибка очереди", error));

await boss.start();
await boss.createQueue("trial.ping");
await boss.work<{ at: string }>("trial.ping", async (jobs) => {
  for (const job of jobs) {
    const count = await prisma.workspace.count();
    console.log(`[worker] trial.ping ${job.data.at}, воркспейсов: ${count}`);
  }
});
await boss.send("trial.ping", { at: new Date().toISOString() });
console.log("[worker] запущен");

async function shutdown(): Promise<void> {
  await boss.stop({ graceful: true, timeout: 10_000 });
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
