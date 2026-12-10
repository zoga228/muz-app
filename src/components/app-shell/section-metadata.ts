import "server-only";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getNavItem, type NavKey } from "@/config/navigation";
import { getWorkspaceContext } from "@/server/auth/session";

/**
 * Заголовок вкладки для раздела кабинета. Если у роли нет права на раздел, страница отвечает
 * «не найдено» — и заголовок тоже не называет раздел.
 */
export async function sectionMetadata(key: NavKey): Promise<Metadata> {
  const ctx = await getWorkspaceContext();
  if (!ctx?.can(getNavItem(key).permission)) {
    const t = await getTranslations("errors");
    return { title: t("notFound") };
  }
  const t = await getTranslations("app");
  return { title: t(`nav.items.${key}`) };
}
