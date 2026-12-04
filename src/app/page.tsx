import { BRAND_NAME } from "@/config/brand";

// Временная страница пробной сборки: заменяется лендингом.
export default function TrialPage() {
  return <main className="p-8 font-sans">{BRAND_NAME}</main>;
}
