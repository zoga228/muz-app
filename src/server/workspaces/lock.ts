import { Prisma } from "@/server/db";

type RawClient = { $queryRaw: (query: Prisma.Sql) => Promise<unknown> };

/**
 * Блокировка на время транзакции: два одновременных запроса с одним ключом идут по очереди.
 * Нужна там, где правило нельзя выразить уникальным индексом («одно действующее приглашение
 * на почту», «в воркспейсе остаётся хотя бы один владелец»). Данные запрос не читает.
 */
export async function lockInTransaction(tx: RawClient, key: string): Promise<void> {
  // Приведение к тексту: драйвер не умеет разбирать тип void, который возвращает функция.
  await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`);
}
