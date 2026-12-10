import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Calculator } from "@/components/landing/calculator";
import { Channels } from "@/components/landing/channels";
import { ClosingHour } from "@/components/landing/closing-hour";
import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { TryIt } from "@/components/landing/try-it";
import { Pricing } from "@/components/landing/pricing";
import { Security } from "@/components/landing/security";
import { BRAND_NAME } from "@/config/brand";

// Страница статическая: собирается заранее и пересобирается раз в сутки (год в подвале).
// Никаких cookies() и headers() — иначе она станет динамической.
export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.meta");
  const title = t("title", { brand: BRAND_NAME });
  const description = t("description");

  return {
    title: { absolute: title },
    description,
    openGraph: {
      type: "website",
      locale: "ru_KZ",
      siteName: BRAND_NAME,
      title: t("ogTitle", { brand: BRAND_NAME }),
      description,
    },
    twitter: {
      card: "summary",
      title: t("ogTitle", { brand: BRAND_NAME }),
      description,
    },
  };
}

export default function LandingPage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <TryIt />
      <Features />
      <Channels />
      <ClosingHour />
      <Pricing />
      <Calculator />
      <Security />
      <Faq />
      <FinalCta />
    </>
  );
}
