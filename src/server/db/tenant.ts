/**
 * Слой доступа к данным воркспейса.
 *
 * `tenantDb(workspaceId)` возвращает клиент базы, который сам подставляет `workspaceId`
 * в каждое чтение и запись. Забыть условие нельзя: чужую запись такой клиент не видит,
 * не меняет и не удаляет, а новую создаёт только в своём воркспейсе.
 *
 * Ограничения, о которых нужно помнить:
 *  - вложенные чтения (`include`/`select` по связям) не фильтруются: не ходите через
 *    глобальные модели (например `user.memberships`) — так можно увидеть чужие воркспейсы;
 *  - сырой SQL (`$queryRaw`) не фильтруется — условие по `workspaceId` пишется руками;
 *  - глобальные таблицы (User, Session…) через этот клиент недоступны — для них есть `prisma`.
 */
import { prisma } from "./index";

/**
 * Модели, у которых есть поле `workspaceId`. Тест `tests/unit/tenant-models.test.ts`
 * сверяет этот список со схемой: новая модель с `workspaceId` обязана попасть сюда.
 */
export const TENANT_MODELS = [
  "Membership",
  "Invitation",
  "UsageCounter",
  "AuditLog",
  "Channel",
  "WebhookEvent",
  "Contact",
  "ContactIdentity",
  "Conversation",
  "Message",
] as const;

const TENANT_MODEL_SET: ReadonlySet<string> = new Set(TENANT_MODELS);

const WHERE_OPERATIONS: ReadonlySet<string> = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);

type AnyArgs = Record<string, unknown>;

function assertNoForeignWorkspace(data: unknown, workspaceId: string, where: string): void {
  if (!data || typeof data !== "object") return;
  const record = data as AnyArgs;
  if ("workspace" in record) {
    throw new Error(`tenantDb: в ${where} нельзя задавать связь workspace — воркспейс подставляется сам`);
  }
  const given = record.workspaceId;
  if (given !== undefined && given !== workspaceId) {
    throw new Error(`tenantDb: попытка записать данные в другой воркспейс (${where})`);
  }
}

/**
 * Добавляет обязательное условие через AND, а не подменой поля: если вызывающий код
 * сам указал чужой workspaceId или чужой id, условия противоречат друг другу и запрос
 * ничего не находит (а не «тихо» возвращает свои данные).
 */
function scopedWhere(where: unknown, condition: AnyArgs): AnyArgs {
  const current = (where as AnyArgs | undefined) ?? {};
  const existing = current.AND === undefined ? [] : Array.isArray(current.AND) ? current.AND : [current.AND];
  return { ...current, AND: [...existing, condition] };
}

function withWorkspace(data: unknown, workspaceId: string, where: string): AnyArgs {
  assertNoForeignWorkspace(data, workspaceId, where);
  return { ...((data as AnyArgs | undefined) ?? {}), workspaceId };
}

export function tenantDb(workspaceId: string) {
  if (typeof workspaceId !== "string" || workspaceId.length === 0) {
    throw new Error("tenantDb: workspaceId обязателен");
  }

  return prisma.$extends({
    name: "tenant",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const next = { ...(args as AnyArgs) };

          if (model === "Workspace") {
            // Сам воркспейс: виден и меняется только свой, создавать и удалять через этот клиент нельзя.
            if (!WHERE_OPERATIONS.has(operation) || operation === "upsert" || operation.startsWith("delete")) {
              throw new Error(`tenantDb: операция ${operation} над Workspace запрещена`);
            }
            next.where = scopedWhere(next.where, { id: workspaceId });
            return query(next as never);
          }

          if (!TENANT_MODEL_SET.has(model)) {
            throw new Error(
              `tenantDb: модель ${model} не привязана к воркспейсу. Для глобальных таблиц используйте prisma напрямую и осознанно.`,
            );
          }

          if (WHERE_OPERATIONS.has(operation)) {
            next.where = scopedWhere(next.where, { workspaceId });
          }

          switch (operation) {
            case "create":
              next.data = withWorkspace(next.data, workspaceId, `${model}.create`);
              break;
            case "createMany":
            case "createManyAndReturn": {
              const rows = Array.isArray(next.data) ? next.data : [next.data];
              next.data = rows.map((row) => withWorkspace(row, workspaceId, `${model}.${operation}`));
              break;
            }
            case "upsert":
              next.create = withWorkspace(next.create, workspaceId, `${model}.upsert.create`);
              assertNoForeignWorkspace(next.update, workspaceId, `${model}.upsert.update`);
              break;
            case "update":
            case "updateMany":
            case "updateManyAndReturn":
              assertNoForeignWorkspace(next.data, workspaceId, `${model}.${operation}`);
              break;
            default:
              if (!WHERE_OPERATIONS.has(operation)) {
                throw new Error(`tenantDb: операция ${model}.${operation} не поддерживается слоем доступа`);
              }
          }

          return query(next as never);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof tenantDb>;
