// Which deployments show a notice on every page (spec 027 US4, US2 AS3, research R6).
import { describe, expect, it } from "vitest";

import { environmentNotice } from "@/lib/environment-notice";

describe("environmentNotice", () => {
  it("027 US4 AS1: staging shows the staging notice", () => {
    expect(environmentNotice("staging")).toBe("staging");
  });

  it("027 US4 AS3: the demo shows the demo notice", () => {
    expect(environmentNotice("demo")).toBe("demo");
  });

  it("027 US4 AS2, US2 AS3: production and development show none", () => {
    expect(environmentNotice("production")).toBeNull();
    expect(environmentNotice("development")).toBeNull();
  });
});
