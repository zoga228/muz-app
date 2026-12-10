import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { StatusScreen } from "@/components/app-shell/status-screen";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("errors");
  return { title: t("notFound") };
}

/** Общая страница «не найдено» — для адресов вне кабинета. */
export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <div className="flex min-h-svh flex-1 flex-col bg-background">
      <header className="flex h-14 items-center px-4 md:px-8">
        <Link href={ROUTES.landing} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 flex-col">
        <StatusScreen
          mark="404"
          title={t("notFound")}
          hint={t("notFoundHint")}
          action={
            <Link href={ROUTES.landing} className={buttonVariants({ variant: "default", size: "lg" })}>
              {t("toHome")}
            </Link>
          }
        />
      </main>
    </div>
  );
}
