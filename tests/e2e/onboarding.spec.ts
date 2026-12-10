/**
 * Главный путь этапа 2: регистрация → письмо → подтверждение → воркспейс → кабинет →
 * приглашение менеджера → менеджер принимает приглашение и видит только свои разделы.
 */
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { waitForEmailLink } from "./support/outbox";

const PASSWORD = "длинная фраза для входа 1";

test("новый владелец проходит от регистрации до кабинета и приглашает менеджера", async ({ browser, page }) => {
  const ownerEmail = `e2e-owner-${randomUUID().slice(0, 8)}@example.test`;
  const managerEmail = `e2e-manager-${randomUUID().slice(0, 8)}@example.test`;

  // Кабинет без входа ведёт на страницу входа.
  await page.goto("/settings/team");
  await expect(page).toHaveURL(/\/login/);

  // Регистрация: пустая форма показывает ошибки, заполненная — экран «Проверьте почту».
  await page.goto("/signup");
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Ваше имя").fill("Айгерим Сейткали");
  await page.getByLabel("Почта").fill(ownerEmail);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(page.getByText("Проверьте почту")).toBeVisible();

  // Пароль не работает, пока почта не подтверждена.
  await page.goto("/login");
  await page.getByLabel("Почта").fill(ownerEmail);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByText("Подтвердите почту")).toBeVisible();

  // Ссылка из письма подтверждает почту, входит и ведёт на создание воркспейса.
  await page.goto(await waitForEmailLink(ownerEmail, { contains: "verify-email" }));
  await expect(page).toHaveURL(/\/welcome$/);

  await page.getByRole("button", { name: "Создать воркспейс" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Название бизнеса").fill("Студия «Нур»");
  await page.getByRole("button", { name: "Создать воркспейс" }).click();
  await expect(page).toHaveURL(/\/home$/);

  // Владелец видит все разделы.
  const ownerNav = page.getByRole("navigation", { name: "Разделы кабинета" });
  for (const name of ["Главная", "Инбокс", "Каналы", "Рассылки", "Тарифы", "Настройки"]) {
    await expect(ownerNav.getByRole("link", { name, exact: true })).toBeVisible();
  }

  // С сессией страница входа сразу ведёт в кабинет.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/home$/);

  // Приглашение менеджера: неверная почта — ошибка, верная — ссылка в окне.
  await page.goto("/settings/team");
  await page.getByLabel("Почта менеджера").fill("не-почта");
  await page.getByRole("button", { name: "Пригласить" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Почта менеджера").fill(managerEmail.toUpperCase());
  await page.getByRole("button", { name: "Пригласить" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const inviteUrl = await page.getByLabel("Ссылка-приглашение").inputValue();
  expect(inviteUrl).toContain("/invite/");
  await page.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByText("Ждёт ответа")).toBeVisible();

  // Менеджер открывает ссылку без входа, регистрируется и возвращается к приглашению.
  const managerContext = await browser.newContext({ locale: "ru-RU" });
  const manager = await managerContext.newPage();
  try {
    await manager.goto(inviteUrl);
    await manager.getByRole("link", { name: "Зарегистрироваться" }).click();
    await expect(manager).toHaveURL(/\/signup/);
    await expect(manager.getByLabel("Почта")).toHaveValue(managerEmail);
    await manager.getByLabel("Ваше имя").fill("Данияр Ахметов");
    await manager.locator('input[name="password"]').fill(PASSWORD);
    await manager.getByRole("button", { name: "Зарегистрироваться" }).click();
    await expect(manager.getByText("Проверьте почту")).toBeVisible();
    await manager.goto(await waitForEmailLink(managerEmail, { contains: "verify-email" }));
    await expect(manager).toHaveURL(/\/invite\//);

    // Владелец с другой почтой принять это приглашение не может.
    await page.goto(inviteUrl);
    await expect(page.getByText("Приглашение выписано на другой адрес")).toBeVisible();
    await expect(page.getByRole("button", { name: "Принять приглашение" })).toHaveCount(0);

    // Само открытие ссылки ничего не меняет — приглашение принимается кнопкой.
    await manager.reload();
    await manager.getByRole("button", { name: "Принять приглашение" }).click();
    await expect(manager).toHaveURL(/\/home$/);

    // Менеджер не видит разделы владельца, а прямой адрес отвечает «не найдено».
    const managerNav = manager.getByRole("navigation", { name: "Разделы кабинета" });
    await expect(managerNav.getByRole("link", { name: "Инбокс", exact: true })).toBeVisible();
    for (const name of ["Каналы", "Дожимы", "Рассылки", "Тарифы"]) {
      await expect(managerNav.getByRole("link", { name, exact: true })).toHaveCount(0);
    }
    for (const path of ["/billing", "/channels", "/settings/team", "/settings/workspace", "/settings/api"]) {
      const response = await manager.goto(path);
      expect(response?.status(), `${path} для менеджера`).toBe(404);
    }
    await manager.goto("/settings");
    await expect(manager).toHaveURL(/\/settings\/notifications$/);

    // Использованная ссылка больше не работает.
    await manager.goto(inviteUrl);
    await expect(manager.getByText("Приглашение недействительно")).toBeVisible();

    // Владелец видит менеджера в команде и удаляет его; доступ менеджера пропадает сразу.
    await page.goto("/settings/team");
    await expect(page.getByText("Данияр Ахметов")).toBeVisible();
    await page.getByRole("button", { name: /Удалить из команды: Данияр/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Удалить из команды", exact: true }).click();
    await expect(page.getByText("Данияр Ахметов")).toHaveCount(0);
    await manager.goto("/home");
    await expect(manager).toHaveURL(/\/welcome$/);
  } finally {
    await managerContext.close();
  }
});
