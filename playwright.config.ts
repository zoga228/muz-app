import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

// База e2e-сервера — её же использует помощник tests/e2e/support/session.ts.
process.env.E2E_DATABASE_URL ??= "postgresql://muz:muz@127.0.0.1:54329/muz_e2e";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    locale: "ru-RU",
    timezoneId: "Asia/Almaty",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 60_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: "**/*.mobile.spec.ts" },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } }, testMatch: "**/*.mobile.spec.ts" },
  ],
  webServer: {
    command: "npx tsx scripts/e2e-server.ts",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 240_000,
    // Журнал сервера в отчёт тестов не выводим: в нём письма со ссылками, он заглушает результаты.
    stdout: "ignore",
    stderr: "pipe",
  },
});
