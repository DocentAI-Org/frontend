// A server action that never reaches the server (no signal, gateway timeout) rejects: the student
// is told and keeps what they typed or chose, instead of losing the screen.
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatScreen } from "@/app/(student)/(consented)/student/courses/[id]/ChatScreen";
import { ExerciseForm } from "@/app/(student)/(consented)/student/courses/[id]/exercise/ExerciseForm";
import { RepeatedMistakeNotice } from "@/app/(student)/(consented)/student/courses/[id]/exercises/[submissionId]/RepeatedMistakeNotice";
import { StartQuiz } from "@/app/(student)/(consented)/student/courses/[id]/quiz/StartQuiz";
import { QuizRunner } from "@/app/(student)/(consented)/student/courses/[id]/quizzes/[quizId]/QuizRunner";
import { TestForm } from "@/app/(student)/(consented)/student/courses/[id]/test/[phase]/TestForm";
import type { Schemas } from "@/lib/api/client";

import { ALLOWANCE, CHAT, QUESTION, renderApp } from "./render-app";

const actions = vi.hoisted(() => ({
  acknowledgeAction: vi.fn(),
  sendAction: vi.fn(),
  retryAction: vi.fn(),
  submitAction: vi.fn(),
  submitTestAction: vi.fn(),
  startQuizAction: vi.fn(),
  answerAction: vi.fn(),
  readQuizAction: vi.fn(),
  reviewAction: vi.fn()
}));
vi.mock("@/app/(student)/(consented)/student/courses/[id]/actions", () => actions);
vi.mock("@/app/(student)/(consented)/student/courses/[id]/exercise/actions", () => actions);
vi.mock("@/app/(student)/(consented)/student/courses/[id]/test/[phase]/actions", () => actions);
vi.mock("@/app/(student)/(consented)/student/courses/[id]/quiz/actions", () => actions);
vi.mock("@/app/(student)/(consented)/student/courses/[id]/exercises/[submissionId]/actions", () => actions);
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() })
}));

const LOST = /no podemos conectar con docentai/i;
describe("a lost connection never loses the student's work", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    for (const action of Object.values(actions)) action.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
  });
  afterEach(cleanup);

  it("chat: keeps the question in the composer", async () => {
    const user = userEvent.setup();
    renderApp(<ChatScreen {...CHAT} />);
    await user.type(screen.getByLabelText("Escribe tu pregunta"), "¿Qué es una ecuación?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText(LOST)).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Escribe tu pregunta").value).toBe("¿Qué es una ecuación?");
  });

  it("chat: a retry leaves the message as failed, to try again", async () => {
    const user = userEvent.setup();
    renderApp(<ChatScreen {...CHAT} initialMessages={[{ ...QUESTION, status: "failed" }]} />);
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText(LOST)).toBeTruthy();
    expect(screen.getByText("¿Cómo despejo x?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("chat: accepting the notice can be tried again", async () => {
    const user = userEvent.setup();
    renderApp(<ChatScreen {...CHAT} acknowledged={false} />);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Empezar" }));

    expect(await screen.findByText(LOST)).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
  });

  it("exercise: keeps the statement and the steps", async () => {
    const user = userEvent.setup();
    renderApp(<ExerciseForm courseId="c1" allowance={ALLOWANCE} acknowledged />);
    await user.type(screen.getByLabelText("Enunciado del ejercicio"), "2x = 4");
    await user.type(screen.getByLabelText("Tu solución, paso a paso"), "x = 2");
    await user.click(screen.getByRole("button", { name: "Revisar antes de enviar" }));
    await user.click(screen.getByRole("button", { name: "Enviar ejercicio" }));

    expect(await screen.findByText(LOST)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Enunciado del ejercicio").value).toBe("2x = 4");
    expect(screen.getByLabelText<HTMLTextAreaElement>("Tu solución, paso a paso").value).toBe("x = 2");
  });

  it("test: keeps every answer chosen", async () => {
    const user = userEvent.setup();
    renderApp(<TestForm courseId="c1" phase="pre" phaseName="pre-test" questions={[{ id: "q1", position: 1, statement: "2 + 2", options: ["3", "4"], topic_name: "Sumas" }]} />);
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.click(screen.getByRole("button", { name: "Enviar respuestas" }));
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText(LOST)).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "4" }).checked).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Enviar respuestas" }).disabled).toBe(false);
  });

  it("quiz: keeps the option chosen, and starting one can be tried again", async () => {
    const user = userEvent.setup();
    const current = { id: "q1", position: 1, statement: "2 + 2", options: ["3", "4"], difficulty: 1 };
    const quiz = { id: "z1", status: "in_progress", level: 1, question_count: 5, answered_count: 0, current } as Schemas["Quiz"];
    renderApp(<QuizRunner courseId="c1" initial={quiz} />);
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.click(screen.getByRole("button", { name: "Comprobar" }));
    expect(await screen.findByText(LOST)).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "4" }).checked).toBe(true);

    cleanup();
    renderApp(<StartQuiz courseId="c1" label="Empezar" />);
    await user.click(screen.getByRole("button", { name: "Empezar" }));
    expect(await screen.findByText(LOST)).toBeTruthy();
  });

  it("quiz: goes on with the feedback when the answer had been saved", async () => {
    const user = userEvent.setup();
    const current = { id: "q1", position: 1, statement: "2 + 2", options: ["3", "4"], difficulty: 1 };
    const quiz = { id: "z1", status: "in_progress", level: 1, question_count: 2, answered_count: 0, current } as Schemas["Quiz"];
    const item = { ...current, topic_name: "Sumas", choice: 1, correct: true, correct_option: 1, explanation: "Son cuatro.", citations: [], answered_at: "" };
    actions.answerAction.mockResolvedValue({ ok: false, code: "not_current_question" });
    actions.readQuizAction.mockResolvedValue({
      ok: true,
      data: { ...quiz, answered_count: 1, current: { ...current, id: "q2", position: 2, statement: "3 + 3" }, items: [item] }
    });
    renderApp(<QuizRunner courseId="c1" initial={quiz} />);
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.click(screen.getByRole("button", { name: "Comprobar" }));

    expect(await screen.findByText("Son cuatro.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: /siguiente/i }));
    expect(screen.getByText("3 + 3")).toBeTruthy();
  });

  it("test: a second sending that finds the test done is a success", async () => {
    const user = userEvent.setup();
    renderApp(<TestForm courseId="c1" phase="pre" phaseName="test inicial" questions={[{ id: "q1", position: 1, statement: "2 + 2", options: ["3", "4"], topic_name: "Sumas" }]} />);
    await user.click(screen.getByRole("button", { name: "Ir a la pregunta 1" }));
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "3" }));
    await user.click(screen.getByRole("radio", { name: "4" }));
    for (const reply of [null, { ok: false, code: "test_already_done" }]) {
      if (reply) actions.submitTestAction.mockResolvedValue(reply);
      await user.click(screen.getByRole("button", { name: "Enviar respuestas" }));
      await user.click(screen.getByRole("button", { name: "Enviar" }));
    }
    expect(await screen.findByText(/has terminado el test inicial/i)).toBeTruthy();
  });

  it("repeated mistake: the notice stays, with the reason", async () => {
    const user = userEvent.setup();
    renderApp(<RepeatedMistakeNotice courseId="c1" submissionId="s1" count={3} days={30} pattern="Signos" errorType="procedural" topic={null} />);
    await user.click(screen.getByRole("button", { name: "Ver explicación" }));

    const notice = screen.getByRole("region");
    expect(await within(notice).findByText(LOST)).toBeTruthy();
    expect(within(notice).getByRole<HTMLButtonElement>("button", { name: "Ver explicación" }).disabled).toBe(false);
  });

  it("lets a redirect of the action through", async () => {
    const { orUnreachable } = await import("@/lib/unreachable");
    const { redirect } = await import("next/navigation");
    const moved = (async () => redirect("/student/courses"))();

    await expect(orUnreachable(moved, { code: "x" })).rejects.toThrow("NEXT_REDIRECT");
  });
});
