"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";

import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { MathText } from "@/components/MathText";
import { plainMath, splitMath } from "@/lib/math";
import { Select } from "@/components/Select";

import { errorMessageKey } from "@/lib/api/errors";
import { reach } from "@/lib/reach";

import { copyQuestionAction } from "./actions";

/** Copy an approved quiz question into the test (010 US1 AS3). */
export function CopyQuestion({ courseId, questions }: { courseId: string; questions: { id: string; statement: string }[] }) {
  const t = useTranslations("teacher.test");
  const tAll = useTranslations();
  const ids = useId();
  const [error, setError] = useState<string>();
  const [question, setQuestion] = useState(questions[0]?.id ?? "");
  // The select cannot draw its formulas, so the chosen question is also shown whole.
  const chosen = questions.find((q) => q.id === question && splitMath(q.statement).some((segment) => segment.kind !== "text"));
  const [pending, startTransition] = useTransition();

  return (
    <section aria-labelledby={`${ids}-title`} className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-6">
      <h4 id={`${ids}-title`} className="text-lg font-semibold text-fg">
        {t("copyTitle")}
      </h4>
      <div className="flex flex-col gap-2">
        <span id={`${ids}-label`} className="text-sm font-semibold text-fg">
          {t("copyLabel")}
        </span>
        <Select labelId={`${ids}-label`} options={questions.map((q) => ({ value: q.id, label: plainMath(q.statement) }))} value={question} onValueChange={setQuestion} />
        {chosen && (
          <p className="font-serif text-fg">
            <MathText text={chosen.statement} />
          </p>
        )}
      </div>
      {error && <Alert tone="danger">{tAll(errorMessageKey(error))}</Alert>}
      <div>
        <Button
          type="button"
          variant="secondary"
          icon="copy"
          pending={pending}
          onClick={() =>
            startTransition(async () => {
              const form = new FormData();
              form.set("course_id", courseId);
              form.set("question_id", question);
              setError(undefined);
              // Only a call that never got there returns something: the action redirects.
              const failed = await reach(copyQuestionAction(form));
              if (failed) setError(failed.code);
            })
          }
        >
          {t("copy")}
        </Button>
      </div>
    </section>
  );
}
