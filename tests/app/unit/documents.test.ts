import { describe, expect, it } from "vitest";

import { isStuck } from "@/lib/documents";

const now = Date.parse("2026-11-20T10:00:00Z");

describe("isStuck", () => {
  it("is a document still processing after more than five minutes", () => {
    expect(isStuck({ processing_status: "processing", uploaded_at: "2026-11-20T09:54:00Z" }, now)).toBe(true);
    expect(isStuck({ processing_status: "processing", uploaded_at: "2026-11-20T09:56:00Z" }, now)).toBe(false);
    expect(isStuck({ processing_status: "ready", uploaded_at: "2026-11-20T09:00:00Z" }, now)).toBe(false);
  });
});
