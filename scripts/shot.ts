/**
 * Скриншот страницы работающего приложения — для проверки вёрстки глазами.
 *
 *   npx tsx scripts/shot.ts <путь> <файл.png> [--dark] [--mobile] [--auth=owner|manager|user] [--viewport] [--wait=мс] [--click="селектор"]
 *
 *   npx tsx scripts/shot.ts / shots/landing.png
 *   npx tsx scripts/shot.ts /home shots/home-dark-mobile.png --auth=manager --dark --mobile
 *
 * --auth=owner|manager — войти новым пользователем с воркспейсом и этой ролью;
 * --auth=user          — войти новым пользователем без воркспейса;
 * --viewport           — только видимая область (по умолчанию страница целиком);
 * Адрес приложения: SHOT_BASE_URL (по умолчанию http://localhost:3000).
 * Печатает итоговый адрес, заголовок страницы и ошибки консоли браузера.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { signUp, signUpWithWorkspace } from "../tests/e2e/support/session";

const [, , rawPath, outFile, ...flags] = process.argv;

/**
 * Git Bash на Windows превращает аргумент `/home` в `C:/Program Files/Git/home`.
 * Возвращаем исходный путь; можно также писать путь без первой косой черты: `home`.
 */
function normalizePagePath(input: string | undefined): string | undefined {
  if (!input) return input;
  const slashes = (text: string) => text.split("\\").join("/");
  let page = slashes(input);
  const gitRoot = slashes(process.env.EXEPATH ?? "").replace(/\/(bin|cmd|usr\/bin)$/i, "");
  if (gitRoot && page.toLowerCase().startsWith(gitRoot.toLowerCase())) page = page.slice(gitRoot.length);
  else if (/^[A-Za-z]:\//.test(page)) page = page.replace(/^[A-Za-z]:\/(Program Files\/Git)?/i, "");
  return page.startsWith("/") ? page : `/${page}`;
}

const pagePath = normalizePagePath(rawPath);
if (!pagePath || !outFile) {
  console.error('Использование: npx tsx scripts/shot.ts <путь> <файл.png> [--dark] [--mobile] [--auth=owner|manager|user] [--viewport] [--wait=мс] [--click="селектор"]');
  process.exit(2);
}

const flag = (name: string) => flags.includes(`--${name}`);
const value = (name: string) => flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3);

const baseURL = process.env.SHOT_BASE_URL ?? "http://localhost:3000";
const mobile = flag("mobile");
const auth = value("auth");

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: flag("dark") ? "dark" : "light",
    locale: "ru-RU",
    timezoneId: "Asia/Almaty",
  });

  if (auth === "owner" || auth === "manager") {
    await signUpWithWorkspace(context, baseURL, { role: auth === "owner" ? "OWNER" : "MANAGER" });
  } else if (auth === "user") {
    await signUp(context, baseURL);
  }

  const page = await context.newPage();
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

  const response = await page.goto(new URL(pagePath, baseURL).toString(), { waitUntil: "networkidle", timeout: 90_000 });
  const click = value("click");
  if (click) await page.click(click);
  await page.waitForTimeout(Number(value("wait") ?? 400));

  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  await page.screenshot({ path: outFile, fullPage: !flag("viewport") });

  console.log(`статус ${response?.status()} · ${page.url()} · «${await page.title()}» → ${outFile}`);
  for (const problem of problems) console.log(problem);
} finally {
  await browser.close();
}
