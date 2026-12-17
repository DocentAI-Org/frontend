// 026 — OpenRouter as a model provider (spec 026): keys, model prices and the filter for long lists.
import type { Page } from "@playwright/test";

import { expect, expectAccessible, MOCK, scenario, signIn, test, USERS } from "./helpers";

const KEY = "sk-or-test-0123456789abcd";

async function chooseProvider(page: Page, name: RegExp) {
  await page.getByRole("combobox", { name: /proveedor/i }).click();
  await page.getByRole("option", { name }).click();
}

async function addKey(page: Page, label: string, key = KEY) {
  await chooseProvider(page, /^openrouter$/i);
  await page.getByLabel("Nombre", { exact: true }).fill(label);
  await page.getByLabel("Clave", { exact: true }).fill(key);
  await page.getByRole("button", { name: /comprobar y guardar la clave/i }).click();
}

async function switchTo(page: Page, user: string) {
  await page.goto("about:blank");
  await page.context().clearCookies();
  await signIn(page, user);
}

test.describe("026 US1 the admin and teachers add OpenRouter keys", () => {
  scenario("026-US1-AS1", "OpenRouter asks for no API address", async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await expect(page.getByRole("heading", { level: 1, name: /proveedores de ia/i })).toBeVisible();
    await chooseProvider(page, /^openrouter$/i);
    await expect(page.getByLabel(/dirección de la api/i)).toHaveCount(0);
    await expectAccessible(page);
  });

  scenario("026-US1-AS2", "an accepted key is listed as OpenRouter with its last characters and its models", async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await addKey(page, "OpenRouter UNI");

    await expect(page.getByRole("status").filter({ hasText: /clave guardada/i })).toBeVisible();
    const key = page.getByTestId("credential");
    await expect(key.getByText("OpenRouter UNI", { exact: true })).toBeVisible();
    await expect(key.getByText(/^openrouter · …abcd$/i)).toBeVisible();
    await expect(key.getByRole("checkbox", { name: /gpt-4o-mini/i })).toBeChecked();
    await expect(page.getByText(KEY)).toHaveCount(0);
    await expectAccessible(page);
  });

  scenario("026-US1-AS3", "a rejected key shows the usual error and keeps the name", async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await addKey(page, "OpenRouter malo", "bad-or-key-0123456");

    await expect(page.getByRole("alert").filter({ hasText: /no acepta esa clave/i })).toBeVisible();
    await expect(page.getByTestId("credential")).toHaveCount(0);
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("OpenRouter malo");
  });

  scenario("026-US1-AS4", "the server's OpenRouter key is listed among the server's keys", async ({ page, mock }) => {
    await mock.faults(["openrouter_server"]);
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await expect(page.getByRole("region", { name: /del servidor/i }).getByText(/^openrouter$/i)).toBeVisible();
  });

  scenario("026-US1-AS5", "a teacher allowed to add keys can add an OpenRouter key", async ({ page, request }) => {
    const seeded = await request.post(`${MOCK}/__test/classroom`, { data: { disclosure: true } });
    const { course_id: courseId } = (await seeded.json()) as { course_id: string };
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai");
    await page.getByRole("checkbox", { name: /los profesores pueden añadir sus propias claves/i }).check();
    await page.getByRole("button", { name: /guardar configuración/i }).click();
    await expect(page.getByRole("status").filter({ hasText: /^guardado$/i })).toBeVisible();

    await switchTo(page, USERS.teacher);
    await page.goto(`/teacher/courses/${courseId}/ai`);
    const own = page.getByRole("region", { name: /tus claves/i });
    await addKey(page, "Mi OpenRouter");
    await expect(own.getByText(/^openrouter · …abcd$/i)).toBeVisible();
    await expectAccessible(page);
  });
});
