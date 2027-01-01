"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button, LinkButton } from "@/components/Button";

import { CourseFields } from "../CourseFields";
import { type CourseFormState, createCourseAction } from "../actions";

export function CourseForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState<CourseFormState, FormData>(createCourseAction, {});
  return (
    <form action={action} noValidate className="flex max-w-2xl flex-col gap-6">
      <CourseFields state={state} />
      <div className="flex flex-wrap justify-end gap-2">
        <LinkButton href="/teacher/courses" variant="ghost">
          {t("common.actions.cancel")}
        </LinkButton>
        <Button type="submit" icon="check" pending={pending} pendingLabel={t("teacher.courseNew.creating")}>
          {t("teacher.courseNew.submit")}
        </Button>
      </div>
    </form>
  );
}
