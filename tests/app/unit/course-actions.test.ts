import { beforeEach, describe, expect, it, vi } from "vitest";

import { formOf, redirectOf } from "./helpers";

const courses = vi.hoisted(() => ({ regenerateClassCode: vi.fn(), restoreStudent: vi.fn(), revokeStudent: vi.fn(), setClassCodeActive: vi.fn(), updateCourse: vi.fn(), createCourse: vi.fn() }));
const documents = vi.hoisted(() => ({ setFragmentExcluded: vi.fn() }));
const review = vi.hoisted(() => ({ removeFlag: vi.fn(), saveFlag: vi.fn() }));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/courses", () => courses);
vi.mock("@/lib/api/documents", () => documents);
vi.mock("@/lib/api/review", () => review);
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => import("./redirect-mock"));

import { createCourseAction, updateCourseAction } from "@/app/(teacher)/teacher/courses/actions";
import { restoreStudentAction, revokeStudentAction, setCodeActiveAction } from "@/app/(teacher)/teacher/courses/[id]/actions";
import { removeFlagAction } from "@/app/(teacher)/teacher/courses/[id]/conversations/actions";
import { toggleFragmentAction } from "@/app/(teacher)/teacher/courses/[id]/material/[documentId]/actions";

const FAILED = { ok: false, code: "api_unreachable", status: 0 };
const OK = { ok: true, data: undefined };

beforeEach(() => {
  for (const mock of [...Object.values(courses), ...Object.values(documents), ...Object.values(review), revalidatePath]) mock.mockReset();
});

describe("class code and students", () => {
  const form = () => formOf({ course_id: "c1", student_id: "s1", active: "false", list: "q=ana&shown=40" });

  it("say when the change was not made, and keep the list", async () => {
    courses.setClassCodeActive.mockResolvedValue(FAILED);
    courses.revokeStudent.mockResolvedValue(FAILED);
    for (const action of [setCodeActiveAction, revokeStudentAction]) {
      expect((await redirectOf(action(form()))).search).toBe("?q=ana&shown=40&error=api_unreachable");
    }
  });

  it("clear an earlier error once it works, and say who is in the course", async () => {
    courses.revokeStudent.mockResolvedValue(OK);
    courses.restoreStudent.mockResolvedValue(OK);
    expect((await redirectOf(revokeStudentAction(form()))).search).toBe("?q=ana&shown=40&done=removed");
    expect((await redirectOf(restoreStudentAction(form()))).search).toBe("?q=ana&shown=40&done=restored");
    expect(courses.restoreStudent).toHaveBeenCalledWith("c1", "s1");
  });
});

describe("a course's name and description", () => {
  it("marks the field that is wrong", async () => {
    const long = formOf({ name: "Álgebra", description: "x".repeat(501) });
    expect(await createCourseAction({}, long)).toMatchObject({ nameError: false, descriptionError: true });
    expect(await updateCourseAction("c1", formOf({ name: " ", description: "" }))).toMatchObject({ nameError: true, descriptionError: false });
    expect(courses.createCourse).not.toHaveBeenCalled();
    expect(courses.updateCourse).not.toHaveBeenCalled();
  });

  it("counts a line break once, as the field does", async () => {
    courses.updateCourse.mockResolvedValue(OK);
    const description = `${"x".repeat(249)}\n${"y".repeat(250)}`;
    const result = await updateCourseAction("c1", formOf({ name: "Álgebra", description: description.replaceAll("\n", "\r\n") }));
    expect(result.saved).toBeTypeOf("number");
    expect(courses.updateCourse).toHaveBeenCalledWith("c1", { name: "Álgebra", description });
  });
});

describe("excluding a fragment", () => {
  const form = (list: string) => formOf({ course_id: "c1", document_id: "d1", fragment_id: "f1", excluded: "true", list });

  it("says when it failed and keeps the search", async () => {
    documents.setFragmentExcluded.mockResolvedValue(FAILED);
    expect((await redirectOf(toggleFragmentAction(form("q=x")))).search).toBe("?q=x&error=api_unreachable");
  });

  it("stays in place when it works, or clears the earlier error", async () => {
    documents.setFragmentExcluded.mockResolvedValue(OK);
    await toggleFragmentAction(form("q=x"));
    expect(revalidatePath).toHaveBeenCalledOnce();
    expect((await redirectOf(toggleFragmentAction(form("q=x&error=unknown")))).search).toBe("?q=x");
  });
});

describe("removing a correction", () => {
  const form = (path: string) => formOf({ course_id: "c1", kind: "message", target_id: "m1", path, back: "/teacher/courses/c1/corrections" });
  const page = "/teacher/courses/c1/conversations/v1";

  it("says it was removed, not saved, and keeps the way back", async () => {
    review.removeFlag.mockResolvedValue(OK);
    const url = await redirectOf(removeFlagAction(form(page)));
    expect(url.pathname).toBe(page);
    expect(Object.fromEntries(url.searchParams)).toEqual({ back: "/teacher/courses/c1/corrections", removed: "1" });
  });

  it("says when it failed", async () => {
    review.removeFlag.mockResolvedValue(FAILED);
    expect((await redirectOf(removeFlagAction(form(page)))).searchParams.get("error")).toBe("api_unreachable");
  });

  it("only goes to a page of the course", async () => {
    review.removeFlag.mockResolvedValue(OK);
    expect((await redirectOf(removeFlagAction(form("https://evil.test/")))).pathname).toBe("/teacher/courses/c1/conversations");
  });
});
