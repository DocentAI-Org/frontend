import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderInSpanish } from "./helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), unstable_rethrow: () => {} }));

import { OfferedModelsForm } from "@/components/OfferedModelsForm";
import type { Schemas } from "@/lib/api/client";

const MODELS = ["uno", "dos"].map((id) => ({ id, label: id })) as unknown as Schemas["ModelInfo"][];
const box = (name: RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const save = () => screen.getByRole("button", { name: /guardar modelos/i });

describe("OfferedModelsForm", () => {
  afterEach(cleanup);

  it("says what will be saved, and lets a model be unticked only when that counts", async () => {
    const action = vi.fn(async () => ({ ok: true as const }));
    const user = userEvent.setup();
    renderInSpanish(<OfferedModelsForm label="Clave" models={MODELS} offered={null} save={action} />);

    expect(box(/^uno/).disabled).toBe(true);
    expect(screen.getByText(/podrán usar todos los modelos/i)).toBeDefined();
    await user.click(box(/^todos/i));
    await user.click(box(/^uno/));
    expect(screen.getByText(/podrán usar 1 modelo de 2/i)).toBeDefined();
    await user.click(save());
    expect(action).toHaveBeenLastCalledWith(["dos"]);

    await user.click(box(/^todos/i));
    await user.click(save());
    expect(action).toHaveBeenLastCalledWith(null);
  });

  it("says when the models were not saved", async () => {
    renderInSpanish(<OfferedModelsForm label="Clave" models={MODELS} offered={["uno"]} save={async () => ({ ok: false, code: "api_unreachable" })} />);
    await userEvent.setup().click(save());
    expect((await screen.findByRole("alert")).textContent).toMatch(/no podemos conectar/i);
  });
});
