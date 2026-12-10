import "server-only";
import { notFound } from "next/navigation";
import { ForbiddenError, type Permission } from "@/server/auth/permissions";
import { requirePermission, type WorkspaceContext } from "@/server/auth/session";

/**
 * Первая строка страницы кабинета: нужен вход, воркспейс и право роли.
 * Нет права — страница отвечает «не найдено»: не подсказываем, что раздел существует.
 * Перенаправления (на вход, на создание воркспейса) проходят насквозь.
 */
export async function requirePagePermission(permission: Permission): Promise<WorkspaceContext> {
  try {
    return await requirePermission(permission);
  } catch (error) {
    if (error instanceof ForbiddenError) notFound();
    throw error;
  }
}
