import { fill } from "@/lib/course-text";
import { quizAsked, type QuizAnswers, type QuizGrade, type Quiz } from "@/lib/course-quiz";
import type { CourseMessages } from "@/lib/messages/en-course";

/**
 * A lesson's quiz on its page (D1018, `docs/courses.md` C5.3): a plain form that works before any script, posted to `/api/courses/done`,
 * which checks it and sends the learner back with their answers in the address. Drawn on the server from `quizAsked()`: the right choices
 * are never in the page. Back with answers, the page checks them here again and marks each chosen answer right or not (never which other
 * one is right), with how many were right and whether that passes; the learner may change answers and try again.
 */
export function LessonQuiz({
  quiz,
  answers,
  grade,
  passedBefore,
  signedIn,
  form,
  w,
}: {
  quiz: Quiz;
  /** The answers in the address (`?a=`), when the learner just sent the quiz. */
  answers: QuizAnswers | null;
  grade: QuizGrade | null;
  passedBefore: boolean;
  signedIn: boolean;
  /** The hidden fields that name the store, market, course and lesson, and where to come back to. */
  form: Record<string, string>;
  w: CourseMessages;
}) {
  const asked = quizAsked(quiz);
  const need = Math.ceil((quiz.passPercent * asked.length) / 100);
  return (
    <section id="quiz" className="flex scroll-mt-6 flex-col gap-4 rounded-lg border border-border p-5" aria-labelledby="quiz-heading" data-lesson-quiz={quiz.mustPass ? "step" : "practice"}>
      <div className="flex flex-col gap-1">
        <h2 id="quiz-heading" className="text-xl font-heading">
          {w.quiz}
        </h2>
        <p className="text-sm text-muted">{w.quizLead}</p>
      </div>
      {grade && (
        <p role="status" className="rounded-md bg-surface p-3 font-medium" data-quiz-result={grade.passed ? "passed" : "not-passed"}>
          {grade.passed ? "✓ " : ""}
          {fill(w.quizScore, { right: grade.right, total: grade.total })} {grade.passed ? w.quizPassed : fill(w.quizNeed, { need })}
          {!signedIn && <span className="block text-sm font-normal text-muted">{w.quizKeep}</span>}
        </p>
      )}
      {!grade && passedBefore && <p className="font-medium">✓ {w.quizPassedBefore}</p>}
      <form method="post" action="/api/courses/done" className="flex flex-col gap-5">
        <input type="hidden" name="kind" value="quiz" />
        {Object.entries(form).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <ol className="flex flex-col gap-5">
          {asked.map((question, q) => {
            const mark = grade?.marks[q];
            return (
              <li key={q}>
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 font-medium">
                    {q + 1}. {question.text}
                  </legend>
                  {question.choices.map((choice, c) => {
                    const chosen = answers?.[q] === c;
                    return (
                      <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2">
                        <input type="radio" name={`q${q}`} value={c} defaultChecked={chosen} required={c === 0} className="size-4 shrink-0" />
                        <span className="flex-1">{choice}</span>
                        {chosen && mark && (
                          <span className="text-sm font-medium" data-quiz-mark={mark.right ? "right" : "wrong"}>
                            {mark.right ? `✓ ${w.quizRight}` : `✗ ${w.quizWrong}`}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </fieldset>
              </li>
            );
          })}
        </ol>
        <div>
          <button type="submit" className={`${grade ? "border border-border" : "button-primary"} rounded-button min-h-11 px-6`}>
            {grade ? w.quizAgain : w.quizCheck}
          </button>
        </div>
      </form>
    </section>
  );
}
