import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("knowledge");

export default async function KnowledgePage() {
  await requirePagePermission("knowledge.view");
  return <SectionPlaceholder section="knowledge" />;
}
