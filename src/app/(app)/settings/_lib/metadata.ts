import "server-only";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getWorkspaceContext } from "@/server/auth/session";
import { getSettingsSection, type SettingsSectionKey } from "./sections";

/**
 * Заголовок вкладки подраздела настроек. Без права на подраздел страница отвечает «не найдено» —
 * и заголовок его тоже не называет.
 */
export async function settingsMetadata(key: SettingsSectionKey): Promise<Metadata> {
  const ctx = await getWorkspaceContext();
  if (!ctx?.can(getSettingsSection(key).permission)) {
    const t = await getTranslations("errors");
    return { title: t("notFound") };
  }
  const t = await getTranslations("settings.nav");
  return { title: t(key) };
}
