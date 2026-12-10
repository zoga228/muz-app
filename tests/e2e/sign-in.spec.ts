/**
 * Вход и восстановление доступа: пароль, возврат на нужную страницу, одноразовая ссылка входа,
 * сброс пароля, устаревшая cookie сессии.
 */
import { expect, test } from "@playwright/test";
import { waitForEmailLink } from "./support/outbox";
import { signUpWithWorkspace, TEST_PASSWORD } from "./support/session";

const NEW_PASSWORD = "новая длинная фраза 2";

test("вход по паролю возвращает на страницу, с которой пользователя увело на вход", async ({ context, page, baseURL }) => {
  const session = await signUpWithWorkspace(context, baseURL!);
  await context.clearCookies();

  await page.goto("/settings/workspace");
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Почта").fill(session.email);
  await page.locator('input[name="password"]').fill("неверный пароль");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByText("Неверная почта или пароль")).toBeVisible();

  await page.locator('input[name="password"]').fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
});

test("параметр next не уводит на чужой сайт", async ({ context, page, baseURL }) => {
  const session = await signUpWithWorkspace(context, baseURL!);
  await context.clearCookies();

  await page.goto("/login?next=https://example.com/steal");
  await page.getByLabel("Почта").fill(session.email);
  await page.locator('input[name="password"]').fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("ссылка для входа работает один раз", async ({ context, page, baseURL }) => {
  const session = await signUpWithWorkspace(context, baseURL!);
  await context.clearCookies();

  await page.goto("/login");
  await page.getByRole("tab", { name: "Ссылка на почту" }).click();
  await page.getByLabel("Почта").fill(session.email);
  await page.getByRole("button", { name: "Получить ссылку" }).click();
  await expect(page.getByText("Проверьте почту")).toBeVisible();

  const link = await waitForEmailLink(session.email, { contains: "magic-link" });
  await page.goto(link);
  await expect(page).toHaveURL(/\/home$/);

  await context.clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText("Ссылка не сработала")).toBeVisible();
});

test("сброс пароля: ссылка одноразовая, старый пароль перестаёт работать", async ({ context, page, baseURL }) => {
  const session = await signUpWithWorkspace(context, baseURL!);
  await context.clearCookies();

  await page.goto("/forgot-password");
  await page.getByLabel("Почта").fill(session.email);
  await page.getByRole("button", { name: "Отправить ссылку" }).click();
  await expect(page.getByText("Проверьте почту")).toBeVisible();

  const link = await waitForEmailLink(session.email, { contains: "reset-password" });
  await page.goto(link);
  await expect(page).toHaveURL(/\/reset-password\?token=/);
  await page.getByLabel("Новый пароль").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Сохранить пароль" }).click();
  await expect(page.getByText("Пароль изменён")).toBeVisible();

  await page.goto(link);
  await expect(page.getByText("Ссылка больше не работает")).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Почта").fill(session.email);
  await page.locator('input[name="password"]').fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByText("Неверная почта или пароль")).toBeVisible();

  await page.locator('input[name="password"]').fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("запрос сброса для несуществующей почты выглядит так же, как для настоящей", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Почта").fill("nobody-here@example.test");
  await page.getByRole("button", { name: "Отправить ссылку" }).click();
  await expect(page.getByText("Проверьте почту")).toBeVisible();
});

test("устаревшая cookie сессии не зацикливает переходы", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!);
  const cookie = (await context.cookies()).find((c) => c.name.includes("session_token"));
  expect(cookie, "cookie сессии").toBeTruthy();
  await context.clearCookies();
  await context.addCookies([{ ...cookie!, value: "stale.invalid" }]);

  await page.goto("/home");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Войти" })).toBeVisible();
});
