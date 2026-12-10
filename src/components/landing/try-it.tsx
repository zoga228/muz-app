import { MousePointerClickIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LiveDemo } from "./live-demo";
import { markAccent, Section, SplitHeading } from "./primitives";

/** «Попробуйте сами»: записанный пример переписки, которым можно управлять. */
export async function TryIt() {
  const t = await getTranslations("landing.demo");
  return (
    <Section labelledBy="demo-title">
      <SplitHeading
        id="demo-title"
        eyebrow={t("eyebrow")}
        eyebrowIcon={MousePointerClickIcon}
        title={t.rich("title", { mark: markAccent })}
        lead={t("lead")}
      />
      <LiveDemo />
    </Section>
  );
}
