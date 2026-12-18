import { defineConfig, devices } from "@playwright/test";

/**
 * Staging E2E (spec 027): the app with APP_ENVIRONMENT=staging against its own typed mock
 * backend, which reports the staging environment. Settings are fixed per server, so staging
 * needs its own (research R7).
 */
const MOCK_PORT = 8011;
const APP_PORT = 3300;
const MOCK = `http://127.0.0.1:${MOCK_PORT}`;

export default defineConfig({
  testDir: "tests/app/staging",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["html", { open: "never" }], ["list"]] : "list",
  use: { baseURL: `http://localhost:${APP_PORT}` },
  webServer: [
    {
      command: "node tests/app/mock-api/server.ts",
      url: `${MOCK}/__test/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: { MOCK_API_PORT: String(MOCK_PORT), MOCK_ENVIRONMENT: "staging" }
    },
    {
      command: `npx next dev --port ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}/sign-in`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        APP_ENVIRONMENT: "staging",
        NEXT_PUBLIC_SUPABASE_URL: MOCK,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key",
        API_BASE_URL: MOCK,
        PSEUDONYM_EMAIL_DOMAIN: "students.docentai.invalid"
      }
    }
  ],
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, locale: "es-ES" }
    },
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        browserName: "webkit",
        viewport: { width: 390, height: 844 },
        locale: "es-ES",
        isMobile: true,
        hasTouch: true
      }
    }
  ]
});
