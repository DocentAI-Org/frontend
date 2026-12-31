"use client";

import { UnexpectedError } from "@/components/UnexpectedError";

/** A student page that failed: the header and the menu stay. */
export default function StudentError({ retry }: { retry: () => void }) {
  return <UnexpectedError onRetry={retry} />;
}
