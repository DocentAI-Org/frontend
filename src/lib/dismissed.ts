const PREFIX = "docentai.repeated.";

/** "Ahora no" lasts for the browser session only (007 FR-002); storage may be unavailable. */
export function dismissedKey(courseId: string, type: string, topic: string | null): string {
  return `${PREFIX}${courseId}.${type}.${topic ?? ""}`;
}

/** Forgets every dismissal: another student may sign in in the same tab. */
export function forgetDismissed() {
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // Without storage nothing was dismissed.
  }
}
