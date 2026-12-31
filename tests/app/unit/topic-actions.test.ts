import { beforeEach, describe, expect, it, vi } from "vitest";

import { formOf, redirectOf } from "./helpers";

const api = vi.hoisted(() => ({
  createTopic: vi.fn(),
  deleteTopic: vi.fn(),
  renameTopic: vi.fn(),
  reorderTopics: vi.fn(),
  confirmAssignment: vi.fn(),
  createAssignment: vi.fn(),
  deleteAssignment: vi.fn()
}));
vi.mock("@/lib/api/topics", () => api);
vi.mock("next/navigation", () => import("./redirect-mock"));

import { deleteTopicAction } from "@/app/(teacher)/teacher/courses/[id]/topics/actions";
import { saveAssignmentsAction } from "@/app/(teacher)/teacher/courses/[id]/topics/assignment/actions";

beforeEach(() => Object.values(api).forEach((mock) => void mock.mockReset()));

it("says when a topic was not deleted", async () => {
  api.deleteTopic.mockResolvedValue({ ok: false, code: "api_unreachable" });
  expect((await redirectOf(deleteTopicAction(formOf({ course_id: "c1", topic_id: "t1" })))).searchParams.get("error")).toBe("api_unreachable");
});

describe("saving the topic of each section", () => {
  it("says what went wrong, and still saves the rest", async () => {
    api.createAssignment.mockResolvedValueOnce({ ok: false, code: "conflict" }).mockResolvedValueOnce({ ok: true });
    const form = formOf({ course_id: "c1", "topic:doc::A": "t1", "current:doc::A": "", "topic:doc::B": "t1", "current:doc::B": "" });
    form.append("key", "doc::A");
    form.append("key", "doc::B");
    expect((await redirectOf(saveAssignmentsAction(form))).search).toBe("?error=conflict");
    expect(api.createAssignment).toHaveBeenCalledTimes(2);
  });
});
