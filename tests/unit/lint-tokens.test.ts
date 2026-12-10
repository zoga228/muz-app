/**
 * Детектор сырых цветов (scripts/lint-tokens.ts): ловит каждый вид сырого цвета
 * и не ругается на семантические токены.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALLOWED, findRawColors, isAllowed, lintTokens } from "../../scripts/lint-tokens";

const kinds = (source: string) => findRawColors(source).map((item) => item.kind);
const matches = (source: string) => findRawColors(source).map((item) => item.match);

describe("lint-tokens: что считается сырым цветом", () => {
  it.each([
    ["#fff", `<div style={{ color: "#fff" }} />`],
    ["#ffff", `const c = "#ffff";`],
    ["#6445df", `fill: #6445df;`],
    ["#6445DF80", `background: #6445DF80;`],
    ["#000", `className="bg-[#000]"`],
    ["#1a2b3c", `className="text-[#1a2b3c]/50 shadow-[0_0_0_1px_#1a2b3c]"`],
  ])("hex %s", (expected, source) => {
    const found = findRawColors(source);
    expect(found.map((item) => item.match)).toContain(expected);
    expect(found.every((item) => item.kind === "hex")).toBe(true);
  });

  it.each([
    [`color: rgb(255, 0, 0);`, "rgb(255, 0, 0)"],
    [`color: rgb(255 0 0 / 50%);`, "rgb(255 0 0 / 50%)"],
    [`gradient.addColorStop(0, "rgba(255,255,255,1)")`, "rgba(255,255,255,1)"],
    [`background: hsl(260 80% 50%);`, "hsl(260 80% 50%)"],
    [`background: hsla(260, 80%, 50%, 0.5);`, "hsla(260, 80%, 50%, 0.5)"],
    [`color: hwb(260 10% 10%);`, "hwb(260 10% 10%)"],
    [`--x: oklch(0.52 0.22 285);`, "oklch(0.52 0.22 285)"],
    [`--x: oklch(0.52 calc(var(--c) * 0.8) var(--h));`, "oklch(0.52 calc(var(--c) * 0.8) var(--h))"],
    [`--x: oklab(0.5 0.1 -0.1);`, "oklab(0.5 0.1 -0.1)"],
    [`--x: lab(50% 40 59.5);`, "lab(50% 40 59.5)"],
    [`--x: lch(50% 40 280);`, "lch(50% 40 280)"],
    [`--x: color(display-p3 0.4 0.2 0.9);`, "color(display-p3 0.4 0.2 0.9)"],
    [`className="bg-[rgb(100,69,223)]"`, "rgb(100,69,223)"],
    [`className="text-[oklch(0.5_0.2_285)]"`, "oklch(0.5_0.2_285)"],
    [`className="shadow-[0_8px_24px_rgba(0,0,0,0.12)]"`, "rgba(0,0,0,0.12)"],
  ])("функция цвета с числами: %s", (source, expected) => {
    expect(findRawColors(source)).toEqual([expect.objectContaining({ kind: "функция цвета", match: expected, line: 1 })]);
  });

  it.each([
    "bg-violet-500",
    "text-gray-600",
    "border-slate-200",
    "border-t-zinc-300",
    "ring-indigo-400",
    "ring-offset-neutral-50",
    "outline-sky-500",
    "fill-emerald-500",
    "stroke-rose-600",
    "from-purple-500",
    "via-fuchsia-500",
    "to-pink-500",
    "divide-stone-200",
    "decoration-amber-400",
    "shadow-violet-500/20",
    "caret-blue-600",
    "accent-teal-500",
    "placeholder-gray-400",
    "bg-red-950",
    "text-lime-50",
    "bg-orange-100",
    "text-yellow-700",
    "bg-green-500",
    "text-cyan-300",
  ])("класс палитры Tailwind %s", (className) => {
    expect(matches(`<div className="p-4 hover:${className} dark:${className}" />`)).toEqual([className, className]);
    expect(kinds(`cn("flex", "${className}")`)).toEqual(["палитра Tailwind"]);
  });

  it.each([
    "bg-white",
    "bg-black",
    "text-white",
    "text-black",
    "border-white",
    "ring-black",
    "fill-white",
    "stroke-black",
    "from-white",
    "to-black",
    "bg-black/10",
    "text-white/80",
    "shadow-black/20",
    "placeholder-black",
  ])("класс %s", (className) => {
    expect(findRawColors(`className="flex ${className} gap-2"`)).toEqual([
      expect.objectContaining({ kind: "white/black", match: className }),
    ]);
  });

  it.each([`color: white;`, `fill="black"`, `stroke: "white"`, `backgroundColor: "black"`, `<path fill={"white"} />`])(
    "значение white / black: %s",
    (source) => {
      expect(kinds(source)).toEqual(["white/black"]);
    },
  );

  it("сообщает строку и столбец каждого совпадения", () => {
    const source = ["const a = 1;", `  const b = "bg-white";`, "", `.x { color: #abc; background: rgb(1 2 3); }`].join("\n");
    expect(findRawColors(source)).toEqual([
      { line: 2, column: 14, match: "bg-white", kind: "white/black" },
      { line: 4, column: 13, match: "#abc", kind: "hex" },
      { line: 4, column: 31, match: "rgb(1 2 3)", kind: "функция цвета" },
    ]);
  });

  it("понимает переводы строк Windows", () => {
    expect(findRawColors("a\r\nb #fff\r\n")).toEqual([{ line: 2, column: 3, match: "#fff", kind: "hex" }]);
  });
});

describe("lint-tokens: что разрешено", () => {
  it.each([
    `className="bg-background text-foreground border-border ring-ring"`,
    `className="bg-card text-card-foreground bg-popover text-popover-foreground"`,
    `className="bg-muted text-muted-foreground bg-secondary text-secondary-foreground"`,
    `className="bg-primary text-primary-foreground hover:bg-primary/90 border-input"`,
    `className="bg-accent text-accent-foreground bg-inverse text-inverse-foreground"`,
    `className="text-success bg-success/12 text-warning bg-warning/14 text-destructive bg-destructive/12"`,
    `className="text-success-foreground text-warning-foreground text-destructive-foreground"`,
    `className="bg-sidebar text-sidebar-foreground bg-sidebar-accent border-sidebar-border fill-chart-1 stroke-chart-2"`,
    `className="shadow-float rounded-card rounded-hero rounded-full bg-overlay"`,
    `className="text-display text-h1 text-h2 text-h3 text-lead text-body text-small text-sm text-center"`,
    `className="bg-transparent text-current fill-current border-transparent from-transparent to-primary/20"`,
    `className="shadow-[0_0_0_1px_var(--sidebar-border)] bg-[var(--primary)] bg-(--card)"`,
    `className="whitespace-nowrap gap-3 grid-cols-12 w-[320px] h-[calc(100%-1px)] z-50"`,
    `background-color: color-mix(in oklab, var(--primary) 22%, transparent);`,
    `--color-background: var(--background);`,
    `color: rgb(var(--legacy-rgb));`,
    `outline: 2px solid var(--ring);`,
    `-webkit-tap-highlight-color: transparent;`,
    `<a href="#pricing">`,
    `<a href="#faq">`,
    `const id = "#section-2";`,
    `&#8376; &#x20B8;`,
    `fill="none" stroke="currentColor"`,
    `const label = "white-label"; const mode = "blackout";`,
    `const palette = { gray: 1, violet: 2 }; // слова без класса`,
    `text-gray, bg-violet — не классы палитры без ступени`,
    `import { color } from "./theme"; const next = color(theme);`,
    `calc(100% - 2rem) clamp(2rem, 4vw, 3rem) min(1, 2) translate(10px, 20px)`,
  ])("не ругается: %s", (source) => {
    expect(findRawColors(source)).toEqual([]);
  });
});

describe("lint-tokens: обход проекта и допуски", () => {
  let root: string;

  const write = (relative: string, content: string) => {
    const absolute = path.join(root, relative);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, content);
  };

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "lint-tokens-"));
    write("src/styles/tokens.css", ":root { --primary: oklch(0.52 0.22 285); }");
    write("src/generated/prisma/client.ts", `export const x = "#ffffff";`);
    write("src/app/icon.svg", `<svg><rect fill="#6445df" /></svg>`);
    write("src/app/globals.css", `@theme inline { --color-primary: var(--primary); }`);
    write("src/components/good.tsx", `export const Good = () => <div className="bg-card text-foreground" />;`);
    write("src/components/bad.tsx", `export const Bad = () => <div className="bg-white text-gray-600" />;\n`);
    write("src/components/voice/waveform.tsx", `gradient.addColorStop(0, "rgba(255,255,255,1)");\nctx.fillStyle = "#000";\n`);
    write("src/styles/extra.css", `.x { color: hsl(10 20% 30%); }`);
    write("src/notes.md", `цвет #ffffff в документе не проверяется`);
    write("scripts/outside.ts", `export const y = "#000000";`);
  });

  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("проверяет ts, tsx, css и svg в src, пропуская tokens.css, src/generated и прочие типы файлов", () => {
    const { files, problems } = lintTokens(root);
    expect(files).toBe(6);
    expect(problems.map((item) => `${item.file}:${item.line} ${item.match}`).sort()).toEqual([
      "src/components/bad.tsx:1 bg-white",
      "src/components/bad.tsx:1 text-gray-600",
      "src/components/voice/waveform.tsx:2 #000",
      "src/styles/extra.css:1 hsl(10 20% 30%)",
    ]);
  });

  it("каждый допуск записан с объяснением", () => {
    expect(ALLOWED.length).toBeGreaterThan(0);
    for (const entry of ALLOWED) {
      expect(entry.reason.trim().length, `допуск ${entry.file}`).toBeGreaterThan(20);
      expect(entry.file.startsWith("src/"), `допуск ${entry.file}`).toBe(true);
    }
  });

  it("допуск с выражением разрешает только указанные совпадения", () => {
    expect(isAllowed("src/app/icon.svg", "#6445df")).toBe(true);
    expect(isAllowed("src/components/voice/waveform.tsx", "rgba(255,255,255,0)")).toBe(true);
    expect(isAllowed("src/components/voice/waveform.tsx", "#000")).toBe(false);
    expect(isAllowed("src/components/ui/button.tsx", "#6445df")).toBe(false);
  });

  it("в настоящем проекте допуски указывают на существующие файлы", () => {
    const projectRoot = path.resolve(__dirname, "../..");
    for (const entry of ALLOWED) {
      expect(fs.existsSync(path.join(projectRoot, entry.file)), `допуск на несуществующий файл ${entry.file}`).toBe(true);
    }
  });
});
