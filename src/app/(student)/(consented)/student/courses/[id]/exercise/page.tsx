import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AccessDenied, deniedReasonFor } from "@/components/AccessDenied";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { getCourseAllowance } from "@/lib/api/chat";
import { getStudentCourse } from "@/lib/api/courses";
import { getSubmission } from "@/lib/api/exercises";
import { routes } from "@/lib/routes";

import { ExerciseForm } from "./ExerciseForm";
import { PastExercises } from "./PastExercises";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("student.exercise");
  return { title: t("pageTitle") };
}

export default async function ExercisePage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const from = typeof query.from === "string" ? await getSubmission(id, query.from) : null;
  const again = from?.ok ? from.data : undefined;
  const problem = again?.problem_statement ?? (typeof query.problem === "string" ? query.problem : undefined);
  const t = await getTranslations("student");
  const [course, allowance] = await Promise.all([getStudentCourse(id), getCourseAllowance(id, "feedback")]);
  if (!course.ok) {
    return course.status === 404 || course.status === 403 ? (
      <AccessDenied reason={deniedReasonFor(course.code)} home="/student/courses" />
    ) : (
      <ErrorState code={course.code} />
    );
  }
  if (!allowance.ok) return <ErrorState code={allowance.code} />;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        title={t("exercise.title")}
        lead={t("exercise.lead")}
        back={{ href: routes.studentCourse(id), label: course.data.name }}
      />
      <ExerciseForm
        courseId={id}
        acknowledged={course.data.disclosure_acknowledged}
        allowance={allowance.data}
        initialProblem={problem?.slice(0, 2000)}
        initialSteps={again?.worked_answer}
      />
      <PastExercises courseId={id} params={query} />
    </div>
  );
}
