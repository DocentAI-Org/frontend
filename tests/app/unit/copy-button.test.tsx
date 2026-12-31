import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CopyButton } from "@/components/CopyButton";

import { renderInSpanish } from "./helpers";

describe("CopyButton", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("copies the value and confirms politely", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderInSpanish(<CopyButton value="ALG-7K3P" label="Copiar código" copiedLabel="Copiado" />);

    await user.click(screen.getByRole("button", { name: "Copiar código" }));

    expect(writeText).toHaveBeenCalledWith("ALG-7K3P");
    expect(screen.getByRole("status").textContent).toBe("Copiado");
  });

  it("says it could not copy when the clipboard is blocked", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("blocked"));
    renderInSpanish(<CopyButton value="x" label="Copiar" copiedLabel="Copiado" />);

    await user.click(screen.getByRole("button", { name: "Copiar" }));

    expect(screen.getByRole("status").textContent).toMatch(/no se ha podido copiar/i);
  });
});
