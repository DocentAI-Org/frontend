import type { AppEnvironment } from "@/lib/env";

/** The notice every page shows: only the demo and staging have one (spec 027 R6). */
export function environmentNotice(environment: AppEnvironment): "demo" | "staging" | null {
  return environment === "demo" || environment === "staging" ? environment : null;
}
