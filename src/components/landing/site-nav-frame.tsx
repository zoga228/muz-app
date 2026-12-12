"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./site-nav.module.css";

/** Прозрачная на первом экране шапка с общей подложкой при прокрутке. */
export function SiteNavFrame({ children }: { children: ReactNode }) {
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateSurface = () => {
      header.toggleAttribute("data-scrolled", window.scrollY > 12);
    };

    updateSurface();
    window.addEventListener("scroll", updateSurface, { passive: true });
    window.addEventListener("pageshow", updateSurface);

    return () => {
      window.removeEventListener("scroll", updateSurface);
      window.removeEventListener("pageshow", updateSurface);
    };
  }, []);

  return (
    <header ref={headerRef} className={`${styles.header} pointer-events-none sticky top-0 z-40 -mb-19 px-2 py-2 sm:px-4`}>
      {children}
    </header>
  );
}
