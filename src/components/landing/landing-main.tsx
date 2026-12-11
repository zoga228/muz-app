"use client";

import { useEffect, useRef, type ReactNode } from "react";

const CARD = "[data-scroll-card]";
const DEMO = "[data-scroll-demo]";
const STAGGER_MS = 105;

/** Карточки одного ряда, попавшие в окно вместе, появляются в порядке чтения. */
export function LandingMain({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const main = ref.current;
    if (!main || !("IntersectionObserver" in window)) return;

    // Демо следует за прокруткой в CSS. Здесь остаётся запасной подъем для других браузеров.
    const selector = CSS.supports("animation-timeline: view()") ? CARD : `${CARD}, ${DEMO}`;
    const items = Array.from(main.querySelectorAll<HTMLElement>(selector));
    const order = new Map<Element, number>(items.map((item, index) => [item, index]));

    function showImmediately(event: FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const item = event.target.closest<HTMLElement>(selector);
      if (!item) return;

      observer.unobserve(item);
      delete item.dataset.scrollState;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => order.get(a.target)! - order.get(b.target)!);
        const seen = new Map<Element, number>();

        for (const { target } of visible) {
          const item = target as HTMLElement;
          if (item.dataset.scrollState !== "pending") continue;

          const group = item.closest("[data-scroll-stagger]") ?? item;
          const index = seen.get(group) ?? 0;
          seen.set(group, index + 1);

          item.style.setProperty("--landing-reveal-delay", `${index * STAGGER_MS}ms`);
          item.dataset.scrollState = "entered";
          observer.unobserve(item);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );

    for (const item of items) {
      if (item.contains(document.activeElement)) continue;
      item.dataset.scrollState = "pending";
      observer.observe(item);
    }

    main.addEventListener("focusin", showImmediately);
    return () => {
      main.removeEventListener("focusin", showImmediately);
      observer.disconnect();
      for (const item of items) {
        delete item.dataset.scrollState;
        item.style.removeProperty("--landing-reveal-delay");
      }
    };
  }, []);

  return (
    <main id="main" ref={ref} className="flex-1">
      {children}
    </main>
  );
}
