// Renders a client component with the app's Spanish messages, as the root layout does.
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";

import type { Schemas } from "@/lib/api/client";

import es from "../../../messages/es.json";

const wrap = (ui: ReactElement) => (
  <NextIntlClientProvider locale="es" timeZone="Europe/Madrid" messages={es}>
    {ui}
  </NextIntlClientProvider>
);

export function renderApp(ui: ReactElement) {
  const view = render(wrap(ui));
  return { ...view, rerender: (next: ReactElement) => view.rerender(wrap(next)) };
}

export const ALLOWANCE: Schemas["Allowance"] = { scope: "daily", period: "day", limit: 30, used: 0, remaining: 30, resets_at: null };

export const QUESTION: Schemas["StudentMessage"] = {
  id: "m1",
  author: "student",
  kind: "question",
  status: "sent",
  text: "¿Cómo despejo x?",
  hint_number: null,
  request_solution: false,
  counts_toward_limit: false,
  created_at: "2026-12-31T10:00:00Z",
  citations: [],
  correction: null
};

/** Props of the chat of a course in direct mode, in a conversation with no messages. */
export const CHAT = {
  courseId: "c1",
  conversationId: "v1",
  acknowledged: true,
  settings: { level: "intermediate", tone: "friendly", solution_policy: "direct" } as Schemas["StudentTutorSettings"],
  initialAllowance: ALLOWANCE,
  initialMessages: [] as Schemas["StudentMessage"][],
  errorTypeNames: {},
  waitedMs: 0
};
