"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/Button";
import { reach } from "@/lib/reach";

import { CourseFields } from "../CourseFields";
import { type CourseFormState, updateCourseAction } from "../actions";

/** Changes the course's name and description, which every student sees. */
export function EditCourse({ courseId, name, description }: { courseId: string; name: string; description: string }) {
  const t = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<CourseFormState, FormData>(async (_, form) => {
    const result = await reach(updateCourseAction(courseId, form));
    if (!("ok" in result)) return result;
    return { error: result.code, values: { name: String(form.get("name")), description: String(form.get("description")) } };
  }, {});
  useEffect(() => {
    if (state.saved) dialog.current?.close();
  }, [state.saved]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="secondary" icon="settings" onClick={() => dialog.current?.showModal()}>
        {t("teacher.course.edit.open")}
      </Button>
      <span role="status" className="text-sm font-semibold text-success-800">
        {state.saved && t("teacher.course.edit.saved")}
      </span>
      <dialog
        ref={dialog}
        aria-labelledby="edit-course-title"
        className="m-auto w-full max-w-lg rounded-xl border border-border bg-surface-raised p-0 text-fg shadow-lg backdrop:bg-neutral-900/50"
      >
        <form action={action} noValidate className="flex flex-col gap-4 p-6">
          <h2 id="edit-course-title" className="text-xl font-semibold text-fg">
            {t("teacher.course.edit.title")}
          </h2>
          <CourseFields state={state} initial={{ name, description }} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" icon="check" pending={pending}>
              {t("teacher.course.edit.save")}
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
