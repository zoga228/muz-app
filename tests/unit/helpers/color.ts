/**
 * Помощник тестов дизайн-токенов: разбор tokens.css, вычисление calc()/min()/max()/clamp(),
 * перевод oklch → sRGB и контраст WCAG. Математика написана здесь, без сторонних пакетов.
 */

export type Theme = "light" | "dark";
export type Brand = { h: number; c: number; l: number };

/** Цвет в линейном sRGB (каналы могут выходить за 0…1, если цвет вне охвата) + прозрачность. */
export type LinearRgb = { r: number; g: number; b: number; alpha: number };

// ---------- Разбор CSS ----------

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

type Rule = { selectors: string[]; body: string };

/** Правила верхнего уровня: список селекторов и тело. */
function topLevelRules(css: string): Rule[] {
  const rules: Rule[] = [];
  let index = 0;
  while (index < css.length) {
    const open = css.indexOf("{", index);
    if (open === -1) break;
    let depth = 1;
    let end = open + 1;
    while (end < css.length && depth > 0) {
      if (css[end] === "{") depth += 1;
      else if (css[end] === "}") depth -= 1;
      end += 1;
    }
    rules.push({
      selectors: css
        .slice(index, open)
        .split(",")
        .map((selector) => selector.trim()),
      body: css.slice(open + 1, end - 1),
    });
    index = end;
  }
  return rules;
}

function declarations(body: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const part of body.split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const name = part.slice(0, colon).trim();
    if (!name.startsWith("--")) continue;
    result.set(name, part.slice(colon + 1).trim().replace(/\s+/g, " "));
  }
  return result;
}

export type TokenSheet = { light: Map<string, string>; dark: Map<string, string> };

/**
 * Объявления переменных светлой (:root) и тёмной (.dark) тем в порядке каскада.
 * Тёмная тема наследует всё, что не переопределила.
 */
export function parseTokens(css: string): TokenSheet {
  const light = new Map<string, string>();
  const darkOnly = new Map<string, string>();
  for (const rule of topLevelRules(stripComments(css))) {
    const vars = declarations(rule.body);
    if (rule.selectors.includes(":root")) for (const [name, value] of vars) light.set(name, value);
    if (rule.selectors.includes(".dark")) for (const [name, value] of vars) darkOnly.set(name, value);
  }
  if (light.size === 0) throw new Error("В tokens.css нет блока :root");
  if (darkOnly.size === 0) throw new Error("В tokens.css нет блока .dark");
  return { light, dark: new Map([...light, ...darkOnly]) };
}

/** Та же таблица, но с другими тремя числами бренда. */
export function withBrand(sheet: TokenSheet, brand: Brand): TokenSheet {
  const apply = (source: Map<string, string>) => {
    const copy = new Map(source);
    copy.set("--brand-h", String(brand.h));
    copy.set("--brand-c", String(brand.c));
    copy.set("--brand-l", String(brand.l));
    return copy;
  };
  return { light: apply(sheet.light), dark: apply(sheet.dark) };
}

/** Три числа бренда, записанные в файле. */
export function readBrand(sheet: TokenSheet): Brand {
  const read = (name: string) => {
    const value = Number(sheet.light.get(name));
    if (!Number.isFinite(value)) throw new Error(`В tokens.css не задано число ${name}`);
    return value;
  };
  return { h: read("--brand-h"), c: read("--brand-c"), l: read("--brand-l") };
}

// ---------- Подстановка var() и вычисление выражений ----------

/** Подставляет var(--x) (в том числе вложенные и с запасным значением) до конца. */
export function substituteVars(value: string, vars: Map<string, string>, depth = 0): string {
  if (depth > 32) throw new Error(`Циклическая ссылка в переменных: ${value}`);
  let result = "";
  let index = 0;
  let changed = false;
  while (index < value.length) {
    const start = value.indexOf("var(", index);
    if (start === -1) {
      result += value.slice(index);
      break;
    }
    result += value.slice(index, start);
    let level = 1;
    let end = start + 4;
    while (end < value.length && level > 0) {
      if (value[end] === "(") level += 1;
      else if (value[end] === ")") level -= 1;
      end += 1;
    }
    const inner = value.slice(start + 4, end - 1);
    const comma = inner.indexOf(",");
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
    const fallback = comma === -1 ? undefined : inner.slice(comma + 1).trim();
    const replacement = vars.get(name) ?? fallback;
    if (replacement === undefined) throw new Error(`Переменная ${name} не определена`);
    result += replacement;
    changed = true;
    index = end;
  }
  return changed ? substituteVars(result, vars, depth + 1) : result;
}

type Token = { type: "num"; value: number } | { type: "id"; value: string } | { type: "op"; value: string };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index]!;
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(source.slice(index));
    if (number) {
      tokens.push({ type: "num", value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    const id = /^[a-z][a-z0-9-]*/i.exec(source.slice(index));
    if (id) {
      tokens.push({ type: "id", value: id[0].toLowerCase() });
      index += id[0].length;
      continue;
    }
    if ("+-*/(),".includes(char)) {
      tokens.push({ type: "op", value: char });
      index += 1;
      continue;
    }
    throw new Error(`Не удалось разобрать выражение «${source}» (символ «${char}»)`);
  }
  return tokens;
}

/** Вычисляет числовое выражение CSS: числа, + − × ÷, скобки, calc(), min(), max(), clamp(). */
export function evaluateExpression(source: string): number {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position];
  const isOp = (value: string) => {
    const token = peek();
    return token?.type === "op" && token.value === value;
  };
  const expect = (value: string) => {
    if (!isOp(value)) throw new Error(`Ожидался «${value}» в выражении «${source}»`);
    position += 1;
  };

  function sum(): number {
    let left = product();
    while (isOp("+") || isOp("-")) {
      const op = (tokens[position++] as Token).value;
      const right = product();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }
  function product(): number {
    let left = unary();
    while (isOp("*") || isOp("/")) {
      const op = (tokens[position++] as Token).value;
      const right = unary();
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }
  function unary(): number {
    if (isOp("-")) {
      position += 1;
      return -unary();
    }
    if (isOp("+")) {
      position += 1;
      return unary();
    }
    return atom();
  }
  function args(): number[] {
    expect("(");
    const list = [sum()];
    while (isOp(",")) {
      position += 1;
      list.push(sum());
    }
    expect(")");
    return list;
  }
  function atom(): number {
    const token = peek();
    if (!token) throw new Error(`Выражение «${source}» оборвано`);
    if (token.type === "num") {
      position += 1;
      return token.value;
    }
    if (token.type === "id") {
      position += 1;
      const list = args();
      switch (token.value) {
        case "calc":
          if (list.length !== 1) throw new Error(`calc() принимает одно выражение: «${source}»`);
          return list[0]!;
        case "min":
          return Math.min(...list);
        case "max":
          return Math.max(...list);
        case "clamp": {
          if (list.length !== 3) throw new Error(`clamp() принимает три значения: «${source}»`);
          return Math.max(list[0]!, Math.min(list[1]!, list[2]!));
        }
        default:
          throw new Error(`Неизвестная функция ${token.value}() в «${source}»`);
      }
    }
    if (isOp("(")) {
      const list = args();
      if (list.length !== 1) throw new Error(`Лишняя запятая в «${source}»`);
      return list[0]!;
    }
    throw new Error(`Не удалось разобрать «${source}»`);
  }

  const result = sum();
  if (position !== tokens.length) throw new Error(`Лишние символы в выражении «${source}»`);
  return result;
}

/** Делит строку по пробелам верхнего уровня (скобки не разрываются). */
function splitTopLevel(source: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of source) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (/\s/.test(char) && depth === 0) {
      if (current) parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

// ---------- oklch → sRGB ----------

export type Oklch = { l: number; c: number; h: number; alpha: number };

/** Находит все oklch(…) в значении (после подстановки переменных) и вычисляет их каналы. */
export function findOklch(value: string): Oklch[] {
  const found: Oklch[] = [];
  let index = 0;
  while (true) {
    const start = value.indexOf("oklch(", index);
    if (start === -1) break;
    let level = 1;
    let end = start + 6;
    while (end < value.length && level > 0) {
      if (value[end] === "(") level += 1;
      else if (value[end] === ")") level -= 1;
      end += 1;
    }
    const inner = value.slice(start + 6, end - 1);
    const [channels, alphaPart] = splitAlpha(inner);
    const parts = splitTopLevel(channels.trim());
    if (parts.length !== 3) throw new Error(`Ожидались три канала oklch: «${inner}»`);
    const [l, c, h] = parts.map((part) => evaluateExpression(part)) as [number, number, number];
    const alpha = alphaPart === undefined ? 1 : evaluateExpression(alphaPart.trim());
    found.push({ l, c, h, alpha });
    index = end;
  }
  return found;
}

/** Отделяет прозрачность (`/ a` на верхнем уровне скобок) от каналов. */
function splitAlpha(inner: string): [string, string | undefined] {
  let depth = 0;
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "/" && depth === 0) return [inner.slice(0, index), inner.slice(index + 1)];
  }
  return [inner, undefined];
}

/** oklch → линейный sRGB (матрицы Бьёрна Оттоссона, пространство Oklab). */
export function oklchToLinearSrgb({ l, c, h, alpha }: Oklch): LinearRgb {
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);

  const lRoot = l + 0.3963377774 * a + 0.2158037573 * b;
  const mRoot = l - 0.1055613458 * a - 0.0638541728 * b;
  const sRoot = l - 0.0894841775 * a - 1.291485548 * b;

  const lCone = lRoot ** 3;
  const mCone = mRoot ** 3;
  const sCone = sRoot ** 3;

  return {
    r: 4.0767416621 * lCone - 3.3077115913 * mCone + 0.2309699292 * sCone,
    g: -1.2684380046 * lCone + 2.6097574011 * mCone - 0.3413193965 * sCone,
    b: -0.0041960863 * lCone - 0.7034186147 * mCone + 1.707614701 * sCone,
    alpha,
  };
}

/** Допуск на ошибки округления при проверке охвата. */
const GAMUT_EPSILON = 0.0005;

export function inSrgbGamut(color: LinearRgb): boolean {
  return [color.r, color.g, color.b].every((channel) => channel >= -GAMUT_EPSILON && channel <= 1 + GAMUT_EPSILON);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Относительная яркость WCAG (каналы уже линейные). */
export function luminance(color: LinearRgb): number {
  return 0.2126 * clamp01(color.r) + 0.7152 * clamp01(color.g) + 0.0722 * clamp01(color.b);
}

/** Накладывает полупрозрачный цвет на непрозрачную подложку. */
export function composite(top: LinearRgb, under: LinearRgb): LinearRgb {
  // Браузер смешивает в гамма-кодированном sRGB, поэтому переводим туда и обратно.
  const mix = (a: number, b: number) => {
    const encoded = encode(clamp01(a)) * top.alpha + encode(clamp01(b)) * (1 - top.alpha);
    return decode(encoded);
  };
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), alpha: 1 };
}

function encode(linear: number): number {
  return linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
}

function decode(encoded: number): number {
  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
}

/** Контраст WCAG 2.x между двумя непрозрачными цветами. */
export function contrast(first: LinearRgb, second: LinearRgb): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Запись цвета как #rrggbb — только для сообщений об ошибках. */
export function toHex(color: LinearRgb): string {
  const channel = (value: number) =>
    Math.round(encode(clamp01(value)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

// ---------- Токены ----------

/** Вычисленное значение токена-цвета в теме: первый oklch() из значения. */
export function resolveColor(sheet: TokenSheet, theme: Theme, name: string): { oklch: Oklch; rgb: LinearRgb } {
  const vars = sheet[theme];
  const raw = vars.get(name);
  if (raw === undefined) throw new Error(`Токен ${name} не объявлен (тема ${theme})`);
  const value = substituteVars(raw, vars);
  const colors = findOklch(value);
  if (colors.length !== 1) throw new Error(`Токен ${name} должен содержать один oklch(), получено: «${value}»`);
  const oklch = colors[0]!;
  return { oklch, rgb: oklchToLinearSrgb(oklch) };
}

/** Все цвета, встречающиеся в значении токена (например, в тени). */
export function resolveAllColors(sheet: TokenSheet, theme: Theme, name: string): Oklch[] {
  const vars = sheet[theme];
  const raw = vars.get(name);
  if (raw === undefined) throw new Error(`Токен ${name} не объявлен (тема ${theme})`);
  return findOklch(substituteVars(raw, vars));
}

/** Числовое значение переменной (после подстановки и вычисления). */
export function resolveNumber(sheet: TokenSheet, theme: Theme, name: string): number {
  const vars = sheet[theme];
  const raw = vars.get(name);
  if (raw === undefined) throw new Error(`Переменная ${name} не объявлена (тема ${theme})`);
  return evaluateExpression(substituteVars(raw, vars));
}
