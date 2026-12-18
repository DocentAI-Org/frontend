import type { AppEnvironment } from "@/lib/env";

/** The body of GET /health (spec 027, contracts/health.md). */
export type HealthReport = {
  status: "ok" | "degraded";
  environment: AppEnvironment;
  commit: string | null;
  backend: "ok" | "wrong_environment" | "unreachable" | null;
  auth: "ok" | "unreachable" | null;
  missing: string[];
};

type Inputs = {
  environment: AppEnvironment;
  commit: string | null;
  missing: readonly string[];
  /** The environment the backend's /v1/health reported; null when it did not answer. */
  backendEnvironment: string | null;
  authReachable: boolean;
};

/** Only enums, the commit and setting names: never a URL, key or error text (US3 AS5). */
export function healthReport({ environment, commit, missing, backendEnvironment, authReachable }: Inputs): HealthReport {
  if (environment === "demo") {
    return { status: "ok", environment, commit, backend: null, auth: null, missing: [] };
  }
  const backend =
    backendEnvironment === null ? "unreachable" : backendEnvironment === environment ? "ok" : "wrong_environment";
  const auth = authReachable ? "ok" : "unreachable";
  const status = missing.length === 0 && backend === "ok" && auth === "ok" ? "ok" : "degraded";
  return { status, environment, commit, backend, auth, missing: [...missing] };
}
