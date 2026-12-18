// 027 — Staging (spec 027): the app with APP_ENVIRONMENT=staging against a mock backend that
// reports staging. It uses Playwright's own `test`: the app suite's fixture resets the other mock.
import { test } from "@playwright/test";

import { expect, expectAccessible, signIn, USERS } from "../e2e/helpers";

function notice(page: import("@playwright/test").Page) {
  return page.locator('[data-component="EnvironmentBanner"]');
}

test.describe("027 US4 testers can tell staging from production", () => {
  test("027-US4-AS1 027-US4-AS4 the sign-in page shows the staging notice, accessible", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(notice(page)).toHaveText(/entorno de pruebas con datos ficticios/i);
    await expectAccessible(page);
  });

  test("027-US4-AS1 a signed-in page shows the staging notice", async ({ page }) => {
    await signIn(page, USERS.teacher);

    await expect(page.getByRole("heading", { level: 1, name: /mis cursos/i })).toBeVisible();
    await expect(notice(page)).toHaveText(/entorno de pruebas/i);
    await expectAccessible(page);
  });

  test.describe("in English", () => {
    test.use({ locale: "en-US" });

    test("027-US4-AS1 the staging notice is in English", async ({ page }) => {
      await page.goto("/sign-in");

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(notice(page)).toHaveText(/test environment with fictitious data/i);
      await expectAccessible(page);
    });
  });
});

test.describe("027 US1 staging is wired to its own backend, not the demo", () => {
  test("027-US1-AS3 the sign-in page lists no sample accounts or password", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: /prueba la demo/i })).toHaveCount(0);
    await expect(page.getByText("docentai-dev-password")).toHaveCount(0);
  });

  test("027-US1-AS1 /health reports staging with its backend and Auth", async ({ request }) => {
    const body = await (await request.get("/health")).json();

    expect(body).toEqual({ status: "ok", environment: "staging", commit: null, backend: "ok", auth: "ok", missing: [] });
  });
});
