import { getTranslations } from "next-intl/server";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { cx, IconDisc, Section, SplitHeading } from "./primitives";
import { CHANNELS, SECTION_IDS, type ChannelKey } from "./sections";
import { StudioObject } from "./studio-object";

/** Что честно сказать о готовности канала: статус — иконка + слово, не цвет. */
const CHANNEL_NOTE_TONE: Record<ChannelKey, StatusTone> = {
  whatsapp: "neutral",
  instagram: "neutral",
  telegram: "success",
  site: "success",
  phone: "warning",
};

/** Интеграции — только названиями, без логотипов: партнёрство мы не изображаем (DESIGN.md, 2.1). */
const INTEGRATION_GROUPS = [
  { key: "payment", names: ["kaspi"] },
  { key: "booking", names: ["googleCalendar", "altegio"] },
  { key: "crm", names: ["amocrm", "kommo", "bitrix24"] },
  { key: "stock", names: ["moysklad"] },
  { key: "dev", names: ["webhooks", "api"] },
] as const;

/** Каналы и интеграции. */
export async function Channels() {
  const t = await getTranslations("landing.channels");
  const tNames = await getTranslations("landing.channelNames");

  return (
    <Section id={SECTION_IDS.channels} labelledBy="channels-title">
      <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12">
        <SplitHeading id="channels-title" title={t("title")} lead={t("lead")} />
        <StudioObject src="/landing/bubbles.webp" className="hidden size-56 lg:block" />
      </div>

      <ul data-scroll-stagger className="mt-12 grid gap-4 md:mt-16 md:grid-cols-6 md:gap-6">
        {CHANNELS.map(({ key, icon }, index) => (
          <li key={key} data-scroll-card className={cx(index < 2 ? "md:col-span-3" : "md:col-span-2")}>
            <div className="flex h-full flex-col gap-5 rounded-hero bg-muted p-6 sm:p-8">
              <div className="flex items-center gap-3">
                <IconDisc icon={icon} />
                <h3 className="text-h2 text-foreground">{tNames(key)}</h3>
              </div>
              <p className="text-body text-pretty text-muted-foreground">{t(`items.${key}.text`)}</p>
              <StatusBadge tone={CHANNEL_NOTE_TONE[key]} className="mt-auto self-start bg-card">
                {t(`items.${key}.note`)}
              </StatusBadge>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-4 rounded-hero border border-border bg-card p-6 sm:p-8 md:mt-6">
        <h3 className="text-h2 text-foreground">{t("integrations.title")}</h3>
        <dl className="mt-6 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-5">
          {INTEGRATION_GROUPS.map((group) => (
            <div key={group.key} className="flex flex-col gap-2.5">
              <dt className="text-small text-muted-foreground">{t(`integrations.groups.${group.key}`)}</dt>
              <dd>
                <ul className="flex flex-wrap gap-2">
                  {group.names.map((name) => (
                    <li
                      key={name}
                      className="inline-flex h-9 items-center rounded-full bg-muted px-3.5 text-sm font-medium text-foreground"
                    >
                      {t(`integrations.names.${name}`)}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 border-t border-border pt-6">
          <div className="flex max-w-[52rem] flex-col gap-2 text-small text-pretty text-muted-foreground">
            <p>{t("integrations.kaspiNote")}</p>
            <p>{t("integrations.altegioNote")}</p>
            <p>{t("integrations.disclaimer")}</p>
          </div>
        </div>
      </div>
    </Section>
  );
}
