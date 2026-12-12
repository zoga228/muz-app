import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";
import { MobileMenu } from "./mobile-menu";
import { NAV_ITEMS } from "./sections";
import { SiteNavFrame } from "./site-nav-frame";
import styles from "./site-nav.module.css";

function VariableFontHover({ label }: { label: string }) {
  const letters = Array.from(label);
  const center = (letters.length - 1) / 2;

  return (
    <>
      <span className="sr-only">{label}</span>
      <span className={styles.label} aria-hidden="true">
        {letters.map((letter, index) => (
          <span className={styles.letter} data-letter={letter} key={index}>
            <span className={styles.glyph} style={{ "--nav-letter-delay": `${Math.floor(Math.abs(index - center)) * 30}ms` } as CSSProperties}>
              {letter}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}

/** Закреплённая шапка лендинга с компактным меню для узких экранов. */
export async function SiteNav() {
  const t = await getTranslations("landing.nav");

  return (
    <SiteNavFrame>
      <div className={`${styles.panel} mx-auto flex min-h-15 w-full max-w-300 items-center justify-between gap-2 px-2.5 sm:gap-4 sm:px-4 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:px-5`}>
        <Link
          href={ROUTES.landing}
          aria-label={t("home", { brand: BRAND_NAME })}
          className="pointer-events-auto flex min-h-11 shrink-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-current"
        >
          <Logo monochrome className="text-xl max-[360px]:text-base" />
        </Link>

        <nav aria-label={t("label")} className="hidden justify-self-center lg:block">
          <ul className="flex items-center gap-0.5">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={`${styles.navLink} pointer-events-auto inline-flex h-9 items-center rounded px-2.5 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-current xl:px-3.5`}
                >
                  <VariableFontHover label={t(item.key)} />
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle className="pointer-events-auto hidden rounded-md text-inherit hover:bg-transparent hover:text-inherit hover:opacity-75 focus-visible:ring-current lg:inline-flex" />
          <Link href={ROUTES.login} className="pointer-events-auto hidden h-10 items-center rounded px-2.5 text-sm hover:underline focus-visible:outline-2 focus-visible:outline-current lg:inline-flex">
            {t("login")}
          </Link>
          <Link href={ROUTES.start} className="hero-intro pointer-events-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-current px-3.5 text-sm font-medium whitespace-nowrap [--hero-intro-delay:500ms] hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-current max-[360px]:px-3 max-[360px]:text-xs">
            {t("cta")}
            <ArrowRightIcon aria-hidden className="hidden size-4 sm:block" />
          </Link>
          <MobileMenu />
        </div>
      </div>
    </SiteNavFrame>
  );
}
