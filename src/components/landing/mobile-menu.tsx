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
  "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-foreground outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

/** Меню лендинга на телефоне и планшете: якоря секций, вход и переключатель темы. */
export function MobileMenu() {
  const t = useTranslations("landing.nav");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <button type="button" aria-label={t("openMenu")} className={`${ICON_BUTTON} lg:hidden`}>
            <MenuIcon aria-hidden className="size-5" />
          </button>
        }
      />
      <SheetContent side="right" showCloseButton={false} className="w-[min(20rem,88vw)] gap-0">
        <SheetHeader className="flex-row items-center justify-between gap-3 p-4">
          <div className="flex flex-col gap-0.5">
            <SheetTitle>{t("menuTitle")}</SheetTitle>
            <SheetDescription className="sr-only">{t("menuDescription")}</SheetDescription>
          </div>
          <SheetClose
            render={
              <button type="button" aria-label={t("closeMenu")} className={ICON_BUTTON}>
                <XIcon aria-hidden className="size-5" />
              </button>
            }
          />
        </SheetHeader>

        <nav aria-label={t("label")} className="px-2">
          <ul className="flex flex-col">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={close}
                  className="flex h-12 items-center rounded-lg px-3 text-base text-foreground outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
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
