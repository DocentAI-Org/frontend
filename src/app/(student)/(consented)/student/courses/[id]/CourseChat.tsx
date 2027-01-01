import { getLocale, getTranslations } from "next-intl/server";

import { AccessDenied, deniedReasonFor } from "@/components/AccessDenied";
import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { errorTypeLabel } from "@/components/LearningRecord";
import { NextStepLine } from "@/components/NextSteps";
import { getConversation, getCourseAllowance, listConversations } from "@/lib/api/chat";
import { getStudentCourse } from "@/lib/api/courses";
import { getErrorTypes } from "@/lib/api/exercises";
import { getNextSteps } from "@/lib/api/progress";
import { getStudentTutorSettings } from "@/lib/api/tutor";
import { waitedFor } from "@/lib/chat";
import { routes } from "@/lib/routes";

import { ChatScreen } from "./ChatScreen";
import { Conversations } from "./Conversations";

/** Loads everything the chat needs on the server; the conversation itself is interactive. */
export async function CourseChat({ courseId, conversationId }: { courseId: string; conversationId: string | null }) {
  const t = await getTranslations("student.chat");
  const locale = await getLocale();
  const [course, settings, allowance, conversation, taxonomy, nextSteps, conversations] = await Promise.all([
    getStudentCourse(courseId),
    getStudentTutorSettings(courseId),
    getCourseAllowance(courseId),
    conversationId ? getConversation(courseId, conversationId) : Promise.resolve(null),
    getErrorTypes(),
    getNextSteps(courseId),
    listConversations(courseId)
  ]);
  // Where the student starts, the first recommended step (023).
  const step = nextSteps.ok ? nextSteps.data.steps[0] : undefined;
  // Names for the adaptation sentence (014 US1); the chat itself is a client component.
  const errorTypeNames = Object.fromEntries(
    (taxonomy.ok ? taxonomy.data.items : []).map((type) => [type.code, errorTypeLabel(taxonomy.ok ? taxonomy.data : null, type.code, locale)])
  );
  if (!course.ok) {
    return course.status === 404 || course.status === 403 ? (
      <AccessDenied reason={deniedReasonFor(course.code)} home="/student/courses" />
    ) : (
      <ErrorState code={course.code} />
    );
  }
  if (!settings.ok) return <ErrorState code={settings.code} />;
  if (!allowance.ok) return <ErrorState code={allowance.code} />;
  if (conversation && !conversation.ok) {
    return conversation.status === 404 ? <AccessDenied reason="not-found" home="/student/courses" /> : <ErrorState code={conversation.code} />;
  }
  const messages = conversation?.ok ? conversation.data.messages : [];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 border-b border-border pb-4">
        <p className="text-sm text-fg-muted">{t("courseLabel")}</p>
        <h1 className="text-3xl font-semibold text-fg sm:text-4xl">{course.data.name}</h1>
        <p className="inline-flex items-center gap-2 text-sm text-teacher-700">
          <Icon name="graduation-cap" />
          <span>{t("teacherLine", { teacher: course.data.teacher_name })}</span>
        </p>
        {step && <NextStepLine step={step} href={routes.studentProgress(courseId)} />}
      </div>
      {conversations.ok && <Conversations courseId={courseId} current={conversationId} items={conversations.data.items} />}
      <ChatScreen
        courseId={courseId}
        conversationId={conversationId}
        acknowledged={course.data.disclosure_acknowledged}
        settings={settings.data}
        initialAllowance={allowance.data}
        initialMessages={messages}
        waitedMs={waitedFor(messages)}
        errorTypeNames={errorTypeNames}
      />
    </div>
  );
}
