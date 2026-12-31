import type { Route } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { authFailure } from "@/lib/auth/failure";
import { RECOVERY_COOKIE, RECOVERY_SECONDS } from "@/lib/auth/recovery";
import { createSupabase } from "@/lib/auth/supabase";

/** Why the link cannot be used, or null once its code has opened a session. */
async function openSession(code: string | null): Promise<"link" | "unavailable" | null> {
  if (!code) return "link";
  const { error } = await (await createSupabase()).auth.exchangeCodeForSession(code);
  if (!error) return null;
  return authFailure(error) === "refused" ? "link" : "unavailable";
}

/**
 * The link of the recovery email (001 FR-040): exchanges its one-time code for a session and opens
 * the new password page. It only ever goes there, whatever the link asks for.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const problem = await openSession(searchParams.get("code"));
  if (problem) redirect(`/new-password?error=${problem}` as Route);
  (await cookies()).set(RECOVERY_COOKIE, "1", {
    path: "/",
    maxAge: RECOVERY_SECONDS,
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:")
  });
  redirect("/new-password");
}
