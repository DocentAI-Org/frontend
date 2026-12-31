import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderInSpanish, stubDialogs } from "./helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: () => {} }));

import { AISettingsForm } from "@/components/AISettingsForm";

const MODEL = { provider: "ollama", model: "llama3", credential_id: null, temperature: null, effort: null, max_tokens: null };
const SERVER = {
  models: { tutor: MODEL, feedback: MODEL, review: MODEL, questions: MODEL },
  limits: { messages: null, period: "day", counted_tasks: ["tutor"] },
  retrieval: { top_k: 4, min_similarity: 0.3, min_similarity_exercises: 0.3, history_messages: 6 },
  instructions: { tutor: null, feedback: null, review: null, questions: null },
  ceiling: { messages: 30 }
};
const OWN = {
  models: { tutor: null, feedback: null, review: null, questions: null },
  limits: { messages: 20, period: "day", counted_tasks: ["tutor"] },
  retrieval: null,
  instructions: null,
  ceiling: { messages: 50 },
  allow_teacher_keys: false
};

function renderForm(save: () => Promise<{ ok: true }>) {
  stubDialogs();
  renderInSpanish(<AISettingsForm {...({ mode: "study", server: SERVER, own: OWN, sources: [], save } as unknown as Parameters<typeof AISettingsForm>[0])} />);
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: /guardar configuración/i }));

describe("AISettingsForm", () => {
  afterEach(cleanup);

  it("does not save an emptied limit as unlimited", async () => {
    const save = vi.fn(async () => ({ ok: true as const }));
    renderForm(save);
    for (const [legend, value] of [
      [/límite de mensajes/i, "20"],
      [/máximo/i, "50"]
    ] as const) {
      const field = within(screen.getAllByRole("group", { name: legend })[0]).getByRole("spinbutton");
      fireEvent.change(field, { target: { value: "" } });
      submit();
      expect((await screen.findByRole("alert")).textContent).toMatch(/no se ha guardado/i);
      fireEvent.change(field, { target: { value } });
    }
    expect(save).not.toHaveBeenCalled();
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
  });

  it("says so when the save never reached the server", async () => {
    renderForm(() => Promise.reject(new TypeError("Failed to fetch")));
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/no se ha podido guardar|no hemos podido guardar/i);
  });
});
