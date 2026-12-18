import "server-only";

import { DEMO_ORIGIN, isDemo } from "@/lib/demo";

/** Where this deployment runs (spec 027, research R1): `demo` wins over APP_ENVIRONMENT. */
export type AppEnvironment = "development" | "staging" | "production" | "demo";

/** The settings the app needs outside demo mode. */
const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "API_BASE_URL"] as const;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name} (see .env.example).`);
  return value;
}

/** The names of the required settings that are unset; none in demo mode. */
export function missingSettings(): string[] {
  return isDemo() ? [] : REQUIRED.filter((name) => !process.env[name]);
}

export const env = {
  get supabaseUrl() {
    return isDemo() ? DEMO_ORIGIN : required("NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabaseKey() {
    return isDemo() ? "demo" : required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  },
  get apiBaseUrl() {
    return isDemo() ? DEMO_ORIGIN : required("API_BASE_URL");
  },
  get pseudonymEmailDomain() {
    return process.env.PSEUDONYM_EMAIL_DOMAIN ?? "students.docentai.invalid";
  },
  /** The study questionnaires card on "Mis cursos" (P4, specs/013): hidden unless "on". */
  get studyQuestionnaires() {
    return process.env.STUDY_QUESTIONNAIRES === "on";
  },
  get appEnvironment(): AppEnvironment {
    if (isDemo()) return "demo";
    const value = process.env.APP_ENVIRONMENT;
    return value === "staging" || value === "production" ? value : "development";
  },
  /** The commit Vercel deployed (research R3); null locally. */
  get commit(): string | null {
    return process.env.VERCEL_GIT_COMMIT_SHA || null;
  }
};
