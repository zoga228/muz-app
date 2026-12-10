import { SparklesIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AsciiBust } from "./ascii-bust";
import { CHANNELS } from "./sections";
import { SiteForm } from "./site-form";

/**
 * Первый экран: насыщенная фиолетово-синяя панель, слева — обещание и форма мастера,
 * справа — ASCII-бюст Гермеса (посланник и покровитель торговли).
 * Панель заходит под навигацию-пилюлю: та парит над ней.
 */
export async function Hero() {
  const t = await getTranslations("landing.hero");
  const tLanding = await getTranslations("landing");

  return (
    <section aria-labelledby="hero-title" className="-mt-[4.25rem]">
      <div className="relative isolate overflow-hidden rounded-b-hero bg-hero text-hero-foreground">
        {/* Градиент от глубокого тона бренда к синему и медленно плывущее свечение. */}
        <div aria-hidden="true" className="absolute inset-0 -z-20 bg-linear-155 from-hero from-35% to-hero-2" />
        <div
          aria-hidden="true"
          className="absolute top-[10%] -right-[20%] -z-10 aspect-square w-[min(80rem,140%)] animate-glow rounded-full bg-radial from-hero-2 to-transparent to-62% opacity-80"
        />
        {/* Сетка точек: фактура «экрана», гаснет к низу. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(currentColor_1px,transparent_1.2px)] bg-size-[24px_24px] text-hero-foreground opacity-[0.07] mask-b-from-10% mask-b-to-90%"
        />

        <div className="mx-auto grid w-full max-w-[1320px] lg:min-h-[min(880px,100svh)] lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
          <div className="relative z-10 flex flex-col justify-center gap-7 px-5 pt-28 pb-6 sm:px-10 sm:pt-32 lg:pt-36 lg:pb-24 lg:pl-14">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-hero-foreground/20 bg-hero-foreground/8 px-3.5 py-1.5 text-small font-medium text-hero-foreground backdrop-blur-sm">
              <SparklesIcon aria-hidden className="size-3.5 shrink-0" />
              {t("eyebrow")}
            </p>

            <h1 id="hero-title" className="text-display text-balance text-hero-foreground lg:text-[clamp(3rem,4.4vw,4.25rem)]">
              <span className="block">{t("titleLine1")}</span>
              <span className="block">{t.rich("titleLine2", { mark: (chunks) => chunks })}</span>
            </h1>

            <p className="max-w-[34rem] text-lead text-pretty text-hero-muted">{t("lead")}</p>

            <SiteForm tone="hero" align="start" className="max-w-xl" />

            <div className="flex flex-col gap-3 pt-2">
              <p className="text-small text-hero-muted">{tLanding("channelStrip.title")}</p>
              <ul className="flex flex-wrap gap-2">
                {CHANNELS.map(({ key, icon: Icon }) => (
                  <li
                    key={key}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-hero-foreground/15 bg-hero-foreground/6 px-3.5 text-sm font-medium text-hero-foreground"
                  >
                    <Icon aria-hidden className="size-4 opacity-80" />
                    {tLanding(`channelNames.${key}`)}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div role="img" aria-label={t("illustration")} className="relative h-[26rem] sm:h-[34rem] lg:h-auto">
            <AsciiBust src="/landing/hermes-map.png" className="absolute inset-x-0 bottom-0 h-full lg:top-14" />
          </div>
        </div>
      </div>
    </section>
  );
}
