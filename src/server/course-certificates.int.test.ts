import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import type { QuizQuestion } from "@/lib/course-quiz";

/**
 * Certificates of courses (D1019, `docs/courses.md` C5.4) through the server, against a real database: made when the last lesson is done
 * (and every quiz passed), or by *Get your certificate*; the page by its token; the learner's name corrected; withdrawn and given back by
 * the owner; the course's switch; the Students tab; and the certificate in a merge, an export and an erasure's count.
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

const courses = await import("./courses");
const site = await import("./course-site");
const quiz = { ...(await import("./course-quiz")), ...(await import("./course-quiz-writer")) };
const certificates = await import("./course-certificates");
const { courseStudents } = await import("./course-students");
const { startSession } = await import("./customers");
const { mergeCustomers } = await import("./customer-merge");
const { resolveSubject } = await import("./privacy-subject");
const { gatherExport } = await import("./privacy-export");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;
type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let store: TestStore;
const here = () => ({ id: store.storeId, timeZone: "Europe/Oslo" });
const WHERE = { marketCode: "NO", locale: "nb-NO" };

beforeAll(async () => {
  store = await newStore("course-certificates");
  await db().execute(sql`update commerce.stores set status = 'active', features = array_append(features, 'courses') where id = ${store.storeId}::uuid`);
});

beforeEach(() => jar.clear());

afterAll(async () => {
  await closeDb();
});

const ok = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result as Extract<T, { ok: true }>;
};

/** A signed-in learner of the store, by a session of their own (the cookie jar holds it). */
async function learner(email: string, name = ""): Promise<string> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, name, email_verified_at) values (${store.storeId}::uuid, ${email}, ${name}, now()) returning id
  `);
  jar.clear();
  await startSession(store.storeId, String(row.id));
  return String(row.id);
}

/** A free published course of two lessons. */
async function twoLessons(title: string) {
  const { id } = ok(await courses.createCourse(store.storeId, store.accountId, title));
  const lessons: string[] = [];
  for (const name of ["Water", "Grind"]) lessons.push(ok(await courses.addLesson(store.storeId, id, name)).id);
  ok(await courses.publishCourse(store.storeId, id, true));
  const detail = (await courses.getCourse(store.storeId, id))!;
  return { id, slug: detail.slug, lessons };
}

const finish = async (course: { slug: string; lessons: string[] }) => {
  for (const lesson of course.lessons) await site.markLesson(here(), course.slug, lesson, true, WHERE);
};

const certificateRow = async (courseId: string, customerId: string) => {
  const [row] = await db().execute<Row>(sql`
    select token, name, course_title, renamed_at is not null as renamed, withdrawn_at is not null as withdrawn from commerce.course_certificates
     where store_id = ${store.storeId}::uuid and course_id = ${courseId}::uuid and customer_id = ${customerId}::uuid
  `);
  return row ?? null;
};

const q = (text: string): QuizQuestion => ({ text, choices: ["Yes", "No"], right: 0 });

describe("certificates (D1019)", () => {
  it("makes one when the last lesson is done, with the learner's name and the course's title, and shows it by its token alone", async () => {
    const course = await twoLessons(`Finished ${run}`);
    const ada = await learner(`ada-${run}@example.com`, "  Ada   Lovelace ");
    await site.markLesson(here(), course.slug, course.lessons[0], true, WHERE);
    expect(await certificateRow(course.id, ada)).toBeNull();
    await site.markLesson(here(), course.slug, course.lessons[1], true, WHERE);
    const made = (await certificateRow(course.id, ada))!;
    expect(made).toMatchObject({ name: "Ada Lovelace", course_title: `Finished ${run}`, renamed: false, withdrawn: false });
    const token = String(made.token);
    // Marked again: still the one certificate.
    await site.markLesson(here(), course.slug, course.lessons[1], true, WHERE);
    expect((await certificateRow(course.id, ada))!.token).toBe(token);

    expect(await certificates.certificateByToken(store.storeId, token)).toMatchObject({ name: "Ada Lovelace", courseTitle: `Finished ${run}`, courseSlug: course.slug, withdrawn: false, mine: true });
    const [mine] = await site.learnerCourses(store.storeId, ada);
    expect(mine.certificate).toBe(token);
    // Anyone with the link sees it; it is not theirs. Another store's, or a token of another shape, is not found.
    jar.clear();
    expect(await certificates.certificateByToken(store.storeId, token)).toMatchObject({ name: "Ada Lovelace", mine: false });
    const other = await newStore("cert-other");
    expect(await certificates.certificateByToken(other.storeId, token)).toBeNull();
    expect(await certificates.certificateByToken(store.storeId, "crt_x")).toBeNull();

    // The course's title changed later: the certificate keeps the one it was given for.
    ok(await courses.updateCourse(store.storeId, course.id, { title: `Renamed ${run}`, summary: null, imageUrl: null, slug: course.slug }));
    expect((await certificates.certificateByToken(store.storeId, token))!.courseTitle).toBe(`Finished ${run}`);
    expect((await courses.getCourse(store.storeId, course.id))!).toMatchObject({ certificates: true, certified: 1 });
  });

  it("waits for every quiz, practice ones too, and the quiz passed last makes it", async () => {
    const course = await twoLessons(`Quizzed ${run}`);
    ok(await quiz.saveQuestion(store.storeId, course.id, course.lessons[1], null, q("Ready?")));
    const siteCourse = (await site.siteCourse(store.storeId, course.slug))!;
    const bea = await learner(`bea-${run}@example.com`, "Bea");
    await finish(course);
    expect(await certificateRow(course.id, bea)).toBeNull();
    const { done, passed } = await site.learnerProgress(here(), siteCourse);
    expect((await import("@/lib/course-certificates")).certificateDue(siteCourse, done, passed)).toMatchObject({ due: false, finished: true, quizzesLeft: [course.lessons[1]] });
    expect(await certificates.claimCertificate(here(), course.slug)).toBeNull();
    await quiz.takeQuiz(here(), course.slug, course.lessons[1], [1]);
    expect(await certificateRow(course.id, bea)).toBeNull();
    await quiz.takeQuiz(here(), course.slug, course.lessons[1], [0]);
    expect(await certificateRow(course.id, bea)).toMatchObject({ name: "Bea", withdrawn: false });
  });

  it("gives none while the course's switch is off, and Get your certificate makes one for a learner who finished before it was on", async () => {
    const course = await twoLessons(`Switched ${run}`);
    ok(await courses.setCourseCertificates(store.storeId, course.id, false));
    const cy = await learner(`cy-${run}@example.com`);
    await finish(course);
    expect(await certificateRow(course.id, cy)).toBeNull();
    expect(await certificates.claimCertificate(here(), course.slug)).toBeNull();
    ok(await courses.setCourseCertificates(store.storeId, course.id, true));
    const claimed = (await certificates.claimCertificate(here(), course.slug))!;
    expect(claimed.withdrawn).toBe(false);
    // No name on the account: the certificate has none until the learner gives one.
    expect(await certificateRow(course.id, cy)).toMatchObject({ token: claimed.token, name: null });
    // Signed out, nothing is made.
    jar.clear();
    expect(await certificates.claimCertificate(here(), course.slug)).toBeNull();
    expect(await courses.setCourseCertificates(store.storeId, "00000000-0000-4000-8000-000000000000", true)).toEqual({ ok: false, problem: "not_found" });
  });

  it("lets the learner correct the name, and only them, and the owner withdraw it and give it back", async () => {
    const course = await twoLessons(`Named ${run}`);
    const dan = await learner(`dan-${run}@example.com`, "Dan");
    await finish(course);
    const token = String((await certificateRow(course.id, dan))!.token);
    expect(await certificates.renameCertificate(store.storeId, token, "  Daniel   Ek ")).toBe(true);
    expect(await certificateRow(course.id, dan)).toMatchObject({ name: "Daniel Ek", renamed: true });
    expect(await certificates.renameCertificate(store.storeId, token, "x".repeat(121))).toBe(false);
    expect(await certificates.renameCertificate(store.storeId, token, "   ")).toBe(false);
    await learner(`eve-${run}@example.com`, "Eve");
    expect(await certificates.renameCertificate(store.storeId, token, "Eve")).toBe(false);
    expect((await certificateRow(course.id, dan))!.name).toBe("Daniel Ek");

    // Withdrawn: its page says only that, its name stays as it was, and finishing again does not make another.
    expect(await certificates.withdrawCertificate(store.storeId, course.id, dan, true)).toBe(true);
    expect(await certificates.certificateByToken(store.storeId, token)).toMatchObject({ withdrawn: true });
    jar.clear();
    await startSession(store.storeId, dan);
    expect(await certificates.renameCertificate(store.storeId, token, "Someone")).toBe(false);
    expect(await certificates.claimCertificate(here(), course.slug)).toEqual({ token, withdrawn: true });
    const [listed] = await site.learnerCourses(store.storeId, dan);
    expect(listed.certificate).toBeNull();
    expect((await courses.getCourse(store.storeId, course.id))!.certified).toBe(0);

    // The Students tab: its page for a member who may see customers, and withdrawn.
    const seen = await courseStudents(store.storeId, { id: course.id, pass: null }, true);
    expect(seen.students.find((s) => s.customerId === dan)?.certificate).toMatchObject({ token, withdrawn: true });
    const unseen = await courseStudents(store.storeId, { id: course.id, pass: null }, false);
    expect(unseen.students.find((s) => s.customerId === dan)?.certificate).toMatchObject({ token: null, withdrawn: true });

    expect(await certificates.withdrawCertificate(store.storeId, course.id, dan, false)).toBe(true);
    expect(await certificates.certificateByToken(store.storeId, token)).toMatchObject({ withdrawn: false, name: "Daniel Ek", mine: true });
    const other = await newStore("cert-withdraw");
    expect(await certificates.withdrawCertificate(other.storeId, course.id, dan, true)).toBe(false);
  });

  it("moves with a merge where the kept account has none, and is in the learner's export", async () => {
    const first = await twoLessons(`Merge one ${run}`);
    const second = await twoLessons(`Merge two ${run}`);
    const keep = await learner(`keep-${run}@example.com`, "Kept");
    await finish(first);
    const remove = await learner(`remove-${run}@example.com`, "Removed");
    await finish(first);
    await finish(second);
    const keptToken = (await certificateRow(first.id, keep))!.token;
    expect((await mergeCustomers(store.member, keep, remove)).ok).toBe(true);
    expect(await certificateRow(first.id, keep)).toMatchObject({ token: keptToken, name: "Kept" });
    expect(await certificateRow(second.id, keep)).toMatchObject({ name: "Removed" });

    const subject = await resolveSubject(store.storeId, { customerId: keep }, { channel: "staff" });
    const exported = await gatherExport(subject!, "en", new Date());
    expect(exported?.courseCertificates?.map((c) => c.course).sort()).toEqual([`Merge one ${run}`, `Merge two ${run}`]);
    expect(exported?.courseCertificates?.[0]).toMatchObject({ token: expect.stringMatching(/^crt_/), withdrawnAt: null });
  });
});
