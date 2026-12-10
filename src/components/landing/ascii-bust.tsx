"use client";

import { useEffect, useRef } from "react";
import { cx } from "./primitives";

/**
 * ASCII-рисунок первого экрана: мраморный бюст Гермеса — посланника и покровителя торговли —
 * нарисованный знаками на canvas. Знаки при загрузке слетаются в фигуру, от курсора расступаются,
 * по фигуре изредка проходит полоса света; вокруг медленно поднимаются частицы.
 *
 * Источник — карта яркости `public/landing/hermes-map.png` (готовит scripts/assets/prepare-landing-images.ts):
 * серый канал — яркость мрамора, альфа — где фигура, а где фон.
 * Цвета берутся из токенов (--hero-ink, --hero-ink-dim) через скрытые образцы, сырых цветов здесь нет.
 * «Меньше движения»: рисунок появляется сразу и стоит на месте, частиц нет.
 */

/** Знаки от тёмного к светлому: блики мрамора — плотные знаки, тени — редкие. */
const RAMP = " .,:;-=+*#%@";
/** Ступени цвета между приглушёнными и яркими «чернилами». */
const LEVELS = 8;
const PARTICLE_GLYPHS = ["·", "·", "+", "·", "×", "₸"];

type Cell = {
  homeX: number;
  homeY: number;
  /** Яркость мрамора 0…1 — от неё зависит знак. */
  base: number;
  glyph: number;
  startX: number;
  startY: number;
  delay: number;
  offsetX: number;
  offsetY: number;
};

type Particle = { x: number; y: number; vy: number; glyph: string; phase: number; size: number };

type Atlas = { canvas: HTMLCanvasElement; cellW: number; cellH: number; scale: number };

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Детерминированный «случай»: одинаковая раскладка при каждой загрузке и никакой зависимости от Math.random. */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function loadMap(src: string): Promise<{ lum: Uint8ClampedArray; alpha: Uint8ClampedArray; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return reject(new Error("canvas 2d недоступен"));
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const size = canvas.width * canvas.height;
      const lum = new Uint8ClampedArray(size);
      const alpha = new Uint8ClampedArray(size);
      for (let i = 0; i < size; i++) {
        lum[i] = data[i * 4];
        alpha[i] = data[i * 4 + 3];
      }
      resolve({ lum, alpha, width: canvas.width, height: canvas.height });
    };
    image.onerror = () => reject(new Error(`не загрузилась карта ${src}`));
    image.src = src;
  });
}

/** Спрайты «знак × ступень цвета»: каждая ячейка потом рисуется одним drawImage. */
function buildAtlas(font: string, fontSize: number, cellW: number, cellH: number, dim: string, ink: string, scale: number): Atlas {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(RAMP.length * cellW * scale);
  canvas.height = Math.ceil(LEVELS * cellH * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.font = `600 ${fontSize}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let level = 0; level < LEVELS; level++) {
    const t = level / (LEVELS - 1);
    for (let g = 1; g < RAMP.length; g++) {
      const x = g * cellW + cellW / 2;
      const y = level * cellH + cellH / 2;
      // Смесь двух цветов токенов: снизу приглушённый, сверху яркий с долей t.
      ctx.globalAlpha = 0.85 + 0.15 * (1 - t);
      ctx.fillStyle = dim;
      ctx.fillText(RAMP[g], x, y);
      ctx.globalAlpha = t;
      ctx.fillStyle = ink;
      ctx.fillText(RAMP[g], x, y);
    }
  }
  return { canvas, cellW, cellH, scale };
}

export function AsciiBust({ src, className }: { src: string; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef<HTMLSpanElement>(null);
  const dimRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    let frame = 0;
    let running = false;
    let visible = true;
    let map: Awaited<ReturnType<typeof loadMap>> | null = null;
    let cells: Cell[] = [];
    let particles: Particle[] = [];
    let atlas: Atlas | null = null;
    let fontFamily = "monospace";
    let dimColor = "";
    let width = 0;
    let height = 0;
    let startedAt = 0;
    let lastDraw = 0;
    const pointer = { x: -9999, y: -9999, active: false };

    function layout() {
      if (!map || !canvas || !ctx) return;
      const rect = wrap!.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Размер знака растёт с панелью, но не мельчит до каши и не становится крупным.
      const fontSize = Math.round(Math.min(14, Math.max(9, width / 56)));
      const cellW = fontSize * 0.66;
      const cellH = fontSize * 1.08;

      const style = getComputedStyle(canvas);
      const ink = inkRef.current ? getComputedStyle(inkRef.current).color : style.color;
      const dim = dimRef.current ? getComputedStyle(dimRef.current).color : style.color;
      fontFamily = style.fontFamily;
      dimColor = dim;
      atlas = buildAtlas(fontFamily, fontSize, cellW, cellH, dim, ink, dpr);

      // Фигура вписывается по высоте и прижата к нижнему краю: бюст «стоит» на краю панели.
      const imageRatio = map.width / map.height;
      let drawH = height;
      let drawW = drawH * imageRatio;
      if (drawW > width) {
        drawW = width;
        drawH = drawW / imageRatio;
      }
      const left = (width - drawW) / 2;
      const top = height - drawH;
      const cols = Math.floor(drawW / cellW);
      const rows = Math.floor(drawH / cellH);

      const next: Cell[] = [];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          // Средняя яркость и покрытие по блоку карты под ячейкой.
          const x0 = Math.floor((col / cols) * map.width);
          const x1 = Math.max(x0 + 1, Math.floor(((col + 1) / cols) * map.width));
          const y0 = Math.floor((row / rows) * map.height);
          const y1 = Math.max(y0 + 1, Math.floor(((row + 1) / rows) * map.height));
          let lumSum = 0;
          let alphaSum = 0;
          let count = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = y * map.width + x;
              lumSum += map.lum[i] * map.alpha[i];
              alphaSum += map.alpha[i];
              count++;
            }
          }
          const coverage = alphaSum / (count * 255);
          if (coverage < 0.35) continue;
          const lum = lumSum / alphaSum / 255;
          // Растяжка тонов: мрамор светлый, без неё почти все знаки вышли бы одинаково плотными.
          const base = clamp01(lum) ** 0.8;
          const glyph = Math.max(1, Math.min(RAMP.length - 1, Math.round(base * (RAMP.length - 1))));
          const homeX = left + col * cellW;
          const homeY = top + row * cellH;
          const seed = row * 977 + col;
          const angle = hash(seed) * Math.PI * 2;
          const distance = 60 + hash(seed + 1) * Math.max(width, height) * 0.35;
          next.push({
            homeX,
            homeY,
            base,
            glyph,
            startX: homeX + Math.cos(angle) * distance,
            startY: homeY + Math.sin(angle) * distance * 0.6 + 40,
            // Сборка идёт снизу вверх с разбросом: фигура будто поднимается из частиц.
            delay: (1 - row / rows) * 0.55 + hash(seed + 2) * 0.35,
            offsetX: 0,
            offsetY: 0,
          });
        }
      }
      cells = next;

      const count = reduceMotion ? 0 : Math.round(Math.min(90, (width * height) / 9000));
      particles = Array.from({ length: count }, (_, i) => ({
        x: hash(i + 11) * width,
        y: hash(i + 23) * height,
        vy: 6 + hash(i + 37) * 16,
        glyph: PARTICLE_GLYPHS[Math.floor(hash(i + 41) * PARTICLE_GLYPHS.length)],
        phase: hash(i + 53) * Math.PI * 2,
        size: fontSize * (0.9 + hash(i + 67) * 0.6),
      }));
    }

    function draw(now: number) {
      if (!ctx || !atlas) return;
      const elapsed = (now - startedAt) / 1000;
      const assembly = reduceMotion ? 1 : elapsed / 1.6;
      ctx.clearRect(0, 0, width, height);

      // Частицы: поднимаются и мерцают; у края возвращаются вниз.
      if (particles.length) {
        ctx.fillStyle = dimColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const dt = Math.min(0.05, (now - lastDraw) / 1000 || 0);
        for (const p of particles) {
          p.y -= p.vy * dt;
          if (p.y < -10) p.y = height + 10;
          ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 1.3 + p.phase));
          ctx.font = `${p.size}px ${fontFamily}`;
          ctx.fillText(p.glyph, p.x, p.y);
        }
      }
      lastDraw = now;

      // Полоса света по диагонали раз в 7 секунд, после сборки.
      const sweepPeriod = 7;
      const sweepT = ((elapsed - 1.6) % sweepPeriod) / sweepPeriod;
      const sweepPos = reduceMotion || elapsed < 1.6 ? -1e9 : -0.3 * width + sweepT * (width + height) * 1.6;
      const radius = 90;
      const { cellW, cellH, scale } = atlas;

      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const local = clamp01((assembly - cell.delay) / 0.6);
        const eased = easeOutCubic(local);
        let x = cell.startX + (cell.homeX - cell.startX) * eased;
        let y = cell.startY + (cell.homeY - cell.startY) * eased;

        let boost = 0;
        if (!reduceMotion && local >= 1) {
          // Курсор расталкивает знаки, пружина возвращает их на место.
          let targetX = 0;
          let targetY = 0;
          if (pointer.active) {
            const dx = cell.homeX - pointer.x;
            const dy = cell.homeY - pointer.y;
            const distance = Math.hypot(dx, dy);
            if (distance < radius && distance > 0.01) {
              const force = (1 - distance / radius) ** 2;
              targetX = (dx / distance) * force * 26;
              targetY = (dy / distance) * force * 26;
              boost += force * 0.5;
            }
          }
          cell.offsetX += (targetX - cell.offsetX) * 0.16;
          cell.offsetY += (targetY - cell.offsetY) * 0.16;
          x += cell.offsetX;
          y += cell.offsetY;

          const band = cell.homeX * 0.55 + cell.homeY - sweepPos;
          boost += Math.exp(-(band * band) / (2 * 70 * 70)) * 0.55;
        }

        // Нижняя ступень поднята: даже тени лица видны на насыщенной панели.
        const brightness = clamp01(0.28 + cell.base * 0.72 + boost);
        let glyph = cell.glyph;
        if (boost > 0.25) glyph = Math.min(RAMP.length - 1, glyph + 2);
        // Редкое мерцание: знак на мгновение меняется на соседний.
        else if (!reduceMotion && local >= 1 && hash(i + Math.floor(elapsed * 6) * 7919) > 0.997) glyph = Math.max(1, glyph - 1);
        const level = Math.round(brightness * (LEVELS - 1));

        ctx.globalAlpha = reduceMotion ? 1 : Math.min(1, local * 1.6);
        ctx.drawImage(
          atlas.canvas,
          glyph * cellW * scale,
          level * cellH * scale,
          cellW * scale,
          cellH * scale,
          x,
          y,
          cellW,
          cellH,
        );
      }
      ctx.globalAlpha = 1;
    }

    function loop(now: number) {
      if (!running) return;
      // Около 40 кадров в секунду: этого хватает для плавности и бережёт батарею.
      if (now - lastDraw >= 24) draw(now);
      frame = requestAnimationFrame(loop);
    }

    function start() {
      if (running || reduceMotion || !visible || document.hidden) return;
      running = true;
      frame = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(frame);
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = pointer.x > -120 && pointer.y > -120 && pointer.x < rect.width + 120 && pointer.y < rect.height + 120;
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    const resizeObserver = new ResizeObserver(() => {
      layout();
      if (reduceMotion) draw(performance.now());
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });

    loadMap(src)
      .then(async (loaded) => {
        if (cancelled) return;
        map = loaded;
        // Шрифт знаков должен быть загружен до сборки атласа, иначе спрайты нарисуются запасным шрифтом.
        await document.fonts?.ready;
        if (cancelled) return;
        layout();
        startedAt = performance.now();
        lastDraw = startedAt;
        resizeObserver.observe(wrap);
        intersection.observe(wrap);
        if (reduceMotion) draw(startedAt);
        else {
          window.addEventListener("pointermove", onPointerMove, { passive: true });
          document.documentElement.addEventListener("pointerleave", onPointerLeave);
          document.addEventListener("visibilitychange", onVisibility);
          start();
        }
      })
      .catch(() => {
        // Без карты рисунка просто нет: текст первого экрана от него не зависит.
      });

    return () => {
      cancelled = true;
      stop();
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [src]);

  return (
    <div ref={wrapRef} aria-hidden="true" className={cx("pointer-events-none select-none", className)}>
      <canvas ref={canvasRef} className="block font-mono text-hero-ink" />
      {/* Образцы цвета: canvas не читает переменные CSS, поэтому цвет берём у элементов с классами токенов. */}
      <span ref={inkRef} className="hidden text-hero-ink" />
      <span ref={dimRef} className="hidden text-hero-ink-dim" />
    </div>
  );
}
