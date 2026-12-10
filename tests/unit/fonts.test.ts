/**
 * Шрифты (DESIGN.md, разделы 4 и 9): в файлах Onest и Geist Mono, которые подключает src/app/layout.tsx,
 * есть казахские буквы (строчные и заглавные), а знак тенге ₸ есть в Onest.
 *
 * Файлы шрифтов берутся из Google Fonts — оттуда же их скачивает next/font при сборке.
 * Без сети тесты помечаются пропущенными, а не падают.
 */
import fs from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import { beforeAll, describe, expect, it, type TestContext } from "vitest";

const KAZAKH_LETTERS = "ӘәҒғҚқҢңӨөҰұҮүҺһІі";
const TENGE = "₸";

const LAYOUT = fs.readFileSync(path.resolve(__dirname, "../../src/app/layout.tsx"), "utf8");

/** Наборы символов, которые подключены в layout.tsx для шрифта (`Onest({ subsets: [...] })`). */
function layoutSubsets(loader: string): string[] {
  const match = new RegExp(`${loader}\\(\\{[\\s\\S]*?subsets:\\s*\\[([^\\]]*)\\]`).exec(LAYOUT);
  if (!match) throw new Error(`В src/app/layout.tsx не найден вызов ${loader}({ subsets: [...] })`);
  return [...match[1]!.matchAll(/["']([a-z-]+)["']/g)].map((item) => item[1]!);
}

type FontFile = { hasGlyphForCodePoint(codePoint: number): boolean };

/** Сеть недоступна — причина для пропуска. */
class OfflineError extends Error {}

// Обычный браузерный заголовок: без него Google Fonts отдаёт один файл без деления на наборы.
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

async function download(url: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    throw new OfflineError(`нет доступа к ${new URL(url).host}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new Error(`${url} ответил ${response.status}`);
  return response;
}

/** Файлы шрифта по наборам символов: { "cyrillic-ext": Font, … }. */
async function loadFamily(family: string): Promise<Map<string, FontFile>> {
  const cssUrl = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@400..700&display=swap`;
  const css = await (await download(cssUrl)).text();
  const files = new Map<string, FontFile>();
  // Блоки вида: /* cyrillic-ext */ @font-face { … src: url(https://…woff2) format('woff2'); … }
  for (const block of css.matchAll(/\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)) {
    const subset = block[1]!;
    const url = /src:\s*url\(([^)]+)\)/.exec(block[2]!)?.[1];
    if (!url || files.has(subset)) continue;
    const buffer = Buffer.from(await (await download(url)).arrayBuffer());
    files.set(subset, fontkit.create(buffer) as unknown as FontFile);
  }
  if (files.size === 0) throw new Error(`В ответе Google Fonts для «${family}» не найдено ни одного файла шрифта`);
  return files;
}

type Loaded = { subsets: string[]; files: Map<string, FontFile> };

const FAMILIES = [
  { name: "Onest", loader: "Onest" },
  { name: "Geist Mono", loader: "Geist_Mono" },
] as const;

const loaded = new Map<string, Loaded>();
let offline: string | undefined;

beforeAll(async () => {
  try {
    for (const family of FAMILIES) {
      loaded.set(family.name, { subsets: layoutSubsets(family.loader), files: await loadFamily(family.name) });
    }
  } catch (error) {
    if (!(error instanceof OfflineError)) throw error;
    offline = `Тест шрифтов пропущен: ${error.message}. Запустите его при работающем интернете.`;
    console.warn(offline);
  }
}, 120_000);

/** Есть ли символ хотя бы в одном из подключённых файлов шрифта. */
function missing(family: string, characters: string): string[] {
  const { subsets, files } = loaded.get(family)!;
  return [...characters].filter(
    (character) => !subsets.some((subset) => files.get(subset)?.hasGlyphForCodePoint(character.codePointAt(0)!)),
  );
}

function skipIfOffline(context: TestContext): void {
  if (offline) context.skip(offline);
}

describe.each(FAMILIES)("шрифт $name", ({ name }) => {
  it("все наборы символов из layout.tsx существуют у шрифта", (context) => {
    skipIfOffline(context);
    const { subsets, files } = loaded.get(name)!;
    expect(subsets.length).toBeGreaterThan(0);
    for (const subset of subsets) {
      expect([...files.keys()], `набор ${subset} шрифта ${name}`).toContain(subset);
    }
  });

  it("в подключённых файлах есть казахские буквы, строчные и заглавные", (context) => {
    skipIfOffline(context);
    expect(missing(name, KAZAKH_LETTERS), `в подключённых файлах ${name} нет букв`).toEqual([]);
  });

  it("в подключённых файлах есть русский алфавит, латиница и цифры", (context) => {
    skipIfOffline(context);
    const basic = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюяAaZz0123456789«»—…№";
    expect(missing(name, basic), `в подключённых файлах ${name} нет символов`).toEqual([]);
  });
});

describe("знак тенге", () => {
  it("есть в подключённых файлах Onest", (context) => {
    skipIfOffline(context);
    expect(missing("Onest", TENGE), "в подключённых файлах Onest нет знака ₸").toEqual([]);
  });

  it("globals.css ставит Onest запасным шрифтом после Geist Mono (у Geist Mono знака ₸ может не быть)", () => {
    const globals = fs.readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");
    expect(globals).toMatch(/--font-mono:\s*var\(--font-geist-mono\),\s*var\(--font-onest\)/);
    expect(globals).toMatch(/--font-sans:\s*var\(--font-onest\)/);
    // Раньше --font-sans ссылался сам на себя и шрифт не применялся.
    expect(globals).not.toMatch(/--font-sans:\s*var\(--font-sans\)/);
  });
});
