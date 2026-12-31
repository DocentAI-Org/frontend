"use client";

import { UnexpectedError } from "@/components/UnexpectedError";

/** A page that failed outside the student's area, or its layout. */
export default function RootError({ retry }: { retry: () => void }) {
  return (
    <main className="px-4 py-8 font-sans text-fg antialiased sm:px-6 lg:py-16">
      <UnexpectedError onRetry={retry} />
    </main>
  );
}
