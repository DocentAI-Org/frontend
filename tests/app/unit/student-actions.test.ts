// What the student's server actions do when a sending was cut off, and with a pasted invitation.
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  createConversation: vi.fn(),
  getConversation: vi.fn(),
  getCourseAllowance: vi.fn(),
  listConversations: vi.fn(),
  retryMessage: vi.fn(),
  sendMessage: vi.fn(),
  acknowledgeDisclosure: vi.fn(),
  joinCourse: vi.fn(),
  listSubmissions: vi.fn(),
  submitExercise: vi.fn(),
  getReview: vi.fn(),
  requestReview: vi.fn()
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/api/chat", () => api);
vi.mock("@/lib/api/courses", () => api);
vi.mock("@/lib/api/exercises", () => api);
vi.mock("next/navigation", () => import("./redirect-mock"));

import { sendAction } from "@/app/(student)/(consented)/student/courses/[id]/actions";
import { submitAction } from "@/app/(student)/(consented)/student/courses/[id]/exercise/actions";
import { reviewAction } from "@/app/(student)/(consented)/student/courses/[id]/exercises/[submissionId]/actions";
import { joinAction } from "@/app/(student)/(consented)/student/join/actions";

import { formOf, redirectOf } from "./helpers";
import { ALLOWANCE, QUESTION } from "./render-app";

const ok = (data: unknown) => ({ ok: true, data });
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

beforeEach(() => {
  for (const call of Object.values(api)) call.mockReset();
  api.getCourseAllowance.mockResolvedValue(ok(ALLOWANCE));
  api.createConversation.mockResolvedValue(ok({ id: "new" }));
  api.sendMessage.mockResolvedValue(ok({}));
  api.submitExercise.mockResolvedValue(ok({ id: "new" }));
  api.requestReview.mockResolvedValue(ok({}));
});

describe("a question sent again after a lost connection", () => {
  const conversation = (created_at: string) => ok({ messages: [{ ...QUESTION, id: "m9", text: "Hola", created_at }] });

  it("is not sent twice, even if it opened the conversation", async () => {
    api.listConversations.mockResolvedValue(ok({ items: [{ id: "v7" }] }));
    api.getConversation.mockResolvedValue(conversation(minutesAgo(1)));
    const result = await sendAction("c1", null, "Hola", false, "");
    expect(result).toMatchObject({ ok: true, conversationId: "v7", found: [{ id: "m9" }] });
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it.each([
    ["it had not arrived", "m9", minutesAgo(1)],
    ["the one there is from another day", "", minutesAgo(60 * 24)]
  ])("is sent when %s", async (_, lastSeen, created) => {
    api.getConversation.mockResolvedValue(conversation(created));
    await sendAction("c1", "v1", "Hola", false, lastSeen);
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("is not looked for the first time", async () => {
    await sendAction("c1", "v1", "Hola", false);
    expect(api.getConversation).not.toHaveBeenCalled();
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("an exercise sent again after a lost connection", () => {
  const past = (created_at: string) => ok({ items: [{ id: "s1", problem_statement: "2x = 4", worked_answer: "x = 2", created_at }], total: 1 });

  it("opens the feedback it already has", async () => {
    api.listSubmissions.mockResolvedValue(past(minutesAgo(1)));
    expect((await redirectOf(submitAction("c1", "2x = 4", "x = 2", true))).pathname).toBe("/student/courses/c1/exercises/s1");
    expect(api.submitExercise).not.toHaveBeenCalled();
  });

  it("is sent if it had not arrived", async () => {
    api.listSubmissions.mockResolvedValue(past(minutesAgo(1)));
    expect((await redirectOf(submitAction("c1", "2x = 4", "x = 3", true))).pathname).toBe("/student/courses/c1/exercises/new");
  });
});

describe("the review of a mistake", () => {
  it("opens the one there is without asking for another", async () => {
    api.getReview.mockResolvedValue(ok({ kind: "no_source" }));
    await redirectOf(reviewAction("c1", "s1", false));
    expect(api.requestReview).not.toHaveBeenCalled();
  });

  it("asks for another only when the student wants it", async () => {
    await redirectOf(reviewAction("c1", "s1", false, true));
    expect(api.requestReview).toHaveBeenCalledTimes(1);
  });
});

describe("joining a course", () => {
  it("takes the code out of a pasted link", async () => {
    api.joinCourse.mockResolvedValue(ok({ id: "c1" }));
    await redirectOf(joinAction({}, formOf({ code: " https://docentai.example.org/join/ALG-7K3P?x=1 " })));
    expect(api.joinCourse).toHaveBeenCalledWith("ALG-7K3P");
  });

  it("says that the code does not exist when the API finds it malformed", async () => {
    api.joinCourse.mockResolvedValue({ ok: false, code: "validation_error" });
    expect(await joinAction({}, formOf({ code: "x".repeat(40) }))).toMatchObject({ error: "class_code_invalid" });
  });
});
