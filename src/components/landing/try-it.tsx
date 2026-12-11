import { PlayIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LiveDemo } from "./live-demo";
import { Container, Eyebrow } from "./primitives";
import { CHANNELS, SECTION_IDS } from "./sections";

/** «Попробуйте сами»: записанный пример переписки, которым можно управлять. */
export async function TryIt() {
  const t = await getTranslations("landing");
  return (
    <section id={SECTION_IDS.demo} aria-labelledby="demo-title" className="relative z-10 -mt-12 scroll-mt-20 pb-6 sm:-mt-16 sm:pb-12">
      <Container>
        <div data-scroll-demo data-nav-surface="dark" className="rounded-hero border border-hero-foreground/20 bg-hero p-4 text-hero-foreground shadow-float sm:p-7 lg:p-9">
          <div className="grid items-end gap-4 border-b border-hero-foreground/20 pb-6 md:grid-cols-[1.1fr_0.9fr] md:gap-10">
            <div>
              <Eyebrow icon={PlayIcon} tone="onHero">{t("demo.eyebrow")}</Eyebrow>
              <h2 id="demo-title" className="mt-2 text-h1 text-balance">
                {t.rich("demo.title", { mark: (chunks) => chunks })}
              </h2>
            </div>
            <p className="max-w-md text-body text-pretty text-hero-muted">{t("demo.lead")}</p>
          </div>
          <LiveDemo />
        </div>
        <div className="mt-7 flex flex-col items-center gap-3 px-2 text-center sm:mt-10">
          <p className="text-small text-muted-foreground">{t("channelStrip.title")}</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {CHANNELS.map(({ key, icon: Icon }) => (
              <li key={key}>
                <Eyebrow icon={Icon}>{t(`channelNames.${key}`)}</Eyebrow>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
