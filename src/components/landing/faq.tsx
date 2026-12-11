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
    <Section id={SECTION_IDS.faq} labelledBy="faq-title" spacing="flushTop" className={styles.section}>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col items-start gap-4 lg:sticky lg:top-28 lg:self-start">
          <Eyebrow icon={CircleHelpIcon}>{t("eyebrow")}</Eyebrow>
          <h2 id="faq-title" className="text-h1 text-balance text-foreground">
            {t("title")}
          </h2>
        </div>

        <div className="border-t border-border">
          {QUESTIONS.map((key, index) => (
            <Collapsible key={key} defaultOpen={index === 0} className="border-b border-border">
              <h3>
                <CollapsibleTrigger className="group flex w-full items-center justify-between gap-6 rounded-lg py-5 text-left text-h3 text-foreground outline-none transition-colors duration-150 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                  {t(`items.${key}.q`)}
                  <ChevronDownIcon
                    aria-hidden
                    className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-data-panel-open:rotate-180 motion-reduce:transition-none"
                  />
                </CollapsibleTrigger>
              </h3>
              <CollapsibleContent keepMounted>
                <p className="max-w-[40rem] pb-6 text-body text-pretty text-muted-foreground">{t(`items.${key}.a`)}</p>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
      </div>
      <div className={styles.transition} aria-hidden="true">
        <span data-nav-surface="dark" className={styles.darkEdge} />
      </div>
    </Section>
  );
}
