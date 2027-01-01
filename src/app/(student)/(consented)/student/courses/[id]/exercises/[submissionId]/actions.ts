"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Schemas } from "@/lib/api/client";
import { getReview, requestReview } from "@/lib/api/exercises";
import { routes } from "@/lib/routes";

export type ReviewResult = { code: string; period?: Schemas["Allowance"]["period"]; resetsAt?: string };

/**
 * Opens the review, at the practice section if asked, and creates it the first time (007 US2).
 * `again`: asks for another because the one there is found nothing in the material.
 */
export async function reviewAction(courseId: string, submissionId: string, practice: boolean, again = false): Promise<ReviewResult> {
  const existing = again ? null : await getReview(courseId, submissionId);
  const result = existing?.ok ? existing : await requestReview(courseId, submissionId);
  if (!result.ok) {
    const resetsAt = typeof result.details?.resets_at === "string" ? result.details.resets_at : undefined;
    return { code: result.code, period: result.details?.period as ReviewResult["period"], resetsAt };
  }
  if (again) revalidatePath(routes.studentReview(courseId, submissionId));
  redirect(`${routes.studentReview(courseId, submissionId)}${practice ? "#practice" : ""}`);
}
