import type { ReactNode } from "react";
import { Bruno_Ace } from "next/font/google";
import { getTranslations } from "next-intl/server";
import { LandingMain } from "@/components/landing/landing-main";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";

const bruno = Bruno_Ace({ weight: "400", subsets: ["latin"], variable: "--font-bruno", display: "swap" });

/** Каркас публичных страниц: ссылка «к содержанию», закреплённая шапка, подвал. */
export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("landing.nav");

  return (
    <div className={`${bruno.variable} landing-theme flex min-h-full flex-1 flex-col bg-background`}>
      <a
        href="#main"
        className="sr-only rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        {t("skip")}
      </a>
      <SiteNav />
      <LandingMain>{children}</LandingMain>
      <SiteFooter />
    </div>
  );
}
