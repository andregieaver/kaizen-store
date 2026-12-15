import { describe, expect, it } from "vitest";

import {
  answersParam,
  gradeQuiz,
  parseQuestionForm,
  parseQuizRules,
  quizAsked,
  quizFormAnswers,
  quizPasses,
  quizQuestion,
  readAnswersParam,
  readQuiz,
  withoutQuestion,
  withQuestion,
  type Quiz,
} from "./course-quiz";

/** A lesson's quiz (D1018): read back as stored, checked, the answers in the address, and the owner's forms. */

const quiz: Quiz = {
  questions: [
    { text: "Water?", choices: ["80", "94", "100"], right: 1 },
    { text: "Grind?", choices: ["Fine", "Coarse"], right: 0 },
    { text: "Bloom?", choices: ["10 s", "30 s", "60 s"], right: 1 },
  ],
  mustPass: false,
  passPercent: 60,
};

const formOf = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
};

describe("a lesson's quiz (D1018)", () => {
  it("reads a stored quiz back, and nothing else", () => {
    expect(readQuiz(JSON.parse(JSON.stringify(quiz)))).toEqual(quiz);
    expect(readQuiz({ ...quiz, mustPass: "yes", passPercent: 0 })).toEqual({ ...quiz, mustPass: false, passPercent: 60 });
    for (const bad of [null, [], "quiz", { questions: [] }, { questions: [{ text: "Q", choices: ["A"], right: 0 }] }, { questions: [{ text: "Q", choices: ["A", "B"], right: 2 }] }]) {
      expect(readQuiz(bad)).toBeNull();
    }
    expect(readQuiz({ questions: Array.from({ length: 11 }, () => quiz.questions[0]) })).toBeNull();
  });

  it("tidies a question and refuses one without two answers or a right one among them", () => {
    expect(quizQuestion("  Water   hot? ", [" 80 ", "94"], 1)).toEqual({ text: "Water hot?", choices: ["80", "94"], right: 1 });
    expect(quizQuestion("Q", ["A", ""], 0)).toBeNull();
    expect(quizQuestion("Q", ["A", "B", "C", "D", "E", "F", "G"], 0)).toBeNull();
    expect(quizQuestion("Q", ["A", "B"], 1.5)).toBeNull();
    expect(quizQuestion("x".repeat(301), ["A", "B"], 0)).toBeNull();
  });

  it("never puts the right choices in what a learner is shown", () => {
    const asked = quizAsked(quiz);
    expect(asked).toEqual(quiz.questions.map(({ text, choices }) => ({ text, choices })));
    expect(JSON.stringify(asked)).not.toContain("right");
  });

  it("checks the answers: a missing or impossible one is wrong, and the share right passes at the mark", () => {
    expect(gradeQuiz(quiz, [1, 0, 1])).toEqual({ right: 3, total: 3, passed: true, marks: [{ chosen: 1, right: true }, { chosen: 0, right: true }, { chosen: 1, right: true }] });
    expect(gradeQuiz(quiz, [1, null, 7])).toMatchObject({ right: 1, passed: false, marks: [{ right: true }, { chosen: null, right: false }, { chosen: null, right: false }] });
    expect(gradeQuiz(quiz, [1, 0, 0])).toMatchObject({ right: 2, passed: true });
    expect(quizPasses(60, 3, 5)).toBe(true);
    expect(quizPasses(60, 2, 4)).toBe(false);
    expect(quizPasses(100, 4, 4)).toBe(true);
    expect(quizPasses(60, 0, 0)).toBe(false);
  });

  it("reads the learner's form and carries the answers in the address", () => {
    const answers = quizFormAnswers({ q0: "1", q2: "2", q3: "x", q4: "9", q11: "1" });
    expect(answers.slice(0, 5)).toEqual([1, null, 2, null, null]);
    expect(answers).toHaveLength(10);
    expect(answersParam([1, null, 2])).toBe("1.-.2");
    expect(readAnswersParam("1.-.2")).toEqual([1, null, 2]);
    for (const bad of [undefined, ["1"], "", "1..2", "12", "a", "1.2.3.4.5.6.7.8.9.0.1"]) expect(readAnswersParam(bad)).toBeNull();
  });

  it("reads the owner's question form: empty answers left out, the right one followed", () => {
    expect(parseQuestionForm(formOf({ text: "Water?", choice0: "80", choice1: "", choice2: "94", right: "2" }))).toEqual({ ok: true, question: { text: "Water?", choices: ["80", "94"], right: 1 } });
    expect(parseQuestionForm(formOf({ text: "", choice0: "A", choice1: "B", right: "0" }))).toEqual({ ok: false, problem: "question" });
    expect(parseQuestionForm(formOf({ text: "Q", choice0: "A", right: "0" }))).toEqual({ ok: false, problem: "choices" });
    expect(parseQuestionForm(formOf({ text: "Q", choice0: "A", choice1: "B", right: "3" }))).toEqual({ ok: false, problem: "right" });
    expect(parseQuestionForm(formOf({ text: "Q", choice0: "A", choice1: "x".repeat(201), right: "0" }))).toEqual({ ok: false, problem: "choice" });
    expect(parseQuizRules(formOf({ mustPass: "on", passPercent: "80" }))).toEqual({ ok: true, mustPass: true, passPercent: 80 });
    expect(parseQuizRules(formOf({}))).toEqual({ ok: true, mustPass: false, passPercent: 60 });
    expect(parseQuizRules(formOf({ passPercent: "0" }))).toEqual({ ok: false, problem: "pass_percent" });
  });

  it("adds, changes and takes out questions, up to ten", () => {
    const one = withQuestion(null, null, quiz.questions[0])!;
    expect(one).toEqual({ questions: [quiz.questions[0]], mustPass: false, passPercent: 60 });
    expect(withQuestion(one, 0, quiz.questions[1])!.questions).toEqual([quiz.questions[1]]);
    expect(withQuestion(one, 3, quiz.questions[1])).toBeNull();
    const full = { ...quiz, questions: Array.from({ length: 10 }, () => quiz.questions[0]) };
    expect(withQuestion(full, null, quiz.questions[1])).toBeNull();
    expect(withoutQuestion(quiz, 1)!.questions.map((x) => x.text)).toEqual(["Water?", "Bloom?"]);
    expect(withoutQuestion(one, 0)).toBeNull();
  });
});
