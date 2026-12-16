import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { gradeQuiz, readQuiz, withoutQuestion, withQuestion, type Quiz, type QuizAnswers, type QuizGrade, type QuizQuestion } from "@/lib/course-quiz";
import { lessonOpen } from "@/lib/courses";

import { learnerProgress, mayRead, siteCourse, siteLessonBody } from "./course-site";
import { getCustomer } from "./customers";
import { log } from "./log";
import { typedRow } from "./typed-rows";

/**
 * A lesson's quiz (D1018, `docs/courses.md` C5.3): the owner's questions, changed one at a time (the AI's are written by
 * `course-quiz-writer.ts`, which the site's route never reaches), and a learner's try at it, checked here and the best result kept. Every statement names the store; the Courses action
 * has checked the member may change courses, and the site's route that the reader is on the store's own site.
 */

export type QuizProblem = "not_found" | "too_many";
export type QuizChange = { ok: true } | { ok: false; problem: QuizProblem };

/** The lesson's quiz changed in one transaction (its row locked, so two saves never lose one); `change` answers null to remove it. */
export async function changeQuiz(storeId: string, courseId: string, lessonId: string, change: (quiz: Quiz | null) => Quiz | null | QuizProblem): Promise<QuizChange> {
  return db().transaction(async (tx) => {
    const row = await typedRow(
      z.object({ quiz: z.unknown() }),
      sql`select quiz from commerce.course_lessons where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid for update`,
      tx,
    );
    if (!row) return { ok: false, problem: "not_found" } as const;
    const next = change(readQuiz(row.quiz));
    if (typeof next === "string") return { ok: false, problem: next } as const;
    await tx.execute(sql`
      update commerce.course_lessons set quiz = ${next ? JSON.stringify(next) : null}::jsonb, updated_at = now()
       where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid
    `);
    await tx.execute(sql`update commerce.courses set updated_at = now() where store_id = ${storeId}::uuid and id = ${courseId}::uuid`);
    return { ok: true } as const;
  });
}

/** A question changed (`at`, from 0) or added at the quiz's end (null), which makes the quiz on a lesson that had none. */
export function saveQuestion(storeId: string, courseId: string, lessonId: string, at: number | null, question: QuizQuestion): Promise<QuizChange> {
  return changeQuiz(storeId, courseId, lessonId, (quiz) => {
    if (at !== null && (!quiz || at >= quiz.questions.length)) return "not_found";
    return withQuestion(quiz, at, question) ?? "too_many";
  });
}

/** A question taken out; the last one taken out removes the quiz. */
export function removeQuestion(storeId: string, courseId: string, lessonId: string, at: number): Promise<QuizChange> {
  return changeQuiz(storeId, courseId, lessonId, (quiz) => (quiz && at < quiz.questions.length ? withoutQuestion(quiz, at) : "not_found"));
}

/** Whether passing the quiz is a step (Customise), and its pass mark in percent. */
export function setQuizRules(storeId: string, courseId: string, lessonId: string, rules: { mustPass: boolean; passPercent: number }): Promise<QuizChange> {
  return changeQuiz(storeId, courseId, lessonId, (quiz) => (quiz ? { ...quiz, ...rules } : "not_found"));
}

/** The lesson's quiz removed, with its learners' results (they were of questions no longer there). */
export async function removeQuiz(storeId: string, courseId: string, lessonId: string): Promise<QuizChange> {
  const done = await changeQuiz(storeId, courseId, lessonId, () => null);
  if (done.ok) await db().execute(sql`delete from commerce.course_quiz_results where store_id = ${storeId}::uuid and lesson_id = ${lessonId}::uuid`);
  return done;
}

/**
 * A learner's answers to a lesson's quiz (D1018), sent from its page: checked here against the quiz as it is now, for a reader who may read
 * the lesson and to whom it is open. The store's signed-in customer keeps their best try (a better share of right answers replaces it) and,
 * once passed, that they passed; a reader signed out is answered and nothing is kept. Null: no such quiz for this reader.
 */
export async function takeQuiz(
  store: { id: string; timeZone: string },
  courseSlug: string,
  lessonId: string,
  sent: QuizAnswers,
): Promise<{ grade: QuizGrade; answers: QuizAnswers; kept: boolean } | null> {
  const course = await siteCourse(store.id, courseSlug);
  const lesson = course?.lessonList.find((l) => l.id === lessonId);
  if (!course || !lesson || !lesson.quiz || !(await mayRead(store.id, course, lesson))) return null;
  const [{ start, today }, body, customer] = await Promise.all([learnerProgress(store, course), siteLessonBody(store.id, course.id, lesson.id), getCustomer(store.id)]);
  if (!lessonOpen(lesson, start, today).open || !body?.quiz) return null;
  const answers = sent.slice(0, body.quiz.questions.length);
  const grade = gradeQuiz(body.quiz, answers);
  if (!customer) return { grade, answers, kept: false };
  await db().execute(sql`
    insert into commerce.course_quiz_results as r (store_id, course_id, lesson_id, customer_id, best_right, total, passed, passed_at)
    values (${store.id}::uuid, ${course.id}::uuid, ${lesson.id}::uuid, ${customer.id}::uuid, ${grade.right}, ${grade.total}, ${grade.passed}, ${grade.passed ? sql`now()` : sql`null`})
    on conflict (store_id, lesson_id, customer_id) do update set
      best_right = case when excluded.best_right * r.total > r.best_right * excluded.total then excluded.best_right else r.best_right end,
      total = case when excluded.best_right * r.total > r.best_right * excluded.total then excluded.total else r.total end,
      passed = r.passed or excluded.passed,
      passed_at = coalesce(r.passed_at, excluded.passed_at),
      tries = r.tries + 1,
      last_at = now()
  `);
  log("info", "course.quiz_taken", { storeId: store.id, courseId: course.id, passed: grade.passed });
  // The quiz passed that was the last thing left makes the learner's certificate (D1019).
  if (grade.passed && course.certificates) await (await import("./course-certificates")).issueIfDue(store, course, customer);
  return { grade, answers, kept: true };
}
