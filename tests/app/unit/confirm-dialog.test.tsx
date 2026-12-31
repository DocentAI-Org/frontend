import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderInSpanish, stubDialogs } from "./helpers";

const deleteTagAction = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), unstable_rethrow: () => {} }));
vi.mock("@/app/actions/tags", () => ({ deleteTagAction, saveTag: vi.fn() }));

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TagMenu } from "@/components/TagMenu";

beforeEach(stubDialogs);
afterEach(cleanup);

describe("ConfirmDialog", () => {
  it("says so when the action never reached the server", async () => {
    const action = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    renderInSpanish(<ConfirmDialog trigger="Borrar" title="¿Borrar?" body="Se borra." confirmLabel="Sí, borrar" cancelLabel="No" action={action} fields={{ id: "1" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, borrar" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/no podemos conectar/i);
  });
});

describe("deleting a tag", () => {
  it("says when it was not deleted", async () => {
    deleteTagAction.mockResolvedValue({ ok: false, error: "failed" });
    renderInSpanish(<TagMenu tag={{ id: "t1", name: "Mates", color: "blue" }} />);
    fireEvent.click(screen.getByRole("button", { name: /opciones de la etiqueta/i }));
    fireEvent.click(screen.getByRole("button", { name: /borrar etiqueta/i }));
    fireEvent.click(screen.getByRole("button", { name: /^borrar$/i }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/no se ha podido borrar/i));
  });
});
