import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";

/** Заготовка страницы кабинета на время загрузки данных. */
export default async function AppLoading() {
  const t = await getTranslations("common");
  return (
    <div role="status" aria-label={t("status.loading")} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-56 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
        <Skeleton className="rounded-card h-80 lg:col-span-3" />
        <Skeleton className="rounded-card h-80 lg:col-span-2" />
      </div>
    </div>
  );
}
