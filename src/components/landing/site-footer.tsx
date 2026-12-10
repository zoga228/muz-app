import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { now } from "@/server/clock";
import { Container } from "./primitives";
import { NAV_ITEMS, SECTION_IDS } from "./sections";

const FOOTER_LINK =
  "rounded-sm text-body text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

/** Подвал: название из конфига, год из кода, ссылки-якоря. Юридических страниц пока нет — ссылок на них тоже. */
export async function SiteFooter() {
  const t = await getTranslations("landing.footer");
  const tNav = await getTranslations("landing.nav");
  // Год — по времени Алматы: страница собирается заранее и пересобирается раз в сутки.
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: DEFAULT_TIME_ZONE }).format(now());

  return (
    <footer className="border-t border-border py-12">
      <Container>
        <div className="grid gap-10 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col items-start gap-3">
            <Logo />
            <p className="max-w-xs text-body text-pretty text-muted-foreground">{t("tagline")}</p>
          </div>

          <nav aria-label={t("sections")} className="flex flex-col gap-3">
            <h2 className="text-small font-medium text-foreground">{t("sections")}</h2>
            <ul className="flex flex-col gap-2.5">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className={FOOTER_LINK}>
                    {tNav(item.key)}
                  </a>
                </li>
              ))}
              <li>
                <a href={`#${SECTION_IDS.calculator}`} className={FOOTER_LINK}>
                  {t("calculator")}
                </a>
              </li>
              <li>
                <a href={`#${SECTION_IDS.security}`} className={FOOTER_LINK}>
                  {t("security")}
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-label={t("account")} className="flex flex-col gap-3">
            <h2 className="text-small font-medium text-foreground">{t("account")}</h2>
            <ul className="flex flex-col gap-2.5">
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
            </ul>
          </nav>
        </div>

        <p className="mt-10 border-t border-border pt-6 text-small text-muted-foreground">
          {t("copyright", { year, brand: BRAND_NAME })}
        </p>
      </Container>
    </footer>
  );
}
