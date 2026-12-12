import { getTranslations } from "next-intl/server";
import { AmbientVideo } from "./ambient-video";
import { LiveDemo } from "./live-demo";
import { Container, Eyebrow } from "./primitives";
import { CHANNELS, SECTION_IDS } from "./sections";
import styles from "./showcase.module.css";

/** «Попробуйте сами»: записанный пример переписки, которым можно управлять. */
export async function TryIt() {
  const t = await getTranslations("landing");
  return (
    <section id={SECTION_IDS.demo} aria-labelledby="demo-title" className={`${styles.demo} relative z-10 scroll-mt-20 pb-10 sm:pb-14`}>
      <Container>
        <div className={styles.demoStage}>
          <div data-scroll-demo className={`${styles.demoPanel} relative isolate overflow-hidden rounded-[1.75rem] border-2 border-hero-foreground/25 bg-hero-2 p-2 text-hero-foreground shadow-float sm:p-3.5`}>
            <AmbientVideo brightTop />
            <div className="grid items-end gap-4 px-4 pt-5 pb-6 sm:px-6 sm:pt-8 sm:pb-8 md:grid-cols-2 md:gap-12 lg:px-8">
              <h2 id="demo-title" className="text-h1 tracking-[-0.038em] text-balance">
                {t.rich("demo.title", { mark: (chunks) => chunks })}
              </h2>
              <p className="max-w-md text-body text-pretty text-hero-foreground">{t("demo.lead")}</p>
            </div>
            <LiveDemo />
          </div>
        </div>
        <div className="mt-6 flex flex-col items-center gap-3 rounded-hero border border-border bg-card px-4 py-4 text-center sm:flex-row sm:justify-between sm:gap-4 sm:px-6">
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
