// @vitest-environment node
// The check after each deployment (spec 027 US3, research R5).
import { describe, expect, it } from "vitest";

import { main, verdict, waitForDeployment } from "../../../scripts/check-deployment.mts";

const COMMIT = "b837765e7712babd89ee89718fb7f074a986b3ba";
const EXPECTED = { environment: "staging", commit: COMMIT };
const OK = { status: "ok", environment: "staging", commit: COMMIT, backend: "ok", auth: "ok", missing: [] };
const URL_ = "https://docentai-abc123.vercel.app";

describe("verdict", () => {
  it("027 US3 AS1: passes on the sign-in page, status ok, the expected environment and commit", () => {
    expect(verdict(200, OK, EXPECTED)).toEqual([]);
  });

  it("027 US3 AS1: names a sign-in page that does not answer", () => {
    expect(verdict(500, OK, EXPECTED)).toEqual(["sign-in: HTTP 500"]);
    expect(verdict(null, OK, EXPECTED)).toEqual(["sign-in: no answer"]);
  });

  it("027 US3 AS2: names a health that does not answer", () => {
    expect(verdict(200, null, EXPECTED)).toEqual(["health: no answer"]);
  });

  it("027 US3 AS2: names the backend, Auth and missing settings that are not ok", () => {
    const health = { ...OK, status: "degraded", backend: "unreachable", auth: "unreachable", missing: ["API_BASE_URL"] };
    expect(verdict(200, health, EXPECTED)).toEqual([
      "backend: unreachable",
      "auth: unreachable",
      "missing: API_BASE_URL"
    ]);
  });

  it("027 US3 AS2: names demo mode or a missing APP_ENVIRONMENT as the wrong environment", () => {
    expect(verdict(200, { ...OK, environment: "demo", backend: null, auth: null }, EXPECTED)).toEqual([
      "environment: demo (expected staging)"
    ]);
    expect(verdict(200, { ...OK, environment: "development" }, EXPECTED)).toEqual([
      "environment: development (expected staging)"
    ]);
  });

  it("027 US3 AS1: names another commit", () => {
    expect(verdict(200, { ...OK, commit: null }, EXPECTED)).toEqual([`commit: unknown (expected ${COMMIT})`]);
  });
});

/** A fake network answering each round from `rounds` (the last one repeats) and a fake clock. */
function fakes(rounds: { signIn: number | null; health: object | null }[]) {
  let round = 0;
  let clock = 0;
  const requested: string[] = [];
  const fetch = async (input: string | URL) => {
    const url = String(input);
    requested.push(url);
    const current = rounds[Math.min(round, rounds.length - 1)];
    if (url.endsWith("/sign-in")) {
      if (current.signIn === null) throw new TypeError("fetch failed");
      return new Response("<html></html>", { status: current.signIn });
    }
    if (current.health === null) throw new TypeError("fetch failed");
    return Response.json(current.health);
  };
  const sleep = async (ms: number) => {
    clock += ms;
    round += 1;
  };
  const logged: string[] = [];
  return { fetch, sleep, now: () => clock, log: (line: string) => logged.push(line), requested, logged };
}

describe("waitForDeployment", () => {
  it("027 US3 AS3: waits while the backend is still deploying, then passes", async () => {
    const deps = fakes([
      { signIn: 200, health: { ...OK, status: "degraded", backend: "unreachable" } },
      { signIn: 200, health: OK }
    ]);
    const problems = await waitForDeployment({ url: URL_, ...EXPECTED, timeoutMs: 300_000, intervalMs: 10_000 }, deps);
    expect(problems).toEqual([]);
    expect(deps.requested).toContain(`${URL_}/health`);
    expect(deps.requested).toContain(`${URL_}/sign-in`);
  });

  it("027 US3 AS3: gives up after the timeout with what was last not ok", async () => {
    const deps = fakes([{ signIn: null, health: null }]);
    const problems = await waitForDeployment({ url: URL_, ...EXPECTED, timeoutMs: 30_000, intervalMs: 10_000 }, deps);
    expect(problems).toEqual(["sign-in: no answer", "health: no answer"]);
    expect(deps.now()).toBeLessThanOrEqual(30_000);
  });
});

describe("main", () => {
  it("exits 0 when the deployment is ready", async () => {
    const deps = fakes([{ signIn: 200, health: OK }]);
    expect(await main([URL_, COMMIT, "staging"], deps)).toBe(0);
  });

  it("exits 1 and prints the problems when it is not", async () => {
    const deps = fakes([{ signIn: 200, health: { ...OK, environment: "development" } }]);
    expect(await main([URL_, COMMIT, "staging", "--timeout", "20"], deps)).toBe(1);
    expect(deps.logged.join("\n")).toContain("environment: development (expected staging)");
  });

  it("exits 2 on wrong arguments", async () => {
    const deps = fakes([{ signIn: 200, health: OK }]);
    expect(await main([URL_], deps)).toBe(2);
    expect(await main([URL_, COMMIT, "demo"], deps)).toBe(2);
  });
});
