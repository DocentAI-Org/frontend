"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";

import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { CitationNotes } from "@/components/CitationNotes";
import { Icon } from "@/components/Icon";
import { LeaveGuard } from "@/components/LeaveGuard";
import { Select } from "@/components/Select";
import { TextArea } from "@/components/TextArea";
import { MathText } from "@/components/MathText";
import { QuestionOptionsFields } from "@/components/QuestionOptionsFields";
import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { levelKey } from "@/lib/quiz/levels";
import { optionsProblem } from "@/lib/quiz/options";
import { reach } from "@/lib/reach";

import { editQuestionAction, reviewQuestionAction } from "./actions";

type Question = Schemas["TeacherQuestion"];

/** One question to review (#30 questions.html, 008 US1 AS1, AS4–AS6). */
export function QuestionCard({ courseId, question, view }: { courseId: string; question: Question; view: string }) {
  const t = useTranslations("teacher.questions");
  const tQuiz = useTranslations("common.quiz");
  const format = useFormatter();
  const ids = useId();
  const [editing, setEditing] = useState(false);
  const q = question;
  // The draft solved without its key disagrees, or finds several or no right options (backend
  // specs/025). The check is fallible too, so its choice is shown neutrally, never as the answer.
  const doubted = q.key_check === "disagrees" || q.key_check === "several" || q.key_check === "no_right";
  const notice = { disagrees: "keyCheckDisagrees", several: "keyCheckSeveral", no_right: "keyCheckNoRight" } as const;
  const checked = (i: number) => doubted && q.key_check_options.includes(i);

  return (
    <article aria-labelledby={`${ids}-statement`} className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex items-center rounded-sm border border-border-strong px-2 py-1 font-semibold text-fg">
          {t("difficulty", { level: tQuiz(levelKey(q.difficulty)) })}
        </span>
        <span className="text-fg-muted">{q.topic_name}</span>
        <abbr
          title={q.origin === "edited" ? t("editedLabel") : t("aiTagLabel")}
          className="rounded-sm border border-info-300 px-1 text-xs font-bold text-info-800 no-underline"
        >
          {q.origin === "edited" ? t("edited") : t("aiTag")}
        </abbr>
      </div>

      {editing ? (
        <QuestionEditor courseId={courseId} question={q} view={view} titleId={`${ids}-statement`} onCancel={() => setEditing(false)} />
      ) : (
        <>
          <h3 id={`${ids}-statement`} className="font-serif text-xl font-semibold text-fg">
            <MathText text={q.statement} />
          </h3>
          {doubted && (
            <p
              role="note"
              className="flex items-start gap-2 rounded-lg border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-fg"
              data-component="KeyCheckNotice"
            >
              <Icon name="triangle-alert" className="mt-0.5 size-4 shrink-0 text-warning-900" />
              <span>
                {t(notice[q.key_check as keyof typeof notice], {
                  options: format.list(
                    q.key_check_options.map((i) => `${String.fromCharCode(65 + i)} «${q.options[i]}»`),
                    { type: "conjunction" }
                  )
                })}
              </span>
            </p>
          )}
          <ol aria-label={t("optionsLabel")} className="flex flex-col gap-2">
            {q.options.map((option, i) => {
              const right = i === q.correct_option;
              return (
                <li
                  key={i}
                  className={`flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-4 py-2 ${right ? "border-success-300 bg-success-50" : "border-border"}`}
                >
                  <span className="font-semibold text-fg-muted" aria-hidden="true">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="text-fg"><MathText text={option} /></span>
                  {(right || checked(i)) && (
                    <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
                      {right && (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-success-800">
                          <Icon name="check" />
                          {tQuiz("correctAnswer")}
                        </span>
                      )}
                      {checked(i) && (
                        <span className="inline-flex items-center gap-1 text-sm text-fg-muted">
                          <Icon name="info" />
                          {t("keyCheckMark")}
                        </span>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <div>
            <p className="text-sm font-semibold text-fg-muted">{t("explanation")}</p>
            <p className="text-fg"><MathText text={q.explanation} /></p>
          </div>
          {q.citations.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <CitationNotes citations={q.citations} />
            </div>
          )}
          {q.status === "approved" && (
            <p className="text-sm text-fg-muted tabular-nums">
              {q.answered_count > 0 && q.correct_rate !== null
                ? t("stats", { count: q.answered_count, rate: format.number(q.correct_rate, { style: "percent" }) })
                : t("notAnswered")}
            </p>
          )}
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {q.status !== "approved" && <ReviewButton courseId={courseId} question={q} view={view} status="approved" />}
            {q.status !== "rejected" && <ReviewButton courseId={courseId} question={q} view={view} status="rejected" />}
            <Button type="button" variant="ghost" icon="settings" onClick={() => setEditing(true)}>
              {tQuiz("edit")}
            </Button>
          </div>
        </>
      )}
    </article>
  );
}

function ReviewButton({ courseId, question, view, status }: { courseId: string; question: Question; view: string; status: "approved" | "rejected" }) {
  const tQuiz = useTranslations("common.quiz");
  const tAll = useTranslations();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-2"
      action={(form) => {
        startTransition(async () => {
          setError(undefined);
          // Only a call that never got there returns something: the action redirects.
          const failed = await reach(reviewQuestionAction(form));
          if (failed) setError(failed.code);
        });
      }}
    >
      <input type="hidden" name="course_id" value={courseId} />
      <input type="hidden" name="question_id" value={question.id} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="view" value={view} />
      <Button type="submit" variant={status === "approved" ? "primary" : "secondary"} icon={status === "approved" ? "check" : "x"} pending={pending}>
        {tQuiz(status === "approved" ? "approve" : "reject")}
      </Button>
      {error && <Alert tone="danger">{tAll(errorMessageKey(error))}</Alert>}
    </form>
  );
}

type Errors = { statement?: string; options?: string; explanation?: string; form?: string };

/** Edit form (008 US1 AS5): checked here first, so the teacher sees what to fix at once. */
function QuestionEditor({
  courseId,
  question,
  view,
  titleId,
  onCancel
}: {
  courseId: string;
  question: Question;
  view: string;
  titleId: string;
  onCancel: () => void;
}) {
  const t = useTranslations("teacher.questions");
  const tQuiz = useTranslations("common.quiz");
  const tAll = useTranslations();
  const ids = useId();
  const [statement, setStatement] = useState(question.statement);
  const [options, setOptions] = useState([...question.options]);
  const [correct, setCorrect] = useState(question.correct_option);
  const [explanation, setExplanation] = useState(question.explanation);
  const [difficulty, setDifficulty] = useState(String(question.difficulty));
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  const isDirty = () =>
    statement !== question.statement ||
    options.some((o, i) => o !== question.options[i]) ||
    correct !== question.correct_option ||
    explanation !== question.explanation ||
    difficulty !== String(question.difficulty);

  const validate = (): Errors => {
    const found: Errors = {};
    const cleaned = options.map((o) => o.trim());
    if (!statement.trim()) found.statement = t("required");
    if (!explanation.trim()) found.explanation = t("required");
    const problem = optionsProblem(cleaned);
    if (problem) found.options = t(problem);
    return found;
  };

  const save = (approve: boolean) => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    startTransition(async () => {
      const result = await reach(editQuestionAction(courseId, question.id, view, {
        statement: statement.trim(),
        options: options.map((o) => o.trim()),
        correct_option: correct,
        explanation: explanation.trim(),
        difficulty: Number(difficulty),
        ...(approve ? { status: "approved" as const } : {})
      }));
      // Only reached on failure: success redirects.
      setErrors({ form: tAll(errorMessageKey(result.code)) });
    });
  };

  return (
    <form
      aria-label={t("editTitle")}
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save(true);
      }}
    >
      <h3 id={titleId} className="text-lg font-semibold text-fg">
        {t("editTitle")}
      </h3>
      <TextArea label={t("statement")} value={statement} onChange={(e) => setStatement(e.target.value)} rows={2} maxLength={1000} error={errors.statement} />
      <QuestionOptionsFields
        count={options.length}
        error={errors.options}
        field={(i) => ({ value: options[i], onChange: (e) => setOptions((all) => all.map((o, j) => (j === i ? e.target.value : o))) })}
        radio={(i) => ({ name: `${ids}-correct`, checked: correct === i, onChange: () => setCorrect(i) })}
      />
      <TextArea label={t("explanation")} value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={2} maxLength={1000} error={errors.explanation} />
      <div className="flex flex-col gap-2 sm:w-48">
        <span id={`${ids}-difficulty`} className="text-sm font-semibold text-fg">
          {t("difficultyLabel")}
        </span>
        <Select
          labelId={`${ids}-difficulty`}
          options={[1, 2, 3].map((level) => ({ value: String(level), label: tQuiz(levelKey(level)) }))}
          value={difficulty}
          onValueChange={setDifficulty}
        />
      </div>
      {errors.form && <Alert tone="danger">{errors.form}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          {t("cancel")}
        </Button>
        <Button type="button" variant="secondary" onClick={() => save(false)} disabled={pending}>
          {t("save")}
        </Button>
        <Button type="submit" icon="check" pending={pending}>
          {t("saveApprove")}
        </Button>
      </div>
      <LeaveGuard isDirty={isDirty} />
    </form>
  );
}
