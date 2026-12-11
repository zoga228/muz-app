"use client";

import { useEffect, useRef } from "react";
import { BRAND_WORDMARK, BrandWordmark } from "@/components/brand/logo";
import styles from "./site-footer.module.css";

type Point = { x: number; y: number };
type Dot = Point & { home: Point; vx: number; vy: number; radius: number };

const WAVE_DURATION = 700;
const COLOR_STEPS = 6;
const FULL_CIRCLE = Math.PI * 2;
const CELL_SAMPLES = [1 / 6, 1 / 2, 5 / 6];

/** Читаем покрытие текста внутри каждой ячейки, чтобы сохранить контуры букв. */
function sampleWordmark(width: number, height: number, ink: string): Dot[] {
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const context = mask.getContext("2d", { willReadFrequently: true });
  if (!context) return [];

  const scale = Math.min((width * 0.96) / BRAND_WORDMARK.width, (height * 1.08) / BRAND_WORDMARK.height);
  const wordWidth = BRAND_WORDMARK.width * scale;
  const wordHeight = BRAND_WORDMARK.height * scale;
  context.translate((width - wordWidth) / 2, height - wordHeight * 0.91);
  context.scale(scale, scale);
  context.fillStyle = ink;
  context.fill(new Path2D(BRAND_WORDMARK.path), "evenodd");

  const { data } = context.getImageData(0, 0, width, height);
  const gap = Math.max(4, Math.round(width / 175));
  const dots: Dot[] = [];
  for (let row = 0; row < height; row += gap) {
    for (let column = 0; column < width; column += gap) {
      let alpha = 0;
      for (const py of CELL_SAMPLES) {
        for (const px of CELL_SAMPLES) {
          const x = Math.min(width - 1, Math.floor(column + px * gap));
          const y = Math.min(height - 1, Math.floor(row + py * gap));
          alpha += data[(y * width + x) * 4 + 3];
        }
      }
      const coverage = alpha / (9 * 255);
      if (coverage < 0.06) continue;
      const x = column + gap / 2;
      const y = row + gap / 2;
      dots.push({ x, y, home: { x, y }, vx: 0, vy: 0, radius: Math.sqrt(coverage) * gap * 0.41 });
    }
  }
  return dots;
}

/** Декоративная надпись из тех же контуров, что и в шапке сайта. */
export function FooterWordmark() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvasRef.current;
    const drawing = element?.getContext("2d");
    if (!element || !drawing) return;
    const canvas = element;
    const context = drawing;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dots: Dot[] = [];
    let colors: string[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastTime = 0;
    let nearby = false;
    let pointer: Point | null = null;
    let wave: (Point & { start: number }) | null = null;

    function schedule() {
      if (nearby && !frame) frame = requestAnimationFrame(draw);
    }

    function draw(time: number) {
      frame = 0;
      const step = lastTime ? Math.min(2, (time - lastTime) / (1000 / 60)) : 1;
      const paths = colors.map(() => new Path2D());
      const pushRadius = Math.min(88, width * 0.16);
      const age = wave ? Math.max(0, time - wave.start) : 0;
      if (age >= WAVE_DURATION) wave = null;
      const waveRadius = (age / WAVE_DURATION) * width;
      const damping = Math.pow(0.82, step);
      let moving = false;

      for (const dot of dots) {
        if (pointer) {
          const dx = dot.x - pointer.x;
          const dy = dot.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < pushRadius) {
            const force = ((1 - distance / pushRadius) * 3.8) / distance;
            dot.vx += dx * force * step;
            dot.vy += dy * force * step;
          }
        }
        if (wave) {
          const dx = dot.home.x - wave.x;
          const dy = dot.home.y - wave.y;
          const distance = Math.hypot(dx, dy);
          const band = Math.max(0, 1 - Math.abs(distance - waveRadius) / 35);
          const force = (band * 5.5 * (1 - age / WAVE_DURATION)) / Math.max(1, distance);
          dot.vx += dx * force * step;
          dot.vy += dy * force * step;
        }

        dot.vx = (dot.vx + (dot.home.x - dot.x) * 0.065 * step) * damping;
        dot.vy = (dot.vy + (dot.home.y - dot.y) * 0.065 * step) * damping;
        dot.x += dot.vx * step;
        dot.y += dot.vy * step;

        const travel = Math.hypot(dot.x - dot.home.x, dot.y - dot.home.y);
        if (travel > 0.08 || Math.abs(dot.vx) + Math.abs(dot.vy) > 0.04) {
          moving = true;
        } else {
          dot.x = dot.home.x;
          dot.y = dot.home.y;
          dot.vx = dot.vy = 0;
        }

        const path = paths[Math.round(Math.min(1, travel / 22) * COLOR_STEPS)];
        path.moveTo(dot.x + dot.radius, dot.y);
        path.arc(dot.x, dot.y, dot.radius, 0, FULL_CIRCLE);
      }

      context.clearRect(0, 0, width, height);
      paths.forEach((path, index) => {
        context.fillStyle = colors[index];
        context.fill(path);
      });
      if (dots.length) canvas.dataset.ready = "";
      lastTime = moving || wave ? time : 0;
      if (lastTime) schedule();
    }

    function layout() {
      if (!nearby) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;

      const style = getComputedStyle(canvas);
      const ink = style.color;
      const highlight = style.getPropertyValue("--landing-action").trim();
      colors = [ink];
      for (let index = 1; index <= COLOR_STEPS; index++) {
        colors.push(`color-mix(in srgb, ${ink}, ${highlight} ${(index / COLOR_STEPS) * 100}%)`);
      }
      const ratio = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.ceil(width * ratio);
      canvas.height = Math.ceil(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      dots = sampleWordmark(width, height, ink);
      lastTime = 0;
      schedule();
    }

    function onMove(event: PointerEvent) {
      if (motion.matches || event.pointerType === "touch") return;
      pointer = { x: event.offsetX, y: event.offsetY };
      schedule();
    }

    function onLeave() {
      pointer = null;
      schedule();
    }

    function onClick(event: MouseEvent) {
      if (motion.matches) return;
      wave = { x: event.offsetX, y: event.offsetY, start: performance.now() };
      schedule();
    }

    function onMotionChange() {
      pointer = wave = null;
      layout();
    }

    const resize = new ResizeObserver(layout);
    resize.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      if (nearby) layout();
      else {
        cancelAnimationFrame(frame);
        frame = lastTime = 0;
        pointer = wave = null;
      }
    }, { rootMargin: "160px" });
    visibility.observe(canvas);

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick);
    motion.addEventListener("change", onMotionChange);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      motion.removeEventListener("change", onMotionChange);
    };
  }, []);

  return (
    <div aria-hidden="true" className={styles.wordmark}>
      <canvas ref={canvasRef} />
      <BrandWordmark className={styles.fallback} />
    </div>
  );
}
