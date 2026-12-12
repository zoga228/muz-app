import { BotIcon, GlobeIcon, KeyRoundIcon, LayersIcon, MailCheckIcon, WalletIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { IconDisc, Section, SplitHeading } from "./primitives";
import { SECTION_IDS } from "./sections";

// Только проверяемые факты (PLAN.md, раздел 12): без «сертифицировано» и «данные не покидают Казахстан».
const FACTS = [
  { key: "money", icon: WalletIcon },
  { key: "keys", icon: KeyRoundIcon },
  { key: "isolation", icon: LayersIcon },
  { key: "disclosure", icon: BotIcon },
  { key: "transfer", icon: GlobeIcon },
  { key: "consent", icon: MailCheckIcon },
] as const;

/** «Безопасность»: список фактов с иконками, без щитов и замков-иллюстраций. */
export async function Security() {
  const t = await getTranslations("landing.security");

  return (
    <Section id={SECTION_IDS.security} labelledBy="security-title">
      <SplitHeading id="security-title" title={t("title")} lead={t("lead")} />
      <ul data-scroll-stagger className="mt-8 grid gap-3.5 sm:grid-cols-2 md:mt-10 md:gap-5 lg:grid-cols-3">
        {FACTS.map(({ key, icon: Icon }) => (
          <li key={key} data-scroll-card className="flex flex-col gap-2.5 rounded-hero border border-border bg-background p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <IconDisc icon={Icon} />
              <h3 className="text-h3 text-foreground">{t(`items.${key}.title`)}</h3>
            </div>
            <p className="text-body text-pretty text-muted-foreground">{t(`items.${key}.text`)}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
