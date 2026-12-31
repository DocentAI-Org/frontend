import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { ErrorState } from "@/components/ErrorState";
import { ListFooter } from "@/components/ListFooter";
import { MathText } from "@/components/MathText";
import { StatusBadge } from "@/components/StatusBadge";
import { listSubmissions } from "@/lib/api/exercises";
import { listState } from "@/lib/list";
import { routes } from "@/lib/routes";

const VERDICT = {
  correct: { tone: "success", icon: "check" },
  partially_correct: { tone: "warning", icon: "triangle-alert" },
  incorrect: { tone: "danger", icon: "x" },
  not_assessed: { tone: "neutral", icon: "info" }
} as const;

/** The exercises the student sent, latest first: the way back to their feedback and corrections. */
export async function PastExercises({
  courseId,
  params
}: {
  courseId: string;
  params: Record<string, string | string[] | undefined>;
}) {
  const { shown } = listState(params, ["recent"]);
  const [t, format, exercises] = await Promise.all([getTranslations(), getFormatter(), listSubmissions(courseId, shown)]);
  return (
    <section aria-labelledby="past-title" className="flex flex-col gap-4">
      <h2 id="past-title" className="text-xl font-semibold text-fg">
        {t("student.exercise.past.title")}
      </h2>
      {!exercises.ok ? (
        <ErrorState code={exercises.code} />
      ) : exercises.data.total === 0 ? (
        <p className="rounded-xl border border-dashed border-border-strong px-6 py-6 text-fg-muted">{t("student.exercise.past.empty")}</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface-raised">
            {exercises.data.items.map((s) => (
              <li key={s.id} className="flex flex-col gap-1 px-4 py-3">
                <Link
                  href={routes.studentSubmission(courseId, s.id)}
                  className="line-clamp-2 rounded-sm font-serif text-lg wrap-anywhere text-fg underline decoration-neutral-400 underline-offset-2 hover:decoration-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <MathText text={s.problem_statement} />
                </Link>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <StatusBadge {...VERDICT[s.verdict]} label={t(`student.feedback.verdict.${s.verdict}`)} />
                  <span className="text-sm text-fg-muted tabular-nums">
                    {format.dateTime(new Date(s.created_at), { dateStyle: "long" })}
                  </span>
                  {s.correction && <StatusBadge tone="info" icon="graduation-cap" label={t("common.correction.reviewed")} />}
                </div>
              </li>
            ))}
          </ul>
          <ListFooter path={routes.studentExercise(courseId)} params={params} shown={shown} total={exercises.data.total} />
        </>
      )}
    </section>
  );
}
