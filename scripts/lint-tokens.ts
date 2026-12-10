/**
 * Проверка «никаких сырых цветов вне токенов» (DESIGN.md, раздел 3).
 *
 *   npm run lint:tokens
 *
 * Ищет в src/**\/*.{ts,tsx,css,svg} (кроме src/styles/tokens.css и src/generated):
 *   - hex-цвета: #fff, #ffffff, #ffffff80 — в том числе внутри [#…];
 *   - функции цвета с числами: rgb(), rgba(), hsl(), hsla(), hwb(), oklch(), oklab(), lab(), lch(), color()
 *     — в том числе внутри [rgb(…)];
 *   - классы палитры Tailwind: bg-violet-500, text-gray-600, from-sky-400/50 …;
 *   - классы и значения white / black: bg-white, text-black, fill="white".
 * Печатает «файл:строка:столбец», найденное и выходит с кодом 1.
 *
 * Разрешены только семантические токены из src/styles/tokens.css (bg-primary, text-muted-foreground …)
 * и ключевые слова transparent / currentColor / inherit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type RawColorKind = "hex" | "функция цвета" | "палитра Tailwind" | "white/black";

export type RawColor = {
  /** Номер строки с единицы. */
  line: number;
  /** Номер столбца с единицы. */
  column: number;
  /** Найденный фрагмент. */
  match: string;
  kind: RawColorKind;
};

export type FileRawColor = RawColor & { file: string };

/**
 * Допуски. Только явным списком и с объяснением: каждое исключение — осознанное решение.
 * `match` — если задан, разрешаются только совпадения, подходящие под это выражение; иначе весь файл.
 */
export const ALLOWED: { file: string; match?: RegExp; reason: string }[] = [
  {
    file: "src/app/icon.svg",
    reason:
      "Значок вкладки — отдельный документ: переменные страницы ему недоступны, цвет бренда записан числами (см. шапку tokens.css).",
  },
  {
    file: "src/components/voice/waveform.tsx",
    match: /^rgba\(255,255,255,[01]\)$/,
    reason:
      "Маска затухания краёв на canvas (режим destination-out): цвет не попадает на экран, значим только альфа-канал.",
  },
];

/** Что и где не проверяем вовсе. */
const SKIPPED_FILES = ["src/styles/tokens.css"];
const SKIPPED_DIRS = ["src/generated"];
const EXTENSIONS = new Set([".ts", ".tsx", ".css", ".svg"]);

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const COLOR_PREFIX =
  "bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|inset-ring|outline|fill|stroke|from|via|to|divide|decoration|shadow|inset-shadow|drop-shadow|text-shadow|caret|accent|placeholder";

const PATTERNS: { kind: RawColorKind; regex: RegExp }[] = [
  {
    kind: "hex",
    // 3, 4, 6 или 8 шестнадцатеричных цифр. Перед # не должно быть буквы, цифры или & (иначе это &#123; или часть слова).
    regex: /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
  },
  {
    kind: "палитра Tailwind",
    regex: new RegExp(`(?<![\\w-])(?:${COLOR_PREFIX})-(?:${PALETTE})-(?:50|[1-9]00|950)(?![\\w-])(?:\\/\\d+)?`, "g"),
  },
  {
    kind: "white/black",
    regex: new RegExp(`(?<![\\w-])(?:${COLOR_PREFIX})-(?:white|black)(?![\\w-])(?:\\/\\d+)?`, "g"),
  },
  {
    kind: "white/black",
    // Свойства CSS и атрибуты SVG: color: white; fill="black"; stroke: "white".
    regex:
      /(?<![\w-])(?:color|background(?:-color|Color)?|border(?:-color|Color)?|outline(?:-color|Color)?|fill|stroke|stop-color|stopColor|flood-color|floodColor)\s*[:=]\s*\{?\s*["']?(?:white|black)(?![\w-])/g,
  },
];

/** Имя функции цвета и открывающая скобка. Перед именем — не буква, не цифра и не дефис (но «_» из классов Tailwind можно). */
const COLOR_FUNCTION = /(?<![a-zA-Z0-9-])(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\(/gi;

/**
 * Функции цвета «с литералами» в одной строке: среди аргументов есть число не внутри var().
 * rgb(var(--x)) сырым цветом не считается; вложенные calc() и var() разбираются по скобкам.
 */
function findColorFunctions(text: string): Omit<RawColor, "line">[] {
  const found: Omit<RawColor, "line">[] = [];
  COLOR_FUNCTION.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = COLOR_FUNCTION.exec(text)) !== null) {
    let depth = 1;
    let end = match.index + match[0].length;
    while (end < text.length && depth > 0) {
      if (text[end] === "(") depth += 1;
      else if (text[end] === ")") depth -= 1;
      end += 1;
    }
    if (depth !== 0) continue; // скобка не закрыта в этой строке — не похоже на цвет
    const args = text.slice(match.index + match[0].length, end - 1);
    let withoutVars = args;
    // Убираем var(…) изнутри наружу, пока они есть.
    for (let previous = ""; previous !== withoutVars; ) {
      previous = withoutVars;
      withoutVars = withoutVars.replace(/var\([^()]*\)/g, "");
    }
    if (/\d/.test(withoutVars)) {
      found.push({ column: match.index + 1, match: text.slice(match.index, end), kind: "функция цвета" });
      COLOR_FUNCTION.lastIndex = end;
    }
  }
  return found;
}

/** Ищет сырые цвета в тексте одного файла. Чистая функция — её проверяет tests/unit/lint-tokens.test.ts. */
export function findRawColors(source: string): RawColor[] {
  const found: RawColor[] = [];
  const lines = source.split(/\r?\n/);
  lines.forEach((text, index) => {
    for (const { kind, regex } of PATTERNS) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        found.push({ line: index + 1, column: match.index + 1, match: match[0], kind });
      }
    }
    for (const item of findColorFunctions(text)) found.push({ line: index + 1, ...item });
  });
  return found.sort((a, b) => a.line - b.line || a.column - b.column);
}

function toPosix(file: string): string {
  return file.split(path.sep).join("/");
}

/** Разрешено ли это совпадение списком допусков. */
export function isAllowed(file: string, match: string): boolean {
  return ALLOWED.some((entry) => entry.file === file && (!entry.match || entry.match.test(match)));
}

function listFiles(dir: string, root: string, result: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    const relative = toPosix(path.relative(root, absolute));
    if (entry.isDirectory()) {
      if (SKIPPED_DIRS.includes(relative)) continue;
      listFiles(absolute, root, result);
    } else if (EXTENSIONS.has(path.extname(entry.name)) && !SKIPPED_FILES.includes(relative)) {
      result.push(absolute);
    }
  }
  return result;
}

/** Проверяет все файлы src/ в корне проекта `root`. Пути в результате — относительные, с прямыми косыми. */
export function lintTokens(root: string): { files: number; problems: FileRawColor[] } {
  const files = listFiles(path.join(root, "src"), root);
  const problems: FileRawColor[] = [];
  for (const absolute of files) {
    const file = toPosix(path.relative(root, absolute));
    for (const item of findRawColors(fs.readFileSync(absolute, "utf8"))) {
      if (!isAllowed(file, item.match)) problems.push({ file, ...item });
    }
  }
  return { files: files.length, problems };
}

function main(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const { files, problems } = lintTokens(root);
  if (problems.length === 0) {
    console.log(`lint:tokens — сырых цветов нет (проверено файлов: ${files}).`);
    return;
  }
  for (const problem of problems) {
    console.error(`${problem.file}:${problem.line}:${problem.column}  ${problem.kind}  ${problem.match}`);
  }
  console.error(
    `\nlint:tokens — найдено сырых цветов: ${problems.length}. Замените их семантическими токенами ` +
      "(bg-primary, text-muted-foreground, border-border …); новые цвета добавляются только в src/styles/tokens.css.",
  );
  process.exitCode = 1;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (invokedDirectly) main();
