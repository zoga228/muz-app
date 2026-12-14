/**
 * Подключение к базе. Один клиент на процесс (и на горячую перезагрузку в разработке).
 *
 * ВАЖНО: `prisma` — клиент без привязки к воркспейсу. Для данных воркспейса используйте
 * `tenantDb(workspaceId)` из `./tenant`. Напрямую `prisma` нужен только для глобальных
 * таблиц (пользователи, сессии), для поиска «по внешнему id» в вебхуках и для миграций.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { databaseUrl } from "@/config/database";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { __muzPrisma?: PrismaClient };

function getClient(): PrismaClient {
  if (!globalForPrisma.__muzPrisma) {
    const connectionString = databaseUrl("app");
    if (!connectionString) {
      throw new Error("DATABASE_URL не задан. Запустите проект через `npm run dev` или заполните .env.");
    }
    globalForPrisma.__muzPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  }
  return globalForPrisma.__muzPrisma;
}

/**
 * Клиент создаётся при первом обращении, а не при импорте: сборке и тестам,
 * которые не трогают базу, не нужен DATABASE_URL.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

/** Закрыть подключение (воркер при остановке, тесты). */
export async function disconnectDb(): Promise<void> {
  if (globalForPrisma.__muzPrisma) {
    await globalForPrisma.__muzPrisma.$disconnect();
    globalForPrisma.__muzPrisma = undefined;
  }
}

export type { PrismaClient };
export { Prisma, Role } from "@/generated/prisma/client";
