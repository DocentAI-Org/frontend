"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createPseudonymousStudents,
  createQuestionnaire,
  createTeacher,
  deleteQuestionnaire,
  eraseStudent,
  updateQuestionnaire,
  createStudyCredential,
  deleteStudyCredential,
  updateStudyAISettings,
  updateStudyCredential,
  updateStudyCriteria
} from "@/lib/api/admin";
import type { Schemas } from "@/lib/api/client";
import { isEmail } from "@/lib/auth/identifier";
import { type CredentialState, credentialFromForm } from "@/lib/credentials";
import { withParams } from "@/lib/list";
import { samePhrase } from "@/lib/phrase";

/** Back to an admin list as it was (`list`), with the outcome. */
function back(path: string, outcome: Record<string, string | undefined>, list = new URLSearchParams()): never {
  redirect(withParams(path, list, outcome) as Route);
}

/** `error` in the URL when the change was not made. */
const failure = (result: { ok: true } | { ok: false; code: string }) => ({ error: result.ok ? undefined : result.code });

export type TeacherState = {
  nameError?: boolean;
  emailError?: boolean;
  error?: string;
  values?: { name: string; email: string };
  created?: { name: string; email: string; password: string };
};

export async function createTeacherAction(_: TeacherState, form: FormData): Promise<TeacherState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const values = { name, email };
  const nameError = !name;
  const emailError = !isEmail(email);
  if (nameError || emailError) return { nameError, emailError, values };
  const result = await createTeacher({ display_name: name, email });
  if (!result.ok) return { error: result.code, values };
  // Shown once and never stored by the app (spec deviation D3).
  return { created: { name, email, password: result.data.initial_password } };
}

export type StudentsState = {
  countError?: boolean;
  error?: string;
  accounts?: Schemas["PseudonymousAccount"][];
};

export async function createStudentsAction(_: StudentsState, form: FormData): Promise<StudentsState> {
  const count = Number(form.get("count"));
  if (!Number.isInteger(count) || count < 1 || count > 100) return { countError: true };
  const result = await createPseudonymousStudents(count);
  if (!result.ok) return { error: result.code };
  return { accounts: result.data.accounts };
}

export type QuestionnaireState = {
  titleError?: boolean;
  urlError?: boolean;
  error?: string;
  values?: { title: string; url: string; audience: string };
  /** Bumped on success so the form clears (012 US1 AS2). */
  created?: number;
};

const HTTPS = /^https:\/\/[^/\s]+/;

export async function createQuestionnaireAction(_: QuestionnaireState, form: FormData): Promise<QuestionnaireState> {
  const title = String(form.get("title") ?? "").trim();
  const url = String(form.get("url") ?? "").trim();
  const audience = String(form.get("audience") ?? "student") === "teacher" ? "teacher" : "student";
  const values = { title, url, audience };
  const titleError = !title;
  const urlError = !HTTPS.test(url);
  if (titleError || urlError) return { titleError, urlError, values };
  const result = await createQuestionnaire({ title, url, audience });
  if (!result.ok) return { error: result.code, values };
  revalidatePath("/admin/questionnaires");
  return { created: Date.now() };
}

export async function setQuestionnaireStatusAction(form: FormData): Promise<void> {
  const status = form.get("status") === "closed" ? "closed" : "open";
  back("/admin/questionnaires", failure(await updateQuestionnaire(String(form.get("id")), { status })));
}

export async function deleteQuestionnaireAction(form: FormData): Promise<void> {
  back("/admin/questionnaires", failure(await deleteQuestionnaire(String(form.get("id")))));
}

export async function saveStudyCriteriaAction(body: Schemas["StudyCriteriaUpdate"]): Promise<{ ok: true } | { ok: false; code: string }> {
  const result = await updateStudyCriteria(body);
  if (!result.ok) return { ok: false, code: result.code };
  revalidatePath("/admin/pedagogy");
  return { ok: true };
}

export async function saveStudyAISettingsAction(body: Schemas["StudyOverrides"]): Promise<{ ok: true } | { ok: false; code: string }> {
  const result = await updateStudyAISettings(body);
  if (!result.ok) return { ok: false, code: result.code };
  revalidatePath("/admin/ai");
  return { ok: true };
}

/** Adds a study key (spec 019); the key is checked by the API and never comes back. */
export async function createStudyCredentialAction(_: CredentialState, form: FormData): Promise<CredentialState> {
  const parsed = credentialFromForm(form);
  if ("state" in parsed) return parsed.state;
  const result = await createStudyCredential(parsed.body);
  if (!result.ok) return { error: result.code, values: parsed.values };
  revalidatePath("/admin/ai-providers");
  return { created: Date.now() };
}

/** The models courses may use from a study key (null: all of them); the others go back to the inherited ones. */
export async function saveOfferedModelsAction(id: string, offered: string[] | null): Promise<{ ok: true } | { ok: false; code: string }> {
  const result = await updateStudyCredential(id, { offered_models: offered });
  if (!result.ok) return { ok: false, code: result.code };
  revalidatePath("/admin/ai-providers");
  return { ok: true };
}

export async function deleteStudyCredentialAction(form: FormData): Promise<void> {
  back("/admin/ai-providers", failure(await deleteStudyCredential(String(form.get("id")))));
}

/**
 * Erases a student (spec 017). The typed name is checked again here, so a forged request cannot
 * skip the dialog. The result goes back as counts only: no name or code in the URL.
 */
export async function eraseStudentAction(form: FormData): Promise<void> {
  const id = String(form.get("id") ?? "");
  const list = new URLSearchParams(String(form.get("list") ?? ""));
  if (!samePhrase(String(form.get("confirm") ?? ""), String(form.get("name") ?? ""))) {
    back("/admin/users", { erase_error: "mismatch" }, list);
  }
  const result = await eraseStudent(id);
  if (!result.ok) back("/admin/users", { erase_error: result.code }, list);
  revalidatePath("/admin/users");
  const d = result.data;
  const counts = {
    erased: "1",
    courses: d.courses,
    conversations: d.conversations,
    messages: d.messages,
    exercises: d.exercise_submissions,
    quizzes: d.quizzes,
    tests: d.test_attempts,
    logs: d.interaction_logs
  };
  // The search that found the student is usually their name, so it does not go back.
  list.delete("q");
  back("/admin/users", Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, String(v)])), list);
}
