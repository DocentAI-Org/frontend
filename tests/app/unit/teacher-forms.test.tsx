import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { renderInSpanish, stubDialogs } from "./helpers";

const actions = vi.hoisted(() => ({
  addQuestionAction: vi.fn(),
  editQuestionAction: vi.fn(),
  createStudentsAction: vi.fn()
}));
vi.mock("@/app/(teacher)/teacher/courses/[id]/test/actions", () => actions);
vi.mock("@/app/(admin)/admin/actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: () => {} }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const { default: messages } = await import("../../../messages/es.json");
  return { getTranslations: async (namespace?: never) => createTranslator({ locale: "es", messages, namespace }) };
});

import { StudentsForm } from "@/app/(admin)/admin/students/new/StudentsForm";
import { backLink, listBack } from "@/app/(teacher)/teacher/courses/[id]/backLink";
import { TestQuestionForm } from "@/app/(teacher)/teacher/courses/[id]/test/TestQuestionForm";
import { routes } from "@/lib/routes";

const closing = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

beforeEach(() => {
  stubDialogs();
  Object.values(actions).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

it("keeps a test question on screen when the connection drops, and warns before leaving", async () => {
  actions.addQuestionAction.mockRejectedValue(new TypeError("Failed to fetch"));
  renderInSpanish(<TestQuestionForm courseId="c1" topics={[{ id: "t1", name: "Ecuaciones" }]} />);
  expect(closing()).toBe(false);

  const statement = screen.getByLabelText("Enunciado");
  expect(statement).toHaveProperty("maxLength", 1000);
  fireEvent.change(statement, { target: { value: "¿Cuánto vale x?" } });
  ["1", "2", "3", "4"].forEach((n) => fireEvent.change(screen.getByLabelText(`Opción ${n}`), { target: { value: n } }));
  expect(closing()).toBe(true);
  fireEvent.submit(screen.getByRole("form"));

  await screen.findByRole("alert");
  expect(statement).toHaveProperty("value", "¿Cuánto vale x?");
});

it("warns before leaving the new accounts until their passwords are taken", async () => {
  actions.createStudentsAction.mockResolvedValue({ accounts: [{ user_id: "u1", code: "EST-1", initial_password: "clave" }] });
  const { container } = renderInSpanish(<StudentsForm />);
  fireEvent.submit(container.querySelector("form")!);
  const download = await screen.findByRole("link", { name: /descargar csv/i });
  expect(closing()).toBe(true);
  fireEvent.pointerDown(download);
  await waitFor(() => expect(closing()).toBe(false));
});

it("goes back to the list as it was, and never out of the course", async () => {
  const list = `${routes.teacherConversations("c1")}?noSource=1&shown=40`;
  expect(await backLink("c1", list, "Ana")).toMatchObject({ href: list, label: "Volver a conversaciones" });
  expect((await backLink("c1", "https://evil.test/", "Ana")).href).toBe(routes.teacherConversations("c1"));
  expect(listBack(routes.teacherMaterial("c1"), "/teacher/courses/c1/material?q=x")).toBe("/teacher/courses/c1/material?q=x");
  expect(listBack(routes.teacherMaterial("c1"), "https://evil.test/?q=x")).toBe(routes.teacherMaterial("c1"));
});

it("keeps warning about the new accounts when their passwords could not be copied", async () => {
  actions.createStudentsAction.mockResolvedValue({ accounts: [{ user_id: "u1", code: "EST-1", initial_password: "clave" }] });
  const writeText = vi.fn().mockRejectedValueOnce(new Error("denied")).mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { ...window.navigator, clipboard: { writeText } });
  const { container } = renderInSpanish(<StudentsForm />);
  fireEvent.submit(container.querySelector("form")!);
  const copy = await screen.findByRole("button", { name: /copiar/i });
  fireEvent.click(copy);
  await waitFor(() => expect(screen.getByRole("status").textContent).not.toBe(""));
  expect(closing()).toBe(true);
  fireEvent.click(copy);
  await waitFor(() => expect(closing()).toBe(false));
  vi.unstubAllGlobals();
});
