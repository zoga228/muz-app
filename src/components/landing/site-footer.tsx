import { ArrowUpIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { now } from "@/server/clock";
import { FooterWordmark } from "./footer-wordmark";
import { Container } from "./primitives";
import { NAV_ITEMS, SECTION_IDS } from "./sections";
import styles from "./site-footer.module.css";

const FOOTER_LINK =
  "inline-flex min-h-8 items-center rounded-sm text-hero-muted underline-offset-4 outline-none transition-colors hover:text-hero-foreground hover:underline focus-visible:ring-2 focus-visible:ring-hero-foreground";
const FOOTER_HEADING = "font-medium tracking-[0.12em] uppercase text-hero-foreground";

/** Подвал: название из конфига, год из кода, ссылки на разделы и страницы сайта. */
export async function SiteFooter() {
  const [t, tNav] = await Promise.all([getTranslations("landing.footer"), getTranslations("landing.nav")]);
  // Год — по времени Алматы: страница собирается заранее и пересобирается раз в сутки.
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: DEFAULT_TIME_ZONE }).format(now());

  return (
    <footer className={`${styles.footer} bg-hero pt-5 text-hero-foreground sm:pt-8`}>
      <Container>
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 text-small sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.05fr)_minmax(0,0.75fr)] sm:gap-8">
          <p className="col-span-2 max-w-60 text-base font-medium text-pretty text-hero-foreground sm:col-span-1">{t("tagline")}</p>

          <nav aria-label={t("sections")} className="flex flex-col gap-3 font-mono">
            <h2 className={FOOTER_HEADING}>{t("sections")}</h2>
            <ul className="columns-1 gap-4 lg:columns-2">
              {NAV_ITEMS.map((item) => (
                <li className="break-inside-avoid" key={item.id}>
                  <a href={`${ROUTES.landing}#${item.id}`} className={FOOTER_LINK}>
                    {tNav(item.key)}
                  </a>
                </li>
              ))}
              <li>
                <a href={`${ROUTES.landing}#${SECTION_IDS.calculator}`} className={FOOTER_LINK}>
                  {t("calculator")}
                </a>
              </li>
              <li>
                <a href={`${ROUTES.landing}#${SECTION_IDS.security}`} className={FOOTER_LINK}>
                  {t("security")}
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-label={t("account")} className="flex flex-col gap-3 font-mono">
            <h2 className={FOOTER_HEADING}>{t("account")}</h2>
            <ul>
              <li>
                <Link href={ROUTES.login} className={FOOTER_LINK}>
                  {tNav("login")}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.signup} className={FOOTER_LINK}>
                  {t("signup")}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.start} className={FOOTER_LINK}>
                  {tNav("cta")}
                </Link>
              </li>
              <li>
                <Link href={ROUTES.privacy} className={FOOTER_LINK}>
                  {t("privacy")}
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-hero-foreground/20 py-3 font-mono text-xs text-hero-muted sm:mt-9">
          <p>{t("copyright", { year, brand: BRAND_NAME })}</p>
          <a href="#" className={`${FOOTER_LINK} gap-1.5`}>
            {t("backToTop")}
            <ArrowUpIcon aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      </Container>
      <FooterWordmark />
    </footer>
  );
}
