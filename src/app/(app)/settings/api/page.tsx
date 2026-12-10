import { getTranslations } from "next-intl/server";
import { KeyRoundIcon } from "lucide-react";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { StatusBadge } from "@/components/ui/status-badge";
import { SettingsCard } from "../_components/settings-card";
import { settingsMetadata } from "../_lib/metadata";

export const generateMetadata = () => settingsMetadata("api");

/** Ключи API и вебхуки собираются на этапе 8: пока только честная заглушка без нерабочих кнопок. */
export default async function ApiSettingsPage() {
  await requirePagePermission("api.manage");
  const [t, tCommon] = await Promise.all([getTranslations("settings.api"), getTranslations("common")]);

  return (
    <SettingsCard title={t("title")} description={t("description")}>
      <Empty className="rounded-lg bg-muted py-10">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <KeyRoundIcon aria-hidden="true" />
          </EmptyMedia>
          <StatusBadge tone="neutral">{tCommon("status.soon")}</StatusBadge>
          <EmptyTitle>{t("soonTitle")}</EmptyTitle>
          <EmptyDescription>{t("soonText")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </SettingsCard>
  );
}
