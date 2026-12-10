/**
 * Каналы: симулятор WhatsApp → сообщение «от клиента» через настоящий вебхук → диалог в инбоксе.
 * Менеджер раздел «Каналы» не видит, но инбокс читает.
 */
import { expect, test } from "@playwright/test";
import { signUpWithWorkspace } from "./support/session";

test("владелец подключает симулятор, пишет от клиента и видит диалог в инбоксе", async ({ context, page, baseURL }) => {
  await signUpWithWorkspace(context, baseURL!, { role: "OWNER" });

  await page.goto("/inbox");
  await expect(page.getByText("Диалогов пока нет")).toBeVisible();

  await page.goto("/channels");
  const whatsapp = page.getByRole("region", { name: "WhatsApp" });
  await whatsapp.getByRole("button", { name: "Подключить симулятор" }).click();
  await expect(whatsapp.getByText("Работает")).toBeVisible();

  await whatsapp.getByLabel("Имя клиента").fill("Айгерим");
  await whatsapp.getByLabel("Сообщение").fill("Сколько стоит стрижка?");
  await whatsapp.getByRole("button", { name: "Отправить" }).click();
  await expect(page.getByText("Сообщение пришло в инбокс")).toBeVisible();

  await page.goto("/inbox");
  await page.getByRole("link", { name: /Айгерим/ }).click();
  await expect(page).toHaveURL(/\?c=/);
  await expect(page.getByRole("region", { name: "Айгерим" }).getByText("Сколько стоит стрижка?")).toBeVisible();

  // Отключение: канал пропадает из списка, переписка остаётся.
  await page.goto("/channels");
  await whatsapp.getByRole("button", { name: /Отключить канал/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Отключить" }).click();
  await expect(whatsapp.getByText("Пока не подключено")).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: /Айгерим/ })).toBeVisible();
});

test("вебхук без подписи отклоняется, проверка адреса без верного токена — тоже", async ({ request }) => {
  const post = await request.post("/api/webhooks/whatsapp", { data: { object: "whatsapp_business_account", entry: [] } });
  expect(post.status()).toBe(401);
  const verify = await request.get("/api/webhooks/instagram?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123");
  expect(verify.status()).toBe(403);
});
