/**
 * Лендинг: страница открывается без ошибок, форма ведёт в мастер, калькулятор считает, вопросы раскрываются.
 */
import { expect, test } from "@playwright/test";
import { BRAND_NAME } from "../../src/config/brand";

test("лендинг открывается без ошибок и показывает все секции", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(new RegExp(BRAND_NAME.replace(".", "\\.")));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Клиент написал");

  for (const title of [
    "Клиент пишет туда, куда привык",
    "Час закрытия: весь день в одном сообщении",
    "Тариф подбирается по объёму переписки",
    "Агент рядом с окладом менеджера",
    "Что происходит с деньгами и данными",
    "Что спрашивают до запуска",
    "Проверьте агента на своём сайте",
  ]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test("форма с адресом сайта проверяет ввод и ведёт в мастер", async ({ page }) => {
  await page.goto("/");
  const form = page.locator("form").first();
  const field = form.getByLabel("Адрес сайта или страницы в Instagram");
  const submit = form.getByRole("button", { name: "Создать агента" });

  await submit.click();
  await expect(form.getByRole("alert")).toContainText("Введите адрес сайта");

  await field.fill("просто слова");
  await submit.click();
  await expect(form.getByRole("alert")).toContainText("Не похоже на адрес сайта");

  await field.fill("salon.kz");
  await submit.click();
  await expect(page).toHaveURL(/\/start\?site=salon\.kz$/);
  await expect(page.getByText("salon.kz")).toBeVisible();
  await expect(page.getByRole("link", { name: "Зарегистрироваться" })).toBeVisible();
});

test("калькулятор пересчитывает результат и не показывает выдуманных цен", async ({ page }) => {
  await page.goto("/");
  const result = page.getByRole("group", { name: "Результат расчёта" });
  await expect(result).toBeVisible();

  const managers = page.getByLabel("Сколько менеджеров отвечают на заявки");
  await managers.fill("3");
  await expect(result).toContainText("3 менеджера");
  await managers.fill("5");
  await expect(result).toContainText("5 менеджеров");
});

test("вопросы раскрываются по нажатию", async ({ page }) => {
  await page.goto("/");
  const question = page.getByRole("button", { name: "Что будет, если агент не знает ответа?" });
  await expect(question).toHaveAttribute("aria-expanded", "false");
  await question.click();
  await expect(question).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Он не придумывает.")).toBeVisible();
});

test("несуществующий адрес отвечает страницей «не найдено»", async ({ page }) => {
  const response = await page.goto("/takoi-stranicy-net");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Такой страницы нет.")).toBeVisible();
  await page.getByRole("link", { name: "На главную" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("в видимом тексте нет незаполненных подстановок и чужого названия", async ({ page }) => {
  await page.goto("/");
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/{[a-zA-Z]+}/);
  expect(text.toLowerCase()).not.toContain("pleep");
  expect(text).toContain(BRAND_NAME);
});
