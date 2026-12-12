import { ChevronDownIcon, CircleHelpIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import styles from "./faq.module.css";
import { Eyebrow, Section } from "./primitives";
import { SECTION_IDS } from "./sections";

const QUESTIONS = ["disclosure", "unknown", "handoff", "launch", "data", "kaspi", "languages", "price"] as const;

/**
 * Вопросы и ответы. Аккордеон собран из Collapsible: отдельного компонента Accordion в проекте нет.
 * Ответы остаются в разметке и в закрытом виде (`keepMounted`) — их видят поиск по странице и поисковики.
 */
export async function Faq() {
  const t = await getTranslations("landing.faq");

  return (
    <Section id={SECTION_IDS.faq} labelledBy="faq-title" className={styles.section}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col items-start gap-4 lg:sticky lg:top-28 lg:self-start">
          <Eyebrow icon={CircleHelpIcon}>{t("eyebrow")}</Eyebrow>
          <h2 id="faq-title" className="text-h1 tracking-[-0.038em] text-balance text-foreground">
            {t("title")}
          </h2>
        </div>

        <div className="divide-y divide-border rounded-hero border border-border bg-card">
          {QUESTIONS.map((key, index) => (
            <Collapsible key={key} defaultOpen={index === 0}>
              <h3>
                <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left text-h3 text-foreground outline-none transition-colors duration-150 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:gap-6 sm:px-6">
                  {t(`items.${key}.q`)}
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-accent-foreground group-data-panel-open:bg-accent">
                    <ChevronDownIcon className="size-4 transition-transform duration-150 ease-out group-data-panel-open:rotate-180 motion-reduce:transition-none" />
                  </span>
                </CollapsibleTrigger>
              </h3>
              <CollapsibleContent keepMounted>
                <p className="max-w-[40rem] px-4 pb-5 text-body text-pretty text-muted-foreground sm:px-6">{t(`items.${key}.a`)}</p>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
      </div>
      <div className={styles.transition} aria-hidden="true" />
    </Section>
  );
}
