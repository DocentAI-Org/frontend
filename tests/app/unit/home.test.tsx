// The home page sends each user to their role's home, and never bounces between "/" and the sign-in
// form while the API is down.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getMe = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/me", () => ({ getMe }));
vi.mock("@/app/actions/session", () => ({ signOut: vi.fn() }));
vi.mock("@/components/PublicFrame", () => ({ PublicFrame: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/ErrorState", () => ({ ErrorState: ({ code }: { code: string }) => <p>{code}</p> }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

const { default: Home } = await import("@/app/page");

describe("home page", () => {
  afterEach(cleanup);

  it("sends the user to their role's home", async () => {
    getMe.mockResolvedValue({ ok: true, data: { role: "student" } });
    await expect(Home()).rejects.toThrow("NEXT_REDIRECT");
  });

  it("shows the error, with a way to sign out, when the user cannot be read", async () => {
    getMe.mockResolvedValue({ ok: false, code: "api_unreachable", status: 0 });
    render(await Home());
    expect(screen.getByText("api_unreachable")).toBeTruthy();
    expect(screen.getByRole("button", { name: "signOut" })).toBeTruthy();
  });
});
