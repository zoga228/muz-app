"use client";

import { useState } from "react";
import { LogOutIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/ui/status-badge";
import { ROUTES } from "@/config/routes";
import { authClient } from "@/lib/auth-client";
import type { Role } from "@/server/auth/permissions";
import { switchWorkspaceAction } from "./actions";

export type UserMenuWorkspace = { id: string; name: string; role: Role; isDemo: boolean };

/** Первые буквы имени (или почты) для аватара. */
export function initialsOf(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const source = words.length > 0 ? words.slice(0, 2).map((word) => word[0]) : [email.trim()[0] ?? "?"];
  return source.join("").toUpperCase();
}

/** Меню пользователя: кто вошёл, в каком воркспейсе и с какой ролью; смена воркспейса и выход. */
export function UserMenu({
  user,
  activeWorkspaceId,
  workspaces,
}: {
  user: { name: string; email: string };
  activeWorkspaceId: string;
  workspaces: UserMenuWorkspace[];
}) {
  const t = useTranslations("app");
  const tCommon = useTranslations("common");
  const [busy, setBusy] = useState(false);
  const active = workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? workspaces[0];

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error("sign-out failed");
      // Полная перезагрузка: в памяти браузера не остаётся страниц кабинета.
      window.location.assign(ROUTES.login);
    } catch {
      setBusy(false);
      toast.error(t("userMenu.signOutFailed"));
    }
  }

  async function switchWorkspace(workspaceId: string) {
    if (busy || workspaceId === activeWorkspaceId) return;
    setBusy(true);
    try {
      const result = await switchWorkspaceAction({ workspaceId });
      if (!result.ok) {
        setBusy(false);
        toast.error(t(result.error));
        return;
      }
      // В другом воркспейсе роль и разделы могут отличаться — начинаем с главной.
      window.location.assign(ROUTES.home);
    } catch {
      setBusy(false);
      toast.error(t("userMenu.switchFailed"));
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" className="rounded-full" data-shell="user-menu" aria-label={t("userMenu.open")}>
            <Avatar>
              <AvatarFallback className="bg-accent font-medium text-accent-foreground">
                {initialsOf(user.name, user.email)}
              </AvatarFallback>
            </Avatar>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-1.5rem)]">
        <div className="flex flex-col gap-0.5 px-2 py-2">
          <span className="truncate text-sm font-medium text-foreground">{user.name || user.email}</span>
          <span className="truncate text-xs text-muted-foreground">{user.email}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="min-w-0 break-words">
              {t("userMenu.roleIn", { role: tCommon(`roles.${active.role}`), workspace: active.name })}
            </span>
            {active.isDemo ? <StatusBadge tone="info">{t("shell.demo")}</StatusBadge> : null}
          </span>
        </div>

        {workspaces.length > 1 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t("userMenu.switchWorkspace")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={activeWorkspaceId} onValueChange={(value) => void switchWorkspace(String(value))}>
                {workspaces.map((workspace) => (
                  <DropdownMenuRadioItem key={workspace.id} value={workspace.id} disabled={busy} className="items-start">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{workspace.name}</span>
                      <span className="text-xs text-muted-foreground">{tCommon(`roles.${workspace.role}`)}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={busy} onClick={() => void signOut()}>
          <LogOutIcon aria-hidden="true" />
          {tCommon("actions.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
