import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("channels");

export default async function ChannelsPage() {
  await requirePagePermission("channels.manage");
  return <SectionPlaceholder section="channels" />;
}
