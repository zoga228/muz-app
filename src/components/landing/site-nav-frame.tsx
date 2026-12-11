"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./site-nav.module.css";

/** Прозрачная шапка меняет цвет ссылок по поверхности под ними. */
export function SiteNavFrame({ children }: { children: ReactNode }) {
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const controls = header.querySelectorAll<HTMLElement>("a, button");
    let frame = 0;

    const updateInk = () => {
      frame = 0;
      const tones = Array.from(controls, (control) => {
        const rect = control.getBoundingClientRect();
        if (!rect.width || !rect.height) return undefined;
        const under = document.elementsFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
          .find((element) => !header.contains(element));
        return under?.closest("[data-nav-surface]")?.getAttribute("data-nav-surface") === "dark" ? "light" : "page";
      });
      controls.forEach((control, index) => {
        const tone = tones[index];
        if (tone && control.dataset.navInk !== tone) control.dataset.navInk = tone;
      });
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(updateInk);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("pageshow", schedule);
    const layout = new ResizeObserver(schedule);
    layout.observe(document.body);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pageshow", schedule);
      layout.disconnect();
    };
  }, []);

  return (
    <header ref={headerRef} className={`${styles.header} pointer-events-none sticky top-0 z-40 -mb-19 px-2 py-2 sm:px-4`}>
      {children}
    </header>
  );
}
