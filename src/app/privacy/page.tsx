import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return {
    title: t("title"),
    description: t("description", { brand: BRAND_NAME }),
    alternates: { canonical: ROUTES.privacy },
  };
}

const SECTIONS = ["account", "whatsapp", "purposes", "providers", "retention"] as const;

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  const email = t("email");

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12 sm:py-16">
      <Link href={ROUTES.landing} className="text-small text-muted-foreground underline underline-offset-4">
        {t("backHome")}
      </Link>
      <article className="mt-8 space-y-8">
        <header className="space-y-3">
          <h1 className="text-h1 text-foreground">{t("title")}</h1>
          <p className="text-small text-muted-foreground">{t("updated")}</p>
          <p>{t("intro", { brand: BRAND_NAME })}</p>
        </header>
        {SECTIONS.map((section) => (
          <section key={section} className="space-y-2">
            <h2 className="text-h2 text-foreground">{t(`${section}.title`)}</h2>
            <p>{t(`${section}.text`)}</p>
            {section === "whatsapp" && <p>{t("whatsapp.roles", { brand: BRAND_NAME })}</p>}
          </section>
        ))}
        <section id="deletion" className="space-y-2">
          <h2 className="text-h2 text-foreground">{t("deletion.title")}</h2>
          <p>{t("deletion.text")}</p>
          <p>{t("contact")}</p>
          <a className="break-all text-primary underline underline-offset-4" href={`mailto:${email}`}>
            {email}
          </a>
        </section>
      </article>
    </main>
  );
}
