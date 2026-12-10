/**
 * Дизайн-токены (DESIGN.md, разделы 3 и 9): все цвета обеих тем существуют на экране (охват sRGB)
 * и дают нужный контраст WCAG — для бренда из файла, зелёного примера и светлого жёлтого бренда.
 * При падении тест подсказывает, какое из трёх чисел бренда изменить.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  composite,
  contrast,
  inSrgbGamut,
  oklchToLinearSrgb,
  parseTokens,
  readBrand,
  resolveAllColors,
  resolveColor,
  resolveNumber,
  toHex,
  withBrand,
  type Brand,
  type Theme,
  type TokenSheet,
} from "./helpers/color";

const ROOT = path.resolve(__dirname, "../..");
const TOKENS_CSS = fs.readFileSync(path.join(ROOT, "src/styles/tokens.css"), "utf8");
const GLOBALS_CSS = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");

const SHEET = parseTokens(TOKENS_CSS);
const FILE_BRAND = readBrand(SHEET);

/** Пример из шапки tokens.css: им проверяется смена бренда (DESIGN.md, раздел 9). */
const GREEN: Brand = { h: 155, c: 0.12, l: 0.52 };
/** Светлый бренд: текст на главной кнопке обязан стать тёмным. */
const YELLOW: Brand = { h: 95, c: 0.16, l: 0.86 };

const BRANDS: { name: string; brand: Brand }[] = [
  { name: "бренд из tokens.css", brand: FILE_BRAND },
  { name: "зелёный пример", brand: GREEN },
  { name: "светлый жёлтый", brand: YELLOW },
];
const THEMES: Theme[] = ["light", "dark"];

/** Токены-цвета, которые обязаны быть объявлены (и отображены в классы Tailwind). */
const COLOR_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "muted",
  "muted-foreground",
  "border",
  "input",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "accent",
  "accent-foreground",
  "ring",
  "inverse",
  "inverse-foreground",
  "success",
  "success-foreground",
  "warning",
  "warning-foreground",
  "destructive",
  "destructive-foreground",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
  "overlay",
  "hero",
  "hero-2",
  "hero-foreground",
  "hero-muted",
  "hero-ink",
  "hero-ink-dim",
];

/** Пары «что / на чём / минимальный контраст». */
const CONTRAST_PAIRS: [foreground: string, background: string, minimum: number][] = [
  // Основной текст
  ["foreground", "background", 7],
  ["foreground", "card", 7],
  ["card-foreground", "card", 7],
  ["popover-foreground", "popover", 7],
  ["secondary-foreground", "secondary", 7],
  ["sidebar-foreground", "sidebar", 7],
  // Вторичный текст
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["muted-foreground", "muted", 4.5],
  // Core-цвет
  ["primary-foreground", "primary", 4.5],
  ["sidebar-primary-foreground", "sidebar-primary", 4.5],
  ["accent-foreground", "accent", 4.5],
  ["sidebar-accent-foreground", "sidebar-accent", 4.5],
  ["inverse-foreground", "inverse", 7],
  // Первый экран лендинга: текст на обоих концах градиента
  ["hero-foreground", "hero", 7],
  ["hero-foreground", "hero-2", 4.5],
  ["hero-muted", "hero", 4.5],
  ["hero-muted", "hero-2", 4.5],
  // Рамка полей и кольцо фокуса — не текст, порог 3:1
  ["input", "background", 3],
  ["input", "card", 3],
  ["ring", "background", 3],
  ["ring", "card", 3],
  // Статусы: цвет иконки на поверхностях и текст на заливке
  ["success", "card", 3],
  ["success", "background", 3],
  ["warning", "card", 3],
  ["warning", "background", 3],
  ["destructive", "card", 3],
  ["destructive", "background", 3],
  ["success-foreground", "success", 4.5],
  ["warning-foreground", "warning", 4.5],
  ["destructive-foreground", "destructive", 4.5],
];

const describeBrand = (brand: Brand) => `--brand-h: ${brand.h}; --brand-c: ${brand.c}; --brand-l: ${brand.l}`;

function colorTokenNames(sheet: TokenSheet, theme: Theme): string[] {
  return [...sheet[theme].keys()].filter((name) => {
    try {
      return resolveAllColors(sheet, theme, name).length > 0;
    } catch {
      return false;
    }
  });
}

/** Все цвета всех токенов темы, которые не помещаются в sRGB. */
function gamutProblems(sheet: TokenSheet, theme: Theme): string[] {
  const problems: string[] = [];
  for (const name of colorTokenNames(sheet, theme)) {
    for (const color of resolveAllColors(sheet, theme, name)) {
      if (!inSrgbGamut(oklchToLinearSrgb(color))) {
        problems.push(`${name} = oklch(${round(color.l)} ${round(color.c)} ${round(color.h)})`);
      }
    }
  }
  return problems;
}

function pairRatio(sheet: TokenSheet, theme: Theme, foreground: string, background: string): number {
  const under = resolveColor(sheet, theme, `--${background}`).rgb;
  const top = resolveColor(sheet, theme, `--${foreground}`).rgb;
  return contrast(top.alpha < 1 ? composite(top, under) : top, under);
}

function contrastProblems(sheet: TokenSheet, theme: Theme): string[] {
  const problems: string[] = [];
  for (const [foreground, background, minimum] of CONTRAST_PAIRS) {
    const ratio = pairRatio(sheet, theme, foreground, background);
    if (ratio < minimum) {
      const top = toHex(resolveColor(sheet, theme, `--${foreground}`).rgb);
      const under = toHex(resolveColor(sheet, theme, `--${background}`).rgb);
      problems.push(`--${foreground} на --${background}: ${ratio.toFixed(2)}:1, нужно ${minimum}:1 (${top} на ${under})`);
    }
  }
  return problems;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Подсказка: какое число бренда изменить, чтобы проверка прошла.
 * Сначала пробуем уменьшить насыщенность, затем сдвинуть светлоту.
 */
function suggestFix(brand: Brand, passes: (candidate: Brand) => boolean): string {
  for (let factor = 0.97; factor >= 0.3; factor -= 0.03) {
    const c = round(brand.c * factor);
    if (passes({ ...brand, c })) return `Уменьшите --brand-c (насыщенность) с ${brand.c} до ${c}.`;
  }
  for (let step = 1; step <= 40; step += 1) {
    const darker = round(brand.l - step * 0.01);
    if (darker >= 0.3 && passes({ ...brand, l: darker })) {
      return `Уменьшите --brand-l (светлоту) с ${brand.l} до ${darker}.`;
    }
    const lighter = round(brand.l + step * 0.01);
    if (lighter <= 0.92 && passes({ ...brand, l: lighter })) {
      return `Уменьшите --brand-l до ${round(brand.l - 0.06)} или увеличьте до ${lighter}: сейчас светлота у порога смены цвета текста на кнопке.`;
    }
  }
  return "Числа бренда здесь не помогут: поправьте значение самого токена в src/styles/tokens.css.";
}

function failureMessage(title: string, brand: Brand, theme: Theme, problems: string[], hint: string): string {
  return [
    `${title} — тема ${theme === "light" ? "светлая" : "тёмная"}, бренд { ${describeBrand(brand)} }:`,
    ...problems.map((problem) => `  • ${problem}`),
    `Что делать: ${hint}`,
  ].join("\n");
}

describe("tokens.css: состав", () => {
  it("объявляет три числа бренда и радиус 12 px", () => {
    expect(FILE_BRAND.h).toBeGreaterThanOrEqual(0);
    expect(FILE_BRAND.h).toBeLessThanOrEqual(360);
    expect(FILE_BRAND.c).toBeGreaterThan(0);
    expect(FILE_BRAND.l).toBeGreaterThan(0);
    expect(FILE_BRAND.l).toBeLessThan(1);
    expect(SHEET.light.get("--radius")).toBe("0.75rem");
  });

  it.each(THEMES)("объявляет все токены-цвета (%s)", (theme) => {
    for (const name of COLOR_TOKENS) {
      expect(() => resolveColor(SHEET, theme, `--${name}`), `токен --${name}`).not.toThrow();
    }
    expect(resolveAllColors(SHEET, theme, "--shadow-float").length, "--shadow-float").toBeGreaterThan(0);
  });

  it("тёмная тема задаёт свои значения поверхностей, текста и статусов", () => {
    for (const name of ["background", "foreground", "card", "muted", "border", "input", "primary", "accent", "inverse", "success", "warning", "destructive"]) {
      const light = resolveColor(SHEET, "light", `--${name}`).oklch;
      const dark = resolveColor(SHEET, "dark", `--${name}`).oklch;
      expect(light.l, `--${name}: светлота в тёмной теме должна отличаться`).not.toBeCloseTo(dark.l, 3);
    }
  });

  it("все цвета выводятся из чисел бренда: смена оттенка перекрашивает core-цвет и нейтральные", () => {
    const green = withBrand(SHEET, GREEN);
    for (const theme of THEMES) {
      for (const name of ["background", "foreground", "muted", "border", "primary", "accent", "accent-foreground", "ring", "inverse", "chart-1", "chart-3", "sidebar-primary", "sidebar-accent"]) {
        expect(resolveColor(green, theme, `--${name}`).oklch.h, `--${name} (${theme})`).toBe(GREEN.h);
      }
    }
  });

  it("зелёный пример в шапке tokens.css совпадает с тем, что проверяет тест", () => {
    const header = TOKENS_CSS.slice(0, TOKENS_CSS.indexOf("*/"));
    const compact = header.replace(/\s+/g, " ");
    expect(compact).toContain(`--brand-h: ${GREEN.h}; --brand-c: ${GREEN.c}; --brand-l: ${GREEN.l};`);
    expect(compact).toContain(`--brand-h: ${YELLOW.h}; --brand-c: ${YELLOW.c}; --brand-l: ${YELLOW.l};`);
  });

  it("globals.css отображает каждый токен-цвет в класс Tailwind", () => {
    for (const name of COLOR_TOKENS) {
      expect(GLOBALS_CSS, `--color-${name}`).toMatch(new RegExp(`--color-${name}:\\s*var\\(--${name}\\)`));
    }
    expect(GLOBALS_CSS).toMatch(/--shadow-float:\s*var\(--shadow-float\)/);
  });
});

describe.each(BRANDS)("tokens.css: $name", ({ brand }) => {
  const sheet = withBrand(SHEET, brand);

  it.each(THEMES)("все цвета попадают в охват sRGB (%s)", (theme) => {
    const problems = gamutProblems(sheet, theme);
    if (problems.length > 0) {
      const hint = suggestFix(brand, (candidate) => gamutProblems(withBrand(SHEET, candidate), theme).length === 0);
      expect.fail(failureMessage("Цвета вне охвата sRGB (на экране таких нет)", brand, theme, problems, hint));
    }
  });

  it.each(THEMES)("контраст WCAG достаточен (%s)", (theme) => {
    const problems = contrastProblems(sheet, theme);
    if (problems.length > 0) {
      const hint = suggestFix(brand, (candidate) => contrastProblems(withBrand(SHEET, candidate), theme).length === 0);
      expect.fail(failureMessage("Недостаточный контраст", brand, theme, problems, hint));
    }
  });

  it.each(THEMES)("оттенки статусов не сливаются с брендом (%s)", (theme) => {
    for (const status of ["success", "warning", "destructive"]) {
      const hue = resolveNumber(sheet, theme, `--${status}-h`);
      expect(hueDistance(hue, brand.h), `--${status}-h = ${hue} при оттенке бренда ${brand.h}`).toBeGreaterThanOrEqual(25);
    }
  });
});

describe("tokens.css: текст на главной кнопке", () => {
  it("у тёмного бренда — светлый, у светлого — тёмный", () => {
    const dark = resolveColor(withBrand(SHEET, { h: 285, c: 0.2, l: 0.5 }), "light", "--primary-foreground").oklch;
    const light = resolveColor(withBrand(SHEET, YELLOW), "light", "--primary-foreground").oklch;
    expect(dark.l).toBeGreaterThan(0.9);
    expect(light.l).toBeLessThan(0.3);
  });

  it("по обе стороны «мёртвой зоны» светлоты (0.54 и 0.61) контраст не ниже 4.5:1 для любого оттенка", () => {
    const problems: string[] = [];
    for (let h = 0; h < 360; h += 15) {
      for (const l of [0.4, 0.5, 0.54, 0.61, 0.7, 0.86]) {
        // Насыщенность берём умеренную: она помещается в sRGB для любого оттенка на этих светлотах.
        const sheet = withBrand(SHEET, { h, c: 0.08, l });
        const ratio = pairRatio(sheet, "light", "primary-foreground", "primary");
        if (ratio < 4.5) problems.push(`h=${h} l=${l}: ${ratio.toFixed(2)}:1`);
      }
    }
    expect(problems, "порог смены цвета текста на кнопке в tokens.css подобран неверно").toEqual([]);
  });
});

describe("tokens.css: статусы при любом оттенке бренда", () => {
  it("остаются в охвате sRGB, читаются и отстоят от бренда не меньше чем на 25°", () => {
    const problems: string[] = [];
    for (let h = 0; h < 360; h += 1) {
      const sheet = withBrand(SHEET, { h, c: 0.1, l: 0.5 });
      for (const theme of THEMES) {
        for (const status of ["success", "warning", "destructive"]) {
          const { oklch, rgb } = resolveColor(sheet, theme, `--${status}`);
          if (!inSrgbGamut(rgb)) problems.push(`h=${h} ${theme} --${status}: вне охвата`);
          if (hueDistance(oklch.h, h) < 25) problems.push(`h=${h} ${theme} --${status}: оттенок ${oklch.h} слишком близко к бренду`);
          if (!inSrgbGamut(resolveColor(sheet, theme, `--${status}-foreground`).rgb)) {
            problems.push(`h=${h} ${theme} --${status}-foreground: вне охвата`);
          }
          if (pairRatio(sheet, theme, status, "card") < 3) problems.push(`h=${h} ${theme} --${status} на --card: меньше 3:1`);
          if (pairRatio(sheet, theme, status, "background") < 3) problems.push(`h=${h} ${theme} --${status} на --background: меньше 3:1`);
          if (pairRatio(sheet, theme, `${status}-foreground`, status) < 4.5) {
            problems.push(`h=${h} ${theme} --${status}-foreground на --${status}: меньше 4.5:1`);
          }
        }
      }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

/** Расстояние между оттенками по кругу, 0…180. */
function hueDistance(first: number, second: number): number {
  const diff = Math.abs((((first - second) % 360) + 360) % 360);
  return Math.min(diff, 360 - diff);
}
