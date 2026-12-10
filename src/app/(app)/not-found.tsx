import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { StatusScreen } from "@/components/app-shell/status-screen";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";

/** «Не найдено» внутри кабинета: меню остаётся на месте. Так же отвечает раздел, на который у роли нет права. */
export default async function AppNotFound() {
  const t = await getTranslations("errors");
  return (
    <StatusScreen
      mark="404"
      title={t("notFound")}
      hint={t("notFoundHint")}
      action={
        <Link href={ROUTES.home} className={buttonVariants({ variant: "default", size: "lg" })}>
          {t("toHome")}
        </Link>
      }
    />
  );
}
