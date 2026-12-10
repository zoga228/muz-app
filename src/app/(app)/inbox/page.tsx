import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("inbox");

export default async function InboxPage() {
  await requirePagePermission("inbox.use");
  return <SectionPlaceholder section="inbox" />;
}
