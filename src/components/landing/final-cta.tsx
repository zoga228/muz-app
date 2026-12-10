import { getTranslations } from "next-intl/server";
import { Container } from "./primitives";
import { SiteForm } from "./site-form";

/** Финальный призыв: та же насыщенная панель, что в первом экране, и та же форма. */
export async function FinalCta() {
  const t = await getTranslations("landing.finalCta");

  return (
    <section aria-labelledby="final-cta-title">
      <div className="relative isolate overflow-hidden rounded-t-hero bg-hero bg-linear-155 from-hero from-35% to-hero-2 text-hero-foreground">
        <div
          aria-hidden
          className="absolute -top-1/3 left-1/4 -z-10 size-[42rem] animate-glow rounded-full bg-radial from-hero-2 to-transparent to-70% opacity-80"
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(currentColor_1px,transparent_1.2px)] bg-size-[24px_24px] opacity-[0.07] mask-t-from-10% mask-t-to-90%"
        />
        <Container className="flex flex-col items-center gap-6 py-20 text-center sm:py-24 lg:py-32">
          <h2 id="final-cta-title" className="max-w-3xl text-display text-balance">
            {t("title")}
          </h2>
          <p className="max-w-[36rem] text-lead text-balance text-hero-muted">{t("lead")}</p>
          <SiteForm tone="hero" className="mt-2 max-w-xl" />
        </Container>
      </div>
    </section>
  );
}
