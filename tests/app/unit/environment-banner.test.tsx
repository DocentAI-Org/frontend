// The notice on every page of the demo and of staging (spec 027 US4, research R6).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import es from "../../../messages/es.json";

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => (key: string) => `${namespace}.${key}`
}));

const { EnvironmentBanner } = await import("@/components/EnvironmentBanner");

describe("EnvironmentBanner", () => {
  afterEach(cleanup);

  it("027 US4 AS1: shows the staging notice", async () => {
    render(await EnvironmentBanner({ kind: "staging" }));

    const banner = screen.getByText("common.environment.staging").closest("p");
    expect(banner?.getAttribute("data-component")).toBe("EnvironmentBanner");
  });

  it("027 US4 AS3: shows the demo notice in demo mode", async () => {
    render(await EnvironmentBanner({ kind: "demo" }));

    expect(screen.getByText("common.environment.demo")).toBeTruthy();
  });

  it("027 US4 AS4: is plain text, never focusable", async () => {
    const { container } = render(await EnvironmentBanner({ kind: "staging" }));

    expect(container.querySelector("a, button, [tabindex]")).toBeNull();
  });

  it("027 US4 AS1: has the staging notice in Spanish and English", () => {
    expect(es.common.environment.staging).toMatch(/entorno de pruebas/i);
    expect(en.common.environment.staging).toMatch(/test environment/i);
  });
});
