"use server";

import { redirect } from "next/navigation";

import { listSubmissions, submitExercise } from "@/lib/api/exercises";
import { routes } from "@/lib/routes";

export type SubmitResult = { code: string; details?: Record<string, unknown> };

// The same exercise from longer ago was sent on purpose.
const LOST_FOR_MS = 30 * 60_000;

/** `lost`: the connection was lost while sending this same exercise, so it may already be corrected. */
export async function submitAction(courseId: string, problem: string, answer: string, lost = false): Promise<SubmitResult> {
  if (lost) {
    const past = await listSubmissions(courseId, 1);
    if (!past.ok) return { code: past.code };
    const last = past.data.items[0];
    const same = last?.problem_statement.trim() === problem && last.worked_answer.trim() === answer;
    if (same && Date.now() - Date.parse(last.created_at) < LOST_FOR_MS) redirect(routes.studentSubmission(courseId, last.id));
  }
  const result = await submitExercise(courseId, problem, answer);
  if (!result.ok) {
    return { code: result.code, details: result.details ?? undefined };
  }
  redirect(routes.studentSubmission(courseId, result.data.id));
}
