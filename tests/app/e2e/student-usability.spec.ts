// What a student can do next: another conversation, correct an exercise, leave without losing work.
import { expect, expectAccessible, test } from "./helpers";
import { classroom } from "./helpers-student";

const COVERED = "Despeja la incógnita en 2x = 4";

test("a student starts another conversation and goes back to the first", async ({ page, request }) => {
  await classroom(request, page);
  const ask = async (text: string) => {
    await page.getByRole("textbox", { name: /pregunta/i }).fill(text);
    await page.getByRole("button", { name: /enviar/i }).click();
    await expect(page.getByText(/según el material/i).last()).toBeVisible();
  };
  await ask(COVERED);
  await page.reload();
  const first = page.url();

  // `next dev` with WebKit sometimes drops a navigation right after a reload; a build does not.
  await expect(async () => {
    if (!page.url().includes("new=1")) await page.getByRole("link", { name: /nueva conversación/i }).click();
    await expect(page).toHaveURL(/new=1/, { timeout: 2000 });
  }).toPass();
  await expect(page.getByText(/según el material/i)).toHaveCount(0);
  await ask("¿Cómo despejo la incógnita?");
  expect(page.url()).not.toBe(first);
  await page.reload();
  // The same here: the list is opened until it is.
  const earlier = page.getByRole("link", { name: COVERED });
  await expect(async () => {
    if (!(await earlier.isVisible())) await page.getByText(/ver otra conversación/i).click();
    await expect(earlier).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expectAccessible(page);

  await earlier.click();
  await expect(page).toHaveURL(first);
  const log = page.getByRole("list", { name: /conversación con el tutor/i });
  await expect(log.getByText(COVERED)).toBeVisible();
  await expect(log.getByText("¿Cómo despejo la incógnita?")).toHaveCount(0);
});

test("an exercise with a mistake is corrected without typing it again, and is not lost by leaving", async ({ page, request }) => {
  await classroom(request, page, { path: "/exercise" });
  const statement = page.getByLabel(/enunciado del ejercicio/i);
  const steps = page.getByLabel(/tu solución, paso a paso/i);
  await statement.fill(COVERED);
  await steps.fill("x = 4 - 2");
  await page.getByRole("button", { name: /revisar antes de enviar/i }).click();
  await page.getByRole("button", { name: /enviar ejercicio/i }).click();

  await page.getByRole("link", { name: /corregir y volver a enviar/i }).click();
  await expect(page).toHaveURL(/exercise\?from=/);
  await expect(page.getByRole("button", { name: /revisar antes de enviar/i })).toBeVisible();
  await expect(statement).toHaveValue(COVERED);
  await expect(steps).toHaveValue("x = 4 - 2");

  await steps.fill("x = 4 / 2");
  const back = page.getByRole("main").getByRole("link", { name: "Álgebra" });
  await back.click();
  const dialog = page.getByRole("dialog", { name: /salir sin guardar/i });
  await expect(dialog).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole("button").first().click();
  await expect(steps).toHaveValue("x = 4 / 2");
});
