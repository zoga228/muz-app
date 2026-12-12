"use client";

import { useEffect, useRef } from "react";

/** Фон воспроизводится только в видимой вкладке и учитывает настройки движения. */
export function AmbientVideo({ brightTop = false }: { brightTop?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;

    const syncPlayback = () => {
      const moving = visible && !preference.matches && !document.hidden;
      if (!moving) {
        video.pause();
      } else {
        void video.play().catch(() => {});
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    });
    observer.observe(video);
    preference.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);

    return () => {
      observer.disconnect();
      preference.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
      video.pause();
    };
  }, []);

  return (
    <>
      <video
        ref={videoRef}
        aria-hidden
        muted
        playsInline
        loop
        preload="none"
        poster="/landing/muno-hero-cover.webp"
        className={`pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center${brightTop ? " -scale-y-100" : ""}`}
      >
        <source src="/landing/muno-hero-loop.mp4" type="video/mp4" />
      </video>
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 -z-10 bg-linear-to-b ${brightTop
          ? "from-hero-2/60 via-hero-2/55 to-hero/94"
          : "from-hero/95 via-hero/80 to-hero/62"}`}
      />
    </>
  );
}
