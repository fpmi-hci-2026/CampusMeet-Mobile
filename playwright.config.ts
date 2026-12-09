import { defineConfig, devices } from "@playwright/test";

/**
 * Автотесты мобильного приложения (ЛР9) на web-сборке Expo в мобильном вьюпорте 375×812:
 * Chromium с эмуляцией Android (Pixel 7) и WebKit с эмуляцией iPhone (WEBKIT=1).
 * Нативные модули (камера, SecureStore) на web заменены браузерными API, поэтому
 * сканер и биометрия проверяются вручную по чек-листу (см. тест-план ЛР9).
 *
 *   npm run export:web          — собрать dist/ (EXPO_PUBLIC_API_BASE_URL — адрес API)
 *   npm run e2e                 — поднять dist/ на :8081 и прогнать тесты
 */
const VIEWPORT = { width: 375, height: 812 };

export default defineConfig({
  testDir: "e2e/specs",
  timeout: Number(process.env.TEST_TIMEOUT ?? 45_000),
  expect: { timeout: Number(process.env.EXPECT_TIMEOUT ?? 10_000) },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [[process.env.CI ? "github" : "list"], ["html", { open: "never" }], ["junit", { outputFile: "reports/e2e-junit.xml" }]],
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:8081",
    locale: "ru-RU",
    timezoneId: "Europe/Minsk",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "android-chromium", use: { ...devices["Pixel 7"], viewport: VIEWPORT } },
    ...(process.env.WEBKIT === "1" ? [{ name: "ios-webkit", use: { ...devices["iPhone 13"], viewport: VIEWPORT } }] : []),
  ],
  webServer: process.env.START_WEB_SERVER === "0" ? undefined : { command: "node e2e/serve.mjs 8081", url: "http://localhost:8081", reuseExistingServer: true },
});
