import { authReachable } from "@/lib/auth/health";
import { backendEnvironment } from "@/lib/api/health";
import { env, missingSettings } from "@/lib/env";
import { healthReport } from "@/lib/health";

export const dynamic = "force-dynamic";

/** Public status of this deployment, read by the check after each deployment (spec 027 US3). */
export async function GET() {
  const environment = env.appEnvironment;
  const demo = environment === "demo";
  const [backend, auth] = demo ? [null, false] : await Promise.all([backendEnvironment(), authReachable()]);
  const report = healthReport({
    environment,
    commit: env.commit,
    missing: missingSettings(),
    backendEnvironment: backend,
    authReachable: auth
  });
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
