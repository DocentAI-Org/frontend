"use server";

import { acknowledgeDisclosure } from "@/lib/api/courses";
import { createConversation, getConversation, getCourseAllowance, listConversations, retryMessage, sendMessage } from "@/lib/api/chat";
import type { Schemas } from "@/lib/api/client";

export type ChatResult =
  | { ok: true; conversationId: string; exchange: Schemas["TutorExchange"] }
  /** The question had arrived before the connection was lost: the conversation as it is now. */
  | { ok: true; conversationId: string; found: Schemas["StudentMessage"][]; allowance: Schemas["Allowance"] | null }
  | { ok: false; conversationId: string | null; code: string; details?: Record<string, unknown> | null };

export async function acknowledgeAction(courseId: string): Promise<{ error?: string }> {
  const result = await acknowledgeDisclosure(courseId);
  return result.ok ? {} : { error: result.code };
}

// A question with the same text from longer ago is another question.
const LOST_FOR_MS = 30 * 60_000;

/** The same question, if it arrived although the student saw that the connection was lost. */
async function findLost(courseId: string, conversationId: string | null, text: string, lastSeen: string): Promise<ChatResult | null> {
  let id = conversationId;
  if (!id) {
    const list = await listConversations(courseId);
    if (!list.ok) return { ok: false, conversationId, code: list.code };
    id = list.data.items[0]?.id ?? null;
  }
  if (!id) return null;
  const conversation = await getConversation(courseId, id);
  if (!conversation.ok) return { ok: false, conversationId, code: conversation.code };
  const { messages } = conversation.data;
  const last = messages.findLast((m) => m.author === "student");
  const arrived = last && last.id !== lastSeen && last.text.trim() === text && Date.now() - Date.parse(last.created_at) < LOST_FOR_MS;
  if (!arrived) return null;
  const allowance = await getCourseAllowance(courseId);
  return { ok: true, conversationId: id, found: messages, allowance: allowance.ok ? allowance.data : null };
}

/**
 * Sends a question, opening the conversation on the first one. `lostAfter`: the connection was lost
 * while sending this same text, after the student's message with that id ("" if it was the first).
 */
export async function sendAction(
  courseId: string,
  conversationId: string | null,
  text: string,
  requestSolution: boolean,
  lostAfter?: string
): Promise<ChatResult> {
  const found = lostAfter === undefined ? null : await findLost(courseId, conversationId, text, lostAfter);
  if (found) return found;
  let id = conversationId;
  if (!id) {
    const created = await createConversation(courseId);
    if (!created.ok) return { ok: false, conversationId: null, code: created.code };
    id = created.data.id;
  }
  const result = await sendMessage(courseId, id, text, requestSolution);
  return result.ok
    ? { ok: true, conversationId: id, exchange: result.data }
    : { ok: false, conversationId: id, code: result.code, details: result.details };
}

export async function retryAction(courseId: string, conversationId: string, messageId: string): Promise<ChatResult> {
  const result = await retryMessage(courseId, conversationId, messageId);
  return result.ok
    ? { ok: true, conversationId, exchange: result.data }
    : { ok: false, conversationId, code: result.code, details: result.details };
}
