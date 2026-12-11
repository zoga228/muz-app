"use client";

import { useEffect, useRef } from "react";

/** Фон воспроизводится только в видимой вкладке и учитывает настройки движения. */
export function AmbientVideo() {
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
    <video
      ref={videoRef}
      aria-hidden
      muted
      playsInline
      loop
      preload="none"
      poster="/landing/muno-hero-cover.webp"
      className="pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center"
    >
      <source src="/landing/muno-hero-loop.mp4" type="video/mp4" />
    </video>
  );
}
