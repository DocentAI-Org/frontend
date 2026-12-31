import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";

import messages from "../../../messages/es.json";

export function renderInSpanish(ui: ReactElement) {
  const wrap = (child: ReactElement) => (
    <NextIntlClientProvider locale="es" messages={messages} timeZone="Europe/Madrid">
      {child}
    </NextIntlClientProvider>
  );
  const view = render(wrap(ui));
  return { ...view, rerender: (next: ReactElement) => view.rerender(wrap(next)) };
}

/** jsdom has no modal dialogs: opening and closing only. */
export function stubDialogs() {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}

/** What `redirect` throws here, so a test can read where a Server Action sends the user. */
export class Redirect extends Error {}

export async function redirectOf(action: Promise<unknown>): Promise<URL> {
  try {
    await action;
  } catch (error) {
    if (error instanceof Redirect) return new URL(error.message, "https://app.test");
    throw error;
  }
  throw new Error("The action did not redirect");
}

export function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}
