import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("calls");

export default async function CallsPage() {
  await requirePagePermission("calls.use");
  return <SectionPlaceholder section="calls" />;
}
