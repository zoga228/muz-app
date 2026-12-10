import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("reports");

export default async function ReportsPage() {
  await requirePagePermission("reports.view");
  return <SectionPlaceholder section="reports" />;
}
