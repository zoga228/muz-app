import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("pipeline");

export default async function PipelinePage() {
  await requirePagePermission("pipeline.use");
  return <SectionPlaceholder section="pipeline" />;
}
