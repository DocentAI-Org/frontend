"use client";

import { useTranslations } from "next-intl";

import { Alert } from "@/components/Alert";
import { TextArea } from "@/components/TextArea";
import { TextField } from "@/components/TextField";
import { errorMessageKey } from "@/lib/api/errors";

import type { CourseFormState } from "./actions";

/** A course's name and description, with what to fix in each, to create or to edit it. */
export function CourseFields({ state, initial }: { state: CourseFormState; initial?: { name: string; description: string } }) {
  const t = useTranslations();
  const values = state.values ?? initial;
  return (
    <>
      {(state.nameError || state.descriptionError) && <Alert tone="danger">{t("teacher.courseNew.errorSummary")}</Alert>}
      {state.error && <Alert tone="danger">{t(errorMessageKey(state.error))}</Alert>}
      <TextField
        name="name"
        label={t("teacher.courseNew.name")}
        hint={t("teacher.courseNew.nameHelp")}
        placeholder={t("teacher.courseNew.namePlaceholder")}
        maxLength={80}
        defaultValue={values?.name}
        error={state.nameError ? t("teacher.courseNew.nameError") : undefined}
        required
      />
      <TextArea
        name="description"
        rows={3}
        maxLength={500}
        label={t("teacher.courseNew.description")}
        optional={t("teacher.courseNew.optional")}
        hint={t("teacher.courseNew.descriptionHelp")}
        defaultValue={values?.description}
        error={state.descriptionError ? t("teacher.courseNew.descriptionError") : undefined}
      />
    </>
  );
}
