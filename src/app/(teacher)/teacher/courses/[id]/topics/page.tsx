import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Alert } from "@/components/Alert";
import { LinkButton } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { UnassignedWarning } from "@/components/UnassignedWarning";
import { errorMessageKey } from "@/lib/api/errors";
import { listQuestions } from "@/lib/api/quizzes";
import { listTopics } from "@/lib/api/topics";
import { routes } from "@/lib/routes";

import { SortableTopics } from "./SortableTopics";
import { AddTopicForm } from "./TopicForms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("teacher.topics");
  return { title: t("pageTitle") };
}

/** Course topics (#33, 001 US14 AS1, AS2, AS4). */
export default async function TopicsPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ added?: string; renamed?: string; deleted?: string; error?: string }>;
}) {
  const { id } = await params;
  const { added, renamed, deleted, error } = await searchParams;
  const t = await getTranslations();
  const topics = await listTopics(id);
  if (!topics.ok) return <ErrorState code={topics.code} />;

  // How many quiz questions each topic would take with it if deleted.
  const questionCounts = await Promise.all(
    topics.data.map(async (topic) => {
      const questions = await listQuestions(id, "pending", topic.id, {}, 1);
      if (!questions.ok) return null;
      const { pending, approved, rejected } = questions.data.counts;
      return pending + approved + rejected;
    })
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-3xl text-fg-muted">{t("teacher.topics.lead")}</p>
        {/* Always here: the warning's link goes once every section has a topic. */}
        {topics.data.length > 0 && (
          <LinkButton href={routes.teacherTopicAssignment(id)} variant="secondary">
            {t("teacher.topics.seeAssignment")}
          </LinkButton>
        )}
      </div>
      {added && <Alert tone="success">{t("teacher.topics.added", { name: added })}</Alert>}
      {renamed && <Alert tone="success">{t("teacher.topics.renamed", { name: renamed })}</Alert>}
      {deleted && <Alert tone="success">{t("teacher.topics.deleted")}</Alert>}
      {error && <Alert tone="danger">{t(errorMessageKey(error))}</Alert>}
      <UnassignedWarning courseId={id} hasTopics={topics.data.length > 0} />
      {topics.data.length === 0 ? (
        <EmptyState icon="book-open" title={t("teacher.topics.emptyTitle")} body={t("teacher.topics.emptyBody")} />
      ) : (
        <SortableTopics
          courseId={id}
          label={t("teacher.topics.listLabel")}
          topics={topics.data.map(({ id: topicId, name, assignment_count }, index) => ({
            id: topicId,
            name,
            assignment_count,
            question_count: questionCounts[index]
          }))}
        />
      )}
      <AddTopicForm courseId={id} first={topics.data.length === 0} />
    </div>
  );
}
