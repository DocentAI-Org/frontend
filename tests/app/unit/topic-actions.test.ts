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

import { deleteTopicAction, renameTopicAction } from "@/app/(teacher)/teacher/courses/[id]/topics/actions";
import { saveAssignmentsAction } from "@/app/(teacher)/teacher/courses/[id]/topics/assignment/actions";

beforeEach(() => Object.values(api).forEach((mock) => void mock.mockReset()));

it("says when a topic was not deleted", async () => {
  api.deleteTopic.mockResolvedValue({ ok: false, code: "api_unreachable" });
  expect((await redirectOf(deleteTopicAction(formOf({ course_id: "c1", topic_id: "t1" })))).searchParams.get("error")).toBe("api_unreachable");
});

it("says when a topic was renamed or deleted", async () => {
  api.renameTopic.mockResolvedValue({ ok: true });
  api.deleteTopic.mockResolvedValue({ ok: true });
  const form = formOf({ course_id: "c1", topic_id: "t1", name: "Derivadas" });
  expect((await redirectOf(renameTopicAction({}, form))).searchParams.get("renamed")).toBe("Derivadas");
  expect((await redirectOf(deleteTopicAction(form))).searchParams.get("deleted")).toBe("1");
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

  const suggested = (topic: string) => {
    const form = formOf({ course_id: "c1", "topic:doc::A": topic, "current:doc::A": "a1|suggested|t1" });
    form.append("key", "doc::A");
    return form;
  };

  it("saves the choice when its suggestion was replaced meanwhile", async () => {
    api.confirmAssignment.mockResolvedValue({ ok: false, code: "not_found" });
    api.createAssignment.mockResolvedValue({ ok: true });
    expect((await redirectOf(saveAssignmentsAction(suggested("t1")))).search).toBe("?saved=1");
    expect(api.createAssignment).toHaveBeenCalledWith("c1", { topic_id: "t1", document_id: "doc", section: "A" });
  });

  it("asks to check the new suggestions when the one removed was replaced", async () => {
    api.deleteAssignment.mockResolvedValue({ ok: false, code: "not_found" });
    expect((await redirectOf(saveAssignmentsAction(suggested("")))).search).toBe("?error=suggestions_changed");
  });
});
