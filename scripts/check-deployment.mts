// The check after each Vercel deployment of staging or production (spec 027 US3, research R5).
// Polls the deployment's sign-in page and /health until they show the expected environment and
// commit with everything ok, or the timeout passes.
//
//   node scripts/check-deployment.mts <deployment-url> <commit> <staging|production> [--timeout <seconds>]
//
// Exits 0 when ready, 1 with what was last not ok, 2 on wrong arguments.
import { fileURLToPath } from "node:url";

type Health = {
  status?: string;
  environment?: string;
  commit?: string | null;
  backend?: string | null;
  auth?: string | null;
  missing?: string[];
};

type Expected = { environment: string; commit: string };

type Deps = {
  fetch: (input: string) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  log: (line: string) => void;
};

const ENVIRONMENTS = ["staging", "production"];
const INTERVAL_MS = 10_000;
const DEFAULT_TIMEOUT_S = 300;

/** What is not ok, from the sign-in page's status and /health's body; empty when ready. */
export function verdict(signInStatus: number | null, health: Health | null, expected: Expected): string[] {
  const problems: string[] = [];
  if (signInStatus === null) problems.push("sign-in: no answer");
  else if (signInStatus !== 200) problems.push(`sign-in: HTTP ${signInStatus}`);
  if (health === null) {
    problems.push("health: no answer");
    return problems;
  }
  if (health.environment !== expected.environment) {
    problems.push(`environment: ${health.environment ?? "unknown"} (expected ${expected.environment})`);
  }
  if (health.commit !== expected.commit) {
    problems.push(`commit: ${health.commit ?? "unknown"} (expected ${expected.commit})`);
  }
  for (const field of ["backend", "auth"] as const) {
    const value = health[field];
    if (value !== "ok" && value !== null && value !== undefined) problems.push(`${field}: ${value}`);
  }
  if (health.missing?.length) problems.push(`missing: ${health.missing.join(", ")}`);
  if (!problems.length && health.status !== "ok") problems.push(`status: ${health.status ?? "unknown"}`);
  return problems;
}

async function signInStatus(url: string, deps: Deps): Promise<number | null> {
  try {
    return (await deps.fetch(`${url}/sign-in`)).status;
  } catch {
    return null;
  }
}

async function readHealth(url: string, deps: Deps): Promise<Health | null> {
  try {
    const response = await deps.fetch(`${url}/health`);
    return response.ok ? ((await response.json()) as Health) : null;
  } catch {
    return null;
  }
}

/** Polls until the deployment is ready (returns []) or the timeout passes (the last problems). */
export async function waitForDeployment(
  { url, timeoutMs, intervalMs, ...expected }: Expected & { url: string; timeoutMs: number; intervalMs: number },
  deps: Deps
): Promise<string[]> {
  const deadline = deps.now() + timeoutMs;
  for (;;) {
    const [status, health] = await Promise.all([signInStatus(url, deps), readHealth(url, deps)]);
    const problems = verdict(status, health, expected);
    if (!problems.length || deps.now() + intervalMs > deadline) return problems;
    deps.log(`Not ready yet: ${problems.join("; ")}`);
    await deps.sleep(intervalMs);
  }
}

export async function main(argv: string[], deps: Deps): Promise<number> {
  const [url, commit, environment, flag, seconds] = argv;
  const timeoutS = flag === "--timeout" ? Number(seconds) : DEFAULT_TIMEOUT_S;
  const base = URL.canParse(url) ? new URL(url).origin : null;
  if (!base || !commit || !ENVIRONMENTS.includes(environment) || !Number.isFinite(timeoutS) || timeoutS <= 0) {
    deps.log("Usage: check-deployment.mts <deployment-url> <commit> <staging|production> [--timeout <seconds>]");
    return 2;
  }
  const problems = await waitForDeployment(
    { url: base, commit, environment, timeoutMs: timeoutS * 1000, intervalMs: INTERVAL_MS },
    deps
  );
  if (problems.length) {
    deps.log(`The ${environment} deployment is not ready after ${timeoutS} s:`);
    for (const problem of problems) deps.log(`  - ${problem}`);
    return 1;
  }
  deps.log(`The ${environment} deployment answers with commit ${commit}, its backend and Auth.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), {
    fetch: (input) => fetch(input, { redirect: "manual", signal: AbortSignal.timeout(10_000) }),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
    log: (line) => console.log(line)
  });
}
