// Pages and notices of the student's area say what is true, and lead somewhere.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { api, router } = vi.hoisted(() => ({
  api: { listSubmissions: vi.fn(), reviewAction: vi.fn(), getConsent: vi.fn(), getConsentHistory: vi.fn(), revokeConsent: vi.fn() },
  router: { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => router,
  usePathname: () => "/student/courses",
  useSearchParams: () => new URLSearchParams("tag=t1")
}));
vi.mock("next-intl/server", async () => {
  const { createFormatter, createTranslator } = await import("next-intl");
  const { default: messages } = await import("../../../messages/es.json");
  return {
    getLocale: async () => "es",
    getFormatter: async () => createFormatter({ locale: "es", timeZone: "Europe/Madrid" }),
    getTranslations: async (namespace?: never) => createTranslator({ locale: "es", messages, namespace })
  };
});
// An async Server Component inside another cannot be rendered here.
vi.mock("@/components/ListFooter", () => ({ ListFooter: () => null }));
vi.mock("@/lib/api/exercises", () => ({ listSubmissions: api.listSubmissions }));
vi.mock("@/lib/api/consent", () => ({ getConsent: api.getConsent, getConsentHistory: api.getConsentHistory, revokeConsent: api.revokeConsent }));
vi.mock("@/lib/api/chat", () => ({ getAllowance: vi.fn() }));
vi.mock("@/app/(student)/(consented)/student/courses/[id]/exercises/[submissionId]/actions", () => ({ reviewAction: api.reviewAction }));

import { PastExercises } from "@/app/(student)/(consented)/student/courses/[id]/exercise/PastExercises";
import { RepeatedMistakeNotice } from "@/app/(student)/(consented)/student/courses/[id]/exercises/[submissionId]/RepeatedMistakeNotice";
import ConsentPage from "@/app/(student)/student/consent/page";
import { revokeConsentAction } from "@/app/(student)/student/profile/actions";
import { AccountMenu } from "@/components/AccountMenu";
import { NextStepsList } from "@/components/NextSteps";
import { NoMatches } from "@/components/NoMatches";
import { forgetDismissed } from "@/lib/dismissed";

import { renderApp } from "./render-app";

beforeEach(() => vi.resetAllMocks());
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("past exercises", () => {
  const exercise = {
    id: "s1",
    problem_statement: "Resuelve 2x = 4",
    verdict: "incorrect",
    created_at: "2026-11-02T10:00:00Z",
    correction: { text: "Divide entre 2.", reviewed_at: "2026-11-03T10:00:00Z" }
  };

  it("lists each one with its result, date and the teacher's review", async () => {
    api.listSubmissions.mockResolvedValue({ ok: true, data: { items: [exercise, { ...exercise, id: "s2", correction: null }], total: 2 } });
    renderApp(await PastExercises({ courseId: "c1", params: {} }));

    const [first, second] = screen.getAllByRole("listitem");
    expect(screen.getAllByRole("link", { name: "Resuelve 2x = 4" })[0].getAttribute("href")).toBe("/student/courses/c1/exercises/s1");
    expect(first.textContent).toMatch(/Incorrecta.*2 de noviembre de 2026.*Revisado por tu profesor\/a/);
    expect(second.textContent).not.toMatch(/Revisado/);
  });

  it("says when there are none yet", async () => {
    api.listSubmissions.mockResolvedValue({ ok: true, data: { items: [], total: 0 } });
    renderApp(await PastExercises({ courseId: "c1", params: {} }));
    expect(screen.getByText(/todavía no has enviado ningún ejercicio/i)).toBeTruthy();
  });
});

describe("the notice of a repeated mistake", () => {
  const props = { courseId: "c1", submissionId: "s1", count: 3, days: 30, pattern: "Signos", errorType: "procedural", topic: "Signos" };
  const notice = () => screen.queryByRole("region", { name: /este error te ha salido 3 veces/i });
  const dismissed = () => {
    renderApp(<RepeatedMistakeNotice {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Ahora no" }));
    cleanup();
  };

  it("shows again when the student comes to review it", () => {
    dismissed();
    renderApp(<RepeatedMistakeNotice {...props} />);
    expect(notice()).toBeNull();
    cleanup();
    renderApp(<RepeatedMistakeNotice {...props} asked />);
    expect(notice()).toBeTruthy();
  });

  it("is not hidden for the next student who signs in in the same tab", () => {
    dismissed();
    forgetDismissed();
    renderApp(<RepeatedMistakeNotice {...props} />);
    expect(notice()).toBeTruthy();
  });

  it.each([
    [{ code: "daily_limit_reached", resetsAt: "2026-11-03T23:00:00Z" }, /mensajes de hoy/i],
    [{ code: "course_limit_reached", period: "week", resetsAt: "2026-11-08T23:00:00Z" }, /mensajes de esta semana.*9 de noviembre/i],
    [{ code: "course_limit_reached", period: "course" }, /mensajes de este curso.*habla con tu profesor/i]
  ])("names the limit that was reached: %o", async (result, text) => {
    api.reviewAction.mockResolvedValue(result);
    renderApp(<RepeatedMistakeNotice {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver explicación" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(text));
  });
});

describe("next steps", () => {
  const none = { steps: [], provisional: true } as never;

  it("says nothing about topics in a course without them", async () => {
    expect(await NextStepsList({ nextSteps: none, taxonomy: null, audience: "student", hasTopics: false })).toBeNull();
    render(await NextStepsList({ nextSteps: none, taxonomy: null, audience: "student", hasTopics: true }));
    expect(screen.getByText(/dominas todos los temas/i)).toBeTruthy();
  });
});

describe("consent", () => {
  beforeEach(() => {
    api.getConsent.mockResolvedValue({ ok: true, data: { given: true, given_at: "2026-11-02T10:00:00Z" } });
    api.getConsentHistory.mockResolvedValue({ ok: true, data: [] });
  });
  const open = async (params: Record<string, string>) => renderApp(await ConsentPage({ searchParams: Promise.resolve(params) }));

  it("shows what was accepted, without asking again", async () => {
    await open({ view: "1" });
    expect(screen.getByRole("heading", { level: 1, name: "Lo que aceptaste" })).toBeTruthy();
    expect(screen.getByText("Qué se guarda")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("link", { name: "Volver" }).getAttribute("href")).toBe("/student/profile");
  });

  it("keeps where the student was going when giving it again", async () => {
    api.getConsent.mockResolvedValue({ ok: true, data: { given: false, given_at: null } });
    api.getConsentHistory.mockResolvedValue({ ok: true, data: [{ action: "revoked", created_at: "2026-11-02T10:00:00Z" }] });
    await open({ next: "/student/courses/c1/exercise" });
    expect(screen.getByRole("link", { name: /volver a dar/i }).getAttribute("href")).toBe(
      "/student/consent?step=1&next=%2Fstudent%2Fcourses%2Fc1%2Fexercise"
    );
  });

  it("says when it could not be withdrawn", async () => {
    api.revokeConsent.mockResolvedValue({ ok: false, code: "api_unreachable" });
    await expect(revokeConsentAction()).rejects.toMatchObject({ digest: expect.stringContaining("/student/profile?done=error:api_unreachable") });
  });
});

it("closes the account menu after choosing a page", () => {
  render(
    <AccountMenu label="Menú">
      <a href="#profile">Perfil</a>
    </AccountMenu>
  );
  const menu = screen.getByRole("group") as HTMLDetailsElement;
  menu.open = true;
  fireEvent.click(screen.getByRole("link", { name: "Perfil" }));
  expect(menu.open).toBe(false);
});

it("does not quote an empty search when only a filter is on", () => {
  renderApp(<NoMatches q="" />);
  expect(screen.queryByText(/«»/)).toBeNull();
  expect(screen.getByText("No hay nada con estos filtros")).toBeTruthy();
});
