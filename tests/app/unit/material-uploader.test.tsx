import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderInSpanish, stubDialogs } from "./helpers";

const { refresh, deleteReplaced } = vi.hoisted(() => ({ refresh: vi.fn(), deleteReplaced: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), unstable_rethrow: () => {} }));
vi.mock("@/app/(teacher)/teacher/courses/[id]/material/actions", () => ({ deleteReplaced }));

import { Uploader } from "@/app/(teacher)/teacher/courses/[id]/material/Uploader";

type Reply = { status: number; body: string };
let replies: Reply[] = [];
let sent: string[] = [];

class FakeXhr {
  upload = {};
  status = 0;
  responseText = "";
  onload: (() => void) | null = null;
  open() {}
  send(form: FormData) {
    sent.push((form.get("file") as File).name);
    const reply = replies.shift() ?? { status: 202, body: JSON.stringify({ ok: true, data: { id: `new-${sent.length}` } }) };
    this.status = reply.status;
    this.responseText = reply.body;
    queueMicrotask(() => this.onload?.());
  }
}

const OLD = { id: "old", name: "tema.md", status: "ready" as const };
const view = (existing: { id: string; name: string; status: "processing" | "ready" | "error" }[]) => (
  <Uploader courseId="c1" uploadUrl="/upload" existing={existing} />
);
const pick = (...names: string[]) =>
  fireEvent.change(screen.getByLabelText(/selecciona archivos/i), { target: { files: names.map((name) => new File(["x"], name)) } });
const dialog = () => screen.getByRole("dialog");
const click = (name: RegExp) => fireEvent.click(within(dialog()).getByRole("button", { name }));

describe("Uploader", () => {
  beforeEach(() => {
    stubDialogs();
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    sessionStorage.clear();
    replies = [];
    sent = [];
    refresh.mockClear();
    deleteReplaced.mockReset().mockResolvedValue({ ok: true });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("keeps the replaced document until the new copy is ready, also after a reload", async () => {
    const page = renderInSpanish(view([OLD]));
    pick("tema.md");
    expect(dialog().textContent).toMatch(/valid/i);
    click(/reemplazar/i);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    page.rerender(view([{ id: "new-1", name: "tema.md", status: "processing" }, OLD]));
    expect(deleteReplaced).not.toHaveBeenCalled();

    page.unmount();
    renderInSpanish(view([{ id: "new-1", name: "tema.md", status: "ready" }, OLD]));
    await waitFor(() => expect(deleteReplaced).toHaveBeenCalledExactlyOnceWith("c1", "old"));
  });

  it("keeps the original when the new copy cannot be processed", async () => {
    const page = renderInSpanish(view([OLD]));
    pick("tema.md");
    click(/reemplazar/i);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    page.rerender(view([{ id: "new-1", name: "tema.md", status: "error" }, OLD]));
    page.rerender(view([{ id: "new-1", name: "tema.md", status: "ready" }, OLD]));
    expect(deleteReplaced).not.toHaveBeenCalled();
  });

  it("says when the old copy could not be deleted and lets the teacher retry", async () => {
    deleteReplaced.mockResolvedValueOnce({ ok: false, code: "api_unreachable" });
    const page = renderInSpanish(view([OLD]));
    pick("tema.md");
    click(/reemplazar/i);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    page.rerender(view([{ id: "new-1", name: "tema.md", status: "ready" }, OLD]));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/no se ha podido borrar la copia anterior de «tema\.md»/i);
    fireEvent.click(within(alert).getByRole("button", { name: /reintentar/i }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(deleteReplaced).toHaveBeenCalledTimes(2);
  });

  it("asks about every file that already exists, one after the other", async () => {
    renderInSpanish(view([OLD, { id: "old2", name: "notas.md", status: "ready" }]));
    pick("tema.md", "notas.md");

    expect(dialog().textContent).toContain("tema.md");
    click(/conservar ambos/i);
    await waitFor(() => expect(dialog().textContent).toContain("notas.md"));
    click(/conservar ambos/i);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent).toEqual(["tema.md", "notas.md"]);
  });

  it("explains a 413 that did not come from the API", async () => {
    replies = [{ status: 413, body: "Request Entity Too Large" }];
    renderInSpanish(view([]));
    pick("grande.pdf");
    expect((await screen.findByRole("alert")).textContent).toMatch(/demasiado grande.*divíde/i);
  });
});
