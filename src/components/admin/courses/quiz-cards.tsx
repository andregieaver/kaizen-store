import { ButtonForm, DeleteForm } from "@/components/admin/courses/course-forms";
import { QuestionForm, QuizRulesForm } from "@/components/admin/courses/quiz-forms";
import { Card, EmptyState } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import type { Quiz } from "@/lib/course-quiz";
import { QUIZ_LIMITS } from "@/lib/courses-model";

/**
 * A lesson's quiz card on its admin page (D1018, `docs/courses.md` C5.3). Homer's one button has the store's AI write three questions from
 * the lesson's text; each question then opens to be changed or removed, and one is added by hand. It says whether the quiz is practice or a
 * step; Lisa's Customise makes passing it a step, sets the pass mark or removes the quiz. Server part: the forms are the client's.
 */

type Action = Parameters<typeof ButtonForm>[0]["action"];

export function LessonQuizCard({
  w,
  quiz,
  act,
  ids,
  confirm,
}: {
  w: CoursesMessages["quiz"];
  quiz: Quiz | null;
  act: (op: string) => Action;
  ids: { course: string; lesson: string };
  /** The confirming button's word (Delete), in the member's language. */
  confirm: string;
}) {
  const count = quiz?.questions.length ?? 0;
  const room = Math.min(QUIZ_LIMITS.written, QUIZ_LIMITS.questions - count);
  return (
    <Card>
      <div className="flex flex-col gap-4 p-5" data-lesson-quiz={quiz ? (quiz.mustPass ? "step" : "practice") : "none"}>
        <div className="flex flex-col gap-1">
          <h2 className="text-title">{w.title}</h2>
          <p className="text-sm text-muted">{w.intro}</p>
        </div>
        {quiz ? (
          <>
            <p className="text-body text-ink-2">{quiz.mustPass ? fillWords(w.step, { percent: quiz.passPercent }) : w.practice}</p>
            <ol className="flex flex-col divide-y divide-line rounded-lg border border-line">
              {quiz.questions.map((question, at) => (
                <li key={`${at}-${question.text}`} data-quiz-question={at + 1}>
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer items-start gap-3 px-4 py-3">
                      <span className="text-sm text-muted tabular-nums">{at + 1}.</span>
                      <span className="flex flex-1 flex-col gap-1">
                        <span className="text-body-strong">{question.text}</span>
                        <span className="text-sm text-ink-2">
                          {question.choices.map((choice, c) => (
                            <span key={c} className={c === question.right ? "font-medium text-positive-text" : undefined}>
                              {c > 0 && " · "}
                              {c === question.right ? `✓ ${choice}` : choice}
                            </span>
                          ))}
                        </span>
                      </span>
                    </summary>
                    <div className="flex flex-col gap-4 border-t border-line px-4 py-4">
                      <QuestionForm action={act("lesson.quiz.question")} ids={{ ...ids, at: String(at) }} question={question} words={w} submit={w.save} />
                      <div>
                        <DeleteForm action={act("lesson.quiz.remove-question")} ids={{ ...ids, at: String(at) }} question={w.removeQuestion} label={w.remove} confirm={confirm} />
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <EmptyState compact title={w.none} />
        )}
        <div className="flex flex-wrap items-center gap-3">
          {room > 0 ? (
            <ButtonForm action={act("lesson.quiz.write")} ids={ids} label={fillWords(quiz ? w.writeMore : w.write, { n: room })} variant={quiz ? "secondary" : "primary"} />
          ) : (
            <p className="text-sm text-muted">{w.full}</p>
          )}
        </div>
        {count < QUIZ_LIMITS.questions && (
          <details>
            <summary className="cursor-pointer text-sm text-ink-2">{w.add}</summary>
            <div className="pt-3">
              <QuestionForm action={act("lesson.quiz.question")} ids={ids} question={null} words={w} submit={w.addSave} />
            </div>
          </details>
        )}
        {quiz && (
          <details>
            <summary className="cursor-pointer text-sm text-ink-2">{w.customise}</summary>
            <div className="flex flex-col gap-4 pt-3">
              <QuizRulesForm action={act("lesson.quiz.rules")} ids={ids} mustPass={quiz.mustPass} passPercent={quiz.passPercent} words={w} />
              <div>
                <DeleteForm action={act("lesson.quiz.delete")} ids={ids} question={w.removeQuizQuestion} label={w.removeQuiz} confirm={confirm} />
              </div>
            </div>
          </details>
        )}
      </div>
    </Card>
  );
}
