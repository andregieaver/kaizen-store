import "server-only";

import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";

import { db } from "@/db/client";
import type { RowGate } from "@/lib/content-lock";
import { courseMinutes, lessonSections, progressOf, readGate, readLessonBody, type CourseProgress } from "@/lib/courses";
import type { RichTextDoc } from "@/lib/rich-text-doc";
import { readSlides, type Slide } from "@/lib/slides";

import { holdsKey, NOT_REFUNDED } from "./content-lock";
import { getCustomer } from "./customers";
import { log } from "./log";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Courses on a store's site (D995, `docs/courses.md`): its published courses, a course's lessons in order, a lesson's text and video for
 * a reader who may take the course (or for anyone, a free preview), and a learner's progress. A learner is the store's customer signed in
 * on its site; who may take a course is its gate, opened by the keys a locked page's gate takes (`holdsKey()`). Every read is per request:
 * a reader's access and progress are theirs, and a course changes in the admin at any time.
 */

export type SiteCourseCard = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  imageUrl: string | null;
  gate: RowGate | null;
  lessons: number;
  minutes: number | null;
};

/** A lesson as the site lists it, with the section it is under (D1015), or none. */
export type SiteLesson = { id: string; slug: string; title: string; minutes: number | null; preview: boolean; section: SiteSection | null };

/** A section of a course (D1015): its heading. */
export type SiteSection = { id: string; title: string };

/** A course with its lessons, and whether each shows its slides (D1002). */
export type SiteCourse = SiteCourseCard & { lessonList: SiteLesson[]; slides: boolean };

/** A lesson's text, video and own slides (null: made from its headings and lists). */
export type SiteLessonBody = { body: RichTextDoc; videoUrl: string | null; slides: Slide[] | null };

/** The store's published courses, in the owner's order. */
export async function siteCourses(storeId: string): Promise<SiteCourseCard[]> {
  await connection();
  const rows = await typedRows(
    z.object({ id: col.uuid, slug: col.text, title: col.text, summary: col.textOrNull, image_url: col.textOrNull, gate: z.unknown(), lessons: col.int, minutes: col.int.nullable() }),
    sql`
      select c.id, c.slug, c.title, c.summary, c.image_url, c.gate,
             (select count(*)::int from commerce.course_lessons l where l.store_id = c.store_id and l.course_id = c.id) as lessons,
             (select sum(l.minutes)::int from commerce.course_lessons l where l.store_id = c.store_id and l.course_id = c.id) as minutes
        from commerce.courses c
       where c.store_id = ${storeId}::uuid and c.status = 'published'
       order by c.sort_order, c.published_at desc
    `,
  );
  return rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title, summary: r.summary, imageUrl: r.image_url, gate: readGate(r.gate), lessons: r.lessons, minutes: r.minutes }));
}

/** A published course by its address, with its lessons in order; null when the store publishes none there. */
export async function siteCourse(storeId: string, slug: string): Promise<SiteCourse | null> {
  await connection();
  const course = await typedRow(
    z.object({ id: col.uuid, slug: col.text, title: col.text, summary: col.textOrNull, image_url: col.textOrNull, gate: z.unknown(), slides: col.bool }),
    sql`select c.id, c.slug, c.title, c.summary, c.image_url, c.gate, c.slides from commerce.courses c
         where c.store_id = ${storeId}::uuid and c.slug = ${slug} and c.status = 'published'`,
  );
  if (!course) return null;
  const [lessons, sections] = await Promise.all([
    typedRows(
      z.object({ id: col.uuid, slug: col.text, title: col.text, minutes: col.int.nullable(), preview: col.bool, position: col.int }),
      sql`select l.id, l.slug, l.title, l.minutes, l.preview, l.position from commerce.course_lessons l
           where l.store_id = ${storeId}::uuid and l.course_id = ${course.id}::uuid order by l.position, l.created_at`,
    ),
    typedRows(
      z.object({ id: col.uuid, title: col.text, position: col.int }),
      sql`select s.id, s.title, s.position from commerce.course_sections s
           where s.store_id = ${storeId}::uuid and s.course_id = ${course.id}::uuid order by s.position, s.created_at`,
    ),
  ]);
  const under = lessonSections(sections, lessons);
  const headings = new Map(sections.map((section) => [section.id, { id: section.id, title: section.title }]));
  const lessonList: SiteLesson[] = lessons.map((lesson) => ({
    id: lesson.id,
    slug: lesson.slug,
    title: lesson.title,
    minutes: lesson.minutes,
    preview: lesson.preview,
    section: headings.get(under.get(lesson.id) ?? "") ?? null,
  }));
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    imageUrl: course.image_url,
    gate: readGate(course.gate),
    lessons: lessonList.length,
    minutes: courseMinutes(lessonList),
    lessonList,
    slides: course.slides,
  };
}

/** A lesson's text and video, read only for a reader the page lets in (`mayRead()`). */
export async function siteLessonBody(storeId: string, courseId: string, lessonId: string): Promise<SiteLessonBody | null> {
  const row = await typedRow(
    z.object({ body: z.unknown(), video_url: col.textOrNull, slides: z.unknown() }),
    sql`select l.body, l.video_url, l.slides from commerce.course_lessons l
         where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid and l.id = ${lessonId}::uuid`,
  );
  return row ? { body: readLessonBody(row.body), videoUrl: row.video_url, slides: readSlides(row.slides) } : null;
}

/** Whether this request's reader may take the course: anyone where it has no gate, else a holder of one of its keys. */
export async function mayTake(storeId: string, gate: RowGate | null): Promise<boolean> {
  await connection();
  return gate === null || holdsKey({ owner: storeId }, gate);
}

/** Whether this request's reader may read a lesson: a free preview always, else whoever may take the course. */
export async function mayRead(storeId: string, course: Pick<SiteCourse, "gate">, lesson: Pick<SiteLesson, "preview">): Promise<boolean> {
  return lesson.preview || mayTake(storeId, course.gate);
}

/** The signed-in learner of this request (the store's customer) and the lessons of a course they have done; no learner, nothing done. */
export async function learnerProgress(storeId: string, course: Pick<SiteCourse, "id" | "lessonList">): Promise<{ learner: string | null; done: Set<string>; progress: CourseProgress }> {
  await connection();
  const customer = await getCustomer(storeId);
  if (!customer) return { learner: null, done: new Set(), progress: progressOf(course.lessonList, new Set()) };
  const rows = await typedRows(
    z.object({ lesson_id: col.uuid }),
    sql`select p.lesson_id from commerce.course_progress p
         where p.store_id = ${storeId}::uuid and p.course_id = ${course.id}::uuid and p.customer_id = ${customer.id}::uuid`,
  );
  const done = new Set(rows.map((r) => r.lesson_id));
  return { learner: customer.id, done, progress: progressOf(course.lessonList, done) };
}

/**
 * A lesson marked done (or not done) by its learner: the store's signed-in customer, in a published course they may take (a free preview
 * counts too). Answers the course as the site shows it, for the next lesson's address, or null when the lesson cannot be marked by them.
 */
export async function markLesson(storeId: string, courseSlug: string, lessonId: string, done: boolean): Promise<{ course: SiteCourse; learner: string } | null> {
  const [course, customer] = await Promise.all([siteCourse(storeId, courseSlug), getCustomer(storeId)]);
  const lesson = course?.lessonList.find((l) => l.id === lessonId);
  if (!course || !lesson || !customer) return null;
  if (!(await mayRead(storeId, course, lesson))) return null;
  if (done) {
    await db().execute(sql`
      insert into commerce.course_progress (store_id, course_id, lesson_id, customer_id)
      values (${storeId}::uuid, ${course.id}::uuid, ${lesson.id}::uuid, ${customer.id}::uuid)
      on conflict (lesson_id, customer_id) do nothing
    `);
  } else {
    await db().execute(sql`delete from commerce.course_progress where store_id = ${storeId}::uuid and lesson_id = ${lesson.id}::uuid and customer_id = ${customer.id}::uuid`);
  }
  log("info", done ? "course.lesson_done" : "course.lesson_undone", { storeId, courseId: course.id });
  return { course, learner: customer.id };
}

export type LearnerCourse = { slug: string; title: string; done: number; total: number; next: string | null; lastAt: string };

/**
 * The courses a customer has started on the store's site (My account), and the paid ones they bought and may still take (D998: paid, not
 * refunded, within its days), the latest first: where they stand and the lesson to take next.
 */
export async function learnerCourses(storeId: string, customerId: string): Promise<LearnerCourse[]> {
  const rows = await typedRows(
    z.object({ id: col.uuid, slug: col.text, title: col.text, last_at: col.timestamp, lessons: z.array(z.object({ id: z.string(), slug: z.string() })), done: z.array(z.string()) }),
    sql`
      with started as (
        select p.course_id, max(p.done_at) as last_at, array_agg(p.lesson_id::text) as done
          from commerce.course_progress p
         where p.store_id = ${storeId}::uuid and p.customer_id = ${customerId}::uuid
         group by p.course_id
      ),
      bought as (
        select c.id as course_id, (
                 select min(o.created_at) from commerce.orders o
                   join commerce.order_lines l on l.store_id = o.store_id and l.order_id = o.id
                   join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
                   join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.kind = 'pass'
                  where o.store_id = c.store_id and o.customer_id = ${customerId}::uuid and o.status in ('paid', 'fulfilled', 'closed')
                    and p.id::text = c.gate ->> 'pass'
                    and (p.download_days is null or coalesce(
                      (select min(pm.created_at) from commerce.payments pm where pm.store_id = o.store_id and pm.order_id = o.id and pm.status = 'captured'),
                      o.created_at) > now() - make_interval(days => p.download_days))
                    and ${NOT_REFUNDED}
               ) as at
          from commerce.courses c
         where c.store_id = ${storeId}::uuid and c.status = 'published' and c.gate ? 'pass'
      ),
      mine as (
        select coalesce(s.course_id, b.course_id) as course_id, coalesce(s.last_at, b.at) as last_at, coalesce(s.done, '{}') as done
          from started s full join (select * from bought where at is not null) b on b.course_id = s.course_id
      )
      select c.id, c.slug, c.title, m.last_at,
             coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'slug', l.slug) order by l.position, l.created_at)
                         from commerce.course_lessons l where l.store_id = c.store_id and l.course_id = c.id), '[]'::jsonb) as lessons,
             m.done
        from mine m
        join commerce.courses c on c.store_id = ${storeId}::uuid and c.id = m.course_id and c.status = 'published'
       order by m.last_at desc
    `,
  );
  return rows.map((r) => {
    const progress = progressOf(r.lessons, new Set(r.done));
    return { slug: r.slug, title: r.title, done: progress.done, total: progress.total, next: r.lessons.find((l) => l.id === progress.next)?.slug ?? null, lastAt: r.last_at };
  });
}
