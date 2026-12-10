"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireUser, setActiveWorkspace } from "@/server/auth/session";

const switchWorkspaceInput = z.object({ workspaceId: z.string().min(1).max(128) });

/** Ключ текста ошибки в разделе `app`. */
export type ShellActionResult = { ok: true } | { ok: false; error: "userMenu.switchFailed" };

/**
 * Запомнить выбранный воркспейс. Чужой воркспейс выбрать нельзя: участие проверяет `setActiveWorkspace`.
 * Страницу после ответа перезагружает вызывающий компонент.
 */
export async function switchWorkspaceAction(input: unknown): Promise<ShellActionResult> {
  await requireUser();
  const parsed = switchWorkspaceInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "userMenu.switchFailed" };
  try {
    await setActiveWorkspace(parsed.data.workspaceId);
  } catch (error) {
    // Перенаправление на вход — не ошибка: пропускаем его дальше.
    unstable_rethrow(error);
    return { ok: false, error: "userMenu.switchFailed" };
  }
  return { ok: true };
}
