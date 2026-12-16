import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { NOT_REFUNDED } from "./content-lock";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A course's students in the admin (D998, `docs/courses.md`): everyone who started it (D1016) or marked a lesson done, and everyone who
 * bought the course's pass (paid, not refunded), one row each, the latest first. Names and emails only for a member who may see customers; the others see how far
 * each student is, never who.
 */

/** The most students the tab lists; the rest are counted. */
export const STUDENTS_SHOWN = 200;

export type CourseStudent = {
  customerId: string;
  /** The name, else the email; null where the member may not see customers. */
  who: string | null;
  done: number;
  firstAt: string | null;
  lastAt: string | null;
  /** The last lesson done, by its title. */
  lastLesson: string | null;
  boughtAt: string | null;
  /** When they started (D1016): pressed Start or marked a first lesson done. */
  startedAt: string | null;
  /** The course's quizzes they passed (D1018), of those its lessons have now. */
  quizzes: number;
  /** Their certificate (D1019): when it was made, its page (only for a member who may see customers: it carries their name) and whether it is withdrawn. */
  certificate: { issuedAt: string; token: string | null; withdrawn: boolean } | null;
};

const STUDENT = z.object({
  customer_id: col.uuid,
  who: col.textOrNull,
  done: col.int,
  first_at: col.timestampOrNull,
  last_at: col.timestampOrNull,
  last_lesson: col.textOrNull,
  bought_at: col.timestampOrNull,
  started_at: col.timestampOrNull,
  quizzes: col.int,
  certificate_at: col.timestampOrNull,
  certificate_token: col.textOrNull,
  certificate_withdrawn: col.bool,
});

/** A course's students, the latest first (`STUDENTS_SHOWN` at most), and how many there are in all. */
export async function courseStudents(
  storeId: string,
  course: { id: string; pass: string | null },
  seeCustomers: boolean,
): Promise<{ students: CourseStudent[]; total: number }> {
  const bought = course.pass
    ? sql`select o.customer_id, min(o.created_at) as bought_at
          from commerce.orders o
          join commerce.order_lines l on l.store_id = o.store_id and l.order_id = o.id
          join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
          where o.store_id = ${storeId}::uuid and v.product_id = ${course.pass}::uuid and o.customer_id is not null
            and o.status in ('paid', 'fulfilled', 'closed') and ${NOT_REFUNDED}
          group by o.customer_id`
    : sql`select null::uuid as customer_id, null::timestamptz as bought_at where false`;
  const people = sql`
    progress as (
      select customer_id, count(*)::int as done, min(done_at) as first_at, max(done_at) as last_at
      from commerce.course_progress
      where store_id = ${storeId}::uuid and course_id = ${course.id}::uuid
      group by customer_id
    ),
    bought as (${bought}),
    started as (
      select customer_id, started_at from commerce.course_starts where store_id = ${storeId}::uuid and course_id = ${course.id}::uuid
    ),
    people as (
      select coalesce(p.customer_id, b.customer_id, s.customer_id) as customer_id, coalesce(p.done, 0) as done, p.first_at, p.last_at, b.bought_at,
             s.started_at
      from progress p
      full join bought b on b.customer_id = p.customer_id
      full join started s on s.customer_id = coalesce(p.customer_id, b.customer_id)
    )`;
  const [rows, count] = await Promise.all([
    typedRows(
      STUDENT,
      sql`with ${people}
          select x.customer_id, x.done, x.first_at, x.last_at, x.bought_at, x.started_at,
                 ${seeCustomers ? sql`coalesce(nullif(btrim(cu.name), ''), cu.email)` : sql`null::text`} as who,
                 (select l.title from commerce.course_progress cp
                    join commerce.course_lessons l on l.store_id = cp.store_id and l.id = cp.lesson_id
                    where cp.store_id = ${storeId}::uuid and cp.customer_id = x.customer_id and cp.course_id = ${course.id}::uuid
                    order by cp.done_at desc limit 1) as last_lesson,
                 (select count(*)::int from commerce.course_quiz_results r
                    join commerce.course_lessons l on l.store_id = r.store_id and l.id = r.lesson_id and l.quiz is not null
                    where r.store_id = ${storeId}::uuid and r.customer_id = x.customer_id and r.course_id = ${course.id}::uuid and r.passed) as quizzes,
                 k.issued_at as certificate_at, ${seeCustomers ? sql`k.token` : sql`null::text`} as certificate_token,
                 k.withdrawn_at is not null as certificate_withdrawn
          from people x
          join commerce.customers cu on cu.store_id = ${storeId}::uuid and cu.id = x.customer_id
          left join commerce.course_certificates k on k.store_id = ${storeId}::uuid and k.course_id = ${course.id}::uuid and k.customer_id = x.customer_id
          order by greatest(x.last_at, x.bought_at, x.started_at) desc nulls last, x.customer_id
          limit ${STUDENTS_SHOWN}`,
    ),
    typedRow(z.object({ total: col.int }), sql`with ${people} select count(*)::int as total from people`),
  ]);
  return {
    students: rows.map((row) => ({
      customerId: row.customer_id,
      who: row.who,
      done: row.done,
      firstAt: row.first_at,
      lastAt: row.last_at,
      lastLesson: row.last_lesson,
      boughtAt: row.bought_at,
      startedAt: row.started_at,
      quizzes: row.quizzes,
      certificate: row.certificate_at ? { issuedAt: row.certificate_at, token: row.certificate_token, withdrawn: row.certificate_withdrawn } : null,
    })),
    total: count?.total ?? 0,
  };
}
