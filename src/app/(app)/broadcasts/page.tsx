import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("broadcasts");

export default async function BroadcastsPage() {
  await requirePagePermission("broadcasts.manage");
  return <SectionPlaceholder section="broadcasts" />;
}
