"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Refreshes the page every `interval` ms while `active` (spec FR-008: processing documents). With
 * `probe`, only when that URL answers: a refresh that fails would replace the page with an error.
 */
export function StatusPoller({ active, interval = 3000, probe }: { active: boolean; interval?: number; probe?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    async function refreshIfAnswering(url: string) {
      const answered = await fetch(url, { cache: "no-store" }).then(
        (response) => response.ok,
        () => false
      );
      if (answered && !stopped) router.refresh();
    }
    const timer = setInterval(() => {
      // A refresh without a connection would swap the page for the browser's own error page.
      if (!navigator.onLine) return;
      if (probe) void refreshIfAnswering(probe);
      else router.refresh();
    }, interval);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [active, interval, probe, router]);
  return null;
}
