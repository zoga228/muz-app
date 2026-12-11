"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ROUTES } from "@/config/routes";
import { pillClass } from "./primitives";
import { NAV_ITEMS } from "./sections";

const ICON_BUTTON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:focus-ring";

/** Меню лендинга на телефоне и планшете: якоря секций, вход и переключатель темы. */
export function MobileMenu() {
  const t = useTranslations("landing.nav");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <button
            type="button"
            aria-label={t("openMenu")}
            className="pointer-events-auto inline-flex size-11 shrink-0 items-center justify-center rounded-md text-inherit hover:opacity-75 focus-visible:outline-2 focus-visible:outline-current lg:hidden"
          >
            <MenuIcon aria-hidden className="size-5" />
          </button>
        }
      />
      <SheetContent side="right" showCloseButton={false} className="landing-theme w-[min(20rem,88vw)] gap-0">
        <SheetHeader className="flex-row items-center justify-between gap-3 border-b border-border p-4">
          <SheetTitle>{t("menuTitle")}</SheetTitle>
          <SheetDescription className="sr-only">{t("menuDescription")}</SheetDescription>
          <SheetClose
            render={
              <button type="button" aria-label={t("closeMenu")} className={ICON_BUTTON}>
                <XIcon aria-hidden className="size-5" />
              </button>
            }
          />
        </SheetHeader>

        <nav aria-label={t("label")} className="p-3">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={close}
                  className="flex h-12 items-center rounded-lg px-3 text-base font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:focus-ring"
                >
                  {t(item.key)}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-auto flex flex-col gap-2 border-t border-border p-4">
          <Link href={ROUTES.start} onClick={close} className={pillClass("primary", "md", "w-full")}>
            {t("cta")}
          </Link>
          <div className="flex items-center gap-2">
            <Link href={ROUTES.login} onClick={close} className={pillClass("outline", "md", "flex-1")}>
              {t("login")}
            </Link>
            <ThemeToggle className="size-11 rounded-full" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
