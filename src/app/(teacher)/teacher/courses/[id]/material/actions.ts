"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";

import { deleteDocument, excludeDocument, validateDocument } from "@/lib/api/documents";
import { withParams } from "@/lib/list";
import { routes } from "@/lib/routes";

function path(form: FormData) {
  return { course_id: String(form.get("course_id")), document_id: String(form.get("document_id")) };
}

/** To the list as it was (`list`: its search, sort and length), with the outcome. */
function back(form: FormData, outcome: Record<string, string>): never {
  const list = new URLSearchParams(String(form.get("list") ?? ""));
  redirect(withParams(routes.teacherMaterial(path(form).course_id), list, outcome) as Route);
}

export async function validateAction(form: FormData) {
  const p = path(form);
  const result = await validateDocument(p);
  back(form, result.ok ? { validated: result.data.file_name } : { error: result.code });
}

export async function excludeAction(form: FormData) {
  const p = path(form);
  const result = await excludeDocument(p);
  back(form, result.ok ? { excluded: result.data.file_name } : { error: result.code });
}

export async function deleteAction(form: FormData) {
  const p = path(form);
  const result = await deleteDocument(p);
  back(form, result.ok ? { deleted: "1" } : { error: result.code });
}

/** Used by the uploader's "replace" choice once the new copy is ready. */
export async function deleteReplaced(courseId: string, documentId: string): Promise<{ ok: true } | { ok: false; code: string }> {
  const result = await deleteDocument({ course_id: courseId, document_id: documentId });
  if (result.ok || result.code === "not_found") return { ok: true };
  return { ok: false, code: result.code };
}
