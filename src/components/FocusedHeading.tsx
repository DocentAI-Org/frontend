"use client";

import { type ComponentProps, useEffect, useRef } from "react";

/**
 * The heading of a step that replaces the one the user was on: it takes the focus when it appears,
 * so screen readers say what changed and the keyboard goes on from there.
 */
export function FocusedHeading(props: ComponentProps<"h2">) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return <h2 {...props} ref={heading} tabIndex={-1} className={`outline-none ${props.className ?? ""}`} />;
}
