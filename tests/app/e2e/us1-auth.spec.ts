// US1 — everyone signs in and lands in their own area (spec 002 US1, 001 US7).
import { USERS, chooseOption, expect, expectAccessible, openMenuIfNeeded, scenario, signIn, signOut, test } from "./helpers";

test.describe("US1 sign-in and role areas", () => {
  scenario("001-US7-AS1", "sign-in shows identity, form and IMFAHE", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(page.getByRole("heading", { level: 1, name: /entra en docentai/i })).toBeVisible();
    await expect(page.getByLabel(/correo electrónico o código/i)).toBeVisible();
    await expect(page.getByText(/fundación imfahe/i).first()).toBeVisible();
    // No privacy link for now: there is no privacy policy yet.
    await expectAccessible(page);
  });

  scenario("001-US7-AS2", "each role lands on its own home", async ({ page }) => {
    await signIn(page, USERS.teacher);
    await expect(page).toHaveURL(/\/teacher\/courses$/);
    await openMenuIfNeeded(page);
    await expect(page.getByRole("navigation", { name: /navegación principal/i }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Prof. Elena Ruiz").filter({ visible: true })).toBeVisible();
    await expectAccessible(page);

    await signOut(page);
    await signIn(page, USERS.admin);
    await expect(page).toHaveURL(/\/admin\/users$/);
  });

  scenario("001-US7-AS3", "invalid credentials show a non-revealing error", async ({ page }) => {
    await signIn(page, USERS.teacher, "wrong-password", { expectFailure: true });

    await expect(page.getByRole("alert").filter({ hasText: /incorrectos/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /has olvidado tu contraseña/i })).toBeVisible();
    await expectAccessible(page);
  });

  scenario("001-US7-AS3b", "too many tries is not called a wrong password", async ({ page, mock }) => {
    await mock.faults(["auth_rate_limited"]);
    await signIn(page, USERS.teacher, undefined, { expectFailure: true });

    await expect(page.getByRole("alert").filter({ hasText: /espera unos minutos/i })).toBeVisible();
    await expect(page.getByText(/incorrectos/i)).toHaveCount(0);
  });

  scenario("001-FR-040a", "the link of the recovery email sets a new password, once", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("link", { name: /has olvidado tu contraseña/i }).click();
    // The sign-in field has a similar label: wait for the new page.
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.getByLabel(/^correo electrónico/i).fill(USERS.teacher);
    await page.getByRole("button", { name: /enviar enlace/i }).click();
    await expect(page.getByText(/si existe una cuenta con ese correo/i)).toBeVisible();

    await page.goto(`/auth/recovery?code=recovery-${USERS.teacher}`);
    await expect(page).toHaveURL(/\/new-password$/);
    await expectAccessible(page);
    await page.getByLabel(/^contraseña nueva/i).fill("una-clave-larga");
    await page.getByLabel(/repite la contraseña/i).fill("otra-clave-larga");
    await page.getByRole("button", { name: /guardar contraseña/i }).click();
    await expect(page.getByText(/no coinciden/i)).toBeVisible();
    await page.getByLabel(/^contraseña nueva/i).fill("una-clave-larga");
    await page.getByLabel(/repite la contraseña/i).fill("una-clave-larga");
    await page.getByRole("button", { name: /guardar contraseña/i }).click();
    await expect(page.getByText(/tu contraseña nueva está guardada/i)).toBeVisible();
    await page.getByRole("link", { name: /ir a mi inicio/i }).click();
    await expect(page).toHaveURL(/\/teacher\/courses$/);

    await page.goto(`/auth/recovery?code=recovery-${USERS.teacher}`);
    await expect(page.getByRole("heading", { level: 1, name: /este enlace ya no sirve/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /pedir otro enlace/i })).toBeVisible();
    await expectAccessible(page);
  });

  scenario("001-FR-040b", "a student with a code is sent to their teacher", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel(/^correo electrónico/i).fill(USERS.pseudonymous);
    await page.getByRole("button", { name: /enviar enlace/i }).click();

    await expect(page.getByRole("status").filter({ hasText: /pide una contraseña nueva a tu profesor/i })).toBeVisible();
    await expect(page.getByText(/si existe una cuenta/i)).toHaveCount(0);
  });

  scenario("001-FR-001", "with the API down, the home page says so instead of redirecting forever", async ({ page, mock }) => {
    await signIn(page, USERS.teacher);
    await expect(page).toHaveURL(/\/teacher\/courses$/);
    await mock.faults(["me_unavailable"]);

    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: /no hemos podido cargar esto/i })).toBeVisible();
    await expectAccessible(page);
    await mock.faults([]);
    await page.getByRole("button", { name: /reintentar/i }).click();
    await expect(page).toHaveURL(/\/teacher\/courses$/);
  });

  scenario("001-US7-AS5b", "an address that does not exist is explained", async ({ page }) => {
    await signIn(page, USERS.teacher);
    await expect(page).toHaveURL(/\/teacher\/courses$/);
    await page.goto("/no-existe");
    await expect(page.getByRole("heading", { level: 1, name: /no encontramos esta página/i })).toBeVisible();
    await expectAccessible(page);
  });

  scenario("001-US7-AS4", "first sign-in of a student asks for study consent", async ({ page }) => {
    await signIn(page, USERS.student);
    await expect(page).toHaveURL(/\/student\/consent/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole("checkbox", { name: /acepto participar/i }).check();
    await page.getByRole("button", { name: /^continuar/i }).click();
    await expect(page.getByRole("heading", { level: 1, name: /cómo funciona el tutor/i })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("link", { name: /entendido, continuar/i }).click();
    await expect(page).toHaveURL(/\/student\/courses$/);
  });

  scenario("001-US7-AS5", "another role's page shows access denied", async ({ page }) => {
    await signIn(page, USERS.teacher);
    await expect(page).toHaveURL(/\/teacher\/courses$/);

    await page.goto("/admin/users");

    await expect(page.getByRole("heading", { level: 1, name: /no tienes acceso/i })).toBeVisible();
    await page.getByRole("link", { name: /ir a mi inicio/i }).click();
    await expect(page).toHaveURL(/\/teacher\/courses$/);
  });

  scenario("001-US7-AS7", "an expired session returns to the same page after signing in", async ({ page, mock }) => {
    await signIn(page, USERS.teacher);
    await expect(page).toHaveURL(/\/teacher\/courses$/);
    await mock.faults(["expire_sessions"]);

    await page.goto("/teacher/courses/new");

    await expect(page).toHaveURL(/\/sign-in\?expired=1/);
    await expect(page.getByRole("alert").filter({ hasText: /sesión ha caducado/i })).toBeVisible();
    await mock.faults([]);
    await page.getByLabel(/correo electrónico o código/i).fill(USERS.teacher);
    await page.getByLabel(/^contraseña/i).fill("docentai-dev-password");
    await page.getByRole("button", { name: /^entrar$/i }).click();
    await expect(page).toHaveURL(/\/teacher\/courses\/new$/);
  });

  scenario("002-US1-AS1", "a student signs in with a pseudonymous code", async ({ page }) => {
    await signIn(page, USERS.pseudonymous);

    await expect(page).toHaveURL(/\/student\/consent/);
  });

  scenario("002-US1-AS2", "signed-out visitors go to sign-in and come back", async ({ page }) => {
    await page.goto("/teacher/courses/new");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fteacher%2Fcourses%2Fnew/);

    await page.getByLabel(/correo electrónico o código/i).fill(USERS.teacher);
    await page.getByLabel(/^contraseña/i).fill("docentai-dev-password");
    await page.getByRole("button", { name: /^entrar$/i }).click();

    await expect(page).toHaveURL(/\/teacher\/courses\/new$/);
  });

  scenario("002-US1-AS5", "the language choice is applied and saved to the profile", async ({ page }) => {
    await page.goto("/sign-in");
    const language = page.getByRole("banner").getByRole("combobox", { name: "Idioma" });
    await language.click();
    await expect(page.getByRole("listbox", { name: "Idioma" })).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await chooseOption(language, "English");
    await expect(page.getByRole("heading", { level: 1, name: /sign in to docentai/i })).toBeVisible();

    await chooseOption(page.getByRole("banner").getByRole("combobox", { name: "Language" }), "Español");
    await expect(page.getByRole("heading", { level: 1, name: /entra en docentai/i })).toBeVisible();
    await signIn(page, USERS.teacher);
    await openMenuIfNeeded(page);
    await chooseOption(page.getByRole("combobox", { name: "Idioma" }).filter({ visible: true }), "English");
    await expect(page.getByRole("heading", { level: 1, name: "My courses" })).toBeVisible();
    await openMenuIfNeeded(page);
    await expect(page.getByRole("button", { name: /sign out/i }).filter({ visible: true })).toBeVisible();

    await page.getByRole("button", { name: /sign out/i }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    await page.context().clearCookies();
    await page.goto("/sign-in");
    await page.getByLabel(/correo electrónico o código/i).fill(USERS.teacher);
    await page.getByLabel(/^contraseña/i).fill("docentai-dev-password");
    await page.getByRole("button", { name: /^entrar$/i }).click();
    await expect(page.getByRole("heading", { level: 1, name: "My courses" })).toBeVisible();
    await openMenuIfNeeded(page);
    await expect(page.getByRole("button", { name: /sign out/i }).filter({ visible: true })).toBeVisible();
  });
});
