import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import type { LessonInput } from "@/lib/courses";
import type { CoursesOverviewInput, PublishCourseInput, WriteCourseInput, WriteLessonInput } from "@/lib/owner-tools";
import { EMPTY_DOC } from "@/lib/rich-text-doc";

import type { Account } from "./auth";
import { refuse as fail } from "./owner-tool-error";
import type { Store } from "./stores";
import { col, typedRows } from "./typed-rows";

/**
 * The AI manager's Courses tools (D1000, `docs/courses.md` C3): the courses and how far their learners got, a new draft course written from
 * what the owner asks for, a draft's lesson added or changed, and a course put on the site or taken off (the owner's yes first). They write
 * through the Courses screens' own writers, so a course the manager makes is one the owner opens and changes as any other. No learner's name
 * or email reaches the model: only counts. Courses' modules are loaded where a tool runs (`import()`), as Projects' are, so the many routes
 * that reach the tool list do not carry them.
 */

const coursesModules = async () => ({ ...(await import("./courses")), ...(await import("./course-students")) });

type Ctx = { account: Account; store: Store };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const problemWords = (problem: string): string =>
  problem === "not_found"
    ? "That course or lesson is not there any more."
    : problem === "no_lessons"
      ? "The course has no lessons yet: write one with write_lesson first."
      : problem === "too_many"
        ? "The course has as many lessons as a course may hold."
        : problem === "taken"
          ? "That address is taken by another course or lesson."
          : "That was refused: check the names and texts.";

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
  return {
    id: course.id,
    title: course.title,
    status: course.status === "published" ? "on the site" : "draft",
    access: summary?.access === "pass" ? "paid" : (summary?.access ?? "anyone"),
    address: `/courses/${course.slug}`,
    learners: course.learners,
    finished: course.finished,
    ...(students && {
      bought_not_started: students.students.filter((s) => s.boughtAt && s.done === 0).length,
      ...(students.total > students.students.length && { counted_of: `the latest ${students.students.length} of ${students.total} students` }),
    }),
    lessons: course.lessons.map((l, index) => ({
      id: l.id,
      number: index + 1,
      title: l.title,
      minutes: l.minutes,
      preview: l.preview,
      video: l.video,
      text: l.text,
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
  const { createCourse, updateCourse, setCourseGate, addLesson, updateLesson } = await coursesModules();
  const made = await createCourse(store.id, account.id, input.title);
  if (!made.ok) return fail(problemWords(made.problem));
  const courseId = made.id;
  if (input.summary) {
    const saved = await updateCourse(store.id, courseId, { title: input.title, summary: input.summary, imageUrl: null, slug: null });
    if (!saved.ok) return fail(problemWords(saved.problem));
  }
  if (input.access === "email") await setCourseGate(store.id, courseId, { keys: ["email"] });
  for (const [index, lesson] of input.lessons.entries()) {
    const added = await addLesson(store.id, courseId, lesson.title);
    if (!added.ok) return fail(`${problemWords(added.problem)} The draft course was made with ${index} lessons: ${adminPage(store, courseId)}.`);
    if (lesson.text || lesson.minutes || videos[index] || lesson.preview) {
      const body: LessonInput = {
        title: lesson.title,
        videoUrl: videos[index],
        minutes: lesson.minutes ?? null,
        preview: lesson.preview ?? false,
        body: lesson.text ? lessonDoc(lesson.text) : EMPTY_DOC,
        slug: null,
      };
      const saved = await updateLesson(store.id, courseId, added.id, body);
      if (!saved.ok) return fail(`${problemWords(saved.problem)} The draft course was made up to lesson ${index + 1}: ${adminPage(store, courseId)}.`);
    }
  }
  const written = input.lessons.filter((l) => l.text).length;
  return {
    done: `Made the draft course "${input.title}" with ${input.lessons.length} lessons (${written} with their text). It is not on the site: the owner reads it, then publish_course.`,
    id: courseId,
    page: adminPage(store, courseId),
  };
}

/** A lesson added at the end of a draft course, or one of its lessons changed: only what is given changes. */
export async function writeLessonTool(ctx: Ctx, input: WriteLessonInput) {
  const { store } = ctx;
  const { listCourses, getCourse, getLesson, addLesson, updateLesson } = await coursesModules();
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
    lessonId = pick(course.lessons, input.lesson, "lesson", "courses_overview with the course").id;
  } else {
    if (!input.title) return fail("A new lesson needs its title.");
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
