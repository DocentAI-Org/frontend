// @vitest-environment node
// The deployment's environment, commit and missing settings (spec 027 FR-001, research R1, R3).
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { env, missingSettings } = await import("@/lib/env");

const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "API_BASE_URL"];

function configure(values: Record<string, string | undefined>) {
  for (const name of ["DEMO_MODE", "APP_ENVIRONMENT", "VERCEL_GIT_COMMIT_SHA", ...REQUIRED]) {
    vi.stubEnv(name, values[name]);
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("env.appEnvironment", () => {
  it("is development when APP_ENVIRONMENT is unset or unknown", () => {
    configure({});
    expect(env.appEnvironment).toBe("development");
    configure({ APP_ENVIRONMENT: "preview" });
    expect(env.appEnvironment).toBe("development");
  });

  it("is staging or production from APP_ENVIRONMENT", () => {
    configure({ APP_ENVIRONMENT: "staging" });
    expect(env.appEnvironment).toBe("staging");
    configure({ APP_ENVIRONMENT: "production" });
    expect(env.appEnvironment).toBe("production");
  });

  it("is demo whenever DEMO_MODE is on, whatever APP_ENVIRONMENT says", () => {
    configure({ DEMO_MODE: "on", APP_ENVIRONMENT: "production" });
    expect(env.appEnvironment).toBe("demo");
  });
});

describe("env.commit", () => {
  it("is the commit Vercel deployed, or null locally", () => {
    configure({ VERCEL_GIT_COMMIT_SHA: "b837765e7712babd89ee89718fb7f074a986b3ba" });
    expect(env.commit).toBe("b837765e7712babd89ee89718fb7f074a986b3ba");
    configure({});
    expect(env.commit).toBeNull();
  });
});

describe("missingSettings", () => {
  it("names the required settings that are unset", () => {
    configure({ NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co" });
    expect(missingSettings()).toEqual(["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "API_BASE_URL"]);
  });

  it("is empty when every required setting is set", () => {
    configure(Object.fromEntries(REQUIRED.map((name) => [name, "set"])));
    expect(missingSettings()).toEqual([]);
  });

  it("is empty in demo mode, which needs none of them", () => {
    configure({ DEMO_MODE: "on" });
    expect(missingSettings()).toEqual([]);
  });
});
