"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createCourse, updateCourse } from "@/lib/api/courses";
import { routes } from "@/lib/routes";

export type CourseFormState = {
  nameError?: boolean;
  descriptionError?: boolean;
  error?: string;
  values?: { name: string; description: string };
  /** When the changes were saved. */
  saved?: number;
};

/** The form's name and description, and which of them the teacher has to fix. */
function courseFields(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  // A form sends each line break as two characters, but the field's limit counts one.
  const description = String(form.get("description") ?? "").replace(/\r\n/g, "\n").trim();
  const nameError = !name || name.length > 80;
  const descriptionError = description.length > 500;
  return {
    values: { name, description },
    body: { name, description: description || null },
    invalid: nameError || descriptionError ? { nameError, descriptionError } : null
  };
}

export async function createCourseAction(_: CourseFormState, form: FormData): Promise<CourseFormState> {
  const { values, body, invalid } = courseFields(form);
  if (invalid) return { ...invalid, values };
  const result = await createCourse(body);
  if (!result.ok) return { error: result.code, values };
  redirect(routes.teacherCourse(result.data.id));
}

export async function updateCourseAction(courseId: string, form: FormData): Promise<CourseFormState> {
  const { values, body, invalid } = courseFields(form);
  if (invalid) return { ...invalid, values };
  const result = await updateCourse(courseId, body);
  if (!result.ok) return { error: result.code, values };
  // The layout too: its header shows both.
  revalidatePath(routes.teacherCourse(courseId), "layout");
  return { values, saved: Date.now() };
}
