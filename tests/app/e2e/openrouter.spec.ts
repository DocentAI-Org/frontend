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
    await expectAccessible(page);
  });

  scenario("026-US1-AS4", "the server's OpenRouter key is listed among the server's keys", async ({ page, mock }) => {
    await mock.faults(["openrouter_server"]);
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await expect(page.getByRole("region", { name: /del servidor/i }).getByText(/^openrouter$/i)).toBeVisible();
    await expectAccessible(page);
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

test.describe("026 US2 OpenRouter models are chosen per task, with their prices", () => {
  const tutor = (page: Page) => page.getByRole("combobox", { name: /chat con el tutor/i });
  const tutorList = (page: Page) => page.getByRole("listbox", { name: /chat con el tutor/i });
  const save = (page: Page) => page.getByRole("button", { name: /guardar configuración/i }).click();
  const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^guardado$/i })).toBeVisible();
  const LLAMA = /^meta: llama 3\.3 70b instruct \(free\) · gratis · openrouter$/i;

  async function courseAI(page: Page, request: Parameters<Parameters<typeof test>[2]>[0]["request"]) {
    const seeded = await request.post(`${MOCK}/__test/classroom`, { data: { disclosure: true } });
    const { course_id: courseId } = (await seeded.json()) as { course_id: string };
    await signIn(page, USERS.teacher);
    await page.goto(`/teacher/courses/${courseId}/ai`);
    await expect(tutor(page)).toBeVisible();
    return courseId;
  }

  scenario("026-US2-AS1", "OpenRouter models say Free or their prices per million tokens", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    const list = tutorList(page);
    await expect(list.getByRole("option", { name: LLAMA })).toBeVisible();
    await expect(list.getByRole("option", { name: /^openai: gpt-4o-mini · 0,15\s\$ \/ 0,60\s\$ por millón de tokens · openrouter$/i })).toBeAttached();
    await expectAccessible(page);
  });

  scenario("026-US2-AS1b", "a stored OpenRouter key's models show their prices and the key", async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await addKey(page, "OpenRouter UNI");
    await expect(page.getByRole("status").filter({ hasText: /clave guardada/i })).toBeVisible();

    await page.goto("/admin/ai");
    await tutor(page).click();
    const list = tutorList(page);
    await expect(list.getByRole("option", { name: /^meta: llama 3\.3 70b instruct \(free\) · gratis · openrouter uni \(clave del estudio\)$/i })).toBeAttached();
    await expect(list.getByRole("option", { name: /^openai: gpt-4o-mini · 0,15\s\$ \/ 0,60\s\$ por millón de tokens · openrouter uni \(clave del estudio\)$/i })).toBeAttached();
  });

  scenario("026-US2-AS2", "a model with unknown prices shows no price and is not free", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    await expect(tutorList(page).getByRole("option", { name: /^auto router · openrouter$/i })).toBeAttached();
  });

  scenario("026-US2-AS3", "models of other providers look as before", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    await expect(tutorList(page).getByRole("option", { name: /^qwen2\.5:7b · 7\.6b · ollama \(local\)$/i })).toBeAttached();
    await expect(tutorList(page).getByRole("option", { name: /^claude haiku 5\.5 · anthropic$/i })).toBeAttached();
  });

  scenario("026-US2-AS4", "an OpenRouter model chosen for a task is saved and shown after reload", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    await tutorList(page).getByRole("option", { name: LLAMA }).click();
    await save(page);
    await saved(page);
    await page.reload();
    await expect(tutor(page)).toHaveText(LLAMA);
  });

  scenario("026-US2-AS5", "an OpenRouter model offers temperature and longest reply, not effort", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    const task = page.getByTestId("model-tutor");
    await tutor(page).click();
    await tutorList(page).getByRole("option", { name: LLAMA }).click();
    await task.getByText(/opciones avanzadas/i).click();
    await expect(task.getByLabel(/temperatura/i)).toBeVisible();
    await expect(task.getByLabel(/longitud máxima/i)).toBeVisible();
    await expect(task.getByRole("combobox", { name: /razonamiento/i })).toHaveCount(0);

    // FR-003: effort only where the backend applies it, Anthropic's models.
    await tutor(page).click();
    await tutorList(page).getByRole("option", { name: /^claude haiku 5\.5 · anthropic$/i }).click();
    await task.getByText(/opciones avanzadas/i).click();
    await expect(task.getByRole("combobox", { name: /razonamiento/i })).toBeVisible();
    await expect(task.getByLabel(/temperatura/i)).toHaveCount(0);
    await expectAccessible(page);
  });

  scenario("026-US2-AS6", "a saved OpenRouter model the catalogue no longer lists stays selectable", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    await tutorList(page).getByRole("option", { name: LLAMA }).click();
    await save(page);
    await saved(page);

    await mock.faults([]);
    await page.reload();
    await expect(tutor(page)).toHaveText(/^meta-llama\/llama-3\.3-70b-instruct:free · openrouter$/i);
  });

  scenario("026-US2-AS7", "a long list has a filter; free models first; no match is said", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    // The first option is the inherited model; free OpenRouter models come first among its own.
    const openrouter = tutorList(page).getByRole("option", { name: /· openrouter$/i });
    await expect(openrouter.first()).toHaveText(/gratis/i);
    await page.keyboard.press("Escape");

    const filter = page.getByRole("searchbox", { name: /buscar un modelo/i });
    await filter.fill("gratis");
    await expect(page.getByRole("status").filter({ hasText: /^3 modelos coinciden\.$/ })).toBeVisible();
    await tutor(page).click();
    await expect(tutorList(page).getByRole("option")).toHaveCount(4);
    await page.keyboard.press("Escape");

    // By id too: the label of a named model does not hold its id.
    await filter.fill("meta-llama/");
    await expect(page.getByRole("status").filter({ hasText: /^1 modelo coincide\.$/ })).toBeVisible();

    await filter.fill("ningún-modelo-así");
    await expect(page.getByRole("status").filter({ hasText: /^ningún modelo coincide\.$/i })).toBeVisible();
    await expectAccessible(page);
  });

  scenario("026-US2-AS7b", "a task's chosen model stays in its list when the filter hides the rest", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server"]);
    await courseAI(page, request);
    await tutor(page).click();
    await tutorList(page).getByRole("option", { name: LLAMA }).click();
    await page.getByRole("searchbox", { name: /buscar un modelo/i }).fill("ningún-modelo-así");
    await expect(tutor(page)).toHaveText(LLAMA);
    await save(page);
    await saved(page);
    await page.reload();
    await expect(tutor(page)).toHaveText(LLAMA);
  });

  scenario("026-US2-edge", "an unreachable OpenRouter source shows the usual notice", async ({ page, request, mock }) => {
    await mock.faults(["openrouter_server", "openrouter_unreachable"]);
    await courseAI(page, request);
    await expect(page.getByRole("alert").or(page.getByRole("status")).filter({ hasText: /openrouter no responde ahora/i })).toBeVisible();
  });

  scenario("026-US2-short", "short lists have no filter", async ({ page, request }) => {
    await courseAI(page, request);
    await expect(page.getByRole("searchbox", { name: /buscar un modelo/i })).toHaveCount(0);
  });
});

test.describe("026 US3 the admin offers some of a key's many models", () => {
  async function adminAddsKey(page: Page) {
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await addKey(page, "OpenRouter UNI");
    await expect(page.getByRole("status").filter({ hasText: /clave guardada/i })).toBeVisible();
    return page.getByTestId("credential");
  }

  scenario("026-US3-AS1", "the filter narrows the key's models, free first, with prices", async ({ page }) => {
    const key = await adminAddsKey(page);
    const models = key.getByRole("checkbox", { name: /·/ });
    await expect(models.first()).toHaveAccessibleName(/· gratis$/i);
    await expect(key.getByRole("checkbox", { name: /^openai: gpt-4o-mini · 0,15\s\$ \/ 0,60\s\$ por millón de tokens$/i })).toBeVisible();

    await key.getByRole("searchbox", { name: /buscar un modelo/i }).fill("gratis");
    await expect(key.getByRole("status").filter({ hasText: /^3 modelos coinciden\.$/ })).toBeVisible();
    await expect(key.getByRole("checkbox", { name: /· gratis$/i })).toHaveCount(3);
    await expect(key.getByRole("checkbox", { name: /gpt-4o-mini/i })).toBeHidden();
    await expectAccessible(page);

    await key.getByRole("searchbox", { name: /buscar un modelo/i }).fill("openai/");
    await expect(key.getByRole("checkbox", { name: /gpt-4o-mini/i })).toBeVisible();
  });

  scenario("026-US3-AS2", "models ticked and then hidden by the filter are still offered", async ({ page }) => {
    const key = await adminAddsKey(page);
    const filter = key.getByRole("searchbox", { name: /buscar un modelo/i });
    await expect(key.getByRole("checkbox", { name: /gpt-4o-mini/i })).toBeDisabled();
    await expect(key.getByText(/podrán usar todos los modelos/i)).toBeVisible();
    await key.getByRole("checkbox", { name: /todos/i }).uncheck();
    await filter.fill("gpt-4o");
    await key.getByRole("checkbox", { name: /gpt-4o-mini/i }).uncheck();
    await filter.fill("gratis");
    await key.getByRole("button", { name: /guardar modelos/i }).click();
    await page.waitForLoadState("networkidle");

    await page.reload();
    const saved = page.getByTestId("credential");
    await expect(saved.getByRole("checkbox", { name: /gpt-4o-mini/i })).not.toBeChecked();
    await expect(saved.getByRole("checkbox", { name: /^vendor: model 1 ·/i })).toBeChecked();
    await expect(saved.getByRole("checkbox", { name: /llama 3\.3 70b/i })).toBeChecked();
  });

  scenario("026-US3-AS3", "a key with a short list has no filter", async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto("/admin/ai-providers");
    await page.getByLabel("Nombre", { exact: true }).fill("OpenAI UNI");
    await page.getByLabel("Clave", { exact: true }).fill(KEY);
    await page.getByRole("button", { name: /comprobar y guardar la clave/i }).click();
    const key = page.getByTestId("credential");
    await expect(key.getByRole("checkbox", { name: "gpt-mini" })).toBeVisible();
    await expect(key.getByRole("searchbox")).toHaveCount(0);
  });
});
