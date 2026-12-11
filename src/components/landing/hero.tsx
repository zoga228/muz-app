import { ChevronDownIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { HeroAsciiField } from "./hero-ascii-field";
import { Container } from "./primitives";
import { SECTION_IDS } from "./sections";
import { SiteForm } from "./site-form";

/** Первый экран с центром внимания на заголовке, форме и переходе к демо. */
export async function Hero() {
  const t = await getTranslations("landing");

  return (
    <section aria-labelledby="hero-title" data-nav-surface="dark" className="relative isolate overflow-hidden bg-hero text-hero-foreground">
      <HeroAsciiField />

      <Container className="relative z-10 mt-16 flex flex-col items-center pt-19 pb-28 text-center sm:pt-26 sm:pb-32 lg:pt-[clamp(5rem,12svh,8rem)]">
        <h1 id="hero-title" className="max-w-5xl text-[clamp(2.15rem,6.5vw,5.5rem)] leading-[1.015] font-medium tracking-[-0.065em] text-balance">
          <span className="hero-intro block">{t("hero.titleLine1")}</span>{" "}
          <span className="hero-intro block [--hero-intro-delay:135ms]">
            {t.rich("hero.titleLine2", { mark: (chunks) => <span className="text-hero-muted">{chunks}</span> })}
          </span>
        </h1>

        <p className="hero-intro mt-5 max-w-[38rem] text-lead text-pretty text-hero-foreground [--hero-intro-delay:255ms] sm:mt-6">{t("hero.lead")}</p>
        <SiteForm tone="hero" intro className="mt-7 max-w-[34rem] sm:mt-8" />

        <a
          href={`#${SECTION_IDS.demo}`}
          className="hero-intro group mt-5 inline-flex min-h-11 items-center gap-2.5 rounded-full px-4 text-sm font-medium text-hero-foreground [--hero-intro-delay:650ms] transition-colors hover:bg-hero-foreground/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hero-foreground"
        >
          {t("demo.eyebrow")}
          <span aria-hidden className="grid size-6 place-items-center rounded-full border border-hero-foreground/30 motion-safe:transition-transform motion-safe:group-hover:translate-y-0.5">
            <ChevronDownIcon className="size-3.5" />
          </span>
        </a>
      </Container>
    </section>
  );
}
