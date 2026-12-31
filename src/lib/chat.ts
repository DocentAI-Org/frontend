import type { Schemas } from "@/lib/api/client";

type Message = Schemas["StudentMessage"];

/** How long an answer can take before the student is offered to ask for it again. */
export const GIVE_UP_MS = 3 * 60_000;

/** Whether the conversation ends in a question that was sent and has no answer yet. */
export function isUnanswered(messages: Message[]): boolean {
  const last = messages.at(-1);
  return last?.author === "student" && last.status === "sent";
}

/** How long the last question has been waiting for its answer (0 if it is not waiting), by the server's clock. */
export function waitedFor(messages: Message[], now = Date.now()): number {
  const last = messages.at(-1);
  return last && isUnanswered(messages) ? Math.max(now - Date.parse(last.created_at), 0) : 0;
}
