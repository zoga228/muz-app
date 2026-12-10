import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("analytics");

export default async function AnalyticsPage() {
  await requirePagePermission("analytics.view");
  return <SectionPlaceholder section="analytics" />;
}
