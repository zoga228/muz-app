import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/app-shell/app-header";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { UserMenu } from "@/components/app-shell/user-menu";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireWorkspace } from "@/server/auth/session";

/** Имя cookie, в которой сайдбар shadcn хранит «свёрнут / развёрнут». */
const SIDEBAR_STATE_COOKIE = "sidebar_state";

/**
 * Оболочка кабинета: сайдбар с разделами по правам роли, шапка, область страницы.
 * Вход и воркспейс проверяются здесь; право на конкретный раздел — в самой странице.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireWorkspace();
  const t = await getTranslations("app");
  const sidebarOpen = (await cookies()).get(SIDEBAR_STATE_COOKIE)?.value !== "false";

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <a
        href="#content"
        className="sr-only rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        {t("shell.skipToContent")}
      </a>
      <AppSidebar role={ctx.role} />
      <SidebarInset className="min-w-0">
        <AppHeader
          role={ctx.role}
          isDemo={ctx.workspace.isDemo}
          userMenu={
            <UserMenu
              user={{ name: ctx.user.name, email: ctx.user.email }}
              activeWorkspaceId={ctx.workspace.id}
              workspaces={ctx.memberships.map((membership) => ({
                id: membership.workspace.id,
                name: membership.workspace.name,
                role: membership.role,
                isDemo: membership.workspace.isDemo,
              }))}
            />
          }
        />
        <div id="content" tabIndex={-1} className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 outline-none md:px-8 md:py-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
