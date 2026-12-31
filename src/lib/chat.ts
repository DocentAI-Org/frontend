import type { Schemas } from "@/lib/api/client";

type Message = Schemas["StudentMessage"];

/**
 * How long before the student is told that an answer is slow. The API gives an unanswered question
 * up later, as `failed`: only then can it be retried.
 */
export const SLOW_MS = 3 * 60_000;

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
