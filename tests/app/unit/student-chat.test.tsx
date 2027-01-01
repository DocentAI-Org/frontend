// The course chat: nothing the student wrote is lost, a question left without an answer is
// followed, and the notices of 001 FR-010 and FR-011 stay in sight.
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, push, actions } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  actions: { acknowledgeAction: vi.fn(), sendAction: vi.fn(), retryAction: vi.fn() }
}));
vi.mock("@/app/(student)/(consented)/student/courses/[id]/actions", () => actions);
vi.mock("next/navigation", async (original) => {
  const router = { push, refresh };
  return { ...(await original<typeof import("next/navigation")>()), useRouter: () => router };
});

import { ChatScreen } from "@/app/(student)/(consented)/student/courses/[id]/ChatScreen";
import { SLOW_MS, waitedFor } from "@/lib/chat";

import { ALLOWANCE, CHAT, QUESTION, renderApp } from "./render-app";

const ANSWER = { ...QUESTION, id: "m2", author: "tutor" as const, kind: "answer" as const, text: "Resta 3 en los dos lados." };
const composer = () => screen.getByLabelText<HTMLTextAreaElement>("Escribe tu pregunta");
const scrolled = vi.fn();

async function ask(text: string) {
  const user = userEvent.setup();
  await user.type(composer(), text);
  await user.click(screen.getByRole("button", { name: "Enviar" }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = scrolled;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a question that could not be sent", () => {
  it.each(["unknown", "api_unreachable", "solution_not_allowed"])("goes back to the composer after %s", async (code) => {
    actions.sendAction.mockResolvedValue({ ok: false, conversationId: "v1", code });
    renderApp(<ChatScreen {...CHAT} />);
    await ask("¿Qué es una ecuación?");

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(composer().value).toBe("¿Qué es una ecuación?");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Enviar" }).disabled).toBe(false);
  });

  it("stays in the composer when the limit is reached", async () => {
    actions.sendAction.mockResolvedValue({ ok: false, conversationId: "v1", code: "daily_limit_reached", details: {} });
    renderApp(<ChatScreen {...CHAT} />);
    await ask("¿Qué es una ecuación?");

    expect(await screen.findByRole("heading", { name: /has usado tus 30 mensajes/i })).toBeTruthy();
    expect(composer().value).toBe("¿Qué es una ecuación?");
  });

  it("is still there after accepting the notice", async () => {
    actions.sendAction.mockResolvedValue({ ok: false, conversationId: "v1", code: "disclosure_not_acknowledged" });
    actions.acknowledgeAction.mockResolvedValue({});
    renderApp(<ChatScreen {...CHAT} />);
    const user = await ask("¿Qué es una ecuación?");
    await user.click(await screen.findByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Empezar" }));

    expect((await screen.findByLabelText<HTMLTextAreaElement>("Escribe tu pregunta")).value).toBe("¿Qué es una ecuación?");
  });

  it("stays marked as failed when the retry fails too", async () => {
    actions.retryAction.mockResolvedValue({ ok: false, conversationId: "v1", code: "unknown" });
    renderApp(<ChatScreen {...CHAT} initialMessages={[{ ...QUESTION, status: "failed" }]} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText(/algo ha fallado/i)).toBeTruthy();
    expect(screen.getByText(QUESTION.text)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});

describe("a question left without an answer", () => {
  it("shows the tutor writing and refreshes until the answer arrives", () => {
    vi.useFakeTimers();
    const { rerender } = renderApp(<ChatScreen {...CHAT} initialMessages={[QUESTION]} waitedMs={10_000} />);
    expect(screen.getByRole("status").textContent).toMatch(/escribiendo una respuesta/i);
    act(() => void vi.advanceTimersByTime(5000));
    expect(refresh).toHaveBeenCalledTimes(1);

    rerender(<ChatScreen {...CHAT} initialMessages={[QUESTION, ANSWER]} initialAllowance={{ ...ALLOWANCE, remaining: 29 }} />);
    expect(screen.getByText(ANSWER.text)).toBeTruthy();
    expect(screen.getByText(/te quedan 29 mensajes/i)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/ha llegado la respuesta/i);
    act(() => void vi.advanceTimersByTime(20_000));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("says after three minutes that it takes longer, and keeps looking for the answer", () => {
    vi.useFakeTimers();
    renderApp(<ChatScreen {...CHAT} initialMessages={[QUESTION]} waitedMs={SLOW_MS} />);
    expect(screen.getByRole("status").textContent).toMatch(/está tardando más de lo normal/i);
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    act(() => void vi.advanceTimersByTime(15_000));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("offers a retry once the tutor gives it up", () => {
    const { rerender } = renderApp(<ChatScreen {...CHAT} initialMessages={[QUESTION]} waitedMs={SLOW_MS} />);
    rerender(<ChatScreen {...CHAT} initialMessages={[{ ...QUESTION, status: "failed" }]} />);
    expect(screen.getByRole("alert").textContent).toMatch(/la respuesta no ha llegado.*no gasta otro mensaje/i);
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("shows the conversation as it is now when a retry is no longer possible", async () => {
    actions.retryAction.mockResolvedValue({ ok: false, conversationId: "v1", code: "not_found" });
    const { rerender } = renderApp(<ChatScreen {...CHAT} initialMessages={[{ ...QUESTION, status: "failed" }]} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    rerender(<ChatScreen {...CHAT} initialMessages={[QUESTION, ANSWER]} />);
    expect(screen.getByText(ANSWER.text)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  });

  it("knows how long the last question has waited", () => {
    const now = Date.parse(QUESTION.created_at) + 60_000;
    expect(waitedFor([QUESTION], now)).toBe(60_000);
    expect(waitedFor([QUESTION, ANSWER], now)).toBe(0);
    expect(waitedFor([{ ...QUESTION, status: "failed" }], now)).toBe(0);
    expect(waitedFor([], now)).toBe(0);
  });
});

describe("the conversation", () => {
  it("001 FR-010, FR-011: always says that the tutor is an AI and the teacher may review it", () => {
    renderApp(<ChatScreen {...CHAT} initialMessages={[QUESTION, ANSWER]} />);
    expect(screen.getByText(/hablas con una ia.*tu profesor\/a puede revisar esta conversación/i)).toBeTruthy();
  });

  it("opens at the last message, and goes to and announces each answer", async () => {
    actions.sendAction.mockResolvedValue({
      ok: true,
      conversationId: "v1",
      exchange: { student_message: { ...QUESTION, id: "m3", text: "¿Y después?" }, tutor_message: { ...ANSWER, id: "m4", text: "Divide." }, allowance: ALLOWANCE }
    });
    renderApp(<ChatScreen {...CHAT} initialMessages={[QUESTION, ANSWER]} />);
    expect(scrolled).toHaveBeenLastCalledWith({ block: "start", behavior: "auto" });
    expect(scrolled.mock.contexts.at(-1)).toHaveProperty("textContent", expect.stringContaining(ANSWER.text));

    await ask("¿Y después?");
    expect(await screen.findByText("Divide.")).toBeTruthy();
    expect(scrolled).toHaveBeenLastCalledWith({ block: "start", behavior: "smooth" });
    expect(scrolled.mock.contexts.at(-1)).toHaveProperty("textContent", expect.stringContaining("Divide."));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/ha llegado la respuesta/i));
  });

  it("does not animate the scroll with reduced motion", async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    actions.sendAction.mockResolvedValue({ ok: false, conversationId: "v1", code: "unknown" });
    renderApp(<ChatScreen {...CHAT} />);
    await ask("Hola");
    expect(scrolled).not.toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }));
  });

  it("keeps the line breaks of the student and wraps long links", () => {
    renderApp(<ChatScreen {...CHAT} initialMessages={[{ ...QUESTION, text: "Uno\nDos" }]} />);
    const text = screen.getByText(/Uno/);
    expect(text.className).toContain("whitespace-pre-line");
    expect(text.className).toContain("wrap-anywhere");
  });

  it("with hints only, does not call every hint the last one", () => {
    const hint = { ...ANSWER, kind: "hint" as const, hint_number: 1 };
    renderApp(<ChatScreen {...CHAT} settings={{ ...CHAT.settings, solution_policy: "hints_only" }} initialMessages={[QUESTION, hint]} />);
    expect(screen.getByText(/solo dé pistas en este curso/i).textContent).not.toMatch(/última/i);
  });
});

describe("a question whose sending was cut off", () => {
  const lost = { ok: false, conversationId: "v1", code: "api_unreachable" };

  it("is looked for before it is sent again, and shown with its answer", async () => {
    const sent = { ...QUESTION, id: "m9", text: "¿Y después?" };
    actions.sendAction.mockResolvedValueOnce(lost).mockResolvedValueOnce({
      ok: true,
      conversationId: "v1",
      found: [QUESTION, ANSWER, sent, { ...ANSWER, id: "m10", text: "Divide." }],
      allowance: { ...ALLOWANCE, remaining: 28 }
    });
    renderApp(<ChatScreen {...CHAT} initialMessages={[QUESTION, ANSWER]} />);
    const user = await ask("¿Y después?");
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Divide.")).toBeTruthy();
    expect(screen.getAllByText("¿Y después?")).toHaveLength(1);
    expect(screen.getByText(/te quedan 28 mensajes/i)).toBeTruthy();
    expect(actions.sendAction.mock.calls.map((call) => call[4])).toEqual([undefined, "m1"]);
  });

  it("is not looked for when the student writes another one", async () => {
    actions.sendAction.mockResolvedValue(lost);
    renderApp(<ChatScreen {...CHAT} />);
    const user = await ask("Una");
    await screen.findByRole("alert");
    await user.type(composer(), " distinta");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(actions.sendAction.mock.calls.map((call) => call[4])).toEqual([undefined, undefined]);
  });
});

describe("the Enter key", () => {
  const sendsWith = async (coarse: boolean) => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({ matches: coarse && query.includes("coarse") }));
    actions.sendAction.mockResolvedValue({ ok: false, conversationId: "v1", code: "unknown" });
    renderApp(<ChatScreen {...CHAT} />);
    await userEvent.setup().type(composer(), "2x = 4{Enter}x = 2");
    return actions.sendAction.mock.calls.length;
  };
  it("sends with a keyboard", async () => expect(await sendsWith(false)).toBe(1));
  it("starts a new line on a touch screen", async () => {
    expect(await sendsWith(true)).toBe(0);
    expect(composer().value).toBe("2x = 4\nx = 2");
  });
});
