import { beforeEach, describe, expect, it, vi } from "vitest";

const GET = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api/client", () => ({ request: (call: (api: unknown) => unknown) => call({ GET }) }));

import { listCourseFlags, listReviewedSubmissions } from "@/lib/api/review";

/** 250 exercises: only the two oldest have no source, and the oldest a correction. */
const ALL = Array.from({ length: 250 }, (_, i) => ({
  id: String(i),
  explanation_kind: i >= 248 ? "no_source" : "answer",
  flag: i === 249 ? { id: "f" } : null
}));

beforeEach(() => {
  GET.mockReset().mockImplementation(async (_path: string, { params }: { params: { query: { limit: number; offset: number } } }) => {
    const { limit, offset } = params.query;
    return { ok: true, data: { items: ALL.slice(offset, offset + limit), total: ALL.length, limit, offset } };
  });
});

describe("exercises for review", () => {
  it("finds what the filters ask for beyond the first page, with its total", async () => {
    const noSource = await listReviewedSubmissions("c1", { has_no_source: true }, 1);
    expect(noSource).toMatchObject({ ok: true, data: { total: 2, items: [{ id: "248" }] } });
    const corrected = await listReviewedSubmissions("c1", { has_correction: true }, 20);
    expect(corrected).toMatchObject({ ok: true, data: { total: 1, items: [{ id: "249" }] } });
  });

  it("reads only what is shown without those filters", async () => {
    expect(await listReviewedSubmissions("c1", {}, 20)).toMatchObject({ data: { total: 250 } });
    expect(GET).toHaveBeenCalledTimes(1);
  });
});

describe("corrections", () => {
  it("are listed past the first hundred", async () => {
    const flags = await listCourseFlags("c1", 120);
    expect(flags.ok && flags.data.items.length).toBe(120);
  });
});
