"use client";

import { type ComponentProps, useEffect, useRef } from "react";

/**
 * The heading of a step that replaces the one the user was on: it takes the focus when it appears,
 * so screen readers say what changed and the keyboard goes on from there.
 */
export function FocusedHeading({ level: Level = "h2", className = "", ...props }: ComponentProps<"h2"> & { level?: "h1" | "h2" }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return <Level {...props} ref={heading} tabIndex={-1} className={`outline-none ${className}`} />;
}
