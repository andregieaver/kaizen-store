import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { EMPTY_DOC } from "@/lib/rich-text-doc";

/**
 * Courses (D995, `docs/courses.md`) through the server, against a real database: the owner's writes (a course, its lessons in order, its
 * address, who may take it, published only with a lesson); the site's reads (only published courses, in order); who may take a course and
 * read a lesson (a free preview for anyone, the rest behind the lock); the email box opening a course's lock; a learner's progress marked
 * and taken back, refused to a guest and to a reader the lock keeps out, and listed on their account; the learner's export and a merge.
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
// The code email is not sent: the code is read from what would have been.
const sent = vi.hoisted(() => [] as string[]);
vi.mock("./shopper-emails", () => ({
  sendSignInCode: async (_store: string, _market: string, _locale: string, _to: string, code: string) => {
    sent.push(code);
    return null;
  },
}));

const courses = await import("./courses");
const site = await import("./course-site");
const { unlockStep } = await import("./content-unlock");
const { startSession } = await import("./customers");
const { mergeCustomers } = await import("./customer-merge");
const { resolveSubject } = await import("./privacy-subject");
const { gatherExport } = await import("./privacy-export");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;
type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let store: TestStore;
let other: TestStore;

beforeAll(async () => {
  store = await newStore("course");
  other = await newStore("course-other");
});

beforeEach(() => {
  jar.clear();
  sent.length = 0;
});

afterAll(async () => {
  await closeDb();
});

async function customer(email: string): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, email_verified_at) values (${store.storeId}::uuid, ${email}, now()) returning id
  `);
  return String(row.id);
}

/** The store as the site's pages pass it (its time zone counts a lesson's days, D1016), and where a learner started. */
const here = () => ({ id: store.storeId, timeZone: "Europe/Oslo" });
const WHERE = { marketCode: "NO", locale: "nb-NO" };
const mark = (slug: string, lesson: string, done: boolean) => site.markLesson(here(), slug, lesson, done, WHERE);

const ok = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result as Extract<T, { ok: true }>;
};

/** A published course of three lessons, the first a free preview, with who may take it. */
async function course(title: string, gate: Parameters<typeof courses.setCourseGate>[2]): Promise<{ id: string; slug: string; lessons: string[] }> {
  const { id } = ok(await courses.createCourse(store.storeId, store.accountId, title));
  const lessons: string[] = [];
  for (const name of ["Welcome", "The middle", "The end"]) lessons.push(ok(await courses.addLesson(store.storeId, id, name)).id);
  ok(await courses.setLessonPreview(store.storeId, id, lessons[0], true));
  ok(await courses.setCourseGate(store.storeId, id, gate));
  ok(await courses.publishCourse(store.storeId, id, true));
  const detail = await courses.getCourse(store.storeId, id);
  return { id, slug: detail!.slug, lessons };
}

describe("the owner's courses", () => {
  it("makes a course and its lessons in order, at addresses of their own, and publishes it only with a lesson", async () => {
    const first = ok(await courses.createCourse(store.storeId, store.accountId, `Start here ${run}`));
    const second = ok(await courses.createCourse(store.storeId, store.accountId, `Start here ${run}`));
    const [a, b] = [await courses.getCourse(store.storeId, first.id), await courses.getCourse(store.storeId, second.id)];
    expect(a?.slug).toBe(`start-here-${run}`);
    expect(b?.slug).toBe(`start-here-${run}-2`);
    expect(a?.status).toBe("draft");
    expect(await courses.publishCourse(store.storeId, first.id, true)).toEqual({ ok: false, problem: "no_lessons" });

    const one = ok(await courses.addLesson(store.storeId, first.id, "Hello"));
    const two = ok(await courses.addLesson(store.storeId, first.id, "Hello"));
    const three = ok(await courses.addLesson(store.storeId, first.id, "Goodbye"));
    expect((await courses.getCourse(store.storeId, first.id))?.lessons.map((l) => l.slug)).toEqual(["hello", "hello-2", "goodbye"]);
    ok(await courses.moveLesson(store.storeId, first.id, three.id, -1));
    ok(await courses.moveLesson(store.storeId, first.id, one.id, -1)); // the first stays first
    expect((await courses.getCourse(store.storeId, first.id))?.lessons.map((l) => l.id)).toEqual([one.id, three.id, two.id]);

    expect(await courses.updateLesson(store.storeId, first.id, two.id, { title: "Hello again", videoUrl: null, minutes: 5, preview: false, body: EMPTY_DOC, slug: "hello" })).toEqual({
      ok: false,
      problem: "taken",
    });
    ok(await courses.updateLesson(store.storeId, first.id, two.id, { title: "Hello again", videoUrl: "https://vimeo.com/76979871", minutes: 5, preview: false, body: EMPTY_DOC, slug: "again" }));
    expect(await courses.getLesson(store.storeId, first.id, two.id)).toMatchObject({ title: "Hello again", slug: "again", minutes: 5, videoUrl: "https://vimeo.com/76979871" });
    expect(await courses.updateCourse(store.storeId, second.id, { title: "Two", summary: null, imageUrl: null, slug: `start-here-${run}` })).toEqual({ ok: false, problem: "taken" });

    ok(await courses.publishCourse(store.storeId, first.id, true));
    expect((await courses.getCourse(store.storeId, first.id))?.status).toBe("published");
    ok(await courses.deleteLesson(store.storeId, first.id, three.id));
    expect((await courses.getCourse(store.storeId, first.id))?.lessons).toHaveLength(2);
  });

  it("keeps each store's courses its own", async () => {
    const mine = ok(await courses.createCourse(store.storeId, store.accountId, `Mine ${run}`));
    expect(await courses.getCourse(other.storeId, mine.id)).toBeNull();
    expect(await courses.addLesson(other.storeId, mine.id, "Theirs")).toEqual({ ok: false, problem: "not_found" });
    expect(await courses.publishCourse(other.storeId, mine.id, false)).toEqual({ ok: false, problem: "not_found" });
    expect(await courses.deleteCourse(other.storeId, mine.id)).toEqual({ ok: false, problem: "not_found" });
    expect((await courses.listCourses(other.storeId)).map((c) => c.id)).not.toContain(mine.id);
    ok(await courses.deleteCourse(store.storeId, mine.id));
    expect(await courses.getCourse(store.storeId, mine.id)).toBeNull();
  });
});

describe("course sections (D1015)", () => {
  it("puts sections among the lessons, moves lessons into them and sections with theirs, and shows them on the site", async () => {
    const shown = await course(`Weeks ${run}`, null);
    const [welcome, middle, end] = shown.lessons;
    const order = async () => {
      const detail = (await courses.getCourse(store.storeId, shown.id))!;
      const { courseItems } = await import("@/lib/courses");
      return courseItems(detail.sections, detail.lessons).map((item) => (item.kind === "section" ? `§${item.row.title}` : item.id));
    };

    // At the end, the lessons added next are under it; before a lesson, it starts there.
    const two = ok(await courses.addSection(store.storeId, shown.id, "Week 2", null));
    const late = ok(await courses.addLesson(store.storeId, shown.id, "Later"));
    const one = ok(await courses.addSection(store.storeId, shown.id, " Week 1 ", middle));
    expect(await order()).toEqual([welcome, "§Week 1", middle, end, "§Week 2", late.id]);
    expect(await courses.addSection(store.storeId, shown.id, "", null)).toEqual({ ok: false, problem: "invalid" });
    expect(await courses.addSection(store.storeId, shown.id, "Lost", randomUUID())).toEqual({ ok: false, problem: "not_found" });
    expect(await courses.addSection(other.storeId, shown.id, "Theirs", null)).toEqual({ ok: false, problem: "not_found" });

    // A lesson moves past a heading into the next section; a section moves with its lessons, never above the lessons with none.
    ok(await courses.moveLesson(store.storeId, shown.id, end, 1));
    expect(await order()).toEqual([welcome, "§Week 1", middle, "§Week 2", end, late.id]);
    ok(await courses.moveSection(store.storeId, shown.id, two.id, -1));
    expect(await order()).toEqual([welcome, "§Week 2", end, late.id, "§Week 1", middle]);
    ok(await courses.moveSection(store.storeId, shown.id, two.id, -1));
    expect(await order()).toEqual([welcome, "§Week 2", end, late.id, "§Week 1", middle]);
    ok(await courses.moveSection(store.storeId, shown.id, two.id, 1));
    expect(await order()).toEqual([welcome, "§Week 1", middle, "§Week 2", end, late.id]);
    expect(await courses.moveSection(store.storeId, shown.id, middle, 1)).toEqual({ ok: false, problem: "not_found" });

    // The site: the lessons in the one order, each with the section it is under.
    const onSite = (await site.siteCourse(store.storeId, shown.slug))!;
    expect(onSite.lessonList.map((l) => [l.id, l.section?.title ?? null])).toEqual([
      [welcome, null],
      [middle, "Week 1"],
      [end, "Week 2"],
      [late.id, "Week 2"],
    ]);

    ok(await courses.renameSection(store.storeId, shown.id, one.id, "First week"));
    expect(await courses.renameSection(store.storeId, shown.id, one.id, " ")).toEqual({ ok: false, problem: "invalid" });
    expect(await courses.renameSection(other.storeId, shown.id, one.id, "Theirs")).toEqual({ ok: false, problem: "not_found" });
    // Removing a heading keeps its lessons, under the section before it.
    ok(await courses.deleteSection(store.storeId, shown.id, two.id));
    expect(await order()).toEqual([welcome, "§First week", middle, end, late.id]);
    expect((await site.siteCourse(store.storeId, shown.slug))!.lessonList.map((l) => l.section?.title ?? null)).toEqual([null, "First week", "First week", "First week"]);
    // A new lesson goes after the last section and lesson.
    const last = ok(await courses.addLesson(store.storeId, shown.id, "Last"));
    expect((await order()).at(-1)).toBe(last.id);
  });
});

describe("courses on the site", () => {
  it("lists only published courses, and a course's lessons in order", async () => {
    const shown = await course(`Shown ${run}`, null);
    const draft = ok(await courses.createCourse(store.storeId, store.accountId, `Draft ${run}`));
    const list = await site.siteCourses(store.storeId);
    expect(list.map((c) => c.id)).toContain(shown.id);
    expect(list.map((c) => c.id)).not.toContain(draft.id);
    expect(list.find((c) => c.id === shown.id)).toMatchObject({ lessons: 3, gate: null });
    expect((await site.siteCourse(store.storeId, shown.slug))?.lessonList.map((l) => l.id)).toEqual(shown.lessons);
    expect(await site.siteCourse(other.storeId, shown.slug)).toBeNull();
    expect(await site.siteCourses(other.storeId)).toEqual([]);
  });

  it("lets anyone read a free preview, keeps the rest behind the lock, and opens it with the code sent to the reader's email", async () => {
    const locked = await course(`Locked ${run}`, { keys: ["email"] });
    const read = (await site.siteCourse(store.storeId, locked.slug))!;
    const [preview, rest] = read.lessonList;
    expect(await site.mayRead(store.storeId, read, preview)).toBe(true);
    expect(await site.mayRead(store.storeId, read, rest)).toBe(false);

    const email = `learner-${run}@example.com`;
    const asked = await unlockStep({ store: store.storeId, market: null, course: locked.id, step: "email", email });
    expect(asked.answer).toMatchObject({ step: "code" });
    const opened = await unlockStep({ store: store.storeId, market: null, course: locked.id, step: "code", email, code: sent[0] });
    expect(opened).toEqual({ status: 200, answer: { step: "open" } });
    expect(await site.mayRead(store.storeId, read, rest)).toBe(true);

    // No lock to open: a course anyone may take, a draft, another store's, or none.
    const open = await course(`Open ${run}`, null);
    for (const request of [
      { store: store.storeId, course: open.id },
      { store: other.storeId, course: locked.id },
      { store: store.storeId, course: randomUUID() },
    ]) {
      expect((await unlockStep({ ...request, market: null, step: "email", email })).status).toBe(404);
    }
  });

  it("keeps a learner's place, refuses a guest and a reader the lock keeps out, and lists their courses on their account", async () => {
    const members = await course(`Members ${run}`, { keys: ["members"] });
    const free = await course(`Free ${run}`, null);
    expect(await mark(free.slug, free.lessons[0], true)).toBeNull(); // a guest

    const learner = await customer(`place-${run}@example.com`);
    await startSession(store.storeId, learner);
    const marked = await mark(free.slug, free.lessons[0], true);
    expect(marked?.learner).toBe(learner);
    expect(await mark(free.slug, free.lessons[0], true)).not.toBeNull(); // twice is once
    await mark(free.slug, free.lessons[2], true);
    const freeCourse = (await site.siteCourse(store.storeId, free.slug))!;
    expect((await site.learnerProgress(here(), freeCourse)).progress).toEqual({ done: 2, total: 3, percent: 67, next: free.lessons[1], finished: false });

    // A members course: its free preview may be marked, the rest not, for a customer with no plan.
    expect(await mark(members.slug, members.lessons[0], true)).not.toBeNull();
    expect(await mark(members.slug, members.lessons[1], true)).toBeNull();
    // A lesson of another course is not in this one.
    expect(await mark(free.slug, members.lessons[1], true)).toBeNull();

    const mine = await site.learnerCourses(store.storeId, learner);
    expect(mine.find((c) => c.slug === free.slug)).toMatchObject({ done: 2, total: 3, next: (await courses.getLesson(store.storeId, free.id, free.lessons[1]))!.slug });
    expect(mine.find((c) => c.slug === members.slug)).toMatchObject({ done: 1, total: 3 });

    await mark(free.slug, free.lessons[2], false);
    expect((await site.learnerProgress(here(), freeCourse)).progress.done).toBe(1);

    // A course taken back to a draft leaves their list, and cannot be marked.
    ok(await courses.publishCourse(store.storeId, members.id, false));
    expect((await site.learnerCourses(store.storeId, learner)).map((c) => c.slug)).not.toContain(members.slug);
    expect(await mark(members.slug, members.lessons[0], true)).toBeNull();
  });

  it("puts a learner's lessons and starts in their export, and moves them to the kept account in a merge", async () => {
    const taken = await course(`Taken ${run}`, null);
    const keep = await customer(`keep-${run}@example.com`);
    const remove = await customer(`remove-${run}@example.com`);
    for (const [who, lessons] of [
      [keep, [taken.lessons[0]]],
      [remove, [taken.lessons[0], taken.lessons[1]]],
    ] as const) {
      jar.clear();
      await startSession(store.storeId, who);
      for (const lesson of lessons) await mark(taken.slug, lesson, true);
    }
    expect((await mergeCustomers(store.member, keep, remove)).ok).toBe(true);
    const kept = await db().execute<Row>(sql`
      select lesson_id from commerce.course_progress where store_id = ${store.storeId}::uuid and customer_id = ${keep}::uuid and course_id = ${taken.id}::uuid
    `);
    expect(kept.map((r) => String(r.lesson_id)).sort()).toEqual([taken.lessons[0], taken.lessons[1]].sort());

    const subject = await resolveSubject(store.storeId, { customerId: keep }, { channel: "staff" });
    const exported = await gatherExport(subject!, "en", new Date());
    expect(exported?.courses).toHaveLength(2);
    expect(exported?.courses?.[0]).toMatchObject({ course: `Taken ${run}` });
    // Both had started the course (D1016): the kept account keeps its own start, the removed one's goes with it.
    expect(exported?.courseStarts).toEqual([expect.objectContaining({ course: `Taken ${run}`, emails: true })]);
    const starts = await db().execute<Row>(sql`select customer_id from commerce.course_starts where store_id = ${store.storeId}::uuid and course_id = ${taken.id}::uuid`);
    expect(starts.map((r) => String(r.customer_id))).toEqual([keep]);
  });
});
