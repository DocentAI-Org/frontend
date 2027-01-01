"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { Alert } from "@/components/Alert";
import { LimitReachedBanner } from "@/components/AllowanceNotice";
import { Button } from "@/components/Button";
import { FocusedHeading } from "@/components/FocusedHeading";
import { LeaveGuard } from "@/components/LeaveGuard";
import { reachedAllowance } from "@/lib/allowance";
import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { routes } from "@/lib/routes";
import { UNREACHABLE, orUnreachable } from "@/lib/unreachable";

import { DisclosureGate } from "../DisclosureGate";
import { submitAction } from "./actions";

const FIELD =
  "w-full rounded-lg border border-border-strong bg-surface-raised px-4 py-2 text-base text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:bg-surface-sunken aria-invalid:border-danger-600";

/** Submit a worked exercise (#11, 001 US6 AS1, AS5, AS6): write, review, send. */
export function ExerciseForm({
  courseId,
  acknowledged: initiallyAcknowledged,
  allowance,
  initialProblem = "",
  initialSteps = ""
}: {
  courseId: string;
  /** Whether the student accepted the tutor's notice in this course; without it nothing can be sent. */
  acknowledged: boolean;
  /** Messages left for exercise feedback in the course (backend specs/019). */
  allowance: Schemas["Allowance"];
  /** A practice statement from a mistake review (spec 007 US2 AS3). */
  initialProblem?: string;
  /** The steps of an exercise already sent, to correct them. */
  initialSteps?: string;
}) {
  const t = useTranslations("student");
  const tAll = useTranslations();
  const router = useRouter();
  const ids = useId();
  const problemRef = useRef<HTMLTextAreaElement>(null);
  const stepsRef = useRef<HTMLTextAreaElement>(null);
  // Kept after "Editar" so nothing typed is lost; `reviewing` switches to the review step.
  const [values, setValues] = useState({ problem: initialProblem, steps: initialSteps });
  const [acknowledged, setAcknowledged] = useState(initiallyAcknowledged);
  const [reviewing, setReviewing] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reached, setReached] = useState(allowance.remaining === 0 ? allowance : null);
  const [pending, startTransition] = useTransition();

  // What was being sent when the connection was lost.
  const cutOff = useRef<typeof values | null>(null);
  const isDirty = () => {
    const problem = problemRef.current?.value ?? values.problem;
    const steps = stepsRef.current?.value ?? values.steps;
    return problem.trim() !== initialProblem.trim() || steps.trim() !== initialSteps.trim();
  };

  const submit = () =>
    startTransition(async () => {
      const lost = cutOff.current?.problem === values.problem && cutOff.current.steps === values.steps;
      const result = await orUnreachable(submitAction(courseId, values.problem, values.steps, lost), { code: UNREACHABLE, details: {} });
      cutOff.current = result.code === UNREACHABLE ? values : null;
      const reachedNow = reachedAllowance(allowance, result.code, result.details ?? {});
      if (reachedNow) setReached(reachedNow);
      else if (result.code === "consent_required") {
        router.push(`/student/consent?next=${encodeURIComponent(routes.studentExercise(courseId))}` as never);
      } else if (result.code === "disclosure_not_acknowledged") setAcknowledged(false);
      else setError(result.code);
    });

  const edit = () => {
    setReviewing(false);
    requestAnimationFrame(() => problemRef.current?.focus());
  };

  if (!acknowledged) {
    return <DisclosureGate courseId={courseId} allowance={allowance} onAccepted={() => setAcknowledged(true)} />;
  }

  if (reached) {
    return (
      <div className="flex flex-col gap-6">
        <LimitReachedBanner allowance={reached} variant="exercise" />
        <Fields ids={ids} disabled defaults={values} problemRef={problemRef} stepsRef={stepsRef} invalid={false} />
      </div>
    );
  }

  if (reviewing) {
    return (
      <section aria-labelledby={`${ids}-review`} className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-6">
        <LeaveGuard isDirty={isDirty} />
        <div>
          <FocusedHeading id={`${ids}-review`} className="text-xl font-semibold text-fg">
            {t("exercise.reviewTitle")}
          </FocusedHeading>
          <p className="text-fg-muted">{t("exercise.reviewLead")}</p>
        </div>
        <dl className="flex flex-col gap-4">
          <div>
            <dt className="text-sm font-semibold text-fg-muted">{t("exercise.problem")}</dt>
            <dd className="font-serif text-lg whitespace-pre-line text-fg">{values.problem}</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-fg-muted">{t("exercise.steps")}</dt>
            <dd className="font-serif whitespace-pre-line text-fg">{values.steps}</dd>
          </div>
        </dl>
        {error && <Alert tone="danger">{tAll(errorMessageKey(error))}</Alert>}
        {error === UNREACHABLE && <p className="text-fg">{t("exercise.maybeSent")}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" icon="chevron-left" onClick={edit}>
            {t("exercise.edit")}
          </Button>
          <Button
            type="button"
            icon="send"
            pending={pending}
            pendingLabel={t("exercise.checking")}
            onClick={submit}
          >
            {t("exercise.send")}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        const problem = problemRef.current?.value.trim() ?? "";
        const steps = stepsRef.current?.value.trim() ?? "";
        if (!problem || !steps) return setEmpty(true);
        setEmpty(false);
        setError(null);
        setValues({ problem, steps });
        setReviewing(true);
      }}
    >
      <LeaveGuard isDirty={isDirty} />
      {empty && <Alert tone="danger">{t("exercise.emptyError")}</Alert>}
      <Fields ids={ids} defaults={values} problemRef={problemRef} stepsRef={stepsRef} invalid={empty} />
      <Button type="submit" icon="eye" className="self-end">
        {t("exercise.review")}
      </Button>
    </form>
  );
}

type FieldsProps = {
  ids: string;
  disabled?: boolean;
  invalid: boolean;
  defaults: { problem: string; steps: string };
  problemRef: React.RefObject<HTMLTextAreaElement | null>;
  stepsRef: React.RefObject<HTMLTextAreaElement | null>;
};

function Fields({ ids, disabled = false, invalid, defaults, problemRef, stepsRef }: FieldsProps) {
  const t = useTranslations("student.exercise");
  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${ids}-problem`} className="text-sm font-semibold text-fg">
          {t("problem")}
        </label>
        <textarea
          ref={problemRef}
          id={`${ids}-problem`}
          rows={2}
          maxLength={2000}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          defaultValue={defaults.problem}
          placeholder={t("problemPlaceholder")}
          className={FIELD}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${ids}-steps`} className="text-sm font-semibold text-fg">
          {t("steps")}
        </label>
        <p id={`${ids}-steps-help`} className="text-sm text-fg-muted">
          {t("stepsHelp")}
        </p>
        <textarea
          ref={stepsRef}
          id={`${ids}-steps`}
          rows={6}
          maxLength={4000}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={`${ids}-steps-help`}
          defaultValue={defaults.steps}
          className={`${FIELD} font-mono`}
        />
      </div>
    </>
  );
}
