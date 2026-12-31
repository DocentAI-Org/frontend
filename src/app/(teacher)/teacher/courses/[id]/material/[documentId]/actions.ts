"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { setFragmentExcluded } from "@/lib/api/documents";
import { withParams } from "@/lib/list";
import { routes } from "@/lib/routes";

export async function toggleFragmentAction(form: FormData) {
  const course_id = String(form.get("course_id"));
  const document_id = String(form.get("document_id"));
  const result = await setFragmentExcluded(
    { course_id, document_id, fragment_id: String(form.get("fragment_id")) },
    form.get("excluded") === "true"
  );
  const path = routes.teacherDocument(course_id, document_id);
  const list = new URLSearchParams(String(form.get("list") ?? ""));
  // Without a redirect the page keeps its scroll; one is needed only to show or clear an error.
  if (result.ok && !list.has("error")) return revalidatePath(path);
  redirect(withParams(path, list, { error: result.ok ? undefined : result.code }) as Route);
}
