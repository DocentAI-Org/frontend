"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";

import { joinCourse } from "@/lib/api/courses";

export type JoinState = { error?: string; code?: string };

export async function joinAction(_: JoinState, form: FormData): Promise<JoinState> {
  const typed = String(form.get("code") ?? "").trim();
  // The whole invitation link pasted instead of its code.
  const code = /\/join\/([^/?#\s]+)/.exec(typed)?.[1] ?? typed;
  if (!code) return { error: "class_code_invalid", code };
  const result = await joinCourse(code);
  // Too long or with odd characters: to the student, just a code that does not exist.
  if (!result.ok) return { error: result.code === "validation_error" ? "class_code_invalid" : result.code, code };
  redirect(`/student/join?joined=${result.data.id}` as Route);
}
