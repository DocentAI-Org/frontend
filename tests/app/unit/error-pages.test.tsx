// A page that fails is explained in the user's language, with another try and the way home.
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import RootError from "@/app/error";
import GlobalError from "@/app/global-error";

import { renderApp } from "./render-app";

afterEach(() => {
  cleanup();
  document.cookie = "NEXT_LOCALE=; max-age=0";
});

it("offers another try and the way home, and takes the focus", () => {
  const retry = vi.fn();
  renderApp(<RootError retry={retry} />);
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Esta página no ha podido cargarse" }));
  expect(screen.getByRole("link", { name: "Ir a mi inicio" }).getAttribute("href")).toBe("/");
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalled();
});

it("speaks the user's language without the root layout", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.cookie = "NEXT_LOCALE=es";
  renderApp(<GlobalError retry={vi.fn()} />);
  expect(screen.getByRole("heading", { name: "Esta página no ha podido cargarse" })).toBeTruthy();
});
