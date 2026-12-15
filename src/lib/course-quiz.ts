import { QUIZ_LIMITS } from "./courses-model";

/**
 * A lesson's quiz (D1018, `docs/courses.md` C5.3): a few questions at its end, each with one right choice among two to six. The learner's
 * answers are checked on the server: the right choices are never in the page before the learner answers, and after it the page says only
 * whether each chosen answer was right. Practice unless the owner makes passing it a step (`mustPass`): then the lesson is not marked done
 * until a share of the answers (`passPercent`) is right.
 */

export type QuizQuestion = { text: string; choices: string[]; right: number };
export type Quiz = { questions: QuizQuestion[]; mustPass: boolean; passPercent: number };

/** A question as a learner sees it: its words and choices, without which is right. */
export type QuizAsked = { text: string; choices: string[] };

/** A learner's answers: the chosen choice of each question in order, or null where none was chosen. */
export type QuizAnswers = (number | null)[];

/** Each chosen answer and whether it was right; how many were right of all, and whether that passes. */
export type QuizGrade = { right: number; total: number; passed: boolean; marks: { chosen: number | null; right: boolean }[] };

export type QuizProblem = "question" | "choices" | "choice" | "right" | "too_many" | "pass_percent";

const clean = (value: string) => value.replace(/\s+/g, " ").trim();

/** A question as written (by the owner or the AI): its words and choices tidied, two to six choices, one of them right; else null. */
export function quizQuestion(text: unknown, choices: unknown, right: unknown): QuizQuestion | null {
  if (typeof text !== "string" || !Array.isArray(choices) || typeof right !== "number" || !Number.isInteger(right)) return null;
  const words = clean(text);
  if (!words || words.length > QUIZ_LIMITS.question) return null;
  if (!choices.every((choice): choice is string => typeof choice === "string")) return null;
  const kept = choices.map(clean);
  if (kept.length < 2 || kept.length > QUIZ_LIMITS.choices || kept.some((choice) => !choice || choice.length > QUIZ_LIMITS.choice)) return null;
  if (right < 0 || right >= kept.length) return null;
  return { text: words, choices: kept, right };
}

/** A pass mark as stored or typed: a whole percent from 1 to 100; else the default. */
const passPercentOf = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100 ? value : QUIZ_LIMITS.passPercent);

/** A quiz as stored (`course_lessons.quiz`), read back; anything else, or one without questions, is none. */
export function readQuiz(value: unknown): Quiz | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { questions, mustPass, passPercent } = value as { questions?: unknown; mustPass?: unknown; passPercent?: unknown };
  if (!Array.isArray(questions) || questions.length === 0 || questions.length > QUIZ_LIMITS.questions) return null;
  const read: QuizQuestion[] = [];
  for (const item of questions) {
    if (!item || typeof item !== "object") return null;
    const { text, choices, right } = item as { text?: unknown; choices?: unknown; right?: unknown };
    const question = quizQuestion(text, choices, right);
    if (!question) return null;
    read.push(question);
  }
  return { questions: read, mustPass: mustPass === true, passPercent: passPercentOf(passPercent) };
}

/** The quiz as the page shows it before an answer: no question says which choice is right. */
export function quizAsked(quiz: Quiz): QuizAsked[] {
  return quiz.questions.map(({ text, choices }) => ({ text, choices }));
}

/** Whether `right` answers of `total` pass at the quiz's mark (at 60%: 3 of 5 pass, 2 of 4 do not). */
export function quizPasses(passPercent: number, right: number, total: number): boolean {
  return total > 0 && right * 100 >= passPercent * total;
}

/** The learner's answers checked against the quiz: an answer missing or out of range is wrong. */
export function gradeQuiz(quiz: Quiz, answers: QuizAnswers): QuizGrade {
  const marks = quiz.questions.map((question, i) => {
    const chosen = answers[i] ?? null;
    const valid = chosen !== null && chosen >= 0 && chosen < question.choices.length;
    return { chosen: valid ? chosen : null, right: valid && chosen === question.right };
  });
  const right = marks.filter((mark) => mark.right).length;
  const total = quiz.questions.length;
  return { right, total, passed: quizPasses(quiz.passPercent, right, total), marks };
}

/** The answers a learner's form sends: `q0` to `q9`, each a choice's number; a missing or other value is none (cut to the quiz's length after). */
export function quizFormAnswers(form: Record<string, unknown>): QuizAnswers {
  return Array.from({ length: QUIZ_LIMITS.questions }, (_, i) => {
    const value = form[`q${i}`];
    return typeof value === "string" && /^[0-9]$/.test(value) && Number(value) < QUIZ_LIMITS.choices ? Number(value) : null;
  });
}

/**
 * The answers in the address the learner comes back to (`?a=1.0.-.2`): each chosen choice, `-` for none. The page checks them again to show
 * which were right, so a learner signed out sees their result too; nothing in it is secret (they chose it).
 */
export function answersParam(answers: QuizAnswers): string {
  return answers.map((answer) => (answer === null ? "-" : String(answer))).join(".");
}

export function readAnswersParam(value: string | string[] | undefined): QuizAnswers | null {
  if (typeof value !== "string" || !/^[0-9-](\.[0-9-]){0,9}$/.test(value)) return null;
  return value.split(".").map((part) => (part === "-" ? null : Number(part)));
}

const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/**
 * A question as the owner's form sends it: `text`, the choices `choice0` to `choice5` (empty ones left out) and `right`, the number of the
 * right choice's field. A right choice left empty is refused rather than moved.
 */
export function parseQuestionForm(form: FormData): { ok: true; question: QuizQuestion } | { ok: false; problem: QuizProblem } {
  const text = clean(field(form, "text"));
  if (!text || text.length > QUIZ_LIMITS.question) return { ok: false, problem: "question" };
  const slots = Array.from({ length: QUIZ_LIMITS.choices }, (_, i) => clean(field(form, `choice${i}`)));
  if (slots.some((choice) => choice.length > QUIZ_LIMITS.choice)) return { ok: false, problem: "choice" };
  const filled = slots.map((choice, i) => ({ choice, i })).filter(({ choice }) => choice);
  if (filled.length < 2) return { ok: false, problem: "choices" };
  const rightSlot = Number(field(form, "right"));
  const right = filled.findIndex(({ i }) => i === rightSlot);
  if (right < 0) return { ok: false, problem: "right" };
  return { ok: true, question: { text, choices: filled.map(({ choice }) => choice), right } };
}

/** The quiz's rules as Customise sends them: whether passing it is a step, and the pass mark in percent (empty: the default). */
export function parseQuizRules(form: FormData): { ok: true; mustPass: boolean; passPercent: number } | { ok: false; problem: QuizProblem } {
  const raw = field(form, "passPercent").replace("%", "").trim();
  const passPercent = raw ? Number(raw) : QUIZ_LIMITS.passPercent;
  if (!Number.isInteger(passPercent) || passPercent < 1 || passPercent > 100) return { ok: false, problem: "pass_percent" };
  return { ok: true, mustPass: field(form, "mustPass") === "on", passPercent };
}

/** The quiz with question `at` changed, or a new one added at its end (`at` null); null when it already holds the most questions. */
export function withQuestion(quiz: Quiz | null, at: number | null, question: QuizQuestion): Quiz | null {
  const base = quiz ?? { questions: [], mustPass: false, passPercent: QUIZ_LIMITS.passPercent };
  if (at === null) return base.questions.length >= QUIZ_LIMITS.questions ? null : { ...base, questions: [...base.questions, question] };
  if (at < 0 || at >= base.questions.length) return null;
  return { ...base, questions: base.questions.map((old, i) => (i === at ? question : old)) };
}

/** The quiz without question `at`; null when none is left (the lesson has no quiz then). */
export function withoutQuestion(quiz: Quiz, at: number): Quiz | null {
  const questions = quiz.questions.filter((_, i) => i !== at);
  return questions.length > 0 ? { ...quiz, questions } : null;
}
