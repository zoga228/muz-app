import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon, GlobeIcon, HourglassIcon, InfoIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Eyebrow, PillLink } from "@/components/landing/primitives";
import { parseSiteAddress } from "@/components/landing/site-address";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.start");
  return { title: t("metaTitle"), robots: { index: false } };
}

/**
 * Временная заглушка мастера создания агента (сам мастер — этап 3).
 * Ничего не загружает и не сохраняет: только показывает адрес из `?site=`, если он похож на сайт.
 */
export default async function StartPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const t = await getTranslations("landing.start");
  const tNav = await getTranslations("landing.nav");
  const tCommon = await getTranslations("common.status");

  const rawSite = (await searchParams).site;
  const typedSite = Array.isArray(rawSite) ? rawSite[0] : rawSite;
  const site = typedSite === undefined ? null : parseSiteAddress(typedSite);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-background">
      <header className="mx-auto flex w-full max-w-[1200px] items-center px-4 pt-6 sm:px-6">
        <Link
          href={ROUTES.landing}
          aria-label={tNav("home", { brand: BRAND_NAME })}
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Logo />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="flex w-full max-w-xl flex-col items-start gap-6 rounded-hero bg-card p-6 sm:p-10">
          <Eyebrow icon={HourglassIcon}>{tCommon("soon")}</Eyebrow>
          <div className="flex flex-col gap-3">
            <h1 className="text-h1 text-balance text-foreground">{t("title")}</h1>
            <p className="text-body text-pretty text-muted-foreground">{t("lead")}</p>
          </div>

          {site?.ok ? (
            <div className="flex w-full flex-col gap-2 rounded-card bg-muted p-4">
              <p className="text-small text-muted-foreground">{t("siteLabel")}</p>
              <p className="flex items-center gap-2 text-h3 text-foreground">
                <GlobeIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 break-all">{site.host}</span>
              </p>
              <p className="text-small text-pretty text-muted-foreground">{t("siteNote")}</p>
            </div>
          ) : site ? (
            <p className="flex w-full items-start gap-2 rounded-card bg-muted p-4 text-body text-pretty text-foreground">
              <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {t("siteInvalid")}
            </p>
          ) : null}

          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <PillLink href={ROUTES.signup}>
              {t("signup")}
              <ArrowRightIcon aria-hidden />
            </PillLink>
            <PillLink href={ROUTES.landing} variant="ghost">
              <ArrowLeftIcon aria-hidden />
              {t("back")}
            </PillLink>
          </div>
        </div>
      </main>
    </div>
  );
}
