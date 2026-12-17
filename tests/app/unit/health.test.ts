// @vitest-environment node
// The frontend's status answer, GET /health (spec 027 US3, contracts/health.md).
import { describe, expect, it } from "vitest";

import { healthReport } from "@/lib/health";

const COMMIT = "b837765e7712babd89ee89718fb7f074a986b3ba";
const HEALTHY = {
  environment: "staging",
  commit: COMMIT,
  missing: [],
  backendEnvironment: "staging",
  authReachable: true
} as const;

describe("healthReport", () => {
  it("is ok with nothing missing, the backend in the same environment and Auth reachable", () => {
    expect(healthReport(HEALTHY)).toEqual({
      status: "ok",
      environment: "staging",
      commit: COMMIT,
      backend: "ok",
      auth: "ok",
      missing: []
    });
  });

  it("027 US3 AS2: says the backend is in another environment", () => {
    const report = healthReport({ ...HEALTHY, backendEnvironment: "production" });
    expect(report.status).toBe("degraded");
    expect(report.backend).toBe("wrong_environment");
  });

  it("027 US3 AS2: says the backend or Auth does not answer", () => {
    const report = healthReport({ ...HEALTHY, backendEnvironment: null, authReachable: false });
    expect(report).toMatchObject({ status: "degraded", backend: "unreachable", auth: "unreachable" });
  });

  it("027 US3 AS2: names the missing settings", () => {
    const report = healthReport({ ...HEALTHY, missing: ["API_BASE_URL"] });
    expect(report).toMatchObject({ status: "degraded", missing: ["API_BASE_URL"] });
  });

  it("checks nothing external in demo mode", () => {
    const report = healthReport({ ...HEALTHY, environment: "demo", backendEnvironment: null, authReachable: false });
    expect(report).toEqual({ status: "ok", environment: "demo", commit: COMMIT, backend: null, auth: null, missing: [] });
  });

  it("027 US3 AS5: has only the contract's keys, so no URL, key or error text", () => {
    expect(Object.keys(healthReport({ ...HEALTHY, commit: null })).sort()).toEqual([
      "auth",
      "backend",
      "commit",
      "environment",
      "missing",
      "status"
    ]);
  });
});
