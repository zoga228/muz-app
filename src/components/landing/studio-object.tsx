"use client";

import { useRef } from "react";
import Image from "next/image";
import { cx } from "./primitives";

/**
 * Студийный предмет на витрине (картинки из public/landing, фон вырезан):
 * мягкая подсветка сзади, тень на «полу», медленное парение и лёгкий наклон за указателем.
 * Предмет декоративный: текст рядом говорит то же самое словами.
 */
export function StudioObject({
  src,
  className,
  tone = "light",
  priority = false,
}: {
  src: string;
  className?: string;
  /** На какой подложке стоит предмет: от неё зависят свет и тень. */
  tone?: "light" | "dark";
  priority?: boolean;
}) {
  const tiltRef = useRef<HTMLSpanElement>(null);

  function tilt(event: React.PointerEvent<HTMLSpanElement>) {
    const element = tiltRef.current;
    if (!element || event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    element.style.transform = `perspective(900px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 14).toFixed(2)}deg)`;
  }

  function release() {
    if (tiltRef.current) tiltRef.current.style.transform = "";
  }

  return (
    <span aria-hidden onPointerMove={tilt} onPointerLeave={release} className={cx("relative isolate block", className)}>
      <span
        className={cx(
          "absolute inset-[8%] -z-10 rounded-full blur-3xl",
          tone === "light" ? "bg-card" : "bg-primary/35",
        )}
      />
      <span
        className={cx(
          "absolute bottom-[4%] left-1/2 -z-10 h-[7%] w-[56%] -translate-x-1/2 rounded-[50%] blur-md",
          tone === "light" ? "bg-foreground/14" : "bg-inverse-foreground/6",
        )}
      />
      <span ref={tiltRef} className="block h-full w-full transition-transform duration-300 ease-out will-change-transform">
        <Image
          src={src}
          alt=""
          width={960}
          height={960}
          priority={priority}
          sizes="(min-width: 1024px) 360px, 60vw"
          className="h-full w-full animate-float object-contain drop-shadow-[0_18px_24px_color-mix(in_oklab,var(--foreground)_14%,transparent)] select-none"
          draggable={false}
        />
      </span>
    </span>
  );
}
