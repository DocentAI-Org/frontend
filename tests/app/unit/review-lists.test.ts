import { beforeEach, describe, expect, it, vi } from "vitest";

const GET = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api/client", () => ({ request: (call: (api: unknown) => unknown) => call({ GET }) }));

import { listCourseFlags, listCourseSubmissions } from "@/lib/api/review";

const ALL = Array.from({ length: 250 }, (_, i) => ({ id: String(i) }));

beforeEach(() => {
  GET.mockReset().mockImplementation(async (_path: string, { params }: { params: { query: { limit: number; offset: number } } }) => {
    const { limit, offset } = params.query;
    return { ok: true, data: { items: ALL.slice(offset, offset + limit), total: ALL.length, limit, offset } };
  });
});

describe("exercises for review", () => {
  it("are filtered by the API, not by reading every page", async () => {
    await listCourseSubmissions("c1", { has_no_source: true, has_correction: true }, 20);
    expect(GET).toHaveBeenCalledTimes(1);
    expect(GET.mock.calls[0][1].params.query).toMatchObject({ has_no_source: true, has_correction: true, limit: 20 });
  });
});

describe("corrections", () => {
  it("are listed past the first hundred", async () => {
    const flags = await listCourseFlags("c1", 120);
    expect(flags.ok && flags.data.items.length).toBe(120);
  });
});
