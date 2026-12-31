import { beforeEach, describe, expect, it, vi } from "vitest";

import { formOf, redirectOf } from "./helpers";

const FAILED = { ok: false, code: "api_unreachable", status: 0 };
const admin = vi.hoisted(() => ({
  createPseudonymousStudents: vi.fn(),
  createQuestionnaire: vi.fn(),
  createTeacher: vi.fn(),
  deleteQuestionnaire: vi.fn(),
  eraseStudent: vi.fn(),
  updateQuestionnaire: vi.fn(),
  createStudyCredential: vi.fn(),
  deleteStudyCredential: vi.fn(),
  updateStudyAISettings: vi.fn(),
  updateStudyCredential: vi.fn(),
  updateStudyCriteria: vi.fn()
}));
const ai = vi.hoisted(() => ({ createOwnCredential: vi.fn(), deleteOwnCredential: vi.fn(), testCourseAI: vi.fn(), updateCourseAISettings: vi.fn() }));
const me = vi.hoisted(() => ({ createCourseTag: vi.fn(), deleteCourseTag: vi.fn(), setCourseTag: vi.fn(), updateCourseTag: vi.fn() }));
vi.mock("@/lib/api/admin", () => admin);
vi.mock("@/lib/api/ai", () => ai);
vi.mock("@/lib/api/me", () => me);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => import("./redirect-mock"));

import {
  deleteQuestionnaireAction,
  deleteStudyCredentialAction,
  eraseStudentAction,
  saveOfferedModelsAction,
  setQuestionnaireStatusAction
} from "@/app/(admin)/admin/actions";
import { deleteOwnCredentialAction } from "@/app/(teacher)/teacher/courses/[id]/ai/actions";
import { deleteTagAction } from "@/app/actions/tags";

beforeEach(() => {
  for (const mock of [...Object.values(admin), ...Object.values(ai), ...Object.values(me)]) mock.mockReset().mockResolvedValue(FAILED);
});

describe("a change that was not made is reported", () => {
  it.each([
    ["questionnaire status", setQuestionnaireStatusAction, "/admin/questionnaires"],
    ["questionnaire deletion", deleteQuestionnaireAction, "/admin/questionnaires"],
    ["study key deletion", deleteStudyCredentialAction, "/admin/ai-providers"],
    ["own key deletion", deleteOwnCredentialAction.bind(null, "c1"), "/teacher/courses/c1/ai"]
  ])("%s", async (_name, action, path) => {
    const url = await redirectOf(action(formOf({ id: "x" })));
    expect(url.pathname + url.search).toBe(`${path}?error=api_unreachable`);
  });

  it("offered models and tag deletion", async () => {
    expect(await saveOfferedModelsAction("k1", ["m1"])).toEqual({ ok: false, code: "api_unreachable" });
    expect(await deleteTagAction(formOf({ tag_id: "t1" }))).toEqual({ ok: false, error: "failed" });
  });
});

describe("erasing a student", () => {
  const form = () => formOf({ id: "s1", name: "EST-1", confirm: "est-1", list: "q=EST-1&role=student&shown=40" });

  it("goes back to the filtered list, without the search that names them", async () => {
    admin.eraseStudent.mockResolvedValue({ ok: true, data: { courses: 1 } });
    const { searchParams } = await redirectOf(eraseStudentAction(form()));
    expect(searchParams.get("role")).toBe("student");
    expect(searchParams.get("shown")).toBe("40");
    expect(searchParams.get("erased")).toBe("1");
    expect(searchParams.has("q")).toBe(false);
  });

  it("keeps the whole list when it fails", async () => {
    expect((await redirectOf(eraseStudentAction(form()))).search).toBe("?q=EST-1&role=student&shown=40&erase_error=api_unreachable");
  });
});
