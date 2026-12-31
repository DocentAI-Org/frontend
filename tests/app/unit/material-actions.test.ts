import { beforeEach, describe, expect, it, vi } from "vitest";

import { formOf, redirectOf } from "./helpers";

const api = vi.hoisted(() => ({ deleteDocument: vi.fn(), excludeDocument: vi.fn(), validateDocument: vi.fn() }));
vi.mock("@/lib/api/documents", () => api);
vi.mock("next/navigation", async () => {
  const { Redirect } = await import("./helpers");
  return {
    redirect: (url: string) => {
      throw new Redirect(url);
    }
  };
});

import { deleteAction, deleteReplaced, excludeAction, validateAction } from "@/app/(teacher)/teacher/courses/[id]/material/actions";

const form = () => formOf({ course_id: "c1", document_id: "d1", list: "q=tema&sort=name&shown=40" });
const FAILED = { ok: false, code: "api_unreachable", status: 0 };

describe("material actions", () => {
  beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()));

  it("report a document that could not be deleted", async () => {
    api.deleteDocument.mockResolvedValue(FAILED);
    expect((await redirectOf(deleteAction(form()))).searchParams.get("error")).toBe("api_unreachable");
    expect(await deleteReplaced("c1", "d1")).toEqual({ ok: false, code: "api_unreachable" });
  });

  it("take a replaced document that no longer exists as deleted", async () => {
    api.deleteDocument.mockResolvedValue({ ok: false, code: "not_found", status: 404 });
    expect(await deleteReplaced("c1", "d1")).toEqual({ ok: true });
  });

  it("go back to the list as it was", async () => {
    const done = { ok: true, data: { file_name: "a.md" } };
    api.validateDocument.mockResolvedValue(done);
    api.excludeDocument.mockResolvedValue(done);
    api.deleteDocument.mockResolvedValue({ ok: true });
    for (const action of [validateAction, excludeAction, deleteAction]) {
      const url = await redirectOf(action(form()));
      expect(url.search).toContain("q=tema&sort=name&shown=40");
      expect(url.searchParams.has("error")).toBe(false);
    }
  });
});
