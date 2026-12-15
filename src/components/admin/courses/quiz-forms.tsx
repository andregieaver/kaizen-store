"use client";

import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { Field, TextArea, TextInput } from "@/components/admin/ui/field";
import { fillWords } from "@/lib/admin-fill";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import type { QuizQuestion } from "@/lib/course-quiz";
import { QUIZ_LIMITS } from "@/lib/courses-model";

/**
 * A lesson's quiz forms in the admin (D1018, `docs/courses.md` C5.3): one question at a time (its words, two to six answers and which is
 * right), and Lisa's rules under Customise (passing it is a step, the pass mark). Each is bound on the server to the store and what it
 * does (`courseAction`).
 */

type Action = (state: FormState, form: FormData) => Promise<FormState>;
type W = CoursesMessages["quiz"];

function Hidden({ ids }: { ids: Record<string, string> }) {
  return Object.entries(ids).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
}

/** A question changed (`ids.at` names it) or a new one: its words, six answer fields (empty ones left out) and a choice of the right one. */
export function QuestionForm({ action, ids, question, words: w, submit }: { action: Action; ids: Record<string, string>; question: QuizQuestion | null; words: W; submit: string }) {
  const slots = Array.from({ length: QUIZ_LIMITS.choices }, (_, i) => question?.choices[i] ?? "");
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Hidden ids={ids} />
      <Field label={w.question} required>
        {(control) => <TextArea {...control} name="text" defaultValue={question?.text ?? ""} maxLength={QUIZ_LIMITS.question} rows={2} full />}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{w.choices}</legend>
        <p className="text-xs text-muted">{w.choicesHelp}</p>
        {slots.map((choice, i) => (
          <div key={i} className="flex items-center gap-3">
            <label className="flex min-h-11 shrink-0 items-center gap-2 text-sm text-ink-2" title={fillWords(w.rightOf, { n: i + 1 })}>
              <input type="radio" name="right" value={i} defaultChecked={question ? question.right === i : i === 0} required className="size-4 accent-accent" aria-label={fillWords(w.rightOf, { n: i + 1 })} />
            </label>
            <TextInput name={`choice${i}`} defaultValue={choice} maxLength={QUIZ_LIMITS.choice} aria-label={fillWords(w.choice, { n: i + 1 })} placeholder={fillWords(w.choice, { n: i + 1 })} full />
          </div>
        ))}
        <p className="text-xs text-muted">◉ = {w.right}</p>
      </fieldset>
      <div>
        <SubmitButton variant="secondary">{submit}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Whether passing the quiz is a step before Done, and the pass mark in percent. */
export function QuizRulesForm({ action, ids, mustPass, passPercent, words: w }: { action: Action; ids: Record<string, string>; mustPass: boolean; passPercent: number; words: W }) {
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Hidden ids={ids} />
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" name="mustPass" defaultChecked={mustPass} className="mt-1 size-4 accent-accent" />
        <span className="text-body-strong">{w.mustPass}</span>
      </label>
      <Field label={w.passPercent} hint={w.passPercentHelp} className="max-w-60">
        {(control) => <TextInput {...control} name="passPercent" type="number" min={1} max={100} inputMode="numeric" defaultValue={passPercent} full />}
      </Field>
      <div>
        <SubmitButton variant="secondary">{w.saveRules}</SubmitButton>
      </div>
    </ActionForm>
  );
}
