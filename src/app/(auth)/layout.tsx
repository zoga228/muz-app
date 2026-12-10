import type { ReactNode } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";

/** Общая рамка экранов входа: логотип, переключатель темы, карточка по центру, ссылка на лендинг. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("auth.layout");
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href={ROUTES.landing}
          aria-label={t("logoLabel", { brand: BRAND_NAME })}
          className="rounded-lg"
        >
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-12 sm:items-center sm:pt-0">
        <div className="w-full max-w-md">{children}</div>
      </main>

      <footer className="flex justify-center px-4 pb-6">
        <Link
          href={ROUTES.landing}
          className="inline-flex items-center gap-1.5 rounded-lg text-small text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
          {t("toSite")}
        </Link>
      </footer>
    </div>
  );
}
