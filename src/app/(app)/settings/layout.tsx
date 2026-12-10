import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { requireWorkspace } from "@/server/auth/session";
import { SettingsNav } from "./_components/settings-nav";
import { SETTINGS_SECTIONS } from "./_lib/sections";

/**
 * Раздел «Настройки»: заголовок и под-навигация. Пункты фильтруются по правам роли —
 * менеджер видит только «Мои уведомления». Это не защита: каждая страница проверяет право сама.
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const ctx = await requireWorkspace();
  const [t, tApp] = await Promise.all([getTranslations("settings"), getTranslations("app")]);
  const items = SETTINGS_SECTIONS.filter((section) => ctx.can(section.permission)).map((section) => ({
    href: section.href,
    label: t(`nav.${section.key}`),
  }));

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader
        title={tApp("nav.items.settings")}
        description={ctx.role === "OWNER" ? t("descriptionOwner") : t("descriptionManager")}
      />
      {/* Один пункт — не навигация: менеджеру показываем сразу его единственный блок. */}
      {items.length > 1 ? <SettingsNav items={items} label={t("nav.label")} /> : null}
      <div className="flex max-w-3xl flex-col gap-6">{children}</div>
    </div>
  );
}
