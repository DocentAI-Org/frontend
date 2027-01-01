import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Alert } from "@/components/Alert";
import { Button, LinkButton } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Select } from "@/components/Select";
import type { Schemas } from "@/lib/api/client";
import { listAllFragments, listDocuments } from "@/lib/api/documents";
import { errorMessageKey } from "@/lib/api/errors";
import { listAssignments, listTopics } from "@/lib/api/topics";
import { routes } from "@/lib/routes";

import { saveAssignmentsAction } from "./actions";
import { AssignmentForm } from "./AssignmentForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("teacher.topicAssignment");
  return { title: t("pageTitle") };
}

const PAGE = /\bp\. (\d+)$/;

/** Each section in document order, with the pages its fragments are on when the label has them. */
function sectionPages(fragments: Schemas["Fragment"][]) {
  const pages = new Map<string, number[]>();
  for (const fragment of fragments) {
    const found = PAGE.exec(fragment.location_label);
    const list = pages.get(fragment.section) ?? [];
    if (found) list.push(Number(found[1]));
    pages.set(fragment.section, list);
  }
  return [...pages].map(([section, list]) => ({
    section,
    pages: list.length ? { first: Math.min(...list), last: Math.max(...list) } : null
  }));
}

/** Topic assignment per section (#34, 001 US14 AS3, AS5), with the pages of each (spec 024). */
export default async function TopicAssignmentPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { saved, error } = await searchParams;
  const t = await getTranslations("teacher.topicAssignment");
  const tAll = await getTranslations();
  const [topics, documents, assignments] = await Promise.all([listTopics(id), listDocuments(id, {}, Infinity), listAssignments(id)]);
  if (!topics.ok) return <ErrorState code={topics.code} />;
  if (!documents.ok) return <ErrorState code={documents.code} />;

  const validated = documents.data.items.filter((d) => d.processing_status === "ready" && d.validation_status === "validated");
  const sections = await Promise.all(
    validated.map(async (doc) => {
      const fragments = await listAllFragments({ course_id: id, document_id: doc.id });
      return { doc, sections: fragments.ok ? sectionPages(fragments.data) : null };
    })
  );
  const current = (documentId: string, section: string): Schemas["TopicAssignment"] | undefined =>
    assignments.ok ? assignments.data.find((a) => a.document_id === documentId && a.section === section) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-fg-muted">{t("lead")}</p>
      {saved && <Alert tone="success">{t("saved")}</Alert>}
      {error && <Alert tone="danger">{error === "suggestions_changed" ? t("suggestionsChanged") : tAll(errorMessageKey(error))}</Alert>}
      {!assignments.ok && <Alert tone="danger">{t("suggestionsError")}</Alert>}
      {topics.data.length === 0 ? (
        <EmptyState icon="book-open" title={tAll("teacher.topics.emptyTitle")} body={tAll("teacher.topics.emptyBody")} />
      ) : sections.length === 0 ? (
        <EmptyState
          icon="file-text"
          title={t("noMaterialTitle")}
          body={t("noMaterialBody")}
          action={
            <LinkButton href={routes.teacherMaterial(id)} variant="secondary">
              {t("goToMaterial")}
            </LinkButton>
          }
        />
      ) : (
        <AssignmentForm action={saveAssignmentsAction}>
          <input type="hidden" name="course_id" value={id} />
          {sections.map(({ doc, sections: list }) => (
            <section key={doc.id} aria-labelledby={`doc-${doc.id}`} className="flex flex-col gap-2">
              <h2 id={`doc-${doc.id}`} className="text-lg font-semibold text-fg">
                {doc.file_name}
              </h2>
              {!list && <Alert tone="danger">{t("loadError")}</Alert>}
              {list && (
                <ul aria-label={t("listLabel")} className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface-raised px-4 sm:px-6">
                  {list.map(({ section, pages }) => {
                    const key = `${doc.id}::${section}`;
                    const assignment = current(doc.id, section);
                    return (
                      <li key={key} className="py-4">
                        <fieldset className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <legend className="float-left font-medium text-fg sm:w-1/2">
                            {section}
                            {pages && (
                              <span className="ml-2 text-sm font-normal text-fg-muted tabular-nums">
                                {pages.first === pages.last ? t("page", { page: pages.first }) : t("pages", pages)}
                              </span>
                            )}
                          </legend>
                          <input type="hidden" name="key" value={key} />
                          <input
                            type="hidden"
                            name={`current:${key}`}
                            value={assignment ? `${assignment.id}|${assignment.status}|${assignment.topic_id}` : ""}
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label id={`label-${key}`} className="sr-only" htmlFor={`select-${key}`}>
                              {t("topicFor")}
                            </label>
                            <Select
                              id={`select-${key}`}
                              labelId={`label-${key}`}
                              name={`topic:${key}`}
                              defaultValue={assignment?.topic_id ?? ""}
                              className="min-w-48"
                              options={[
                                { value: "", label: t("none") },
                                ...topics.data.map((topic) => ({ value: topic.id, label: topic.name }))
                              ]}
                            />
                            {assignment && (
                              <span
                                className={`rounded-sm border px-2 py-0.5 text-xs font-semibold ${assignment.status === "suggested" ? "border-warning-300 bg-warning-50 text-warning-900" : "border-teacher-300 bg-teacher-50 text-teacher-800"}`}
                              >
                                {assignment.status === "suggested" ? t("suggested") : t("confirmed")}
                              </span>
                            )}
                          </div>
                        </fieldset>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
          <Button type="submit" icon="check" className="self-end">
            {t("save")}
          </Button>
        </AssignmentForm>
      )}
    </div>
  );
}
