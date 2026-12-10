/**
 * Телефон (390 px): страницы не прокручиваются вбок, меню лендинга и кабинета открываются.
 */
import { expect, test, type Page } from "@playwright/test";
import { signUpWithWorkspace } from "./support/session";

async function expectNoSidewaysScroll(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${label}: страница шире экрана`).toBeLessThanOrEqual(1);
}

test("лендинг и экраны входа помещаются в экран телефона", async ({ page }) => {
  for (const path of ["/", "/start?site=salon.kz", "/login", "/signup", "/forgot-password"]) {
    await page.goto(path);
    await expectNoSidewaysScroll(page, path);
  }
});

test("меню лендинга на телефоне открывается и ведёт к секции", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Открыть меню" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Войти" })).toBeVisible();
  await dialog.getByRole("link", { name: "Тарифы" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/#pricing$/);
});

test("кабинет на телефоне: меню открывается кнопкой, разделы помещаются в экран", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!);

  for (const path of ["/home", "/billing", "/inbox", "/settings/team", "/settings/workspace"]) {
    await page.goto(path);
    await expectNoSidewaysScroll(page, path);
  }

  await page.goto("/home");
  await page.locator('[data-shell="sidebar-toggle"]').click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await menu.getByRole("link", { name: "Инбокс", exact: true }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(menu).toBeHidden();
});
