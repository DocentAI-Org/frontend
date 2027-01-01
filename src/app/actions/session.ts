"use server";

import type { Route } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { getMe, updateLanguage } from "@/lib/api/me";
import { authFailure } from "@/lib/auth/failure";
import { ROLE_HOME, safeNext } from "@/lib/auth/home";
import { toAuthEmail } from "@/lib/auth/identifier";
import { PASSWORD_MAX, PASSWORD_MIN, RECOVERY_COOKIE } from "@/lib/auth/recovery";
import { createSupabase, getAccessToken } from "@/lib/auth/supabase";
import { env } from "@/lib/env";
import { LOCALE_COOKIE, type Locale, isLocale } from "@/i18n/locales";

const YEAR = 60 * 60 * 24 * 365;

async function setLocaleCookie(locale: Locale) {
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: YEAR, sameSite: "lax" });
}

export type SignInState = {
  error?: "invalid" | "missing" | "rate_limited" | "unavailable";
  /** What was typed, so the form keeps it after an error. Never the password. */
  identifier?: string;
};

export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const identifier = String(form.get("identifier") ?? "");
  const email = toAuthEmail(identifier, env.pseudonymEmailDomain);
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "missing", identifier };

  const supabase = await createSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const failure = authFailure(error);
    return { error: failure === "refused" ? "invalid" : failure, identifier };
  }

  const me = await getMe();
  if (!me.ok) return { error: "unavailable", identifier };
  // The language comes from the profile (spec 002 US1 AS5).
  await setLocaleCookie(me.data.preferred_language);
  redirect((safeNext(String(form.get("next") ?? "")) ?? ROLE_HOME[me.data.role]) as Route);
}

export async function signOut() {
  const supabase = await createSupabase();
  const { error } = await supabase.auth.signOut();
  // Without an answer the session would stay open here: close at least the one of this browser.
  if (error) await supabase.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

export type RecoveryState = { sent?: boolean; error?: "missing" | "code" | "rate_limited" | "unavailable"; email?: string };

export async function requestPasswordReset(_: RecoveryState, form: FormData): Promise<RecoveryState> {
  const typed = String(form.get("email") ?? "");
  const email = toAuthEmail(typed, env.pseudonymEmailDomain);
  if (!email) return { error: "missing", email: typed };
  // An account with a code has no mailbox. Said for any code, whether or not it exists.
  if (email.endsWith(`@${env.pseudonymEmailDomain}`)) return { error: "code", email: typed };
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/recovery` });
  // The same answer whether or not the account exists (no account enumeration): only an existing
  // one reaches the limit of emails, or has its address refused.
  if (!error || error.code === "over_email_send_rate_limit") return { sent: true };
  const failure = authFailure(error);
  return failure === "refused" ? { sent: true } : { error: failure, email: typed };
}

export type NewPasswordState = { error?: "length" | "mismatch" | "same" | "rejected" | "rate_limited" | "unavailable" };

const NEW_LINK = "/new-password?error=link" as Route;

/** Saves the password chosen after opening the link of the recovery email. */
export async function saveNewPassword(_: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const store = await cookies();
  if (!store.get(RECOVERY_COOKIE)) redirect(NEW_LINK);
  const password = String(form.get("password") ?? "");
  const length = [...password].length;
  if (length < PASSWORD_MIN || length > PASSWORD_MAX) return { error: "length" };
  if (password !== form.get("confirm")) return { error: "mismatch" };

  const supabase = await createSupabase();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const failure = authFailure(error);
    if (failure !== "refused" && error.status !== 401) return { error: failure };
    if (error.code === "same_password") return { error: "same" };
    if (error.status === 422) return { error: "rejected" };
    // The session of the link is gone.
    redirect(NEW_LINK);
  }
  store.delete(RECOVERY_COOKIE);
  redirect("/new-password?done=1" as Route);
}

/** Applies a language now and, for a signed-in user, saves it to their profile. */
export async function setLanguage(locale: string) {
  if (!isLocale(locale)) return;
  await setLocaleCookie(locale);
  if (await getAccessToken()) await updateLanguage(locale);
}
