import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against a running stack (frontend-candidate + be-ats migrated/seeded).
 *
 * Default baseURL is the Compose service name (workspace → frontend-candidate).
 * On the host: PLAYWRIGHT_BASE_URL=http://127.0.0.1:5174
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://frontend-candidate:5174";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    locale: "pt-BR",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
