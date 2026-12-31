"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Schemas } from "@/lib/api/client";
import { type FlagTarget, removeFlag, saveFlag } from "@/lib/api/review";
import { withParams } from "@/lib/list";
import { routes } from "@/lib/routes";

export async function saveFlagAction(
  courseId: string,
  target: FlagTarget,
  body: Schemas["FlagUpsert"],
  path: string
): Promise<{ ok: boolean }> {
  const result = await saveFlag(courseId, target, body);
  if (result.ok) revalidatePath(path);
  return { ok: result.ok };
}

export async function removeFlagAction(form: FormData) {
  const courseId = String(form.get("course_id"));
  const target = { kind: String(form.get("kind")) as FlagTarget["kind"], id: String(form.get("target_id")) };
  const result = await removeFlag(courseId, target);
  const path = String(form.get("path"));
  const back = String(form.get("back") ?? "");
  redirect(
    withParams(
      path.startsWith(`${routes.teacherCourse(courseId)}/`) ? path : routes.teacherConversations(courseId),
      new URLSearchParams(back ? { back } : {}),
      result.ok ? { removed: "1" } : { error: result.code }
    ) as Route
  );
}
