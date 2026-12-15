import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { COURSE_OPENING_HOUR } from "@/lib/courses-model";

import { jobReport } from "./cache-events";
import { col, typedRows } from "./typed-rows";

/**
 * The email the morning a course's lessons open (D1016, `docs/courses.md` C5.2), a job of the five-minute dispatcher: from seven in each
 * store's own time, the learners who started a published course, keep its emails and have a lesson opening that day (on its date, or so many
 * days after their start) are marked emailed for the day, at most `limit` a run, and each gets one email naming that day's lessons
 * (`sendCourseOpening()`). Marking first, with the rows locked, means two runs never send one learner two emails; a run with none due is one
 * statement. A free preview is open from the start, so it never makes an email.
 */
export async function sendCourseOpenings(limit = 50): Promise<number> {
  const report = jobReport();
  const due = await typedRows(
    z.object({ id: col.uuid, store_id: col.uuid, today: col.text }),
    sql`
      with due as (
        select s.id, (now() at time zone st.time_zone)::date as today
          from commerce.course_starts s
          join commerce.stores st on st.id = s.store_id
          join commerce.courses c on c.store_id = s.store_id and c.id = s.course_id and c.status = 'published'
         where s.emails
           and st.status = 'active'
           and commerce.feature_on(st.id, 'courses')
           and extract(hour from now() at time zone st.time_zone) >= ${COURSE_OPENING_HOUR}
           and (s.emailed_on is null or s.emailed_on < (now() at time zone st.time_zone)::date)
           and exists (
             select 1 from commerce.course_lessons l
              where l.store_id = s.store_id and l.course_id = s.course_id and not l.preview
                and (l.open_on = (now() at time zone st.time_zone)::date
                     or (l.open_days is not null
                         and (s.started_at at time zone st.time_zone)::date + l.open_days = (now() at time zone st.time_zone)::date))
           )
         order by s.started_at
         limit ${limit}
         for update of s skip locked
      )
      update commerce.course_starts s set emailed_on = due.today from due
       where s.id = due.id
      returning s.id, s.store_id, due.today::text as today
    `,
  );
  if (due.length === 0) return 0;
  const { sendCourseOpening } = await import("./shopper-emails");
  let sent = 0;
  for (const row of due) {
    try {
      const outcome = await sendCourseOpening(row.store_id, row.id, row.today);
      if (outcome === "sent" || outcome === "logged") sent += 1;
    } catch (error) {
      report(error, "send");
    }
  }
  return sent;
}
