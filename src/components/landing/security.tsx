import { BotIcon, GlobeIcon, KeyRoundIcon, LayersIcon, MailCheckIcon, WalletIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Section, SplitHeading } from "./primitives";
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
    <Section id={SECTION_IDS.security} labelledBy="security-title" spacing="flushTop">
      <SplitHeading id="security-title" title={t("title")} lead={t("lead")} />
      <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 md:mt-16 lg:grid-cols-3">
        {FACTS.map(({ key, icon: Icon }) => (
          <li key={key} className="flex flex-col gap-3 border-t border-border pt-6">
            <Icon aria-hidden className="size-5 text-primary" />
            <h3 className="text-h3 text-foreground">{t(`items.${key}.title`)}</h3>
            <p className="text-body text-pretty text-muted-foreground">{t(`items.${key}.text`)}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
