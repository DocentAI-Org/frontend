"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";

import { confirmAssignment, createAssignment, deleteAssignment } from "@/lib/api/topics";
import { routes } from "@/lib/routes";

type Outcome = { ok: boolean; code?: string };

/** Keeps, confirms, changes, creates or removes the topic of one section. */
async function saveChoice(courseId: string, key: string, chosen: string, current: string): Promise<Outcome> {
  const [documentId, ...rest] = key.split("::");
  const section = rest.join("::");
  const [assignmentId = "", status = "", currentTopic = ""] = current.split("|");
  const create = () => createAssignment(courseId, { topic_id: chosen, document_id: documentId, section });
  if (!assignmentId) return chosen ? create() : { ok: true };
  if (status !== "suggested" && chosen === currentTopic) return { ok: true };
  const result: Outcome = chosen
    ? await confirmAssignment(courseId, assignmentId, chosen !== currentTopic ? chosen : undefined)
    : await deleteAssignment(courseId, assignmentId);
  // Suggestions are worked out again when topics change, so the one on screen may be gone: the
  // teacher's choice is saved anew, and without one they see the new suggestions.
  if (!result.ok && result.code === "not_found" && status === "suggested") {
    return chosen ? create() : { ok: false, code: "suggestions_changed" };
  }
  return result;
}

/** Applies the teacher's choice for every section (001 US14 AS3). */
export async function saveAssignmentsAction(form: FormData) {
  const courseId = String(form.get("course_id"));
  let error: string | undefined;
  for (const key of form.getAll("key").map(String)) {
    const result = await saveChoice(courseId, key, String(form.get(`topic:${key}`) ?? ""), String(form.get(`current:${key}`) ?? ""));
    if (!result.ok) error ??= result.code;
  }
  redirect(`${routes.teacherTopicAssignment(courseId)}?${error ? `error=${error}` : "saved=1"}` as Route);
}
