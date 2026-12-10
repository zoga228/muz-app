"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { groupNavItems, isNavItemActive, visibleNavItems } from "@/config/navigation";
import { ROUTES } from "@/config/routes";
import type { Role } from "@/server/auth/permissions";

/**
 * Сайдбар кабинета. Пункты берутся из `src/config/navigation.ts` и фильтруются по роли;
 * на широком экране сворачивается в иконки, на телефоне — выезжающая панель.
 */
export function AppSidebar({ role }: { role: Role }) {
  const t = useTranslations("app");
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const groups = groupNavItems(visibleNavItems(role));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center px-3 group-data-[collapsible=icon]:px-2">
        <Link
          href={ROUTES.home}
          onClick={() => setOpenMobile(false)}
          className="flex h-8 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center"
        >
          <Logo className="group-data-[collapsible=icon]:hidden" />
          <Logo showName={false} className="hidden group-data-[collapsible=icon]:inline-flex" />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label={t("nav.label")} className="flex min-h-full flex-col">
          {groups.map(({ group, items }) => (
            // Группа «Аккаунт» прижата к низу и не подписана: в ней тарифы и настройки.
            <SidebarGroup key={group} className={group === "account" ? "mt-auto" : undefined}>
              {group === "account" ? null : <SidebarGroupLabel>{t(`nav.groups.${group}`)}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5" aria-label={t(`nav.groups.${group}`)}>
                  {items.map((item) => {
                    const active = isNavItemActive(item, pathname);
                    const label = t(`nav.items.${item.key}`);
                    const Icon = item.icon;
                    return (
                      <SidebarMenuItem key={item.key}>
                        <SidebarMenuButton
                          isActive={active}
                          tooltip={label}
                          render={
                            <Link
                              href={item.href}
                              aria-current={active ? "page" : undefined}
                              onClick={() => setOpenMobile(false)}
                            />
                          }
                        >
                          <Icon aria-hidden="true" />
                          <span>{label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
