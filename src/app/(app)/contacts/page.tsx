import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { SectionPlaceholder } from "@/components/app-shell/section-placeholder";

export const generateMetadata = () => sectionMetadata("contacts");

export default async function ContactsPage() {
  await requirePagePermission("contacts.use");
  return <SectionPlaceholder section="contacts" />;
}
