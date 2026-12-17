import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ModelFilter } from "@/components/ModelFilter";

import messages from "../../../messages/es.json";

function renderFilter(matching: number, onQueryChange = vi.fn()) {
  render(
    <NextIntlClientProvider locale="es" messages={messages}>
      <ModelFilter query="" onQueryChange={onQueryChange} matching={matching} />
    </NextIntlClientProvider>
  );
  return onQueryChange;
}

describe("ModelFilter (spec 026 FR-006)", () => {
  afterEach(cleanup);

  it("is a labelled search field that reports what is typed", async () => {
    const onQueryChange = renderFilter(30);
    await userEvent.setup().type(screen.getByRole("searchbox", { name: /buscar un modelo/i }), "g");
    expect(onQueryChange).toHaveBeenCalledWith("g");
  });

  it("announces how many models match", () => {
    renderFilter(3);
    expect(screen.getByRole("status").textContent).toBe("3 modelos coinciden.");
  });

  it("says so when no model matches", () => {
    renderFilter(0);
    expect(screen.getByRole("status").textContent).toBe("Ningún modelo coincide.");
  });
});
