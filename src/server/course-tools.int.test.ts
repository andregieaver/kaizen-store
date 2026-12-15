import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { courseQuizInput, courseSlidesInput, writeCourseInput } from "@/lib/owner-tools";

/**
 * The AI manager's Courses tools (D1000, `docs/courses.md` C3) against a real database: a draft course written with its lessons, its text
 * and its gate; a draft's lesson added and changed, a published course's refused; a course put on the site only with a lesson; the overview's
 * counts, no learner named; a bad video link refused before anything is written. And where a published course is found: the store's
 * sitemap (its open lessons only), its llms.txt and the site's search.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("@/lib/supabase/mailer", () => ({ emailSignInLink: async () => true }));

const tools = await import("./course-tools");
const courses = await import("./courses");
const { indexedCourses, searchCourses } = await import("./course-index");
const seo = await import("./seo");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;

const run = Date.now().toString(36);
let store: TestStore;
let ctx: Parameters<typeof tools.writeCourseTool>[0];

beforeAll(async () => {
  store = await newStore("course-tools");
  // Open to search engines, with Courses on (the extension is every account's until extensions are sold).
  await db().execute(sql`
    update commerce.stores set setup_completed_at = now(), features = array_append(features, 'courses') where id = ${store.storeId}::uuid
  `);
  ctx = { account: store.member.account, store: store.member.store };
});

afterAll(async () => {
  await closeDb();
});

const write = (input: Record<string, unknown>) => tools.writeCourseTool(ctx, writeCourseInput.parse(input));

describe("the AI manager's Courses tools", () => {
  it("writes a draft course with its lessons in order, their text and a free preview, and the email gate when asked", async () => {
    const made = await write({
      title: `Sourdough at home ${run}`,
      summary: "Bake a loaf from your own starter.",
      access: "email",
      lessons: [
        { title: "Your starter", text: "## Flour and water\nMix them.\n\nWait a day.", minutes: 6, preview: true },
        { title: "The first loaf", video: "https://vimeo.com/76979871" },
        { title: "Shaping" },
      ],
    });
    expect(made.done).toContain("3 lessons (1 with their text)");
    expect(made.page).toBe(`/admin/${store.slug}/courses/${made.id}`);
    const course = await courses.getCourse(store.storeId, made.id);
    expect(course).toMatchObject({ status: "draft", summary: "Bake a loaf from your own starter.", gate: { keys: ["email"] } });
    expect(course?.lessons.map((l) => l.title)).toEqual(["Your starter", "The first loaf", "Shaping"]);
    const first = await courses.getLesson(store.storeId, made.id, course!.lessons[0].id);
    expect(first).toMatchObject({ minutes: 6, preview: true });
    // The text's heading is a heading, under the lesson's own title.
    expect(JSON.stringify(first?.body)).toContain('"type":"heading","attrs":{"level":2}');
    expect(JSON.stringify(first?.body)).toContain("Wait a day.");
    expect(await courses.getLesson(store.storeId, made.id, course!.lessons[1].id)).toMatchObject({ videoUrl: "https://vimeo.com/76979871", preview: false });
  });

  it("refuses a video link a lesson cannot show before anything is written", async () => {
    const before = (await courses.listCourses(store.storeId)).length;
    await expect(write({ title: `Bad video ${run}`, lessons: [{ title: "One", video: "https://example.com/page" }] })).rejects.toThrow(/not a video link/);
    expect(await courses.listCourses(store.storeId)).toHaveLength(before);
  });

  it("adds and changes a draft's lessons, keeping what it was not given, and refuses to change a published course", async () => {
    const made = await write({ title: `Knife skills ${run}`, lessons: [{ title: "Holding the knife", text: "Pinch the blade.", minutes: 4 }] });
    const added = await tools.writeLessonTool(ctx, { course: `Knife skills ${run}`, title: "The claw" });
    expect(added.done).toBe(`Added the lesson "The claw" at the end of "Knife skills ${run}".`);
    const changed = await tools.writeLessonTool(ctx, { course: made.id, lesson: "holding", title: "Holding it" });
    expect(changed.done).toContain('Changed the lesson "Holding it"');
    const course = await courses.getCourse(store.storeId, made.id);
    expect(course?.lessons.map((l) => l.title)).toEqual(["Holding it", "The claw"]);
    // The text and minutes it was not given are kept.
    const kept = await courses.getLesson(store.storeId, made.id, course!.lessons[0].id);
    expect(kept?.minutes).toBe(4);
    expect(JSON.stringify(kept?.body)).toContain("Pinch the blade.");
    await expect(tools.writeLessonTool(ctx, { course: made.id, lesson: "nothing like it", title: "x" })).rejects.toThrow(/No lesson called/);
    await expect(tools.writeLessonTool(ctx, { course: made.id })).rejects.toThrow(/needs its title/);

    expect((await tools.publishCourseTool(ctx, { course: made.id, publish: true })).done).toContain(`/courses/knife-skills-${run}`);
    await expect(tools.writeLessonTool(ctx, { course: made.id, title: "Late" })).rejects.toThrow(/is on the site/);
    expect((await tools.publishCourseTool(ctx, { course: made.id, publish: false })).done).toContain("off the site");
  });

  it("writes a course in sections, starts one before a new lesson, and names each lesson's section (D1015)", async () => {
    const made = await write({
      title: `Yoga weeks ${run}`,
      lessons: [
        { title: "Why breathe", section: "Week 1: Breathing" },
        { title: "Box breathing" },
        { title: "Mountain and tree", section: "Week 2: Standing" },
      ],
    });
    expect(made.done).toContain("in 2 sections");
    await tools.writeLessonTool(ctx, { course: made.id, title: "Warrior", section: "Week 3: Balance" });
    await expect(tools.writeLessonTool(ctx, { course: made.id, lesson: "Warrior", section: "Week 4" })).rejects.toThrow(/only before a new lesson/);
    const one = await tools.coursesOverviewTool(ctx, { course: made.id });
    expect("lessons" in one && one.lessons.map((l) => [l.title, l.section])).toEqual([
      ["Why breathe", "Week 1: Breathing"],
      ["Box breathing", "Week 1: Breathing"],
      ["Mountain and tree", "Week 2: Standing"],
      ["Warrior", "Week 3: Balance"],
    ]);
  });

  it("writes lessons that open days after a learner starts, and changes or clears that (D1016)", async () => {
    const made = await write({
      title: `Drip ${run}`,
      lessons: [{ title: "Day one" }, { title: "A week in", opensAfterDays: 7 }],
    });
    expect(made.done).toContain("1 of them opening days after a learner starts");
    await tools.writeLessonTool(ctx, { course: made.id, title: "Two weeks in", opensAfterDays: 14 });
    await tools.writeLessonTool(ctx, { course: made.id, lesson: "A week in", opensAfterDays: null });
    const one = await tools.coursesOverviewTool(ctx, { course: made.id });
    expect("lessons" in one && one.lessons.map((l) => [l.title, l.opens])).toEqual([
      ["Day one", "at once"],
      ["A week in", "at once"],
      ["Two weeks in", "14 days after the learner starts"],
    ]);
  });

  it("gives a draft lesson a quiz of the questions given, its rules, and removes it; a published course's is refused (D1018)", async () => {
    const made = await write({ title: `Quizzed ${run}`, lessons: [{ title: "Water", text: "Brew with water at 92 to 96 degrees, poured slowly in circles over the bed." }, { title: "Grind" }] });
    const quiz = (input: Record<string, unknown>) => tools.courseQuizTool(ctx, courseQuizInput.parse({ course: made.id, lesson: "Water", ...input }));
    const given = await quiz({
      questions: [
        { question: "How hot?", choices: ["80", "94"], right: 1 },
        { question: "Boiling?", choices: ["Yes", "No"], right: 1 },
      ],
      mustPass: true,
    });
    expect(given.done).toContain("a quiz of 2 questions (2 added): learners must get 60% right");
    expect(given.quiz).toMatchObject({ must_pass: true, pass_percent: 60, questions: [{ question: "How hot?", right: 1 }, { question: "Boiling?" }] });
    await expect(quiz({ questions: [{ question: "Bad?", choices: ["A", "B"], right: 4 }] })).rejects.toThrow(/must be one of its 2 choices/);
    const one = await tools.coursesOverviewTool(ctx, { course: made.id });
    expect("lessons" in one && one.lessons.map((l) => l.quiz)).toEqual(["2 questions", "none"]);
    // Without questions and without the store's AI model: told to give them.
    await expect(quiz({})).rejects.toThrow(/no AI text model/);
    expect((await quiz({ remove: true })).done).toContain("has no quiz now");
    await tools.publishCourseTool(ctx, { course: made.id, publish: true });
    await expect(quiz({ questions: [{ question: "Late?", choices: ["A", "B"], right: 0 }] })).rejects.toThrow(/is on the site/);
  });

  it("puts a course on the site only with a lesson, and asks which when a name matches several", async () => {
    const { id } = await courses.createCourse(store.storeId, store.accountId, `Empty ${run}`).then((r) => {
      if (!r.ok) throw new Error(r.problem);
      return r;
    });
    await expect(tools.publishCourseTool(ctx, { course: id, publish: true })).rejects.toThrow(/no lessons yet/);
    await expect(tools.publishCourseTool(ctx, { course: run, publish: true })).rejects.toThrow(/Several courses match/);
  });

  it("gives the courses and one course's lessons with counts only", async () => {
    const list = await tools.coursesOverviewTool(ctx, {});
    expect("courses" in list && list.courses?.find((c) => c.title === `Sourdough at home ${run}`)).toMatchObject({ status: "draft", access: "email", lessons: 3, learners: 0 });
    const one = await tools.coursesOverviewTool(ctx, { course: `Sourdough at home ${run}` });
    expect(one).toMatchObject({ status: "draft", access: "email", learners: 0, finished: 0 });
    expect("lessons" in one && one.lessons.map((l) => [l.number, l.title, l.learners_done])).toEqual([
      [1, "Your starter", 0],
      [2, "The first loaf", 0],
      [3, "Shaping", 0],
    ]);
    expect(JSON.stringify(one)).not.toMatch(/@/);
  });

  it("reads a draft's lessons with text aloud in a voice of the store's language, says so per lesson, and leaves a course on the site to the owner", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "test-key");
    try {
      const man = await tools.narrateCourseTool(ctx, { course: `Sourdough at home ${run}`, voice: "man" });
      // Only the first lesson has text; the store's language (Norwegian) is read by its man's voice.
      expect(man.done).toBe(`1 lesson of "Sourdough at home ${run}" will be read aloud by Finn in the next minutes; each plays on its page, said to be an AI voice.`);
      const one = await tools.coursesOverviewTool(ctx, { course: `Sourdough at home ${run}` });
      expect("lessons" in one && one.lessons.map((l) => l.read_aloud)).toEqual(["being read", "no", "no"]);
      const [row] = await db().execute<{ voice: string }>(sql`select n.voice from commerce.course_narrations n where n.store_id = ${store.storeId}::uuid`);
      expect(row.voice).toBe("nb-NO-FinnNeural");
      const knife = await write({ title: `Published voice ${run}`, lessons: [{ title: "One", text: "Words." }] });
      await tools.publishCourseTool(ctx, { course: knife.id, publish: true });
      await expect(tools.narrateCourseTool(ctx, { course: knife.id })).rejects.toThrow(/is on the site/);
      vi.stubEnv("AZURE_SPEECH_KEY", "");
      await expect(tools.narrateCourseTool(ctx, { course: `Sourdough at home ${run}` })).rejects.toThrow(/not switched on yet/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("presents a draft's lessons with text by a stock AI presenter in the store's language, says so per lesson, and leaves a course on the site to the owner (D1004)", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "test-key");
    try {
      // Waits for the owner's yes, and the autopilot never presents on its own.
      const { OWNER_TOOLS_BY_NAME, presentCourseInput } = await import("@/lib/owner-tools");
      expect(OWNER_TOOLS_BY_NAME.present_course.gate).toBe("spend");
      const made = await tools.presentCourseTool(ctx, presentCourseInput.parse({ course: `Sourdough at home ${run}`, presenter: "max" }));
      expect(made.done).toMatch(new RegExp(`^1 lesson of "Sourdough at home ${run}" will be presented by Max \\(about 1 min of video\\) in the next minutes`));
      expect(made).toMatchObject({ minutes_left_this_month: expect.any(Number) });
      const one = await tools.coursesOverviewTool(ctx, { course: `Sourdough at home ${run}` });
      expect("lessons" in one && one.lessons.map((l) => l.presented)).toEqual(["being made", "no", "no"]);
      const [row] = await db().execute<{ presenter: string; voice: string }>(sql`select p.presenter, p.voice from commerce.course_presenters p where p.store_id = ${store.storeId}::uuid`);
      expect(row).toEqual({ presenter: "max", voice: "nb-NO-FinnNeural" });
      // Asked again while it is made: nothing more is spent.
      expect((await tools.presentCourseTool(ctx, presentCourseInput.parse({ course: `Sourdough at home ${run}` }))).done).toMatch(/presented already, or being made/);
      await expect(tools.presentCourseTool(ctx, presentCourseInput.parse({ course: `Published voice ${run}` }))).rejects.toThrow(/is on the site/);
      vi.stubEnv("AZURE_SPEECH_KEY", "");
      await expect(tools.presentCourseTool(ctx, presentCourseInput.parse({ course: `Sourdough at home ${run}` }))).rejects.toThrow(/not switched on yet/);
    } finally {
      vi.unstubAllEnvs();
      // A run works every store's queue: this test's video is not to be made by another's.
      await db().execute(sql`delete from commerce.course_presenters where store_id = ${store.storeId}::uuid`);
    }
  });

  it("shows a draft's lessons as slides, gives a lesson its own and makes them from its text again, and leaves a course on the site to the owner (D1002)", async () => {
    const slides = (input: Record<string, unknown>) => tools.courseSlidesTool(ctx, courseSlidesInput.parse({ course: `Sourdough at home ${run}`, ...input }));
    const shown = await slides({});
    expect(shown.done).toBe(`Every lesson of "Sourdough at home ${run}" shows its slides above its text.`);
    // The first lesson's title, then its heading; the others have only their titles.
    expect(shown.lessons).toEqual([
      { title: "Your starter", slides: 2, made_from: "its headings and lists" },
      { title: "The first loaf", slides: 1, made_from: "its headings and lists" },
      { title: "Shaping", slides: 1, made_from: "its headings and lists" },
    ]);
    const own = await slides({ lesson: "Shaping", slides: [{ title: "Shaping", points: ["Fold", "Tension"] }, { title: "Proofing" }] });
    expect(own.done).toBe(`Every lesson of "Sourdough at home ${run}" shows its slides above its text; "Shaping" has its own slides.`);
    expect(own.lessons[2]).toEqual({ title: "Shaping", slides: 2, made_from: "its own slides" });
    const course = await courses.getCourse(store.storeId, (await courses.listCourses(store.storeId)).find((c) => c.title === `Sourdough at home ${run}`)!.id);
    expect(course?.slides).toBe(true);
    const shaping = await courses.getLesson(store.storeId, course!.id, course!.lessons[2].id);
    expect(shaping?.slides).toEqual([
      { title: "Shaping", points: ["Fold", "Tension"] },
      { title: "Proofing", points: [] },
    ]);
    const overview = await tools.coursesOverviewTool(ctx, { course: course!.id });
    expect("slides" in overview && overview.slides).toBe("shown above each lesson");
    expect((await slides({ lesson: "Shaping", slides: null })).lessons[2]).toEqual({ title: "Shaping", slides: 1, made_from: "its headings and lists" });
    await expect(slides({ slides: [{ title: "Lost" }] })).rejects.toThrow(/Name the lesson/);
    expect((await slides({ show: false })).done).toBe(`No lesson of "Sourdough at home ${run}" shows slides now.`);
    await expect(tools.courseSlidesTool(ctx, courseSlidesInput.parse({ course: `Published voice ${run}` }))).rejects.toThrow(/is on the site/);
  });
});

describe("where a published course is found", () => {
  it("lists the course and its open lessons in the sitemap, and the course in llms.txt and the site's search", async () => {
    await tools.publishCourseTool(ctx, { course: `Sourdough at home ${run}`, publish: true });
    const [sourdough] = (await indexedCourses(store.storeId)).filter((c) => c.title === `Sourdough at home ${run}`);
    // Behind the email gate: only its free preview is open to every visitor.
    expect(sourdough.lessons.map((l) => l.slug)).toEqual(["your-starter"]);

    const sitemap = (await seo.storeSitemap(store.slug)) ?? "";
    expect(sitemap).toContain(`/courses</loc>`);
    expect(sitemap).toContain(`/courses/sourdough-at-home-${run}</loc>`);
    expect(sitemap).toContain(`/courses/sourdough-at-home-${run}/your-starter</loc>`);
    expect(sitemap).not.toContain(`/courses/sourdough-at-home-${run}/shaping</loc>`);
    // A draft is in no sitemap.
    expect(sitemap).not.toContain(`/courses/knife-skills-${run}`);

    expect(await seo.storeLlms(store.slug)).toContain(`## Courses\n\n- [Sourdough at home ${run}](`);

    expect((await searchCourses(store.storeId, "sourdough")).map((c) => c.title)).toContain(`Sourdough at home ${run}`);
    // By a lesson's name, and by a name close to the course's.
    expect((await searchCourses(store.storeId, "shaping")).map((c) => c.title)).toContain(`Sourdough at home ${run}`);
    expect((await searchCourses(store.storeId, "sourdogh")).map((c) => c.title)).toContain(`Sourdough at home ${run}`);
    expect(await searchCourses(store.storeId, "knife")).toEqual([]);
    expect(await searchCourses(store.storeId, "100%_")).toEqual([]);

    // Courses off: none in the sitemap.
    await db().execute(sql`update commerce.stores set features = array_remove(features, 'courses') where id = ${store.storeId}::uuid`);
    expect(await seo.storeSitemap(store.slug)).not.toContain("/courses");
  });
});
