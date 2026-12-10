import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BRAND_NAME } from "@/config/brand";
import { ROUTES } from "@/config/routes";
import { MobileMenu } from "./mobile-menu";
import { Container, PillLink } from "./primitives";
import { NAV_ITEMS } from "./sections";

/** Навигация-пилюля: прилипает сверху, на телефоне — логотип, главная кнопка и меню в выезжающей панели. */
export async function SiteNav() {
  const t = await getTranslations("landing.nav");

  return (
    <header className="sticky top-3 z-40">
      <Container>
        <div className="flex h-14 items-center justify-between gap-3 rounded-full border border-border bg-card/85 pr-2 pl-4 backdrop-blur-md sm:pl-5">
          <Link
            href={ROUTES.landing}
            aria-label={t("home", { brand: BRAND_NAME })}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Logo />
          </Link>

          <nav aria-label={t("label")} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="inline-flex h-9 items-center rounded-full px-3.5 text-sm text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t(item.key)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-1.5">
            <ThemeToggle className="hidden rounded-full lg:inline-flex" />
            {/* Обёртка, а не класс на ссылке: у пилюли свой display, и «hidden» с ним спорил бы */}
            <div className="hidden lg:block">
              <PillLink href={ROUTES.login} variant="ghost" size="sm">
                {t("login")}
              </PillLink>
            </div>
            <PillLink href={ROUTES.start} size="sm">
              {t("cta")}
            </PillLink>
            <MobileMenu />
          </div>
        </div>
      </Container>
    </header>
  );
}
