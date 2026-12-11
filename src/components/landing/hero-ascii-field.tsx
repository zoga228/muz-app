"use client";

import { useEffect, useRef } from "react";
import styles from "./hero-ascii-field.module.css";

const GLYPHS = " .:-=+*#";
const FRAME_MS = 32;
const RIPPLE_SECONDS = 1.05;

type Point = { x: number; y: number };

function unit(value: number) {
  return Math.min(1, Math.max(0, value));
}

/** Один непрерывный рисунок из символов. Центр остаётся тише краёв, чтобы сохранить контраст текста. */
export function HeroAsciiField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const hero = canvas?.closest("section");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !hero || !ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const palette = getComputedStyle(canvas);
    const ink = palette.getPropertyValue("--hero-muted").trim();
    const highlight = palette.getPropertyValue("--hero-foreground").trim();
    let width = 0;
    let height = 0;
    let stepX = 0;
    let stepY = 0;
    let time = 1.2;
    let last = 0;
    let frame = 0;
    let visible = false;
    let active = false;
    let target: Point | undefined;
    let pointer: Point | undefined;
    let influence = 0;
    let ripple: (Point & { started: number }) | undefined;

    const draw = (delta: number) => {
      if (!width || !height) return;

      const damping = 1 - Math.exp(-delta * 12);
      influence += (Number(Boolean(target)) - influence) * damping;
      if (target) {
        pointer ??= { ...target };
        pointer.x += (target.x - pointer.x) * damping;
        pointer.y += (target.y - pointer.y) * damping;
      }
      if (influence < 0.01 && !target) pointer = undefined;

      const rippleAge = ripple ? (time - ripple.started) / RIPPLE_SECONDS : 0;
      if (rippleAge >= 1) ripple = undefined;
      const reach = Math.min(140, Math.max(76, width * 0.15));
      ctx.clearRect(0, 0, width, height);

      for (let x = stepX / 2; x < width; x += stepX) {
        const u = (x / width) * 2 - 1;
        const edge = Math.abs(u) ** 1.65;
        const ridge = 0.84 - edge * 0.45 + Math.sin(u * 4.5 + time * 0.59) * 0.045;
        const swell = 0.98 - edge * 0.32 + Math.sin(u * 5.8 - time * 0.45 + 1) * 0.05;

        for (let y = Math.round(height * 0.2 / stepY) * stepY; y < height; y += stepY) {
          const v = y / height;
          const start = unit((v - 0.22) * 4.8);
          const quietCenter = Math.min(1, 0.12 + edge * 1.05 + unit((v - 0.75) * 5.4) * 0.78);
          const mobileFade = width < 640 ? 0.12 + 0.88 * unit((v - 0.62) * 4.8) : 1;
          const crest = 0.77 * Math.exp(-(((v - ridge) / 0.077) ** 2));
          const tail = 0.49 * Math.exp(-(((v - swell) / 0.127) ** 2));
          const pattern = 0.75 + 0.23 * Math.sin(u * 18 - v * 11 + time * 0.7);
          const texture = 0.045 * Math.sin(x * 12.61 + y * 3.77);
          const base = (0.06 + (crest + tail) * pattern + texture) * start * quietCenter * mobileFade;
          if (base < 0.033) continue;

          let pushX = 0;
          let pushY = 0;
          let glow = 0;
          if (pointer) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const length = Math.hypot(dx, dy);
            const force = unit(1 - length / reach) * influence;
            const push = (force ** 2 * 28) / Math.max(1, length);
            pushX += dx * push;
            pushY += dy * push;
            glow = force * 0.27;
          }
          if (ripple) {
            const dx = x - ripple.x;
            const dy = y - ripple.y;
            const length = Math.hypot(dx, dy);
            const band = unit(1 - Math.abs(length - rippleAge * reach * 2.2) / 38) * (1 - rippleAge);
            const push = (band * 23) / Math.max(1, length);
            pushX += dx * push;
            pushY += dy * push;
            glow += band * 0.34;
          }

          const strength = unit(base + glow * quietCenter * mobileFade);
          const glyph = GLYPHS[Math.min(GLYPHS.length - 1, Math.floor(1 + strength * GLYPHS.length))];
          ctx.fillStyle = strength > 0.55 ? highlight : ink;
          ctx.globalAlpha = Math.min(0.78, 0.035 + strength * 1.02);
          ctx.fillText(glyph, x + pushX, y + pushY);
        }
      }
    };

    const layout = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      stepX = Math.max(9, Math.round(width / 148));
      stepY = stepX + 3;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.font = `500 ${stepX + 2}px ui-monospace, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      draw(0);
    };

    const step = (now: number) => {
      const elapsed = last ? now - last : FRAME_MS;
      if (elapsed >= FRAME_MS) {
        const delta = Math.min(elapsed, 75) / 1000;
        last = now;
        time += delta;
        draw(delta);
      }
      frame = requestAnimationFrame(step);
    };

    const sync = () => {
      const shouldRun = visible && !motion.matches && !document.hidden;
      if (shouldRun === active) return;
      active = shouldRun;
      if (active) {
        frame = requestAnimationFrame(step);
      } else {
        cancelAnimationFrame(frame);
        last = 0;
        target = pointer = ripple = undefined;
        influence = 0;
        if (visible && !document.hidden) draw(0);
      }
    };

    const localPoint = (event: PointerEvent): Point => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onMove = (event: PointerEvent) => {
      if (active && event.pointerType !== "touch") target = localPoint(event);
    };
    const onDown = (event: PointerEvent) => {
      if (active && event.isPrimary && event.button === 0) ripple = { ...localPoint(event), started: time };
    };
    const onLeave = () => { target = undefined; };

    layout();
    const resize = new ResizeObserver(layout);
    resize.observe(canvas);
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    viewport.observe(hero);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerdown", onDown, { passive: true });
    hero.addEventListener("pointerleave", onLeave);
    hero.addEventListener("pointercancel", onLeave);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      viewport.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerdown", onDown);
      hero.removeEventListener("pointerleave", onLeave);
      hero.removeEventListener("pointercancel", onLeave);
    };
  }, []);

  return (
    <div className={styles.field} aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
