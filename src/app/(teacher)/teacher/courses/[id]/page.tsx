import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { headers } from "next/headers";

import { Alert } from "@/components/Alert";
import { Button, LinkButton } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { DoneAlert } from "@/components/DoneAlert";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { ListFooter } from "@/components/ListFooter";
import { ListToolbar } from "@/components/ListToolbar";
import { NoMatches } from "@/components/NoMatches";
import { StatusBadge } from "@/components/StatusBadge";
import type { Schemas } from "@/lib/api/client";
import { getTeacherCourse, listCourseStudents } from "@/lib/api/courses";
import { listDocuments } from "@/lib/api/documents";
import { errorMessageKey } from "@/lib/api/errors";
import { apiQuery, listState, toSearch, withParams } from "@/lib/list";
import { routes } from "@/lib/routes";

import { EditCourse } from "./EditCourse";
import { regenerateCodeAction, restoreStudentAction, revokeStudentAction, setCodeActiveAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("teacher.course");
  return { title: t("pageTitle") };
}

async function appOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const SORTS = ["joined", "name"] as const;
const DONE = { removed: "teacher.course.students.removedToast", restored: "teacher.course.students.restoredToast" };

/** Course overview (#16): invitation code and link, students (001 US4 AS2–AS4). */
export default async function TeacherCoursePage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { code: codeStatus, error, done = "" } = query as { code?: string; error?: string; done?: string };
  const list = listState(query, SORTS);
  const t = await getTranslations();
  const format = await getFormatter();
  const [course, students] = await Promise.all([
    getTeacherCourse(id),
    listCourseStudents(id, apiQuery(list, SORTS), list.shown)
  ]);
  if (!course.ok) return null; // the layout shows the error
  const code = course.data.class_code;
  // Built from the app's own route, not the API's invitation_path (003 FR-004).
  const link = `${await appOrigin()}${routes.join(code)}`;
  const kept = toSearch({ q: query.q, sort: query.sort, shown: query.shown });
  const fields = { course_id: id, list: kept.toString() };
  // A student's page comes back to this list as it is.
  const studentQuery = kept.size ? `?${new URLSearchParams({ back: withParams(routes.teacherCourse(id), kept, {}) })}` : "";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <NextStep courseId={id} />
        <EditCourse courseId={id} name={course.data.name} description={course.data.description ?? ""} />
      </div>
      <section aria-labelledby="invite-title" className="flex flex-col gap-4">
        <div>
          <h2 id="invite-title" className="text-lg font-semibold text-fg">
            {t("teacher.course.invite.title")}
          </h2>
          <p className="text-sm text-fg-muted">{t("teacher.course.invite.lead")}</p>
        </div>
        {codeStatus === "new" && <Alert tone="success">{t("teacher.course.code.regenerated")}</Alert>}
        {error && <Alert tone="danger">{t(errorMessageKey(error))}</Alert>}
        <div
          className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-6"
          data-component="ClassCode"
          data-variant={course.data.class_code_active ? "active" : "disabled"}
        >
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-fg">{t("teacher.course.code.label")}</p>
            <div className="flex flex-wrap items-center gap-4">
              <span
                data-testid="class-code"
                className={`rounded-md border border-border-strong bg-surface px-4 py-2 font-mono text-2xl font-semibold tracking-widest ${course.data.class_code_active ? "text-fg" : "text-fg-muted line-through"}`}
              >
                {code}
              </span>
              {course.data.class_code_active ? (
                <CopyButton value={code} label={t("teacher.course.code.copy")} copiedLabel={t("teacher.course.code.copied")} />
              ) : (
                <StatusBadge tone="neutral" icon="lock" label={t("teacher.course.code.disabled")} />
              )}
            </div>
          </div>
          {course.data.class_code_active ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="invitation-link" className="text-sm font-medium text-fg">
                {t("teacher.course.code.linkLabel")}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="invitation-link"
                  type="text"
                  readOnly
                  value={link}
                  className="min-h-11 w-full rounded-lg border border-border-strong bg-surface-raised px-4 font-mono text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />
                <CopyButton value={link} label={t("teacher.course.code.copyLink")} copiedLabel={t("teacher.course.code.copied")} />
              </div>
            </div>
          ) : (
            <p className="text-fg-muted">{t("teacher.course.code.disabledBody")}</p>
          )}
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <ConfirmDialog
              trigger={t("teacher.course.code.regenerate")}
              triggerIcon="refresh-cw"
              title={t("teacher.course.regenTitle")}
              body={t("teacher.course.regenBody", { code })}
              confirmLabel={t("teacher.course.code.regenerate")}
              cancelLabel={t("common.actions.cancel")}
              action={regenerateCodeAction}
              fields={fields}
            />
            <form action={setCodeActiveAction}>
              <input type="hidden" name="course_id" value={id} />
              <input type="hidden" name="list" value={fields.list} />
              <input type="hidden" name="active" value={String(!course.data.class_code_active)} />
              <Button type="submit" variant="ghost" icon={course.data.class_code_active ? "lock" : "check"}>
                {course.data.class_code_active ? t("teacher.course.code.disable") : t("teacher.course.code.enable")}
              </Button>
            </form>
          </div>
        </div>
      </section>

      <section aria-labelledby="students-title" className="flex flex-col gap-4">
        <h2 id="students-title" className="text-lg font-semibold text-fg">
          {t("teacher.course.students.title")}
        </h2>
        <DoneAlert done={done} messages={DONE} />
        {!students.ok ? (
          <ErrorState code={students.code} />
        ) : students.data.total === 0 && !list.q ? (
          <EmptyState
            icon="users"
            title={t("teacher.course.students.emptyTitle")}
            body={t("teacher.course.students.emptyBody", { code })}
          />
        ) : (
          <>
            <ListToolbar
              searchLabel={t("teacher.course.students.search")}
              sorts={SORTS.map((value) => ({ value, label: t(`common.list.sorts.${value}`) }))}
            />
            {students.data.items.length === 0 ? (
              <NoMatches q={list.q} />
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface-raised px-4 sm:px-6">
                {students.data.items.map((student) => (
                  <li key={student.student_id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div className="flex flex-col gap-1">
                      <Link
                        href={routes.teacherStudent(id, student.student_id, studentQuery)}
                        className="w-fit rounded-sm font-semibold text-fg underline decoration-neutral-400 underline-offset-2 hover:decoration-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        {student.display_name}
                      </Link>
                      <span className="text-sm text-fg-muted tabular-nums">
                        {t("teacher.course.students.joined", {
                          date: format.dateTime(new Date(student.joined_at), { dateStyle: "long" })
                        })}
                      </span>
                    </div>
                    <StudentAccess student={student} fields={{ ...fields, student_id: student.student_id }} />
                  </li>
                ))}
              </ul>
            )}
            {students.data.items.length > 0 && (
              <ListFooter path={routes.teacherCourse(id)} params={query} shown={list.shown} total={students.data.total} />
            )}
          </>
        )}
      </section>
    </div>
  );
}

/** Removes a student from the course, or lets a removed one back in. */
async function StudentAccess({ student, fields }: { student: Schemas["CourseStudent"]; fields: Record<string, string> }) {
  const t = await getTranslations();
  if (student.status === "active") {
    return (
      <ConfirmDialog
        trigger={t("teacher.course.students.revoke")}
        triggerVariant="ghost"
        title={t("teacher.course.students.revokeTitle", { name: student.display_name })}
        body={t("teacher.course.students.revokeBody")}
        confirmLabel={t("teacher.course.students.revoke")}
        cancelLabel={t("common.actions.cancel")}
        confirmVariant="danger"
        action={revokeStudentAction}
        fields={fields}
      />
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge tone="neutral" icon="lock" label={t("teacher.course.students.revoked")} />
      <form action={restoreStudentAction}>
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <Button
          type="submit"
          variant="ghost"
          aria-label={t("teacher.course.students.restoreLabel", { name: student.display_name })}
        >
          {t("teacher.course.students.restore")}
        </Button>
      </form>
    </div>
  );
}

/** Points to the material while none is validated: without it the tutor cannot answer anything. */
async function NextStep({ courseId }: { courseId: string }) {
  const t = await getTranslations("teacher.course.nextStep");
  const documents = await listDocuments(courseId, {}, Infinity);
  if (!documents.ok || documents.data.items.some((d) => d.validation_status === "validated")) return null;
  return (
    <Alert
      tone="info"
      title={t("title")}
      action={
        <LinkButton href={routes.teacherMaterial(courseId)} variant="secondary" icon="file-text">
          {t("link")}
        </LinkButton>
      }
    >
      <p className="text-fg">{t("body")}</p>
    </Alert>
  );
}
