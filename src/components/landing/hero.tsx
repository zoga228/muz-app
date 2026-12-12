import { ChevronDownIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { HeroAsciiField } from "./hero-ascii-field";
import { Container } from "./primitives";
import { SECTION_IDS } from "./sections";
import styles from "./showcase.module.css";
import { SiteForm } from "./site-form";

/** Первый экран с центром внимания на заголовке, форме и переходе к демо. */
export async function Hero() {
  const t = await getTranslations("landing");

  return (
    <section aria-labelledby="hero-title" className={`${styles.intro} relative isolate overflow-hidden text-hero-foreground`}>
      <HeroAsciiField />

      <Container className="relative z-10 mt-16 flex flex-col items-center pt-[clamp(3.75rem,9svh,6.75rem)] pb-24 text-center sm:pb-30">
        <h1 id="hero-title" className="max-w-5xl text-[clamp(2.25rem,6.3vw,5.5rem)] leading-[1.035] font-medium tracking-[-0.06em] text-balance">
          <span className="hero-intro block">{t("hero.titleLine1")}</span>{" "}
          <span className="hero-intro block [--hero-intro-delay:135ms]">
            {t.rich("hero.titleLine2", { mark: (chunks) => <span className="text-hero-muted">{chunks}</span> })}
          </span>
        </h1>

        <p className="hero-intro mt-5 max-w-[36rem] text-lead text-pretty text-hero-muted [--hero-intro-delay:255ms] sm:mt-7">{t("hero.lead")}</p>
        <SiteForm tone="hero" intro className="mt-7 max-w-[32rem] sm:mt-9" />

        <a
          href={`#${SECTION_IDS.demo}`}
          className="hero-intro group mt-5 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-hero-foreground/20 bg-hero/30 px-4 text-sm font-medium text-hero-foreground [--hero-intro-delay:650ms] transition-colors hover:bg-hero-foreground/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hero-foreground"
        >
          {t("demo.eyebrow")}
          <span aria-hidden className="grid size-5 place-items-center text-landing-action motion-safe:transition-transform motion-safe:group-hover:translate-y-0.5">
            <ChevronDownIcon className="size-3.5" />
          </span>
        </a>
      </Container>
    </section>
  );
}
