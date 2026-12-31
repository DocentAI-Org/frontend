// @vitest-environment node
// Sign-in, sign-out and password recovery say what really happened (002 US1, 001 FR-040).
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, getMe, jar } = vi.hoisted(() => ({
  auth: {
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    exchangeCodeForSession: vi.fn()
  },
  getMe: vi.fn(),
  jar: new Map<string, string>()
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://app.example.org" }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name)
  })
}));
vi.mock("@/lib/auth/supabase", () => ({ createSupabase: async () => ({ auth }), getAccessToken: async () => "token" }));
vi.mock("@/lib/api/me", () => ({ getMe, updateLanguage: vi.fn() }));

import { requestPasswordReset, saveNewPassword, signIn, signOut } from "@/app/actions/session";
import { GET } from "@/app/auth/recovery/route";
import { RECOVERY_COOKIE } from "@/lib/auth/recovery";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const failure = (status: number | undefined, code?: string) => ({ error: { status, code } });
/** Where a redirect goes, from the error Next.js throws. */
const destination = (action: Promise<unknown>) =>
  action.then(
    () => null,
    (error: { digest: string }) => error.digest.split(";")[2]
  );

beforeEach(() => {
  vi.resetAllMocks();
  jar.clear();
});

describe("signIn", () => {
  const credentials = form({ identifier: "ana@example.org", password: "a-long-password" });

  it.each([
    [400, "invalid"],
    [429, "rate_limited"],
    [0, "unavailable"],
    [undefined, "unavailable"],
    [401, "unavailable"],
    [503, "unavailable"]
  ])("a failure with status %s is %s", async (status, error) => {
    auth.signInWithPassword.mockResolvedValue(failure(status));
    expect(await signIn({}, credentials)).toEqual({ error });
  });
});

describe("signOut", () => {
  it("closes the session of this browser even if the account service does not answer", async () => {
    auth.signOut.mockResolvedValueOnce(failure(0)).mockResolvedValueOnce(failure(0));
    expect(await destination(signOut())).toBe("/sign-in");
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: "local" });
  });
});

describe("requestPasswordReset", () => {
  it("sends the link to the recovery route", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    expect(await requestPasswordReset({}, form({ email: "ana@example.org" }))).toEqual({ sent: true });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("ana@example.org", { redirectTo: "https://app.example.org/auth/recovery" });
  });

  it.each([
    [0, undefined, "unavailable"],
    [undefined, undefined, "unavailable"],
    [503, undefined, "unavailable"],
    [429, "over_request_rate_limit", "rate_limited"]
  ])("never says it was sent after status %s %s", async (status, code, error) => {
    auth.resetPasswordForEmail.mockResolvedValue(failure(status, code));
    expect(await requestPasswordReset({}, form({ email: "ana@example.org" }))).toEqual({ error });
  });

  // Only an existing account reaches the limit of emails, so saying so would reveal it.
  it("does not reveal the account through the limit of emails", async () => {
    auth.resetPasswordForEmail.mockResolvedValue(failure(429, "over_email_send_rate_limit"));
    expect(await requestPasswordReset({}, form({ email: "ana@example.org" }))).toEqual({ sent: true });
  });

  it.each(["EST-7K3P9", "est-7k3p9@students.docentai.invalid"])("sends %s to their teacher without asking for an email", async (email) => {
    expect(await requestPasswordReset({}, form({ email }))).toEqual({ error: "code" });
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("the recovery link", () => {
  const open = async (query: string) => {
    const response = await GET(new Request(`https://app.example.org/auth/recovery${query}`));
    return response.headers.get("location");
  };

  it("opens the new password page, whatever else the link asks for", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: null });
    expect(await open("?code=abc&next=https://evil.example")).toBe("https://app.example.org/new-password");
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("abc");
    expect(jar.has(RECOVERY_COOKIE)).toBe(true);
  });

  it("says that a used, expired or incomplete link is no longer valid", async () => {
    auth.exchangeCodeForSession.mockResolvedValue(failure(404, "flow_state_not_found"));
    expect(await open("?code=abc")).toBe("https://app.example.org/new-password?error=link");
    expect(await open("?error=access_denied&error_code=otp_expired")).toBe("https://app.example.org/new-password?error=link");
    expect(jar.has(RECOVERY_COOKIE)).toBe(false);
  });

  it("does not blame the link when the account service does not answer", async () => {
    auth.exchangeCodeForSession.mockResolvedValue(failure(0));
    expect(await open("?code=abc")).toBe("https://app.example.org/new-password?error=unavailable");
  });
});

describe("saveNewPassword", () => {
  const save = (password: string, confirm = password) => saveNewPassword({}, form({ password, confirm }));
  const GOOD = "una-clave-larga";

  beforeEach(() => void jar.set(RECOVERY_COOKIE, "1"));

  it("checks the length and that both match", async () => {
    expect(await save("x".repeat(11))).toEqual({ error: "length" });
    expect(await save("x".repeat(129))).toEqual({ error: "length" });
    expect(await save(GOOD, "otra-clave-larga")).toEqual({ error: "mismatch" });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("only works after opening the link of the email", async () => {
    jar.clear();
    expect(await destination(save(GOOD))).toBe("/new-password?error=link");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("saves it once", async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    expect(await destination(save(GOOD))).toBe("/new-password?done=1");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: GOOD });
    expect(jar.has(RECOVERY_COOKIE)).toBe(false);
  });

  it.each([
    [422, "same_password", "same"],
    [422, "weak_password", "rejected"],
    [422, "validation_failed", "rejected"],
    [429, "over_request_rate_limit", "rate_limited"],
    [0, undefined, "unavailable"]
  ])("explains %s %s", async (status, code, error) => {
    auth.updateUser.mockResolvedValue(failure(status, code));
    expect(await save(GOOD)).toEqual({ error });
  });

  it("asks for another link when the session is gone", async () => {
    auth.updateUser.mockResolvedValue(failure(400));
    expect(await destination(save(GOOD))).toBe("/new-password?error=link");
  });
});
