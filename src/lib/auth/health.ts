import "server-only";

import { env } from "@/lib/env";

const TIMEOUT_MS = 3000;

/** Whether Supabase Auth answers with this deployment's URL and key (spec 027, research R4). */
export async function authReachable(): Promise<boolean> {
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      headers: { apikey: env.supabaseKey },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    return response.ok;
  } catch {
    return false;
  }
}
