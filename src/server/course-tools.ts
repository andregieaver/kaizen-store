import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import type { LessonInput } from "@/lib/courses";
import type { CourseQuizInput, CourseSlidesInput, CoursesOverviewInput, NarrateCourseInput, PresentCourseInput, PublishCourseInput, WriteCourseInput, WriteLessonInput } from "@/lib/owner-tools";
import { EMPTY_DOC } from "@/lib/rich-text-doc";

import type { Account } from "./auth";
import type { NarrationAsk } from "./course-narration";
import type { PresenterAsk } from "./course-presenter";
import { refuse as fail } from "./owner-tool-error";
import type { Store } from "./stores";
import { col, typedRows } from "./typed-rows";

/**
 * The AI manager's Courses tools (D1000, `docs/courses.md` C3): the courses and how far their learners got, a new draft course written from
 * what the owner asks for, a draft's lesson added or changed, a draft read aloud by an AI voice (D1001), presented by a stock AI presenter
 * (D1004, the owner's yes first) or shown as slides (D1002), a draft lesson's quiz (D1018), and a course put on the site or
 * taken off (the owner's yes first). They write
 * through the Courses screens' own writers, so a course the manager makes is one the owner opens and changes as any other. No learner's name
 * or email reaches the model: only counts. This module and Courses' own are loaded where a tool runs (`import()`; the tool map's handlers,
 * D1004), so the many routes that reach the tool list do not carry them.
 */

const coursesModules = async () => ({ ...(await import("./courses")), ...(await import("./course-students")) });

type Ctx = { account: Account; store: Store };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PROBLEM_WORDS: Record<string, string> = {
  not_found: "That course or lesson is not there any more.",
  no_lessons: "The course has no lessons yet: write one with write_lesson first.",
  too_many: "The course has as many lessons as a course may hold.",
  too_many_sections: "The course has as many sections as a course may hold (50).",
  taken: "That address is taken by another course or lesson.",
};

const problemWords = (problem: string): string => PROBLEM_WORDS[problem] ?? "That was refused: check the names and texts.";

/** One of several named by an id or a name: the exact name first, then a part of it; several are listed and nothing is chosen. */
function pick<T extends { id: string; title: string }>(rows: readonly T[], ref: string, what: string, listedBy: string): T {
  const wanted = ref.trim().toLowerCase();
  const exact = UUID.test(ref.trim()) ? rows.filter((r) => r.id === ref.trim()) : rows.filter((r) => r.title.toLowerCase() === wanted);
  const found = exact.length > 0 ? exact : rows.filter((r) => r.title.toLowerCase().includes(wanted));
  if (found.length === 0) fail(`No ${what} called "${ref}". ${listedBy} lists them.`);
  if (found.length > 1) fail(`Several ${what}s match "${ref}": ${found.slice(0, 5).map((r) => `"${r.title}" (id ${r.id})`).join("; ")}. Name one by its id.`);
  return found[0];
}

/**
 * What a lesson is written with, loaded where a writing tool runs (the course model and the text's converter reach the page model):
 * a video link the lesson page shows, as the lesson editor checks it, else refused with why; a lesson's text as its document.
 */
async function lessonWriting() {
  const [{ lessonVideo }, { textToRichText }] = await Promise.all([import("@/lib/courses"), import("@/lib/simple-rich-text")]);
  return {
    videoOf(link: string | null | undefined): string | null {
      if (!link) return null;
      if (!lessonVideo(link)) fail(`"${link}" is not a video link a lesson can show: a YouTube or Vimeo address, or a video file's.`);
      return link;
    },
    lessonDoc: (text: string) => textToRichText(text, () => false, true),
  };
}

const adminPage = (store: Store, courseId?: string, lessonId?: string) =>
  `/admin/${store.slug}/courses${courseId ? `/${courseId}` : ""}${lessonId ? `/lessons/${lessonId}` : ""}`;

/** The store's courses, or one course's lessons with how many of its learners did each and how many bought it without starting. */
export async function coursesOverviewTool(ctx: Ctx, input: CoursesOverviewInput) {
  const { store } = ctx;
  const { listCourses, getCourse, courseStudents } = await coursesModules();
  const courses = await listCourses(store.id);
  if (!input.course) {
    return {
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        status: c.status === "published" ? "on the site" : "draft",
        access: c.access === "pass" ? "paid" : c.access,
        lessons: c.lessons,
        learners: c.learners,
        finished: c.finished,
      })),
      page: adminPage(store),
    };
  }
  const course = await getCourse(store.id, pick(courses, input.course, "course", "courses_overview").id);
  if (!course) return fail(problemWords("not_found"));
  const [doneByLesson, students] = await Promise.all([
    typedRows(
      z.object({ lesson_id: col.uuid, done: col.int }),
      sql`
        select p.lesson_id, count(*)::int as done
          from commerce.course_progress p
         where p.store_id = ${store.id}::uuid and p.course_id = ${course.id}::uuid
         group by p.lesson_id
      `,
    ),
    // Counts only (the second argument false): no learner's name or email is read for the model.
    course.gate?.pass ? courseStudents(store.id, { id: course.id, pass: course.gate.pass }, false) : Promise.resolve(null),
  ]);
  const done = new Map(doneByLesson.map((r) => [r.lesson_id, r.done]));
  const summary = courses.find((c) => c.id === course.id);
  const locale = store.localization.locales[0] ?? null;
  const [read, shown] = await Promise.all([
    import("./course-narration").then(async (m) => (await m.courseNarration(store.id, course.id, locale)).marks),
    import("./course-presenter").then(async (m) => (await m.coursePresenter(store.id, course.id, locale)).marks),
  ]);
  // Which section each lesson is under (D1015), by its heading.
  const under = (await import("@/lib/courses")).lessonSections(course.sections, course.lessons);
  const headings = new Map(course.sections.map((section) => [section.id, section.title]));
  const READ: Record<string, string> = { made: "yes", waiting: "being read", stale: "read before the lesson changed", failed: "could not be read" };
  const SHOWN: Record<string, string> = { made: "yes", waiting: "being made", stale: "made before the lesson changed", failed: "could not be made" };
  return {
    id: course.id,
    title: course.title,
    status: course.status === "published" ? "on the site" : "draft",
    access: summary?.access === "pass" ? "paid" : (summary?.access ?? "anyone"),
    address: `/courses/${course.slug}`,
    slides: course.slides ? "shown above each lesson" : "off",
    learners: course.learners,
    finished: course.finished,
    // Certificates (D1019): on by default, switched on the course's page; the owner withdraws one on its Students tab.
    certificates: course.certificates ? `given on finishing, ${course.certified} held` : "off",
    ...(students && {
      bought_not_started: students.students.filter((s) => s.boughtAt && s.done === 0).length,
      ...(students.total > students.students.length && { counted_of: `the latest ${students.students.length} of ${students.total} students` }),
    }),
    lessons: course.lessons.map((l, index) => ({
      id: l.id,
      number: index + 1,
      title: l.title,
      section: headings.get(under.get(l.id) ?? "") ?? null,
      opens: !l.opening || l.preview ? "at once" : "days" in l.opening ? `${l.opening.days} days after the learner starts` : `on ${l.opening.on}`,
      minutes: l.minutes,
      preview: l.preview,
      video: l.video,
      text: l.text,
      read_aloud: READ[read[l.id] ?? ""] ?? "no",
      presented: SHOWN[shown[l.id] ?? ""] ?? "no",
      quiz: l.quiz > 0 ? `${l.quiz} questions` : "none",
      learners_done: done.get(l.id) ?? 0,
    })),
    page: adminPage(store, course.id),
  };
}

/** A new draft course with its lessons in order, written through the Courses screens' writers. */
export async function writeCourseTool(ctx: Ctx, input: WriteCourseInput) {
  const { store, account } = ctx;
  // Every video link is checked before anything is written, so a refused one leaves no half-made course.
  const { videoOf, lessonDoc } = await lessonWriting();
  const videos = input.lessons.map((lesson) => videoOf(lesson.video));
  const { createCourse, updateCourse, setCourseGate, addLesson, addSection, updateLesson } = await coursesModules();
  const made = await createCourse(store.id, account.id, input.title);
  if (!made.ok) return fail(problemWords(made.problem));
  const courseId = made.id;
  if (input.summary) {
    const saved = await updateCourse(store.id, courseId, { title: input.title, summary: input.summary, imageUrl: null, slug: null });
    if (!saved.ok) return fail(problemWords(saved.problem));
  }
  if (input.access === "email") await setCourseGate(store.id, courseId, { keys: ["email"] });
  for (const [index, lesson] of input.lessons.entries()) {
    // A section's heading goes before its first lesson (D1015): made at the end, so the lessons added after are under it.
    if (lesson.section) {
      const section = await addSection(store.id, courseId, lesson.section, null);
      if (!section.ok) return fail(`${problemWords(section.problem)} The draft course was made with ${index} lessons: ${adminPage(store, courseId)}.`);
    }
    const added = await addLesson(store.id, courseId, lesson.title);
    if (!added.ok) return fail(`${problemWords(added.problem)} The draft course was made with ${index} lessons: ${adminPage(store, courseId)}.`);
    if (lesson.text || lesson.minutes || videos[index] || lesson.preview || lesson.opensAfterDays) {
      const body: LessonInput = {
        title: lesson.title,
        videoUrl: videos[index],
        minutes: lesson.minutes ?? null,
        preview: lesson.preview ?? false,
        body: lesson.text ? lessonDoc(lesson.text) : EMPTY_DOC,
        slug: null,
        ...(lesson.opensAfterDays ? { opening: { days: lesson.opensAfterDays } } : {}),
      };
      const saved = await updateLesson(store.id, courseId, added.id, body);
      if (!saved.ok) return fail(`${problemWords(saved.problem)} The draft course was made up to lesson ${index + 1}: ${adminPage(store, courseId)}.`);
    }
  }
  const written = input.lessons.filter((l) => l.text).length;
  const sections = input.lessons.filter((l) => l.section).length;
  const timed = input.lessons.filter((l) => l.opensAfterDays).length;
  return {
    done: `Made the draft course "${input.title}" with ${input.lessons.length} lessons (${written} with their text)${sections > 0 ? ` in ${sections} sections` : ""}${timed > 0 ? `, ${timed} of them opening days after a learner starts` : ""}. It is not on the site: the owner reads it, then publish_course.`,
    id: courseId,
    page: adminPage(store, courseId),
  };
}

/** A lesson added at the end of a draft course, or one of its lessons changed: only what is given changes. */
export async function writeLessonTool(ctx: Ctx, input: WriteLessonInput) {
  const { store } = ctx;
  const { listCourses, getCourse, getLesson, addLesson, addSection, updateLesson } = await coursesModules();
  const ref = pick(await listCourses(store.id), input.course, "course", "courses_overview");
  const course = await getCourse(store.id, ref.id);
  if (!course) return fail(problemWords("not_found"));
  if (course.status === "published") {
    return fail(`"${course.title}" is on the site, and its learners would see the change at once: the owner changes it on the lesson's page (${adminPage(store, course.id)}).`);
  }
  const { videoOf, lessonDoc } = await lessonWriting();
  const video = input.video === undefined ? undefined : videoOf(input.video);
  let lessonId: string;
  if (input.lesson) {
    if (input.section) return fail("A section is started only before a new lesson: the owner moves a lesson into a section on the course's page.");
    lessonId = pick(course.lessons, input.lesson, "lesson", "courses_overview with the course").id;
  } else {
    if (!input.title) return fail("A new lesson needs its title.");
    if (input.section) {
      const section = await addSection(store.id, course.id, input.section, null);
      if (!section.ok) return fail(problemWords(section.problem));
    }
    const added = await addLesson(store.id, course.id, input.title);
    if (!added.ok) return fail(problemWords(added.problem));
    lessonId = added.id;
  }
  const current = await getLesson(store.id, course.id, lessonId);
  if (!current) return fail(problemWords("not_found"));
  const saved = await updateLesson(store.id, course.id, lessonId, {
    title: input.title ?? current.title,
    videoUrl: video === undefined ? current.videoUrl : video,
    minutes: input.minutes === undefined ? current.minutes : input.minutes,
    preview: input.preview ?? current.preview,
    body: input.text ? lessonDoc(input.text) : current.body,
    slug: null,
    ...(input.opensAfterDays === undefined ? {} : { opening: input.opensAfterDays === null ? null : { days: input.opensAfterDays } }),
  });
  if (!saved.ok) return fail(problemWords(saved.problem));
  return {
    done: input.lesson ? `Changed the lesson "${input.title ?? current.title}" in "${course.title}".` : `Added the lesson "${current.title}" at the end of "${course.title}".`,
    page: adminPage(store, course.id, lessonId),
  };
}

/** A course put on the site or taken off, once the owner said yes. */
export async function publishCourseTool(ctx: Ctx, input: PublishCourseInput) {
  const { store } = ctx;
  const { listCourses, publishCourse } = await coursesModules();
  const course = pick(await listCourses(store.id), input.course, "course", "courses_overview");
  const done = await publishCourse(store.id, course.id, input.publish);
  if (!done.ok) return fail(problemWords(done.problem));
  return {
    done: input.publish ? `"${course.title}" is on the site at /courses/${course.slug}.` : `"${course.title}" is off the site, a draft again; its learners keep their progress.`,
    page: adminPage(store, course.id),
  };
}

type Refused<T> = T extends { ok: false; problem: infer P extends string } ? P : never;

/** Why a course's lessons were not read aloud (D1001), as the model tells the owner. */
const NARRATION_REFUSED: Record<Refused<NarrationAsk>, string> = {
  off: "Reading aloud is not switched on yet: tell the owner it comes once the platform has its voice service.",
  ceiling: "This month's reading aloud is used up; it opens again on the 1st.",
  invalid: "The course has no lesson with text to read: write the lessons' text first.",
  not_found: "The course has no lesson with text to read: write the lessons' text first.",
};

/** Why a course's lessons were not presented (D1004), as the model tells the owner. */
const PRESENTER_REFUSED: Record<Refused<PresenterAsk>, string> = {
  off: "Presenters are not switched on yet: tell the owner they come once the platform has its avatar service.",
  ceiling: "This month's 20 minutes of presenter video are used up, or the lessons would pass them; they open again on the 1st.",
  too_long: "Each lesson is too long for one video (at most 10 minutes): split the long lessons in two with write_lesson first.",
  no_text: "The course has no lesson with text to present: write the lessons' text first.",
  invalid: "The course has no lesson with text to present: write the lessons' text first.",
  not_found: "The course has no lesson with text to present: write the lessons' text first.",
};

/** The draft course a studio tool works on (read aloud, D1001; presented, D1004): one on the site is the owner's, on its page. */
async function draftCourse(ctx: Ctx, ref: string, learnersWould: string, ownerDoes: string) {
  const { listCourses } = await coursesModules();
  const course = pick(await listCourses(ctx.store.id), ref, "course", "courses_overview");
  if (course.status === "published") {
    fail(`"${course.title}" is on the site, and its learners would ${learnersWould} at once: the owner ${ownerDoes} on the course's page (${adminPage(ctx.store, course.id)}).`);
  }
  return course;
}

/**
 * A draft course's lessons read aloud (D1001): those with text that have no reading yet or changed since, in a woman's or a man's voice of
 * the store's language, else the voice the course was last read in. A course on the site is the owner's to read aloud on its page, where
 * they hear it first; the reading itself runs after the answer and on the dispatcher.
 */
export async function narrateCourseTool(ctx: Ctx, input: NarrateCourseInput) {
  const { store, account } = ctx;
  const course = await draftCourse(ctx, input.course, "hear the reading", "reads it aloud");
  const [narration, { NARRATION_VOICES, defaultNarrationVoice, narrationVoice }] = await Promise.all([import("./course-narration"), import("@/lib/narration")]);
  const locale = store.localization.locales[0] ?? null;
  const own = defaultNarrationVoice(locale);
  const gender = input.voice === "man" ? "male" : "female";
  const voice = input.voice ? (NARRATION_VOICES.find((v) => v.lang === own.lang && v.gender === gender) ?? own).id : null;
  const asked = await narration.askCourseNarration(store.id, course.id, { voice, locale, accountId: account.id });
  if (!asked.ok) return fail(NARRATION_REFUSED[asked.problem]);
  const page = adminPage(store, course.id);
  if (asked.asked === 0) return { done: `Every lesson of "${course.title}" with text is read aloud already.`, page };
  await narration.makeNarrationsSoon();
  const name = narrationVoice(asked.voice ?? "")?.name ?? "the voice";
  return {
    done: `${asked.asked} ${asked.asked === 1 ? "lesson" : "lessons"} of "${course.title}" will be read aloud by ${name} in the next minutes; each plays on its page, said to be an AI voice.`,
    characters_left_this_month: asked.left,
    page,
  };
}

/**
 * A draft course's lessons presented by a stock AI presenter (D1004): those with text not yet presented or changed since, by the presenter
 * named, else the one the course was last presented by, in the store's language, within the month's minutes (the lessons that do not fit
 * wait for the 1st). The owner says yes first (it spends the month's minutes); a course on the site is the owner's to present on its page.
 */
export async function presentCourseTool(ctx: Ctx, input: PresentCourseInput) {
  const { store, account } = ctx;
  const course = await draftCourse(ctx, input.course, "see the videos", "presents it");
  const [presenter, { presenterOf, minutesOf }] = await Promise.all([import("./course-presenter"), import("@/lib/presenter")]);
  const locale = store.localization.locales[0] ?? null;
  const asked = await presenter.askCoursePresenter(store.id, course.id, { choice: { presenter: input.presenter, place: input.place }, locale, accountId: account.id });
  if (!asked.ok) return fail(PRESENTER_REFUSED[asked.problem]);
  const page = adminPage(store, course.id);
  if (asked.asked === 0) return { done: `Every lesson of "${course.title}" with text is presented already, or being made.`, page };
  await presenter.runPresentersSoon();
  const name = presenterOf(asked.presenter ?? "")?.name ?? "the presenter";
  return {
    done: `${asked.asked} ${asked.asked === 1 ? "lesson" : "lessons"} of "${course.title}" will be presented by ${name} (about ${minutesOf(asked.seconds)} min of video) in the next minutes; each shows on its page, said to be an AI avatar and voice.`,
    ...(asked.over > 0 && { not_this_month: `${asked.over} more ${asked.over === 1 ? "lesson does" : "lessons do"} not fit this month's minutes: present ${asked.over === 1 ? "it" : "them"} on the 1st.` }),
    ...(asked.tooLong > 0 && { too_long: `${asked.tooLong} ${asked.tooLong === 1 ? "lesson is" : "lessons are"} longer than 10 minutes of video: split them in two to present them.` }),
    minutes_left_this_month: Math.floor(asked.left / 60),
    page,
  };
}

/** A draft course's lessons shown as slides, or not (D1002), and one lesson's own slides, through the Courses screens' writers. */
export async function courseSlidesTool(ctx: Ctx, input: CourseSlidesInput) {
  const { store } = ctx;
  const { listCourses, getCourse, setCourseSlides, setLessonSlides } = await coursesModules();
  const found = pick(await listCourses(store.id), input.course, "course", "courses_overview");
  if (found.status === "published") {
    return fail(`"${found.title}" is on the site, and its learners would see the change at once: the owner changes its slides on the course's page (${adminPage(store, found.id)}).`);
  }
  const course = await getCourse(store.id, found.id);
  if (!course) return fail(problemWords("not_found"));
  if (input.slides !== undefined && !input.lesson) return fail("Name the lesson the slides are for (lesson), as courses_overview gives it.");
  const lesson = input.lesson ? pick(course.lessons, input.lesson, "lesson", "courses_overview with the course") : null;
  const shown = await setCourseSlides(store.id, course.id, input.show);
  if (!shown.ok) return fail(problemWords(shown.problem));
  if (lesson && input.slides !== undefined) {
    const saved = await setLessonSlides(store.id, course.id, lesson.id, input.slides);
    if (!saved.ok) return fail(problemWords(saved.problem));
  }
  const [{ readSlides, slidesFromText }, { readLessonBody }] = await Promise.all([import("@/lib/slides"), import("@/lib/courses")]);
  const rows = await typedRows(
    z.object({ title: col.text, body: z.unknown(), slides: z.unknown() }),
    sql`select l.title, l.body, l.slides from commerce.course_lessons l
         where l.store_id = ${store.id}::uuid and l.course_id = ${course.id}::uuid order by l.position, l.created_at`,
  );
  const counts = rows.map((r) => {
    const own = readSlides(r.slides);
    return { title: r.title, slides: (own ?? slidesFromText(r.title, readLessonBody(r.body))).length, own: own !== null };
  });
  return {
    done: input.show
      ? `Every lesson of "${course.title}" shows its slides above its text${lesson && input.slides !== undefined ? `; "${lesson.title}" ${input.slides ? "has its own slides" : "makes its slides from its text again"}` : ""}.`
      : `No lesson of "${course.title}" shows slides now.`,
    lessons: counts.map((c) => ({ title: c.title, slides: c.slides, made_from: c.own ? "its own slides" : "its headings and lists" })),
    page: adminPage(store, course.id, lesson?.id),
  };
}

const QUIZ_WRITING: Record<string, string> = {
  not_found: "That lesson is not there any more.",
  no_text: "The lesson has no text to write questions from: write it with write_lesson first, or give the questions.",
  full: "The quiz already holds 10 questions.",
  no_ai: "The store has no AI text model to write questions with (Settings, AI): give the questions yourself.",
  failed: "No usable questions came back: give the questions yourself, or try again.",
  too_many: "A quiz holds at most 10 questions.",
};

/**
 * A draft lesson's quiz (D1018) through the quiz card's own writers: the questions given added at its end (each checked as the card checks
 * it), or three written from the lesson's text by the store's AI; removed first where asked; whether passing it is a step, and the pass mark.
 * Answers the quiz as it stands, with which choice is right (the owner's to read; never shown to learners).
 */
export async function courseQuizTool(ctx: Ctx, input: CourseQuizInput) {
  const { store, account } = ctx;
  const { listCourses, getCourse, getLesson } = await coursesModules();
  const found = pick(await listCourses(store.id), input.course, "course", "courses_overview");
  if (found.status === "published") {
    return fail(`"${found.title}" is on the site, and its learners would see the change at once: the owner changes its quizzes on the lesson's page (${adminPage(store, found.id)}).`);
  }
  const course = await getCourse(store.id, found.id);
  if (!course) return fail(problemWords("not_found"));
  const lesson = pick(course.lessons, input.lesson, "lesson", "courses_overview with the course");
  const [quiz, { quizQuestion }] = await Promise.all([import("./course-quiz"), import("@/lib/course-quiz")]);
  if (input.remove) await quiz.removeQuiz(store.id, course.id, lesson.id);
  let added = 0;
  if (input.questions) {
    for (const given of input.questions) {
      const question = quizQuestion(given.question, given.choices, given.right);
      if (!question) return fail(`"${given.question.slice(0, 80)}": its right choice (counted from 0) must be one of its ${given.choices.length} choices.`);
      const saved = await quiz.saveQuestion(store.id, course.id, lesson.id, null, question);
      if (!saved.ok) return fail(`${QUIZ_WRITING[saved.problem]}${added > 0 ? ` ${added} were added first.` : ""}`);
      added++;
    }
  } else if (!input.remove) {
    const { writeQuizQuestions } = await import("./course-quiz-writer");
    const written = await writeQuizQuestions(store.id, course.id, lesson.id, account.id);
    if (!written.ok) return fail(QUIZ_WRITING[written.problem]);
    added = written.added;
  }
  const before = (await getLesson(store.id, course.id, lesson.id))?.quiz;
  if (before && (input.mustPass !== undefined || input.passPercent !== undefined)) {
    await quiz.setQuizRules(store.id, course.id, lesson.id, { mustPass: input.mustPass ?? before.mustPass, passPercent: input.passPercent ?? before.passPercent });
  }
  const now = (await getLesson(store.id, course.id, lesson.id))?.quiz ?? null;
  return {
    done: now
      ? `"${lesson.title}" ends with a quiz of ${now.questions.length} questions${added > 0 ? ` (${added} added)` : ""}: ${now.mustPass ? `learners must get ${now.passPercent}% right to mark it done` : "practice"}.`
      : `"${lesson.title}" has no quiz now.`,
    quiz: now && {
      questions: now.questions.map((q) => ({ question: q.text, choices: q.choices, right: q.right })),
      must_pass: now.mustPass,
      pass_percent: now.passPercent,
    },
    page: adminPage(store, course.id, lesson.id),
  };
}
