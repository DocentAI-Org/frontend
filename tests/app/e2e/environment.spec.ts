// 027 — Staging and production in the cloud (spec 027): the app in development, its /health and
// no environment notice. Staging is covered by tests/app/staging, the demo by tests/app/demo.
import { expect, scenario, test } from "./helpers";

test.describe("027 US3 every deployment is checked after it is built", () => {
  scenario("027-US3-AS1", "/health reports the environment and a reachable backend and Auth, with no session", async ({ request }) => {
    const response = await request.get("/health", { maxRedirects: 0 });

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      status: "ok",
      environment: "development",
      commit: null,
      backend: "ok",
      auth: "ok",
      missing: []
    });
  });

  scenario("027-US3-AS2", "/health says the backend does not answer", async ({ request, mock }) => {
    await mock.faults(["backend_down"]);

    const body = await (await request.get("/health")).json();

    expect(body).toMatchObject({ status: "degraded", backend: "unreachable", auth: "ok" });
  });

  scenario("027-US3-AS2", "/health says the backend runs in another environment", async ({ request, mock }) => {
    await mock.faults(["health_other_environment"]);

    const body = await (await request.get("/health")).json();

    expect(body).toMatchObject({ status: "degraded", backend: "wrong_environment" });
  });

  scenario("027-US3-AS5", "/health reveals no address, key or error text", async ({ request, mock }) => {
    await mock.faults(["backend_down"]);

    const text = await (await request.get("/health")).text();

    expect(text).not.toMatch(/https?:|127\.0\.0\.1|localhost|key|error/i);
  });
});

test.describe("027 US4 testers can tell staging from production", () => {
  scenario("027-US4-AS2", "development shows no environment notice", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('[data-component="EnvironmentBanner"]')).toHaveCount(0);
    await expect(page.getByText(/entorno de pruebas/i)).toHaveCount(0);
  });
});
