import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import type { RowGate } from "@/lib/content-lock";
import {
  accessOfGate,
  COURSE_LIMITS,
  courseItems,
  courseSlugOf,
  freeSlug,
  lessonSections,
  movedOrder,
  openingColumns,
  openingOf,
  orderWithSection,
  readGate,
  readLessonBody,
  type CourseAccess,
  type CourseInput,
  type CourseStatus,
  type LessonInput,
  type LessonOpening,
} from "@/lib/courses";
import type { RichTextDoc } from "@/lib/rich-text-doc";
import { readSlides, type Slide } from "@/lib/slides";
import { readQuiz, type Quiz } from "@/lib/course-quiz";

import { log } from "./log";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Courses in the admin (D995, `docs/courses.md`): a store's courses with their lessons, learners and who finished, and every change the
 * Courses screens make. The action checks the member may (`courses:write`), that the account has the extension and that the feature is on;
 * here every statement names the store, so another store's course is not found. Kaizena Flow's own courses are its own store's (D466).
 */

/** What a writer answers: success (with the row made) or one problem the screen words. */
export type CourseProblemKey = "not_found" | "invalid" | "taken" | "no_lessons" | "too_many" | "too_many_sections";
export type CourseResult<T extends object = object> = ({ ok: true } & T) | { ok: false; problem: CourseProblemKey };

export type CourseSummary = {
  id: string;
  slug: string;
  title: string;
  status: CourseStatus;
  access: CourseAccess;
  lessons: number;
  learners: number;
  finished: number;
  updatedAt: string;
};

export type LessonSummary = {
  id: string;
  slug: string;
  title: string;
  minutes: number | null;
  preview: boolean;
  position: number;
  video: boolean;
  text: boolean;
  /** When it opens (D1016): days after each learner's start, on a date, or right away (null). */
  opening: LessonOpening;
  /** Its quiz's questions (D1018): 0, no quiz. */
  quiz: number;
};

/** A section of a course (D1015): its heading and its place in the course's one order with the lessons. */
export type SectionSummary = { id: string; title: string; position: number };

export type CourseDetail = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  imageUrl: string | null;
  status: CourseStatus;
  gate: RowGate | null;
  /** Whether each lesson shows its slides on the site (D1002). */
  slides: boolean;
  /** Whether a learner who finishes it gets a certificate (D1019), and how many have one (not withdrawn). */
  certificates: boolean;
  certified: number;
  publishedAt: string | null;
  lessons: LessonSummary[];
  /** Its sections (D1015) in order; a lesson is under the one above it (`courseOutline()`). */
  sections: SectionSummary[];
  learners: number;
  finished: number;
};

export type LessonDetail = {
  id: string;
  courseId: string;
  slug: string;
  title: string;
  body: RichTextDoc;
  videoUrl: string | null;
  minutes: number | null;
  preview: boolean;
  position: number;
  /** Its own slides (D1002), or null: made from its headings and lists. */
  slides: Slide[] | null;
  /** When it opens (D1016). */
  opening: LessonOpening;
  /** Its quiz (D1018), or none. */
  quiz: Quiz | null;
};

const status = z.enum(["draft", "published"]);

/** Each course's learners (customers with a lesson done) and those who did every lesson. */
const learnersSql = (storeId: string) => sql`
  learners as (
    select p.course_id, p.customer_id, count(*)::int as done
      from commerce.course_progress p
     where p.store_id = ${storeId}::uuid
     group by p.course_id, p.customer_id
  ),
  sizes as (select l.course_id, count(*)::int as n from commerce.course_lessons l where l.store_id = ${storeId}::uuid group by l.course_id)`;

/** The store's courses, published first, then in the owner's order and newest first. */
export async function listCourses(storeId: string): Promise<CourseSummary[]> {
  const rows = await typedRows(
    z.object({
      id: col.uuid,
      slug: col.text,
      title: col.text,
      status,
      gate: z.unknown(),
      updated_at: col.timestamp,
      lessons: col.int,
      learners: col.int,
      finished: col.int,
    }),
    sql`
      with ${learnersSql(storeId)}
      select c.id, c.slug, c.title, c.status, c.gate, c.updated_at, coalesce(s.n, 0) as lessons,
             (select count(*)::int from learners x where x.course_id = c.id) as learners,
             (select count(*)::int from learners x where x.course_id = c.id and coalesce(s.n, 0) > 0 and x.done >= s.n) as finished
        from commerce.courses c
        left join sizes s on s.course_id = c.id
       where c.store_id = ${storeId}::uuid
       order by c.status = 'published' desc, c.sort_order, c.created_at desc
    `,
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    status: r.status,
    access: accessOfGate(readGate(r.gate)),
    lessons: r.lessons,
    learners: r.learners,
    finished: r.finished,
    updatedAt: r.updated_at,
  }));
}

/** A course with its lessons in order, or null when the store has none of this id. */
export async function getCourse(storeId: string, courseId: string): Promise<CourseDetail | null> {
  if (!z.uuid().safeParse(courseId).success) return null;
  const [course, lessons, sections] = await Promise.all([
    typedRow(
      z.object({
        id: col.uuid,
        slug: col.text,
        title: col.text,
        summary: col.textOrNull,
        image_url: col.textOrNull,
        status,
        gate: z.unknown(),
        slides: col.bool,
        certificates: col.bool,
        certified: col.int,
        published_at: col.timestampOrNull,
        learners: col.int,
        finished: col.int,
      }),
      sql`
        with ${learnersSql(storeId)}
        select c.id, c.slug, c.title, c.summary, c.image_url, c.status, c.gate, c.slides, c.certificates, c.published_at,
               (select count(*)::int from commerce.course_certificates k
                 where k.store_id = c.store_id and k.course_id = c.id and k.withdrawn_at is null) as certified,
               (select count(*)::int from learners x where x.course_id = c.id) as learners,
               (select count(*)::int from learners x join sizes s on s.course_id = x.course_id where x.course_id = c.id and x.done >= s.n) as finished
          from commerce.courses c
         where c.store_id = ${storeId}::uuid and c.id = ${courseId}::uuid
      `,
    ),
    courseLessons(storeId, courseId),
    courseSections(storeId, courseId),
  ]);
  if (!course) return null;
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    imageUrl: course.image_url,
    status: course.status,
    gate: readGate(course.gate),
    slides: course.slides,
    certificates: course.certificates,
    certified: course.certified,
    publishedAt: course.published_at,
    lessons,
    sections,
    learners: course.learners,
    finished: course.finished,
  };
}

async function courseLessons(storeId: string, courseId: string): Promise<LessonSummary[]> {
  const rows = await typedRows(
    z.object({
      id: col.uuid,
      slug: col.text,
      title: col.text,
      minutes: col.int.nullable(),
      preview: col.bool,
      position: col.int,
      video: col.bool,
      text: col.bool,
      open_days: col.int.nullable(),
      open_on: col.textOrNull,
      quiz: col.int,
    }),
    sql`
      select l.id, l.slug, l.title, l.minutes, l.preview, l.position, l.video_url is not null as video, l.open_days, l.open_on::text,
             coalesce(jsonb_path_exists(l.body, '$.** ? (@.type == "text")'), false) as text,
             case when jsonb_typeof(l.quiz -> 'questions') = 'array' then jsonb_array_length(l.quiz -> 'questions') else 0 end as quiz
        from commerce.course_lessons l
       where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid
       order by l.position, l.created_at
    `,
  );
  return rows.map(({ open_days, open_on, ...row }) => ({ ...row, opening: openingOf({ openDays: open_days, openOn: open_on }) }));
}

/** A course's sections (D1015) in order. */
export async function courseSections(storeId: string, courseId: string): Promise<SectionSummary[]> {
  return typedRows(
    z.object({ id: col.uuid, title: col.text, position: col.int }),
    sql`select s.id, s.title, s.position from commerce.course_sections s
         where s.store_id = ${storeId}::uuid and s.course_id = ${courseId}::uuid order by s.position, s.created_at`,
  );
}

/** A lesson of a course, or null when the store's course has none of this id. */
export async function getLesson(storeId: string, courseId: string, lessonId: string): Promise<LessonDetail | null> {
  if (!z.uuid().safeParse(courseId).success || !z.uuid().safeParse(lessonId).success) return null;
  const row = await typedRow(
    z.object({
      id: col.uuid,
      course_id: col.uuid,
      slug: col.text,
      title: col.text,
      body: z.unknown(),
      video_url: col.textOrNull,
      minutes: col.int.nullable(),
      preview: col.bool,
      position: col.int,
      slides: z.unknown(),
      open_days: col.int.nullable(),
      open_on: col.textOrNull,
      quiz: z.unknown(),
    }),
    sql`
      select l.id, l.course_id, l.slug, l.title, l.body, l.video_url, l.minutes, l.preview, l.position, l.slides, l.open_days, l.open_on::text, l.quiz
        from commerce.course_lessons l
       where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid and l.id = ${lessonId}::uuid
    `,
  );
  return row
    ? {
        id: row.id,
        courseId: row.course_id,
        slug: row.slug,
        title: row.title,
        body: readLessonBody(row.body),
        videoUrl: row.video_url,
        minutes: row.minutes,
        preview: row.preview,
        position: row.position,
        slides: readSlides(row.slides),
        opening: openingOf({ openDays: row.open_days, openOn: row.open_on }),
        quiz: readQuiz(row.quiz),
      }
    : null;
}

/** The addresses the store's courses (or a course's lessons) already have, but `except`'s own. */
async function takenSlugs(storeId: string, courseId: string | null, except: string | null = null): Promise<Set<string>> {
  const rows = courseId
    ? await typedRows(z.object({ slug: col.text }), sql`select slug from commerce.course_lessons where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id is distinct from ${except}::uuid`)
    : await typedRows(z.object({ slug: col.text }), sql`select slug from commerce.courses where store_id = ${storeId}::uuid and id is distinct from ${except}::uuid`);
  return new Set(rows.map((r) => r.slug));
}

/** A unique-key refusal (another row took the address meanwhile) as `taken`; anything else goes on as the bug it is. */
async function guard<T extends object>(run: () => Promise<CourseResult<T>>): Promise<CourseResult<T>> {
  try {
    return await run();
  } catch (error) {
    for (let e: unknown = error, depth = 0; e && typeof e === "object" && depth < 6; e = (e as { cause?: unknown }).cause, depth++) {
      const { code, constraint } = e as { code?: unknown; constraint?: unknown };
      if (code === "23505" && typeof constraint === "string" && /^course(s|_lessons)_slug_key$/.test(constraint)) return { ok: false, problem: "taken" };
      if (code === "23514" && typeof constraint === "string" && /^course(s|_lessons|_sections)_/.test(constraint)) return { ok: false, problem: "invalid" };
    }
    throw error;
  }
}

/** A new course, a draft for anyone, at an address made from its title. */
export async function createCourse(storeId: string, accountId: string, title: string): Promise<CourseResult<{ id: string }>> {
  const clean = title.trim();
  if (clean.length < 1 || clean.length > COURSE_LIMITS.title) return { ok: false, problem: "invalid" };
  const slug = freeSlug(courseSlugOf(clean), await takenSlugs(storeId, null));
  return guard(async (): Promise<CourseResult<{ id: string }>> => {
    const made = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        insert into commerce.courses (store_id, slug, title, sort_order, created_by)
        values (${storeId}::uuid, ${slug}, ${clean}, (select coalesce(max(sort_order) + 1, 0) from commerce.courses where store_id = ${storeId}::uuid), ${accountId}::uuid)
        returning id
      `,
    );
    if (!made) return { ok: false, problem: "invalid" };
    log("info", "course.created", { storeId, courseId: made.id });
    return { ok: true, id: made.id };
  });
}

/** A course's words and address. An address another course has is refused; none given keeps its own. */
export async function updateCourse(storeId: string, courseId: string, input: CourseInput): Promise<CourseResult> {
  if (input.slug && (await takenSlugs(storeId, null, courseId)).has(input.slug)) return { ok: false, problem: "taken" };
  return guard(async (): Promise<CourseResult<object>> => {
    const done = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        update commerce.courses
           set title = ${input.title}, summary = ${input.summary}, image_url = ${input.imageUrl}, slug = coalesce(${input.slug}, slug), updated_at = now()
         where store_id = ${storeId}::uuid and id = ${courseId}::uuid
        returning id
      `,
    );
    return done ? { ok: true } : { ok: false, problem: "not_found" };
  });
}

/** Who may take a course: its gate (null is anyone). */
export async function setCourseGate(storeId: string, courseId: string, gate: RowGate | null): Promise<CourseResult> {
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`
      update commerce.courses set gate = ${gate ? JSON.stringify(gate) : null}::jsonb, updated_at = now()
       where store_id = ${storeId}::uuid and id = ${courseId}::uuid
      returning id
    `,
  );
  return done ? { ok: true } : { ok: false, problem: "not_found" };
}

/** Whether each lesson of the course shows its slides on the site (D1002). */
export async function setCourseSlides(storeId: string, courseId: string, on: boolean): Promise<CourseResult> {
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.courses set slides = ${on}, updated_at = now() where store_id = ${storeId}::uuid and id = ${courseId}::uuid returning id`,
  );
  return done ? { ok: true } : { ok: false, problem: "not_found" };
}

/** Whether a learner who finishes the course gets a certificate (D1019); those already made stay. */
export async function setCourseCertificates(storeId: string, courseId: string, on: boolean): Promise<CourseResult> {
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.courses set certificates = ${on}, updated_at = now() where store_id = ${storeId}::uuid and id = ${courseId}::uuid returning id`,
  );
  return done ? { ok: true } : { ok: false, problem: "not_found" };
}

/** A lesson's own slides (D1002), or null: made from its headings and lists again. */
export async function setLessonSlides(storeId: string, courseId: string, lessonId: string, slides: readonly Slide[] | null): Promise<CourseResult> {
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.course_lessons set slides = ${slides ? JSON.stringify(slides) : null}::jsonb, updated_at = now()
         where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid returning id`,
  );
  if (!done) return { ok: false, problem: "not_found" };
  await touch(storeId, courseId);
  return { ok: true };
}

/** A course published on the site (it needs a lesson), or taken back to a draft; a published course keeps when it was first published. */
export async function publishCourse(storeId: string, courseId: string, publish: boolean): Promise<CourseResult> {
  if (publish) {
    const course = await getCourse(storeId, courseId);
    if (!course) return { ok: false, problem: "not_found" };
    if (course.lessons.length === 0) return { ok: false, problem: "no_lessons" };
  }
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`
      update commerce.courses
         set status = ${publish ? "published" : "draft"}, published_at = ${publish ? sql`coalesce(published_at, now())` : sql`published_at`}, updated_at = now()
       where store_id = ${storeId}::uuid and id = ${courseId}::uuid
      returning id
    `,
  );
  if (done) log("info", publish ? "course.published" : "course.unpublished", { storeId, courseId });
  return done ? { ok: true } : { ok: false, problem: "not_found" };
}

/** A course deleted, with its lessons, every learner's progress in it and its lessons read aloud (their files too, D1001). */
export async function deleteCourse(storeId: string, courseId: string): Promise<CourseResult> {
  const files = await narrationPaths(storeId, sql`l.course_id = ${courseId}::uuid`);
  const done = await typedRow(z.object({ id: col.uuid }), sql`delete from commerce.courses where store_id = ${storeId}::uuid and id = ${courseId}::uuid returning id`);
  if (done) log("info", "course.deleted", { storeId, courseId });
  if (done) await forgetFiles(files);
  return done ? { ok: true } : { ok: false, problem: "not_found" };
}

/** A new lesson at the end of the course, at an address made from its title. */
export async function addLesson(storeId: string, courseId: string, title: string): Promise<CourseResult<{ id: string }>> {
  const clean = title.trim();
  if (clean.length < 1 || clean.length > COURSE_LIMITS.lessonTitle) return { ok: false, problem: "invalid" };
  const course = await typedRow(
    z.object({ lessons: col.int }),
    sql`select (select count(*)::int from commerce.course_lessons l where l.store_id = c.store_id and l.course_id = c.id) as lessons
          from commerce.courses c where c.store_id = ${storeId}::uuid and c.id = ${courseId}::uuid`,
  );
  if (!course) return { ok: false, problem: "not_found" };
  if (course.lessons >= COURSE_LIMITS.lessons) return { ok: false, problem: "too_many" };
  const slug = freeSlug(courseSlugOf(clean), await takenSlugs(storeId, courseId));
  return guard(async (): Promise<CourseResult<{ id: string }>> => {
    const made = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        insert into commerce.course_lessons (store_id, course_id, slug, title, position)
        values (${storeId}::uuid, ${courseId}::uuid, ${slug}, ${clean}, ${endOf(storeId, courseId)})
        returning id
      `,
    );
    if (!made) return { ok: false, problem: "invalid" };
    await touch(storeId, courseId);
    return { ok: true, id: made.id };
  });
}

/** A lesson's title, video, minutes, free preview, text and address. */
export async function updateLesson(storeId: string, courseId: string, lessonId: string, input: LessonInput): Promise<CourseResult> {
  if (input.slug && (await takenSlugs(storeId, courseId, lessonId)).has(input.slug)) return { ok: false, problem: "taken" };
  // When it opens (D1016) changes only where the input says it; a write without it keeps the lesson's.
  const opens = input.opening === undefined ? null : openingColumns(input.opening);
  const opening = opens ? sql`, open_days = ${opens.openDays}, open_on = ${opens.openOn}::date` : sql``;
  return guard(async (): Promise<CourseResult<object>> => {
    const done = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        update commerce.course_lessons
           set title = ${input.title}, video_url = ${input.videoUrl}, minutes = ${input.minutes}, preview = ${input.preview},
               body = ${JSON.stringify(input.body)}::jsonb, slug = coalesce(${input.slug}, slug), updated_at = now()${opening}
         where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid
        returning id
      `,
    );
    if (!done) return { ok: false, problem: "not_found" };
    await touch(storeId, courseId);
    return { ok: true };
  });
}

/** A lesson's free preview switched on or off from the course's list. */
export async function setLessonPreview(storeId: string, courseId: string, lessonId: string, preview: boolean): Promise<CourseResult> {
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.course_lessons set preview = ${preview}, updated_at = now()
         where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid returning id`,
  );
  return done ? { ok: true } : { ok: false, problem: "not_found" };
}

/**
 * A lesson moved one place up or down the course, past a section's heading into that section (D1015); or a section moved with its lessons
 * past the section before or after. The course's sections and lessons are then given the places 0, 1, 2… of the new order.
 */
export async function moveLesson(storeId: string, courseId: string, lessonId: string, by: -1 | 1): Promise<CourseResult> {
  return move(storeId, courseId, lessonId, "lesson", by);
}

export async function moveSection(storeId: string, courseId: string, sectionId: string, by: -1 | 1): Promise<CourseResult> {
  return move(storeId, courseId, sectionId, "section", by);
}

async function move(storeId: string, courseId: string, id: string, kind: "lesson" | "section", by: -1 | 1): Promise<CourseResult> {
  const items = courseItems(await courseSections(storeId, courseId), await courseLessons(storeId, courseId));
  if (!items.some((item) => item.id === id && item.kind === kind)) return { ok: false, problem: "not_found" };
  const order = movedOrder(items, id, by);
  if (!order) return { ok: true };
  await placeAll(storeId, courseId, items, order);
  return { ok: true };
}

/** The course's sections and lessons given the places 0, 1, 2… of `order` (their ids), in one transaction. */
async function placeAll(storeId: string, courseId: string, items: readonly { kind: "section" | "lesson"; id: string }[], order: readonly string[]): Promise<void> {
  const kinds = new Map(items.map((item) => [item.id, item.kind]));
  await db().transaction(async (tx) => {
    for (const [position, id] of order.entries()) {
      const table = kinds.get(id) === "section" ? sql`commerce.course_sections` : sql`commerce.course_lessons`;
      await tx.execute(sql`update ${table} set position = ${position} where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${id}::uuid`);
    }
  });
  await touch(storeId, courseId);
}

/** The place after the course's last lesson and section: where a new one goes. */
const endOf = (storeId: string, courseId: string) => sql`(select coalesce(max(position) + 1, 0) from (
    select position from commerce.course_lessons where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid
    union all
    select position from commerce.course_sections where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid) places)`;

/**
 * A new section (D1015): a heading put before a lesson of the course (the lessons from there to the next section are then under it), or at
 * the end, for the lessons added after it.
 */
export async function addSection(storeId: string, courseId: string, title: string, before: string | null): Promise<CourseResult<{ id: string }>> {
  const clean = title.trim();
  if (clean.length < 1 || clean.length > COURSE_LIMITS.sectionTitle) return { ok: false, problem: "invalid" };
  const [sections, lessons] = await Promise.all([courseSections(storeId, courseId), courseLessons(storeId, courseId)]);
  const course = await typedRow(z.object({ id: col.uuid }), sql`select id from commerce.courses where store_id = ${storeId}::uuid and id = ${courseId}::uuid`);
  if (!course) return { ok: false, problem: "not_found" };
  if (sections.length >= COURSE_LIMITS.sections) return { ok: false, problem: "too_many_sections" };
  if (before && !lessons.some((l) => l.id === before)) return { ok: false, problem: "not_found" };
  return guard(async (): Promise<CourseResult<{ id: string }>> => {
    const made = await typedRow(
      z.object({ id: col.uuid }),
      sql`insert into commerce.course_sections (store_id, course_id, title, position)
          values (${storeId}::uuid, ${courseId}::uuid, ${clean}, ${endOf(storeId, courseId)}) returning id`,
    );
    if (!made) return { ok: false, problem: "invalid" };
    const items = courseItems(sections, lessons);
    if (before) await placeAll(storeId, courseId, [...items, { kind: "section", id: made.id }], orderWithSection(items, made.id, before));
    else await touch(storeId, courseId);
    return { ok: true, id: made.id };
  });
}

/** A section's heading changed. */
export async function renameSection(storeId: string, courseId: string, sectionId: string, title: string): Promise<CourseResult> {
  const clean = title.trim();
  if (clean.length < 1 || clean.length > COURSE_LIMITS.sectionTitle) return { ok: false, problem: "invalid" };
  return guard(async (): Promise<CourseResult<object>> => {
    const done = await typedRow(
      z.object({ id: col.uuid }),
      sql`update commerce.course_sections set title = ${clean}, updated_at = now()
           where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${sectionId}::uuid returning id`,
    );
    if (!done) return { ok: false, problem: "not_found" };
    await touch(storeId, courseId);
    return { ok: true };
  });
}

/**
 * When every lesson under a section opens (D1016): one choice for them all, written on each lesson, so a lesson says for itself when it opens
 * (one moved into the section later keeps its own). Answers how many lessons it set.
 */
export async function setSectionOpening(storeId: string, courseId: string, sectionId: string, opening: LessonOpening): Promise<CourseResult<{ lessons: number }>> {
  const [sections, lessons] = await Promise.all([courseSections(storeId, courseId), courseLessons(storeId, courseId)]);
  if (!sections.some((section) => section.id === sectionId)) return { ok: false, problem: "not_found" };
  const under = lessonSections(sections, lessons);
  const ids = lessons.filter((lesson) => under.get(lesson.id) === sectionId).map((lesson) => lesson.id);
  if (ids.length === 0) return { ok: true, lessons: 0 };
  const { openDays, openOn } = openingColumns(opening);
  await db().execute(sql`
    update commerce.course_lessons set open_days = ${openDays}, open_on = ${openOn}::date, updated_at = now()
     where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = any(${`{${ids.join(",")}}`}::uuid[])
  `);
  await touch(storeId, courseId);
  return { ok: true, lessons: ids.length };
}

/** A section's heading taken away: its lessons stay where they are, under the section before it (or none). */
export async function deleteSection(storeId: string, courseId: string, sectionId: string): Promise<CourseResult> {
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`delete from commerce.course_sections where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${sectionId}::uuid returning id`,
  );
  if (!done) return { ok: false, problem: "not_found" };
  await touch(storeId, courseId);
  return { ok: true };
}

/** A lesson deleted, with every learner's progress in it, its reading aloud (the file too, D1001) and its presenter's video (D1004). */
export async function deleteLesson(storeId: string, courseId: string, lessonId: string): Promise<CourseResult> {
  const files = await narrationPaths(storeId, sql`l.course_id = ${courseId}::uuid and l.id = ${lessonId}::uuid`);
  const done = await typedRow(
    z.object({ id: col.uuid }),
    sql`delete from commerce.course_lessons where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid returning id`,
  );
  if (!done) return { ok: false, problem: "not_found" };
  await forgetFiles(files);
  await touch(storeId, courseId);
  return { ok: true };
}

/**
 * The files of the lessons `where` picks that were read aloud (D1001) or presented (D1004): their rows go with the lessons, the files are
 * removed after.
 */
async function narrationPaths(storeId: string, where: SQL): Promise<{ audio: string[]; video: string[] }> {
  const rows = await typedRows(
    z.object({ kind: z.enum(["audio", "video"]), path: col.text }),
    sql`select 'audio' as kind, n.path from commerce.course_narrations n join commerce.course_lessons l on l.store_id = n.store_id and l.id = n.lesson_id
         where n.store_id = ${storeId}::uuid and n.path is not null and ${where}
        union all
        select 'video' as kind, p.path from commerce.course_presenters p join commerce.course_lessons l on l.store_id = p.store_id and l.id = p.lesson_id
         where p.store_id = ${storeId}::uuid and p.path is not null and ${where}`,
  );
  return { audio: rows.filter((r) => r.kind === "audio").map((r) => r.path), video: rows.filter((r) => r.kind === "video").map((r) => r.path) };
}

async function forgetFiles(paths: { audio: string[]; video: string[] }): Promise<void> {
  if (paths.audio.length > 0) await (await import("./course-narration")).forgetNarrationFiles(paths.audio);
  if (paths.video.length > 0) await (await import("./course-presenter")).forgetPresenterFiles(paths.video);
}

/** The course was changed now. */
async function touch(storeId: string, courseId: string): Promise<void> {
  await db().execute(sql`update commerce.courses set updated_at = now() where store_id = ${storeId}::uuid and id = ${courseId}::uuid`);
}
