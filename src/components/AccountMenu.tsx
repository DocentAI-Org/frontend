"use client";

import type { ReactNode } from "react";

/** The account menu: it closes once a link in it is chosen, because the page changes under it. */
export function AccountMenu({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <details
      className="relative ml-auto self-center md:ml-0"
      onClick={(event) => {
        if ((event.target as Element).closest("a")) event.currentTarget.open = false;
      }}
      data-component="AccountMenu"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-2 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        {label}
      </summary>
      <div className="absolute right-0 top-full mt-2 w-64 rounded-lg border border-border bg-surface-raised p-2 shadow-lg">{children}</div>
    </details>
  );
}
