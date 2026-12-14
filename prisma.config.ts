import "dotenv/config";
import { defineConfig } from "prisma/config";
import { LOCAL_DATABASE_URL } from "./scripts/local-db";
import { databaseUrl } from "./src/config/database";

// Без DATABASE_URL команды Prisma работают со встроенной локальной базой,
// которую поднимает `npm run dev` (см. scripts/local-db.ts).
// Миграциям нужно прямое подключение: если хостинг базы даёт отдельный адрес без пула
// (DATABASE_URL_UNPOOLED у Neon), берём его.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl("migrate") || LOCAL_DATABASE_URL,
  },
});
