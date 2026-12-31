import { cleanup, fireEvent, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderInSpanish, stubDialogs } from "./helpers";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }), unstable_rethrow: () => {} }));

import { AssignmentForm } from "@/app/(teacher)/teacher/courses/[id]/topics/assignment/AssignmentForm";
import { CriteriaForm } from "@/components/CriteriaForm";
import { LeaveGuard } from "@/components/LeaveGuard";

const CRITERIA = {
  inactive: { enabled: true, days: 7 },
  error_rate: { enabled: true, rate: 0.5, min_exercises: 5, window_days: 14 },
  repeated_mistakes: { count: 3, window_days: 14, overcome_after: 3 },
  adaptation: { enabled: true },
  mastery: { window: 10, min_items: 3, progressing: 0.5, mastered: 0.8 },
  quiz: { adaptive: true, length: 5, streak: 2, start_level: 1 }
};

// jsdom does not navigate; the guard decides before this.
document.addEventListener("click", (event) => {
  if ((event.target as Element).closest("a")) event.preventDefault();
});

const follow = () => fireEvent.click(screen.getByRole("link", { name: "Otra página" }));
const closing = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

beforeEach(() => {
  stubDialogs();
  push.mockReset();
});
afterEach(cleanup);

describe("LeaveGuard", () => {
  function Form() {
    const field = useRef<HTMLInputElement>(null);
    return (
      <>
        <input ref={field} aria-label="Texto" defaultValue="" />
        <LeaveGuard isDirty={() => field.current?.value !== ""} />
        <a href="/otra">Otra página</a>
        <a href="#main">Saltar</a>
      </>
    );
  }

  it("asks before following a link or closing with unsaved changes", () => {
    renderInSpanish(<Form />);
    follow();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(closing()).toBe(false);

    fireEvent.change(screen.getByLabelText("Texto"), { target: { value: "x" } });
    expect(closing()).toBe(true);
    fireEvent.click(screen.getByRole("link", { name: "Saltar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    follow();
    fireEvent.click(screen.getByRole("button", { name: /seguir editando/i }));
    expect(push).not.toHaveBeenCalled();
    follow();
    fireEvent.click(screen.getByRole("button", { name: /salir sin guardar/i }));
    expect(push).toHaveBeenCalledWith("/otra");
  });
});

describe("the forms that use it", () => {
  it("criteria: changes are unsaved until they are saved", async () => {
    renderInSpanish(<CriteriaForm mode="study" initial={CRITERIA} provisional save={async () => ({ ok: true })} />);
    expect(closing()).toBe(false);
    fireEvent.change(screen.getAllByRole("spinbutton")[0], { target: { value: "9" } });
    expect(closing()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /guardar/i }));
    await screen.findByText(/^guardado/i);
    expect(closing()).toBe(false);
  });

  it("topic assignment: a choice other than the saved topic is unsaved", () => {
    const fields = (chosen: string) => (
      <AssignmentForm action={async () => {}}>
        <input type="hidden" name="key" value="doc::A" />
        <input type="hidden" name="current:doc::A" value="a1|confirmed|t1" />
        <input type="hidden" name="topic:doc::A" value={chosen} />
      </AssignmentForm>
    );
    const page = renderInSpanish(fields("t1"));
    expect(closing()).toBe(false);
    page.rerender(fields("t2"));
    expect(closing()).toBe(true);
  });
});
