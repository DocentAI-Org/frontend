import { type Ctx, HttpError, type Route, byName, noContent, page, requireRole, search, sortParam } from "../http.ts";
import { type Course, type Enrolment, type S, type State, id, now, randomCode } from "../state.ts";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function code(): string {
  return `${randomCode(ALPHABET, 3)}-${randomCode(ALPHABET, 4)}`;
}

function studentCount(state: State, course: Course): number {
  return state.enrolments.filter((e) => e.course_id === course.id && e.status === "active").length;
}

export function teacherCourse(state: State, course: Course): S["TeacherCourse"] {
  return {
    id: course.id,
    name: course.name,
    description: course.description,
    class_code: course.class_code,
    class_code_active: course.class_code_active,
    invitation_path: `/join/${course.class_code}`,
    student_count: studentCount(state, course),
    created_at: course.created_at,
    is_favorite: state.favorites.has(`${course.teacher_id}:${course.id}`),
    tags: courseTags(state, course.teacher_id, course.id)
  };
}

export function studentCourse(state: State, enrolment: Enrolment): S["StudentCourse"] {
  const course = state.courses.find((c) => c.id === enrolment.course_id)!;
  const teacher = state.users.find((u) => u.id === course.teacher_id)!;
  return {
    id: course.id,
    name: course.name,
    description: course.description,
    teacher_name: teacher.display_name,
    joined_at: enrolment.joined_at,
    disclosure_acknowledged: enrolment.disclosure_acknowledged_at !== null,
    is_favorite: state.favorites.has(`${enrolment.student_id}:${course.id}`),
    tags: courseTags(state, enrolment.student_id, course.id)
  };
}

/** The teacher's own course or 404 (backend: other tenants' data is not found). */
export function ownedCourse(ctx: Ctx): Course {
  const teacher = requireRole(ctx, "teacher");
  const course = ctx.state.courses.find((c) => c.id === ctx.params.course_id && c.teacher_id === teacher.id);
  if (!course) throw new HttpError(404, "not_found");
  return course;
}

/** The student's active enrolment in the course or 404/403. */
export function activeEnrolment(ctx: Ctx): Enrolment {
  const student = requireRole(ctx, "student");
  const enrolment = ctx.state.enrolments.find((e) => e.course_id === ctx.params.course_id && e.student_id === student.id);
  if (!enrolment) throw new HttpError(404, "not_found");
  if (enrolment.status !== "active") throw new HttpError(403, "enrolment_revoked");
  return enrolment;
}

/** A user's tags on a course, by name (backend specs/016 US4). */
export function courseTags(state: State, userId: string, courseId: string): S["CourseTagRef"][] {
  return state.tags
    .filter((t) => t.user_id === userId && state.tagLinks.has(`${t.id}:${courseId}`))
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
    .map(({ id, name, color }) => ({ id, name, color }));
}

/**
 * Starred courses first, keeping the order otherwise; `favorite` keeps one side and `tag` the
 * courses with that tag (backend specs/016).
 */
function starredFirst<T extends { is_favorite: boolean; tags?: S["CourseTagRef"][] }>(rows: T[], url: URL): T[] {
  const favorite = url.searchParams.get("favorite");
  const tag = url.searchParams.get("tag");
  const kept = rows.filter(
    (r) => (favorite === null || r.is_favorite === (favorite === "true")) && (!tag || (r.tags ?? []).some((t) => t.id === tag))
  );
  return [...kept.filter((r) => r.is_favorite), ...kept.filter((r) => !r.is_favorite)];
}

function validName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 80) {
    throw new HttpError(422, "validation_error", { fields: [{ loc: ["body", "name"] }] });
  }
  return name;
}

export const courseRoutes: Route[] = [
  {
    // Backend specs/016 tests: the seeded teacher's courses with these names, oldest first; with
    // `enrol`, the seeded student is in all of them, with study consent given.
    method: "POST",
    path: "/__test/courses",
    handler: (ctx) => {
      const { names, enrol = false } = ctx.body as { names: string[]; enrol?: boolean };
      const state = ctx.state;
      const teacher = state.users.find((u) => u.email === "profesora@docentai.local")!;
      const student = state.users.find((u) => u.email === "alumno@docentai.local")!;
      const start = Date.now() - names.length * 60_000;
      names.forEach((name, index) => {
        const at = new Date(start + index * 60_000).toISOString();
        const course: Course = {
          id: id(),
          teacher_id: teacher.id,
          name,
          description: null,
          class_code: code(),
          class_code_active: true,
          created_at: at,
          settings: { level: "intermediate", tone: "friendly", solution_policy: "hints_first", updated_at: at }
        };
        state.courses.push(course);
        if (enrol) {
          state.enrolments.push({ course_id: course.id, student_id: student.id, status: "active", joined_at: at, disclosure_acknowledged_at: at });
        }
      });
      // Like /__test/classroom: an enrolled student has given study consent, so the list opens.
      if (enrol && !state.consent.some((c) => c.student_id === student.id)) {
        state.consent.push({ student_id: student.id, action: "given", version: "2026-10", created_at: now() });
      }
      return noContent();
    }
  },
  {
    method: "GET",
    path: "/v1/teacher/courses",
    handler: (ctx) => {
      const teacher = requireRole(ctx, "teacher");
      const sort = sortParam(ctx.url, ["recent", "name"] as const);
      const mine = ctx.state.courses.filter((c) => c.teacher_id === teacher.id).reverse();
      const rows = search(mine.map((c) => teacherCourse(ctx.state, c)), ctx.url, (c) => [c.name, c.description]);
      return page(starredFirst(sort === "name" ? rows.sort(byName((c) => c.name)) : rows, ctx.url), ctx.url);
    }
  },
  {
    method: "POST",
    path: "/v1/teacher/courses",
    status: 201,
    handler: (ctx) => {
      const teacher = requireRole(ctx, "teacher");
      const body = ctx.body as S["CourseCreate"];
      const course: Course = {
        id: id(),
        teacher_id: teacher.id,
        name: validName(body.name),
        description: body.description ?? null,
        class_code: code(),
        class_code_active: true,
        created_at: now(),
        settings: { level: "intermediate", tone: "friendly", solution_policy: "hints_first", updated_at: now() }
      };
      ctx.state.courses.push(course);
      return teacherCourse(ctx.state, course);
    }
  },
  { method: "GET", path: "/v1/teacher/courses/{course_id}", handler: (ctx) => teacherCourse(ctx.state, ownedCourse(ctx)) },
  {
    method: "PATCH",
    path: "/v1/teacher/courses/{course_id}",
    handler: (ctx) => {
      const course = ownedCourse(ctx);
      const body = ctx.body as S["CourseUpdate"];
      if (body.name !== undefined && body.name !== null) course.name = validName(body.name);
      if (body.description !== undefined) course.description = body.description;
      return teacherCourse(ctx.state, course);
    }
  },
  {
    method: "POST",
    path: "/v1/teacher/courses/{course_id}/class-code/regenerate",
    handler: (ctx) => {
      const course = ownedCourse(ctx);
      course.class_code = code();
      course.class_code_active = true;
      return teacherCourse(ctx.state, course);
    }
  },
  {
    method: "PATCH",
    path: "/v1/teacher/courses/{course_id}/class-code",
    handler: (ctx) => {
      const course = ownedCourse(ctx);
      course.class_code_active = Boolean((ctx.body as S["ClassCodeUpdate"]).active);
      return teacherCourse(ctx.state, course);
    }
  },
  {
    method: "GET",
    path: "/v1/teacher/courses/{course_id}/students",
    handler: (ctx) => {
      const course = ownedCourse(ctx);
      const rows = ctx.state.enrolments
        .filter((e) => e.course_id === course.id)
        .map((e) => ({
          student_id: e.student_id,
          display_name: ctx.state.users.find((u) => u.id === e.student_id)!.display_name,
          joined_at: e.joined_at,
          status: e.status
        }));
      const sort = sortParam(ctx.url, ["joined", "name"] as const);
      const found = search(rows, ctx.url, (r) => [r.display_name]);
      return page(sort === "name" ? found.sort(byName((r) => r.display_name)) : found, ctx.url);
    }
  },
  {
    method: "DELETE",
    path: "/v1/teacher/courses/{course_id}/students/{student_id}",
    handler: (ctx) => {
      const course = ownedCourse(ctx);
      const enrolment = ctx.state.enrolments.find((e) => e.course_id === course.id && e.student_id === ctx.params.student_id);
      if (!enrolment) throw new HttpError(404, "not_found");
      enrolment.status = "revoked";
      return noContent();
    }
  },
  {
    method: "POST",
    path: "/v1/teacher/courses/{course_id}/students/{student_id}/restore",
    handler: (ctx) => {
      const course = ownedCourse(ctx);
      const enrolment = ctx.state.enrolments.find((e) => e.course_id === course.id && e.student_id === ctx.params.student_id);
      if (!enrolment) throw new HttpError(404, "not_found");
      enrolment.status = "active";
      return noContent();
    }
  },
  {
    method: "POST",
    path: "/v1/student/enrolments",
    handler: (ctx) => {
      const student = requireRole(ctx, "student");
      const value = String((ctx.body as S["JoinCourse"]).class_code ?? "").trim().toUpperCase();
      const course = ctx.state.courses.find((c) => c.class_code === value);
      if (!course) throw new HttpError(400, "class_code_invalid");
      if (!course.class_code_active) throw new HttpError(400, "class_code_disabled");
      let enrolment = ctx.state.enrolments.find((e) => e.course_id === course.id && e.student_id === student.id);
      if (enrolment?.status === "revoked") throw new HttpError(403, "enrolment_revoked");
      if (!enrolment) {
        enrolment = { course_id: course.id, student_id: student.id, status: "active", joined_at: now(), disclosure_acknowledged_at: null };
        ctx.state.enrolments.push(enrolment);
      }
      return studentCourse(ctx.state, enrolment);
    }
  },
  {
    method: "GET",
    path: "/v1/student/courses",
    handler: (ctx) => {
      const student = requireRole(ctx, "student");
      const sort = sortParam(ctx.url, ["recent", "name"] as const);
      const mine = ctx.state.enrolments.filter((e) => e.student_id === student.id && e.status === "active").reverse();
      const rows = search(mine.map((e) => studentCourse(ctx.state, e)), ctx.url, (c) => [c.name, c.description, c.teacher_name]);
      return page(starredFirst(sort === "name" ? rows.sort(byName((c) => c.name)) : rows, ctx.url), ctx.url);
    }
  },
  { method: "GET", path: "/v1/student/courses/{course_id}", handler: (ctx) => studentCourse(ctx.state, activeEnrolment(ctx)) },
  {
    method: "POST",
    path: "/v1/student/courses/{course_id}/disclosure",
    handler: (ctx) => {
      const enrolment = activeEnrolment(ctx);
      enrolment.disclosure_acknowledged_at ??= now();
      return studentCourse(ctx.state, enrolment);
    }
  }
];
