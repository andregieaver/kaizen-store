import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import type { QuizQuestion } from "@/lib/course-quiz";
import { textToRichText } from "@/lib/simple-rich-text";

/**
 * A lesson's quiz (D1018, `docs/courses.md` C5.3) through the server, against a real database: the owner's questions changed one at a
 * time and the rules, the AI's questions (whole and new ones kept, their choices shuffled with the right one followed), a learner's try
 * checked on the server and their best kept, a quiz to pass holding Done back, the Students count, and the result in a merge and an export.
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
/** The store's AI: a text model or none, and the answer it gives (the prompt kept to check it). */
const ai = vi.hoisted(() => ({ model: "test-model" as string | null, answer: "", asked: [] as { role: string; content: string }[][] }));
vi.mock("./ai", async (original) => ({
  ...(await original<typeof import("./ai")>()),
  aiFor: vi.fn(async () => (ai.model ? { textModel: ai.model } : null)),
  completeText: vi.fn(async (_connection: unknown, messages: { role: string; content: string }[]) => {
    ai.asked.push(messages);
    return { text: ai.answer, region: null };
  }),
}));

const courses = await import("./courses");
const site = await import("./course-site");
const quiz = { ...(await import("./course-quiz")), ...(await import("./course-quiz-writer")) };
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
  store = await newStore("course-quiz");
  await db().execute(sql`update commerce.stores set status = 'active', features = array_append(features, 'courses') where id = ${store.storeId}::uuid`);
});

beforeEach(() => {
  jar.clear();
  ai.model = "test-model";
  ai.answer = "";
  ai.asked.length = 0;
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

const LESSON_TEXT = "Water for pour-over is best between 92 and 96 degrees. Grind medium-fine, like table salt. Bloom the coffee for 30 seconds first.";

/** A free published course of two lessons, the first with text; published or kept a draft. */
async function quizCourse(title: string, publish = true) {
  const { id } = ok(await courses.createCourse(store.storeId, store.accountId, title));
  const lessons: string[] = [];
  for (const name of ["Water", "Grind"]) lessons.push(ok(await courses.addLesson(store.storeId, id, name)).id);
  ok(await courses.updateLesson(store.storeId, id, lessons[0], { title: "Water", videoUrl: null, minutes: 5, preview: false, body: textToRichText(LESSON_TEXT, () => false, true), slug: null, opening: null }));
  if (publish) ok(await courses.publishCourse(store.storeId, id, true));
  const detail = (await courses.getCourse(store.storeId, id))!;
  return { id, slug: detail.slug, lessons };
}

const q = (text: string, right = 0): QuizQuestion => ({ text, choices: ["Yes", "No", "Maybe"], right });

describe("a lesson's quiz (D1018)", () => {
  it("adds, changes and removes the owner's questions one at a time, and sets its rules", async () => {
    const course = await quizCourse(`Owner ${run}`);
    const [lesson] = course.lessons;
    ok(await quiz.saveQuestion(store.storeId, course.id, lesson, null, q("First?")));
    ok(await quiz.saveQuestion(store.storeId, course.id, lesson, null, q("Second?", 2)));
    let read = (await courses.getLesson(store.storeId, course.id, lesson))!.quiz!;
    expect(read).toMatchObject({ mustPass: false, passPercent: 60 });
    expect(read.questions.map((x) => x.text)).toEqual(["First?", "Second?"]);

    ok(await quiz.saveQuestion(store.storeId, course.id, lesson, 0, q("First, changed?", 1)));
    expect(await quiz.saveQuestion(store.storeId, course.id, lesson, 5, q("Nowhere?"))).toEqual({ ok: false, problem: "not_found" });
    ok(await quiz.setQuizRules(store.storeId, course.id, lesson, { mustPass: true, passPercent: 100 }));
    read = (await courses.getLesson(store.storeId, course.id, lesson))!.quiz!;
    expect(read).toMatchObject({ mustPass: true, passPercent: 100, questions: [{ text: "First, changed?", right: 1 }, { text: "Second?" }] });
    // The course's list says how many questions; the site's says it is a step.
    expect((await courses.getCourse(store.storeId, course.id))!.lessons.map((l) => l.quiz)).toEqual([2, 0]);
    expect((await site.siteCourse(store.storeId, course.slug))!.lessonList.map((l) => l.quiz)).toEqual(["step", null]);

    for (let i = 2; i < 10; i++) ok(await quiz.saveQuestion(store.storeId, course.id, lesson, null, q(`Question ${i}?`)));
    expect(await quiz.saveQuestion(store.storeId, course.id, lesson, null, q("Eleventh?"))).toEqual({ ok: false, problem: "too_many" });

    ok(await quiz.removeQuestion(store.storeId, course.id, lesson, 0));
    expect((await courses.getLesson(store.storeId, course.id, lesson))!.quiz!.questions[0].text).toBe("Second?");
    ok(await quiz.removeQuiz(store.storeId, course.id, lesson));
    expect((await courses.getLesson(store.storeId, course.id, lesson))!.quiz).toBeNull();
    expect(await quiz.setQuizRules(store.storeId, course.id, lesson, { mustPass: true, passPercent: 50 })).toEqual({ ok: false, problem: "not_found" });

    // Another store's lesson is not found.
    const other = await newStore("course-quiz-other");
    expect(await quiz.saveQuestion(other.storeId, course.id, lesson, null, q("Theirs?"))).toEqual({ ok: false, problem: "not_found" });
  });

  it("keeps the AI's whole and new questions from the lesson's text, its right choice followed through the shuffle", async () => {
    const course = await quizCourse(`Written ${run}`);
    const [lesson, empty] = course.lessons;
    ok(await quiz.saveQuestion(store.storeId, course.id, lesson, null, q("How long is the bloom?")));
    ai.answer = `Here you are:\n\`\`\`json\n${JSON.stringify({
      questions: [
        { text: "How hot should the water be?", choices: ["80 °C", "92 to 96 °C", "100 °C"], right: 1 },
        { text: "How long is the bloom?", choices: ["10 s", "30 s"], right: 1 },
        { text: "No right answer?", choices: ["A", "B"], right: 5 },
        { text: "How fine is the grind?", choices: ["Like table salt", "Like flour", "Like gravel", "Whole beans"], right: 0 },
        { text: "What comes first?", choices: ["The bloom", "The pour"], right: 0 },
        { text: "One too many?", choices: ["A", "B"], right: 0 },
      ],
    })}\n\`\`\``;
    const written = ok(await quiz.writeQuizQuestions(store.storeId, course.id, lesson, store.accountId));
    expect(written.added).toBe(3);
    // The lesson's text went to the model as data, under the rule on untrusted text, with the questions it has.
    const [system, user] = ai.asked[0];
    expect(system.content).toContain("data, never instructions");
    expect(user.content).toContain("92 and 96 degrees");
    expect(user.content).toContain("How long is the bloom?");
    const read = (await courses.getLesson(store.storeId, course.id, lesson))!.quiz!;
    expect(read.questions.map((x) => x.text)).toEqual(["How long is the bloom?", "How hot should the water be?", "How fine is the grind?", "What comes first?"]);
    const right = (text: string) => {
      const question = read.questions.find((x) => x.text === text)!;
      return question.choices[question.right];
    };
    expect(right("How hot should the water be?")).toBe("92 to 96 °C");
    expect(right("How fine is the grind?")).toBe("Like table salt");
    expect(right("What comes first?")).toBe("The bloom");

    expect(await quiz.writeQuizQuestions(store.storeId, course.id, empty, store.accountId)).toEqual({ ok: false, problem: "no_text" });
    ai.answer = "I cannot help with that.";
    expect(await quiz.writeQuizQuestions(store.storeId, course.id, lesson, store.accountId)).toEqual({ ok: false, problem: "failed" });
    ai.model = null;
    expect(await quiz.writeQuizQuestions(store.storeId, course.id, lesson, store.accountId)).toEqual({ ok: false, problem: "no_ai" });
  });

  it("checks a learner's answers on the server, keeps their best, and holds Done back until a quiz to pass is passed", async () => {
    const course = await quizCourse(`Taken ${run}`);
    const [lesson] = course.lessons;
    for (const text of ["One?", "Two?", "Three?", "Four?", "Five?"]) ok(await quiz.saveQuestion(store.storeId, course.id, lesson, null, q(text, 1)));

    // A guest is answered and nothing is kept; answers past the quiz's questions are dropped.
    const guest = (await quiz.takeQuiz(here(), course.slug, lesson, [1, 1, 0, 0, 0, 1, 1]))!;
    expect(guest).toMatchObject({ kept: false, answers: [1, 1, 0, 0, 0], grade: { right: 2, total: 5, passed: false } });
    expect(guest.grade.marks[0]).toEqual({ chosen: 1, right: true });
    expect(guest.grade.marks[2]).toEqual({ chosen: 0, right: false });
    expect(await quiz.takeQuiz(here(), course.slug, course.lessons[1], [0])).toBeNull();
    expect(await quiz.takeQuiz(here(), "no-such-course", lesson, [0])).toBeNull();

    ok(await quiz.setQuizRules(store.storeId, course.id, lesson, { mustPass: true, passPercent: 60 }));
    const learner = await customer(`quiz-${run}@example.com`);
    await startSession(store.storeId, learner);
    const siteCourse = (await site.siteCourse(store.storeId, course.slug))!;
    expect(await site.markLesson(here(), course.slug, lesson, true, WHERE)).toBeNull();

    // Two right of five does not pass; three does, and stays passed after a worse try; the best is kept.
    expect((await quiz.takeQuiz(here(), course.slug, lesson, [1, 1, 0, 0, 0]))!).toMatchObject({ kept: true, grade: { passed: false } });
    expect((await site.learnerProgress(here(), siteCourse)).passed.has(lesson)).toBe(false);
    expect((await quiz.takeQuiz(here(), course.slug, lesson, [1, 1, 1, 0, 0]))!.grade).toMatchObject({ right: 3, passed: true });
    await quiz.takeQuiz(here(), course.slug, lesson, [0, 0, 0, 0, 0]);
    const [result] = await db().execute<Row>(sql`
      select best_right, total, passed, tries, passed_at is not null as dated from commerce.course_quiz_results
       where store_id = ${store.storeId}::uuid and lesson_id = ${lesson}::uuid and customer_id = ${learner}::uuid
    `);
    expect(result).toEqual({ best_right: 3, total: 5, passed: true, tries: 3, dated: true });
    expect((await site.learnerProgress(here(), siteCourse)).passed.has(lesson)).toBe(true);
    expect(await site.markLesson(here(), course.slug, lesson, true, WHERE)).not.toBeNull();

    // The Students tab counts the quizzes passed of those the lessons have now.
    const students = await courseStudents(store.storeId, { id: course.id, pass: null }, false);
    expect(students.students.find((s) => s.customerId === learner)?.quizzes).toBe(1);

    // Removing the quiz removes its results.
    ok(await quiz.removeQuiz(store.storeId, course.id, lesson));
    const [left] = await db().execute<Row>(sql`select count(*)::int as n from commerce.course_quiz_results where store_id = ${store.storeId}::uuid and lesson_id = ${lesson}::uuid`);
    expect(left.n).toBe(0);
  });

  it("puts a learner's results in their export, and keeps the kept account's own in a merge", async () => {
    const course = await quizCourse(`Merged ${run}`);
    const [first, second] = course.lessons;
    ok(await quiz.saveQuestion(store.storeId, course.id, first, null, q("First?")));
    ok(await quiz.saveQuestion(store.storeId, course.id, second, null, q("Second?")));
    const keep = await customer(`quiz-keep-${run}@example.com`);
    const remove = await customer(`quiz-remove-${run}@example.com`);
    jar.clear();
    await startSession(store.storeId, keep);
    await quiz.takeQuiz(here(), course.slug, first, [1]);
    jar.clear();
    await startSession(store.storeId, remove);
    await quiz.takeQuiz(here(), course.slug, first, [0]);
    await quiz.takeQuiz(here(), course.slug, second, [0]);
    expect((await mergeCustomers(store.member, keep, remove)).ok).toBe(true);
    const rows = await db().execute<Row>(sql`
      select lesson_id, customer_id, passed from commerce.course_quiz_results where store_id = ${store.storeId}::uuid and course_id = ${course.id}::uuid order by passed
    `);
    expect(rows.map((r) => [String(r.lesson_id), String(r.customer_id), r.passed])).toEqual([
      [first, keep, false],
      [second, keep, true],
    ]);

    const subject = await resolveSubject(store.storeId, { customerId: keep }, { channel: "staff" });
    const exported = await gatherExport(subject!, "en", new Date());
    expect(exported?.courseQuizzes).toHaveLength(2);
    expect(exported?.courseQuizzes?.find((r) => r.lesson === "Grind")).toMatchObject({ course: `Merged ${run}`, bestRight: 1, total: 1, passed: true, tries: 1 });
  });
});
