import { redirect } from "next/navigation";
import { ROUTES } from "@/config/routes";
import { requireWorkspace } from "@/server/auth/session";

/** `/settings` сам ничего не показывает: ведёт в первый подраздел, доступный любой роли. */
export default async function SettingsIndexPage() {
  await requireWorkspace();
  redirect(ROUTES.settingsNotifications);
}
