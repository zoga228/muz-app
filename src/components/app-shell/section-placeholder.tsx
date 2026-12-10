import { getTranslations } from "next-intl/server";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { StatusBadge } from "@/components/ui/status-badge";
import { getNavItem, type NavKey } from "@/config/navigation";
import { PageHeader } from "./page-header";

/** Разделы, которые на этом этапе пусты. */
export type PlaceholderSection = Exclude<NavKey, "home" | "billing" | "settings">;

/**
 * Раздел, который ещё не собран: заголовок, одна фраза о том, что здесь будет,
 * и пустое состояние со статусом «Скоро». Без выдуманных данных и нерабочих кнопок.
 */
export async function SectionPlaceholder({ section }: { section: PlaceholderSection }) {
  const t = await getTranslations("app");
  const tCommon = await getTranslations("common");
  const Icon = getNavItem(section).icon;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t(`nav.items.${section}`)} description={t(`sections.${section}.description`)} />
      <Empty className="min-h-80 flex-none border border-border bg-card py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Icon aria-hidden="true" />
          </EmptyMedia>
          <StatusBadge tone="neutral">{tCommon("status.soon")}</StatusBadge>
          <EmptyTitle className="text-base">{t(`sections.${section}.emptyTitle`)}</EmptyTitle>
          <EmptyDescription>{t(`sections.${section}.emptyText`)}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
