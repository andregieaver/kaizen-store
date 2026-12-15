import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { dayAfter, type LessonOpening, lessonOpen } from "@/lib/courses";

/**
 * Lessons that open over time (D1016, `docs/courses.md` C5.2) through the server, against a real database: a lesson opening days after the
 * learner's start or on a date; Start and the first lesson done start the course once; a lesson not open is refused; a section's choice
 * written onto its lessons; the email the morning a lesson opens, once a learner a day, from seven in the store's time, with its stop link;
 * the learner's switch and the stop link; the Students list's start.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));
vi.mock("./stripe", () => ({ platformStripe: () => ({}), platformPublishableKey: () => "pk_test_x", platformModes: () => ["test"], WEBHOOK_EVENTS: [] }));
vi.mock("./stripe-keys", () => ({ platformModes: () => ["test"], platformPublishableKey: () => "pk_test_x", platformSecretKey: () => "sk_test_x" }));
type Sent = { kind: string; to: string; idempotencyKey?: string; headers?: Record<string, string>; email: { subject: string; html: string; text: string } };
const sent = vi.hoisted(() => [] as Sent[]);
vi.mock("./email", async (original) => ({
  ...(await original<typeof import("./email")>()),
  sendEmail: vi.fn(async (message: Sent) => {
    sent.push(message);
    return "logged";
  }),
}));

const courses = await import("./courses");
const site = await import("./course-site");
const { sendCourseOpenings } = await import("./course-openings");
const { courseStudents } = await import("./course-students");
const { startSession } = await import("./customers");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;
type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let store: TestStore;
/** A zone where it is now noon, so the job's seven o'clock has passed whenever the test runs (Etc/GMT's sign is the other way round). */
const offset = 12 - new Date().getUTCHours();
const ZONE = offset >= 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`;
const here = () => ({ id: store.storeId, timeZone: ZONE });
const WHERE = { marketCode: "NO", locale: "nb-NO" };
const today = () => site.storeToday({ timeZone: ZONE });

beforeAll(async () => {
  store = await newStore("course-open");
  await db().execute(sql`
    update commerce.stores set status = 'active', time_zone = ${ZONE}, features = array_append(features, 'courses') where id = ${store.storeId}::uuid
  `);
});

beforeEach(() => {
  jar.clear();
  sent.length = 0;
});

afterAll(async () => {
  await closeDb();
});

const ok = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result as Extract<T, { ok: true }>;
};

async function customer(email: string): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, email_verified_at) values (${store.storeId}::uuid, ${email}, now()) returning id
  `);
  return String(row.id);
}

/** Sets a lesson's opening as the lesson's form does, keeping the rest of it. */
async function opens(courseId: string, lessonId: string, opening: LessonOpening) {
  const lesson = (await courses.getLesson(store.storeId, courseId, lessonId))!;
  ok(await courses.updateLesson(store.storeId, courseId, lessonId, { title: lesson.title, videoUrl: lesson.videoUrl, minutes: lesson.minutes, preview: lesson.preview, body: lesson.body, slug: null, opening }));
}

/** A free course: a free first lesson, one the week after the start, one on a date ten days on, one two weeks after the start. */
async function timedCourse(title: string) {
  const { id } = ok(await courses.createCourse(store.storeId, store.accountId, title));
  const lessons: string[] = [];
  for (const name of ["Welcome", "Week two", "Launch day", "Week three"]) lessons.push(ok(await courses.addLesson(store.storeId, id, name)).id);
  ok(await courses.setLessonPreview(store.storeId, id, lessons[0], true));
  await opens(id, lessons[1], { days: 7 });
  await opens(id, lessons[2], { on: dayAfter(today(), 10) });
  await opens(id, lessons[3], { days: 14 });
  ok(await courses.publishCourse(store.storeId, id, true));
  const detail = (await courses.getCourse(store.storeId, id))!;
  return { id, slug: detail.slug, lessons };
}

const startOf = async (courseId: string, customerId: string) =>
  (
    await db().execute<Row>(sql`
      select market_code, locale, emails, emailed_on::text as emailed_on, token from commerce.course_starts
       where store_id = ${store.storeId}::uuid and course_id = ${courseId}::uuid and customer_id = ${customerId}::uuid
    `)
  )[0];

/** Moves a learner's start back so many days, as if they had started then. */
const startedAgo = (courseId: string, customerId: string, days: number) =>
  db().execute(sql`
    update commerce.course_starts set started_at = now() - make_interval(days => ${days}), emailed_on = null
     where store_id = ${store.storeId}::uuid and course_id = ${courseId}::uuid and customer_id = ${customerId}::uuid
  `);

describe("lessons that open over time (D1016)", () => {
  it("keeps a timed lesson closed until the learner's start counts its days, and a dated one until its day", async () => {
    const course = await timedCourse(`Timed ${run}`);
    const learner = await customer(`timed-${run}@example.com`);
    await startSession(store.storeId, learner);
    const read = async () => {
      const siteCourse = (await site.siteCourse(store.storeId, course.slug))!;
      const state = await site.learnerProgress(here(), siteCourse);
      return { siteCourse, state, open: siteCourse.lessonList.map((lesson) => lessonOpen(lesson, state.start, state.today)) };
    };

    // Not started: the free lesson is open, the timed ones wait for the start, the dated one for its day.
    const before = await read();
    expect(before.state.start).toBeNull();
    expect(before.open[0]).toEqual({ open: true });
    expect(before.open[1]).toEqual({ open: false, on: null, days: 7 });
    expect(before.open[2]).toMatchObject({ open: false, days: null });
    expect(await site.markLesson(here(), course.slug, course.lessons[1], true, WHERE)).toBeNull();
    expect(await startOf(course.id, learner)).toBeUndefined();

    // The free lesson done starts the course, where the learner read it; Start pressed after keeps that start.
    expect(await site.markLesson(here(), course.slug, course.lessons[0], true, WHERE)).not.toBeNull();
    const first = await startOf(course.id, learner);
    expect(first).toMatchObject({ market_code: "NO", locale: "nb-NO", emails: true, emailed_on: null });
    expect(String(first.token)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await site.startCourse(here(), course.slug, { marketCode: "SE", locale: "sv-SE" })).not.toBeNull();
    expect(await startOf(course.id, learner)).toEqual(first);

    const started = await read();
    expect(started.state.start).toBe(today());
    expect(started.open[1]).toEqual({ open: false, on: dayAfter(today(), 7), days: null });

    // A week on, the second lesson is open and may be marked; the third (two weeks) is not yet.
    await startedAgo(course.id, learner, 7);
    const week = await read();
    expect(week.open[1]).toEqual({ open: true });
    expect(week.open[3]).toMatchObject({ open: false });
    expect(await site.markLesson(here(), course.slug, course.lessons[1], true, WHERE)).not.toBeNull();
    expect(await site.markLesson(here(), course.slug, course.lessons[3], true, WHERE)).toBeNull();
    // Taking a mark back is never refused.
    expect(await site.markLesson(here(), course.slug, course.lessons[1], false, WHERE)).not.toBeNull();
  });

  it("refuses Start to a guest, and writes a section's choice onto each of its lessons", async () => {
    const course = await timedCourse(`Sections ${run}`);
    expect(await site.startCourse(here(), course.slug, WHERE)).toBeNull();

    const section = ok(await courses.addSection(store.storeId, course.id, "Week 3", course.lessons[2]));
    const written = ok(await courses.setSectionOpening(store.storeId, course.id, section.id, { days: 21 }));
    expect(written.lessons).toBe(2);
    const lessons = (await courses.getCourse(store.storeId, course.id))!.lessons;
    expect(lessons.map((l) => l.opening)).toEqual([null, { days: 7 }, { days: 21 }, { days: 21 }]);
    ok(await courses.setSectionOpening(store.storeId, course.id, section.id, null));
    expect((await courses.getCourse(store.storeId, course.id))!.lessons.map((l) => l.opening)).toEqual([null, { days: 7 }, null, null]);
    // Another store's section is not this one's.
    const elsewhere = await newStore("course-open-other");
    expect((await courses.setSectionOpening(elsewhere.storeId, course.id, section.id, { days: 3 })).ok).toBe(false);
  });

  it("emails a learner the morning a lesson opens, once a day, with a stop link that works signed out", async () => {
    const course = await timedCourse(`Mailed ${run}`);
    const learner = await customer(`mailed-${run}@example.com`);
    await startSession(store.storeId, learner);
    expect(await site.startCourse(here(), course.slug, WHERE)).not.toBeNull();

    // Started today: nothing opens today, so no email.
    await sendCourseOpenings();
    expect(sent.filter((m) => m.to === `mailed-${run}@example.com`)).toHaveLength(0);

    // Started a week ago: Week two opens today.
    await startedAgo(course.id, learner, 7);
    await sendCourseOpenings();
    const mine = sent.filter((m) => m.to === `mailed-${run}@example.com`);
    expect(mine).toHaveLength(1);
    const [email] = mine;
    const { token } = await startOf(course.id, learner);
    expect(email.kind).toBe("course.opening");
    expect(email.email.subject).toContain("Week two");
    expect(email.email.html).toContain(`/courses/${course.slug}?stop=${String(token)}`);
    expect(email.idempotencyKey).toBe(`course-opening:${String((await db().execute<Row>(sql`select id from commerce.course_starts where token = ${String(token)}`))[0].id)}:${today()}`);
    expect(email.headers?.["List-Unsubscribe"]).toContain(`/api/unsubscribe/${String(token)}`);
    expect(email.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect((await startOf(course.id, learner)).emailed_on).toBe(today());

    // A second run the same day sends nothing more.
    sent.length = 0;
    await sendCourseOpenings();
    expect(sent.filter((m) => m.to === `mailed-${run}@example.com`)).toHaveLength(0);

    // The learner's switch on the course's page.
    await db().execute(sql`update commerce.course_starts set emailed_on = null where token = ${String(token)}`);
    expect(await site.setCourseEmails(here(), course.slug, false)).toBe(true);
    await sendCourseOpenings();
    expect(sent.filter((m) => m.to === `mailed-${run}@example.com`)).toHaveLength(0);
    expect(await site.setCourseEmails(here(), course.slug, true)).toBe(true);

    // The stop link, signed out: the page asks first, the form stops; a token of another store or a made-up one changes nothing.
    jar.clear();
    expect(await site.courseStopOf(store.storeId, course.id, String(token))).toEqual({ emails: true });
    expect(await site.courseStopOf(store.storeId, course.id, "x".repeat(43))).toBeNull();
    const other = await newStore("course-open-stop");
    expect(await site.stopCourseEmails(String(token), other.storeId)).toBeNull();
    expect(await site.stopCourseEmails(String(token), store.storeId)).toEqual({ storeId: store.storeId });
    expect(await site.courseStopOf(store.storeId, course.id, String(token))).toEqual({ emails: false });
    // The mail app's one-click unsubscribe names no store.
    await db().execute(sql`update commerce.course_starts set emails = true where token = ${String(token)}`);
    expect(await site.stopCourseEmails(String(token))).toEqual({ storeId: store.storeId });
    await sendCourseOpenings();
    expect(sent.filter((m) => m.to === `mailed-${run}@example.com`)).toHaveLength(0);
  });

  it("sends nothing before seven in the store's time, for a draft course, or with courses switched off", async () => {
    const course = await timedCourse(`Quiet ${run}`);
    const learner = await customer(`quiet-${run}@example.com`);
    await startSession(store.storeId, learner);
    expect(await site.startCourse(here(), course.slug, WHERE)).not.toBeNull();
    await startedAgo(course.id, learner, 7);
    const mine = () => sent.filter((m) => m.to === `quiet-${run}@example.com`);

    // A zone where it is now three in the morning.
    const early = 3 - new Date().getUTCHours();
    const earlyZone = early >= 0 ? `Etc/GMT-${early}` : `Etc/GMT+${-early}`;
    if (early >= -12 && early <= 14) {
      await db().execute(sql`update commerce.stores set time_zone = ${earlyZone} where id = ${store.storeId}::uuid`);
      await startedAgo(course.id, learner, 7);
      await sendCourseOpenings();
      expect(mine()).toHaveLength(0);
      await db().execute(sql`update commerce.stores set time_zone = ${ZONE} where id = ${store.storeId}::uuid`);
      await startedAgo(course.id, learner, 7);
    }

    await db().execute(sql`update commerce.stores set features = array_remove(features, 'courses') where id = ${store.storeId}::uuid`);
    await sendCourseOpenings();
    expect(mine()).toHaveLength(0);
    await db().execute(sql`update commerce.stores set features = array_append(features, 'courses') where id = ${store.storeId}::uuid`);

    ok(await courses.publishCourse(store.storeId, course.id, false));
    await sendCourseOpenings();
    expect(mine()).toHaveLength(0);
    ok(await courses.publishCourse(store.storeId, course.id, true));
    await sendCourseOpenings();
    expect(mine()).toHaveLength(1);
  });

  it("lists a learner who started and has done nothing yet among the course's students", async () => {
    const course = await timedCourse(`Students ${run}`);
    const learner = await customer(`student-${run}@example.com`);
    await startSession(store.storeId, learner);
    expect(await site.startCourse(here(), course.slug, WHERE)).not.toBeNull();
    const { students, total } = await courseStudents(store.storeId, { id: course.id, pass: null }, true);
    expect(total).toBe(1);
    expect(students[0]).toMatchObject({ who: `student-${run}@example.com`, done: 0 });
    expect(students[0].startedAt).not.toBeNull();
  });
});
