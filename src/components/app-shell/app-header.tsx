"use client";

import type { ReactNode } from "react";
import { PanelLeftIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import { StatusBadge } from "@/components/ui/status-badge";
import { isNavItemActive, visibleNavItems } from "@/config/navigation";
import type { Role } from "@/server/auth/permissions";

/** Шапка кабинета: кнопка меню, название раздела, значок демо, тема и меню пользователя. */
export function AppHeader({ role, isDemo, userMenu }: { role: Role; isDemo: boolean; userMenu: ReactNode }) {
  const t = useTranslations("app");
  const pathname = usePathname();
  const { toggleSidebar, isMobile, open, openMobile } = useSidebar();
  // Раздел, которого роль не видит, в шапке не называем: такая страница отвечает «не найдено».
  const current = visibleNavItems(role).find((item) => isNavItemActive(item, pathname));

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4">
      <Button
        variant="ghost"
        size="icon"
        data-shell="sidebar-toggle"
        aria-label={t("shell.toggleSidebar")}
        aria-expanded={isMobile ? openMobile : open}
        onClick={toggleSidebar}
      >
        <PanelLeftIcon aria-hidden="true" />
      </Button>
      <Separator orientation="vertical" className="mx-1 h-5 data-vertical:self-center" />
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
        {current ? t(`nav.items.${current.key}`) : null}
      </p>
      {isDemo ? (
        <span title={t("shell.demoHint")} className="inline-flex shrink-0">
          <StatusBadge tone="info">{t("shell.demo")}</StatusBadge>
        </span>
      ) : null}
      <ThemeToggle />
      {userMenu}
    </header>
  );
}
