"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";

import { regenerateClassCode, restoreStudent, revokeStudent, setClassCodeActive } from "@/lib/api/courses";
import { withParams } from "@/lib/list";
import { routes } from "@/lib/routes";

/** To the course with its student list as it was (`list`), and the outcome. */
function back(form: FormData, outcome: Record<string, string>): never {
  const list = new URLSearchParams(String(form.get("list") ?? ""));
  redirect(withParams(routes.teacherCourse(String(form.get("course_id"))), list, outcome) as Route);
}

export async function regenerateCodeAction(form: FormData) {
  const id = String(form.get("course_id"));
  const result = await regenerateClassCode(id);
  back(form, result.ok ? { code: "new" } : { error: result.code });
}

export async function setCodeActiveAction(form: FormData) {
  const id = String(form.get("course_id"));
  const result = await setClassCodeActive(id, form.get("active") === "true");
  back(form, result.ok ? {} : { error: result.code });
}

export async function revokeStudentAction(form: FormData) {
  const id = String(form.get("course_id"));
  const result = await revokeStudent(id, String(form.get("student_id")));
  back(form, result.ok ? { done: "removed" } : { error: result.code });
}

/** Lets a removed student back in, with what they had. */
export async function restoreStudentAction(form: FormData) {
  const id = String(form.get("course_id"));
  const result = await restoreStudent(id, String(form.get("student_id")));
  back(form, result.ok ? { done: "restored" } : { error: result.code });
}
