import "server-only";

import createClient from "openapi-fetch";

import { env } from "@/lib/env";

import type { components, paths } from "./schema";

// The backend checks its database, model and Storage one after another (several seconds).
const TIMEOUT_MS = 10_000;

/**
 * The environment the backend's /v1/health reports, or null when it does not answer in time
 * (spec 027, research R4). No token: health is public.
 */
export async function backendEnvironment(): Promise<components["schemas"]["Health"]["environment"] | null> {
  try {
    const client = createClient<paths>({ baseUrl: env.apiBaseUrl, cache: "no-store" });
    const { data } = await client.GET("/v1/health", { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return data?.environment ?? null;
  } catch {
    return null;
  }
}
