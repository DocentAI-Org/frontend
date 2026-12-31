import type { Schemas } from "@/lib/api/client";

const STUCK_AFTER_MS = 5 * 60_000;

/** Processing for so long that it may never end, so the teacher can delete it. */
export function isStuck(doc: Pick<Schemas["Document"], "processing_status" | "uploaded_at">, now = Date.now()): boolean {
  return doc.processing_status === "processing" && now - new Date(doc.uploaded_at).getTime() > STUCK_AFTER_MS;
}
