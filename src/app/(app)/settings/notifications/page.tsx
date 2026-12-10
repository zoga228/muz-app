import { getTranslations } from "next-intl/server";
import { MailIcon, SendIcon } from "lucide-react";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { StatusBadge } from "@/components/ui/status-badge";
import { SettingsCard } from "../_components/settings-card";
import { settingsMetadata } from "../_lib/metadata";

export const generateMetadata = () => settingsMetadata("notifications");

/**
 * «Мои уведомления» — доступно любой роли. Личный Telegram подключается на этапе каналов;
 * до тех пор честно показываем «Не подключено» и не рисуем кнопок, которые ничего не делают.
 */
export default async function NotificationsSettingsPage() {
  const ctx = await requirePagePermission("notifications.self");
  const [t, tCommon] = await Promise.all([getTranslations("settings.notifications"), getTranslations("common")]);

  return (
    <SettingsCard title={t("title")} description={t("description")}>
      <ul className="flex flex-col divide-y divide-border border-t border-border">
        <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <MailIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 basis-56 space-y-0.5">
            <p className="text-sm text-muted-foreground">{t("emailLabel")}</p>
            <p className="font-medium break-all text-foreground">{ctx.user.email}</p>
            <p className="text-sm text-pretty text-muted-foreground">{t("emailHint")}</p>
          </div>
        </li>
        <li className="flex flex-wrap items-start gap-x-4 gap-y-2 pt-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <SendIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 basis-56 space-y-0.5">
            <p className="font-medium text-foreground">{t("telegramLabel")}</p>
            <p className="text-sm text-pretty text-muted-foreground">{t("telegramHint")}</p>
          </div>
          <StatusBadge tone="neutral">{tCommon("status.notConnected")}</StatusBadge>
        </li>
      </ul>
    </SettingsCard>
  );
}
