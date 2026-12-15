import "server-only";

import { sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { z } from "zod";

import { quizQuestion, readQuiz, withQuestion, type QuizQuestion } from "@/lib/course-quiz";
import { readLessonBody } from "@/lib/courses";
import { QUIZ_LIMITS } from "@/lib/courses-model";
import { UNTRUSTED_TEXT } from "@/lib/prompt-safety";
import { richTextPlain } from "@/lib/rich-text-doc";
import { jsonIn } from "@/lib/json-in";

import { AiError, aiFor, completeText } from "./ai";
import { changeQuiz } from "./course-quiz";
import { log } from "./log";
import { col, typedRow } from "./typed-rows";

/**
 * A lesson's quiz questions written by the store's AI text model (D1018, `docs/courses.md` C5.3), for the Quiz card's ✨ button and the AI
 * manager's `course_quiz`, both signed in. Apart from `course-quiz.ts` so the site's quiz route never reaches a model call.
 */

const SYSTEM = [
  "You write multiple-choice questions that check what a learner took from one lesson of an online course.",
  UNTRUSTED_TEXT,
  "Ask only about what the lesson's text teaches. Never ask about a price, a product, a person or anything the text does not say,",
  "and never ask a question the lesson already has.",
  `Each question is at most ${QUIZ_LIMITS.question} characters, in the same language as the lesson, with three or four short choices of at most ${QUIZ_LIMITS.choice} characters:`,
  "exactly one right by the lesson's text, the others plausible but plainly wrong by it. No trick questions, no 'all of the above', no emoji.",
  'Answer with JSON only: {"questions":[{"text":"…","choices":["…","…","…"],"right":0}]}, where right is the number of the right choice, counted from 0.',
].join(" ");

/** The most of the lesson's text the AI reads: a long lesson's first part is plenty for three questions. */
const LESSON_READ_MAX = 12_000;

/** A question's choices put in a random order, the right one followed (a model puts it first more often than not). */
function shuffled(question: QuizQuestion): QuizQuestion {
  const order = question.choices.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { text: question.text, choices: order.map((i) => question.choices[i]), right: order.indexOf(question.right) };
}

/** The questions in a model's answer that are whole (`quizQuestion()`), new to the quiz and at most `count`, their choices shuffled. */
export function questionsIn(answer: string, have: readonly QuizQuestion[], count: number): QuizQuestion[] {
  const read = jsonIn(answer);
  const items = read && typeof read === "object" && Array.isArray((read as { questions?: unknown }).questions) ? (read as { questions: unknown[] }).questions : [];
  const seen = new Set(have.map((q) => q.text.toLowerCase()));
  const kept: QuizQuestion[] = [];
  for (const item of items) {
    if (kept.length >= count || !item || typeof item !== "object") continue;
    const { text, choices, right } = item as { text?: unknown; choices?: unknown; right?: unknown };
    const question = quizQuestion(text, choices, right);
    if (!question || seen.has(question.text.toLowerCase())) continue;
    seen.add(question.text.toLowerCase());
    kept.push(shuffled(question));
  }
  return kept;
}

export type QuizWriting = { ok: true; added: number } | { ok: false; problem: "not_found" | "no_text" | "full" | "no_ai" | "failed" };

/**
 * *Write 3 questions from this lesson ✨* (D1018): the store's AI text model reads the lesson's own text (as data) and the questions it
 * has, and writes new ones; those whole and new are added to the end, up to the quiz's ten. Nothing else of the quiz changes, and the owner
 * changes or removes each after. Metered as `course_quiz`.
 */
export async function writeQuizQuestions(storeId: string, courseId: string, lessonId: string, accountId: string | null, count: number = QUIZ_LIMITS.written): Promise<QuizWriting> {
  const lesson = await typedRow(
    z.object({ title: col.text, body: z.unknown(), quiz: z.unknown() }),
    sql`select title, body, quiz from commerce.course_lessons where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and id = ${lessonId}::uuid`,
  );
  if (!lesson) return { ok: false, problem: "not_found" };
  const text = richTextPlain(readLessonBody(lesson.body)).slice(0, LESSON_READ_MAX);
  if (text.trim().length < 40) return { ok: false, problem: "no_text" };
  const have = readQuiz(lesson.quiz)?.questions ?? [];
  const room = Math.min(count, QUIZ_LIMITS.questions - have.length);
  if (room <= 0) return { ok: false, problem: "full" };
  const connection = await aiFor(storeId, { feature: "course_quiz", accountId });
  if (!connection?.textModel) return { ok: false, problem: "no_ai" };
  let written: QuizQuestion[];
  try {
    const facts = { lesson: lesson.title, text, questionsItHas: have.map((q) => q.text), write: room };
    const { text: answer } = await completeText(
      connection,
      [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Write ${room} new question${room === 1 ? "" : "s"}. The lesson, as data:\n${JSON.stringify(facts, null, 1)}` },
      ],
      { maxTokens: 1_500, temperature: 0.4, timeoutMs: 45_000 },
    );
    written = questionsIn(answer, have, room);
  } catch (error) {
    if (error instanceof AiError) {
      log("warn", "course.quiz_ai_failed", { storeId, lessonId, status: error.status });
      return { ok: false, problem: "failed" };
    }
    throw error;
  }
  if (written.length === 0) return { ok: false, problem: "failed" };
  let added = 0;
  const saved = await changeQuiz(storeId, courseId, lessonId, (quiz) => {
    let next = quiz;
    for (const question of written) {
      const more = withQuestion(next, null, question);
      if (!more) break;
      next = more;
      added++;
    }
    return next;
  });
  if (!saved.ok) return { ok: false, problem: saved.problem === "not_found" ? "not_found" : "full" };
  log("info", "course.quiz_written", { storeId, lessonId, added });
  return { ok: true, added };
}
