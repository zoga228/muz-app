/**
 * Кабинет: меню по правам роли, изоляция воркспейсов в интерфейсе, тема, выход.
 */
import { expect, test } from "@playwright/test";
import { addMember, createWorkspace, signUpWithWorkspace } from "./support/session";

const ALL_SECTIONS = [
  "Главная",
  "Инбокс",
  "Контакты",
  "Воронка",
  "Звонки",
  "База знаний",
  "Каналы",
  "Дожимы",
  "Рассылки",
  "Час закрытия",
  "Аналитика",
  "Тарифы",
  "Настройки",
];
const OWNER_ONLY = ["Каналы", "Дожимы", "Рассылки", "Тарифы"];
const OWNER_ONLY_PATHS = ["/channels", "/followups", "/broadcasts", "/billing", "/settings/team", "/settings/workspace", "/settings/api"];
const SECTION_PATHS = ["/home", "/inbox", "/contacts", "/pipeline", "/calls", "/knowledge", "/channels", "/followups", "/broadcasts", "/reports", "/analytics", "/billing", "/settings/notifications", "/settings/team", "/settings/workspace", "/settings/api"];

test("владелец открывает каждый раздел кабинета без ошибок", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!, { role: "OWNER" });
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${page.url()}: ${message.text()}`);
  });

  await page.goto("/home");
  const nav = page.getByRole("navigation", { name: "Разделы кабинета" });
  for (const name of ALL_SECTIONS) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  }

  for (const path of SECTION_PATHS) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("h1").first(), path).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test("менеджер видит только свои разделы, остальные адреса отвечают «не найдено»", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!, { role: "MANAGER" });

  await page.goto("/home");
  const nav = page.getByRole("navigation", { name: "Разделы кабинета" });
  for (const name of ALL_SECTIONS.filter((section) => !OWNER_ONLY.includes(section))) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  for (const name of OWNER_ONLY) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
  }

  for (const path of OWNER_ONLY_PATHS) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
});

test("пользователь без воркспейса попадает на его создание, а не в кабинет", async ({ context, page, baseURL }) => {
  const { signUp } = await import("./support/session");
  await signUp(context, baseURL!);
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/welcome$/);
});

test("переключение воркспейса показывает данные только выбранного", async ({ context, page, baseURL }) => {
  const session = await signUpWithWorkspace(context, baseURL!, { role: "OWNER", workspaceName: "Кофейня «Первая»" });
  const second = await createWorkspace("Автосервис «Вторая»");
  await addMember(second, session.userId, "MANAGER");

  await page.goto("/settings/workspace");
  await expect(page.getByLabel("Название", { exact: true })).toHaveValue("Кофейня «Первая»");

  await page.getByRole("button", { name: "Меню пользователя" }).click();
  await page.getByRole("menuitemradio", { name: /Автосервис «Вторая»/ }).click();

  // Во втором воркспейсе этот же человек — менеджер: настроек воркспейса у него нет.
  await expect(async () => {
    const response = await page.goto("/settings/workspace");
    expect(response?.status()).toBe(404);
  }).toPass();
  await page.goto("/home");
  await expect(page.getByRole("navigation", { name: "Разделы кабинета" }).getByRole("link", { name: "Тарифы", exact: true })).toHaveCount(0);
});

test("тема переключается и сохраняется после перезагрузки", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!);
  await page.goto("/home");

  await page.getByRole("button", { name: "Тема" }).click();
  await page.getByRole("menuitemradio", { name: "Тёмная" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.getByRole("button", { name: "Тема" }).click();
  await page.getByRole("menuitemradio", { name: "Светлая" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("выход закрывает кабинет", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!);
  await page.goto("/home");
  await page.getByRole("button", { name: "Меню пользователя" }).click();
  await page.getByRole("menuitem", { name: "Выйти" }).click();
  await expect(page).toHaveURL(/\/(login)?$/);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login/);
});
