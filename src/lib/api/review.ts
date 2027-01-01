import "server-only";

import { type Schemas, request } from "./client";
import { type ListQuery, upTo } from "./paging";

const PAGE = { limit: 100 };

export type ConversationFilters = ListQuery<"/v1/teacher/courses/{course_id}/conversations">;

export const listCourseConversations = (course_id: string, filters: ConversationFilters, shown = PAGE.limit) =>
  upTo(shown, (limit, offset) =>
    request((api) =>
      api.GET("/v1/teacher/courses/{course_id}/conversations", {
        params: { path: { course_id }, query: { ...filters, limit, offset } }
      })
    )
  );

export const getCourseConversation = (course_id: string, conversation_id: string) =>
  request((api) =>
    api.GET("/v1/teacher/courses/{course_id}/conversations/{conversation_id}", {
      params: { path: { course_id, conversation_id } }
    })
  );

export type SubmissionFilters = ListQuery<"/v1/teacher/courses/{course_id}/submissions">;

export const listCourseSubmissions = (course_id: string, filters: SubmissionFilters, shown = PAGE.limit) =>
  upTo(shown, (limit, offset) =>
    request((api) =>
      api.GET("/v1/teacher/courses/{course_id}/submissions", {
        params: { path: { course_id }, query: { ...filters, limit, offset } }
      })
    )
  );

export const getCourseSubmission = (course_id: string, submission_id: string) =>
  request((api) =>
    api.GET("/v1/teacher/courses/{course_id}/submissions/{submission_id}", {
      params: { path: { course_id, submission_id } }
    })
  );

export type FlagTarget = { kind: "message" | "submission"; id: string };

export const saveFlag = (course_id: string, target: FlagTarget, body: Schemas["FlagUpsert"]) =>
  request((api) =>
    target.kind === "message"
      ? api.PUT("/v1/teacher/courses/{course_id}/messages/{message_id}/flag", {
          params: { path: { course_id, message_id: target.id } },
          body
        })
      : api.PUT("/v1/teacher/courses/{course_id}/submissions/{submission_id}/flag", {
          params: { path: { course_id, submission_id: target.id } },
          body
        })
  );

export const removeFlag = (course_id: string, target: FlagTarget) =>
  request((api) =>
    target.kind === "message"
      ? api.DELETE("/v1/teacher/courses/{course_id}/messages/{message_id}/flag", {
          params: { path: { course_id, message_id: target.id } }
        })
      : api.DELETE("/v1/teacher/courses/{course_id}/submissions/{submission_id}/flag", {
          params: { path: { course_id, submission_id: target.id } }
        })
  );

export const listCourseFlags = (course_id: string, shown: number) =>
  upTo(shown, (limit, offset) =>
    request((api) => api.GET("/v1/teacher/courses/{course_id}/flags", { params: { path: { course_id }, query: { limit, offset } } }))
  );

export const getCourseSubmissionReview = (course_id: string, submission_id: string) =>
  request((api) =>
    api.GET("/v1/teacher/courses/{course_id}/submissions/{submission_id}/review", {
      params: { path: { course_id, submission_id } }
    })
  );
