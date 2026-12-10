import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("followups");

export default async function FollowupsPage() {
  await requirePagePermission("followups.manage");
  return <SectionPlaceholder section="followups" />;
}
