import type { Metadata, Route } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { AccessDenied } from "@/components/AccessDenied";
import { LinkButton } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { LearningRecord } from "@/components/LearningRecord";
import { NextStepsList } from "@/components/NextSteps";
import { PageHeader } from "@/components/PageHeader";
import { RiskReasons } from "@/components/RiskReasons";
import { StatusBadge } from "@/components/StatusBadge";
import { TopicProgressList } from "@/components/TopicProgress";
import type { Schemas } from "@/lib/api/client";
import { listCourseStudents } from "@/lib/api/courses";
import { getStudentRisk } from "@/lib/api/dashboard";
import { getStudentNextSteps, getStudentProgress } from "@/lib/api/progress";
import { getErrorTypes, getStudentLearningRecord } from "@/lib/api/exercises";
import { toSearch, withParams } from "@/lib/list";
import { routes } from "@/lib/routes";

import { listBack } from "../../backLink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("teacher.student");
  return { title: t("pageTitle") };
}

const TH = "pb-2 pr-4 text-left text-sm font-semibold text-fg-muted";

/** Weekly activity of a student (spec 006; quizzes since 009 US2 AS2). */
async function ActivityTable({
  risk,
  titleId = "weeks-title",
  headingLevel = 3
}: {
  risk: Schemas["StudentRisk"];
  titleId?: string;
  headingLevel?: 2 | 3;
}) {
  const t = await getTranslations("teacher.risk");
  const format = await getFormatter();
  const Heading = `h${headingLevel}` as const;
  // Weeks are calendar dates (Mondays, UTC): formatted in UTC so they never shift a day.
  const monday = (date: string) => format.dateTime(new Date(date), { day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <div className="flex flex-col gap-2">
      <Heading id={titleId} className={headingLevel === 2 ? "text-lg font-semibold text-fg" : "font-semibold text-fg"}>
        {t("activityTitle")}
      </Heading>
      <p className="text-sm text-fg-muted">{t("activityBasis")}</p>
      {/* Focusable so the table can be scrolled by keyboard on narrow screens. */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby={titleId}>
        <table aria-labelledby={titleId} className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={TH}>
                {t("colWeek")}
              </th>
              <th scope="col" className={TH}>
                {t("colMessages")}
              </th>
              <th scope="col" className={TH}>
                {t("colExercises")}
              </th>
              <th scope="col" className={TH}>
                {t("colQuizzes")}
              </th>
            </tr>
          </thead>
          <tbody>
            {risk.weekly_activity.map((week) => (
              <tr key={week.week_start} className="border-b border-border last:border-b-0">
                <th scope="row" className="py-2 pr-4 text-left font-normal text-fg">
                  {t("week", { date: monday(week.week_start) })}
                </th>
                <td className="py-2 pr-4 text-fg tabular-nums">{format.number(week.messages)}</td>
                <td className="py-2 pr-4 text-fg tabular-nums">{format.number(week.exercises)}</td>
                <td className="py-2 pr-4 text-fg tabular-nums">{format.number(week.quizzes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Why a flagged student appears on the dashboard (spec 006 US2 AS2): reasons and weekly activity. */
async function WhyFlagged({ risk }: { risk: Schemas["StudentRisk"] }) {
  const t = await getTranslations("teacher.risk");
  const td = await getTranslations("teacher.dashboard");
  const format = await getFormatter();
  const day = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "long" });
  return (
    <section
      aria-labelledby="why-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-6"
      data-component="RiskWhy"
    >
      <div className="flex flex-col gap-1">
        <h2 id="why-title" className="text-lg font-semibold text-fg">
          {t("whyTitle")}
        </h2>
        <p className="text-sm text-fg-muted">{td("atRiskBasis")}</p>
      </div>
      <RiskReasons reasons={risk.reasons} />
      <p className="text-sm text-fg-muted">
        {risk.last_activity_at ? t("lastSeen", { date: day(risk.last_activity_at) }) : t("noActivity")}
      </p>
      <ActivityTable risk={risk} />
      {risk.criteria_provisional && (
        <p className="flex items-start gap-2 text-sm text-fg-muted">
          <Icon name="info" className="mt-0.5 size-4 shrink-0" />
          <span>{t("provisional")}</span>
        </p>
      )}
    </section>
  );
}

/**
 * A student's learning record (#28, spec 005 US3) and, when they are flagged, why (spec 006 US2);
 * their recommended next steps, as the student sees them (020 US2).
 * Mastery and quizzes are P2 stories not defined yet.
 */
export default async function StudentRecordPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string; studentId: string }>;
  searchParams: Promise<{ from?: string; period?: string; view?: string; back?: string }>;
}) {
  const { id, studentId } = await params;
  const { from, period, view, back: list } = await searchParams;
  const t = await getTranslations("teacher.student");
  const tr = await getTranslations("teacher.risk");
  const tc = await getTranslations("teacher.course");
  const [students, record, taxonomy, risk, progress, nextSteps] = await Promise.all([
    listCourseStudents(id, {}, Infinity),
    getStudentLearningRecord(id, studentId),
    getErrorTypes(),
    getStudentRisk(id, studentId),
    getStudentProgress(id, studentId),
    getStudentNextSteps(id, studentId)
  ]);
  if (!students.ok) return <ErrorState code={students.code} />;
  const student = students.data.items.find((s) => s.student_id === studentId);
  if (!student) return <AccessDenied reason="not-found" home={routes.teacherCourse(id)} />;
  const back =
    from === "dashboard"
      ? { href: withParams(routes.teacherDashboard(id), toSearch({ period, view }), {}) as Route, label: tr("back") }
      : { href: listBack(routes.teacherCourse(id), list), label: t("backToCourse") };
  // The examples come back here, to this page as it was reached.
  const here = withParams(routes.teacherStudent(id, studentId), toSearch({ from, period, view, back: list }), {});
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        title={student.display_name}
        lead={t("mistakesLead")}
        back={back}
        actions={
          <LinkButton href={`${routes.teacherConversations(id)}?student=${studentId}` as Route} variant="secondary" icon="message-circle">
            {t("conversations")}
          </LinkButton>
        }
      />
      {student.status !== "active" && <StatusBadge tone="neutral" icon="lock" label={tc("students.revoked")} />}
      {risk.ok && risk.data.at_risk && <WhyFlagged risk={risk.data} />}
      {risk.ok && !risk.data.at_risk && (
        <section className="rounded-xl border border-border bg-surface-raised p-6">
          <ActivityTable risk={risk.data} headingLevel={2} />
        </section>
      )}
      {nextSteps.ok && (
        <NextStepsList
          nextSteps={nextSteps.data}
          taxonomy={taxonomy.ok ? taxonomy.data : null}
          audience="teacher"
          hasTopics={!progress.ok || progress.data.topics.length > 0}
        />
      )}
      <section aria-labelledby="progress-title" className="flex flex-col gap-4">
        <h2 id="progress-title" className="text-xl font-semibold text-fg">
          {t("progressTitle")}
        </h2>
        {!progress.ok ? (
          <ErrorState code={progress.code} />
        ) : (
          <TopicProgressList
            progress={progress.data}
            taxonomy={taxonomy.ok ? taxonomy.data : null}
            audience="teacher"
            exampleHref={(submissionId) => routes.teacherSubmission(id, submissionId, here)}
            headingLevel={3}
          />
        )}
      </section>
      <section aria-labelledby="errors-title" className="flex flex-col gap-4">
        <h2 id="errors-title" className="text-xl font-semibold text-fg">
          {t("errorsTitle")}
        </h2>
        {!record.ok ? (
          <ErrorState code={record.code} />
        ) : record.data.length === 0 ? (
          <EmptyState
            icon="chart-column"
            title={t("noMistakesTitle", { name: student.display_name })}
            body={t("noMistakesBody")}
          />
        ) : (
          <LearningRecord
            entries={record.data}
            taxonomy={taxonomy.ok ? taxonomy.data : null}
            exampleHref={(submissionId) => routes.teacherSubmission(id, submissionId, here)}
          />
        )}
      </section>
    </div>
  );
}
