import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";

/** Каркас публичных страниц: ссылка «к содержанию», навигация-пилюля, подвал. */
export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("landing.nav");

  return (
    <div className="flex min-h-full flex-1 flex-col bg-background">
      <a
        href="#main"
        className="sr-only rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        {t("skip")}
      </a>
      <SiteNav />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
