"use client";

import { useState } from "react";

import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { RichTextEditor } from "@/components/admin/lazy/editors";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { Field, TextArea, TextInput } from "@/components/admin/ui/field";
import { fillWords } from "@/lib/admin-fill";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import type { CourseAccess } from "@/lib/courses";
import { COURSE_LIMITS } from "@/lib/courses-model";
import type { RichTextDoc } from "@/lib/rich-text-doc";

/**
 * The forms of the Courses screens (D995, `docs/courses.md`). Each is bound on the server to the store and what it does (`courseAction`), so
 * the browser sends only the fields. Homer's way is a name, then lessons, then Publish; Lisa opens Customise for the address, the picture
 * and who may take it.
 */

type Action = (state: FormState, form: FormData) => Promise<FormState>;
type W = CoursesMessages;
/** The course and lesson a form is about, sent with it. */
type Ids = Record<string, string>;

function Hidden({ ids }: { ids?: Ids }) {
  return Object.entries(ids ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
}

/** A course's or a lesson's name and one button: the course's first step, and each new lesson's. */
export function NameForm({ action, label, placeholder, submit, max, ids }: { action: Action; label: string; placeholder: string; submit: string; max: number; ids?: Ids }) {
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-3">
      <Hidden ids={ids} />
      <Field label={label} required className="min-w-60 flex-1">
        {(control) => <TextInput {...control} name="title" maxLength={max} placeholder={placeholder} full />}
      </Field>
      <SubmitButton>{submit}</SubmitButton>
    </ActionForm>
  );
}

/** A single button that does one thing (publish, take off the site, move a lesson, its free preview). */
export function ButtonForm({ action, label, variant = "secondary", ids, aria }: { action: Action; label: string; variant?: "primary" | "secondary"; ids?: Ids; aria?: string }) {
  return (
    <ActionForm action={action} className="inline-flex">
      <Hidden ids={ids} />
      <SubmitButton variant={variant}>
        <span aria-label={aria}>{label}</span>
      </SubmitButton>
    </ActionForm>
  );
}

/** A lesson's free preview, switched from the course's list. */
export function PreviewSwitch({ action, on, words, ids }: { action: Action; on: boolean; words: W; ids?: Ids }) {
  return (
    <ActionForm action={action} className="inline-flex">
      <Hidden ids={ids} />
      <input type="hidden" name="preview" value={on ? "off" : "on"} />
      <button type="submit" aria-pressed={on} className="inline-flex min-h-11 items-center gap-2 rounded-pill px-3 text-sm text-ink-2 hover:bg-sunken">
        <span aria-hidden className={`inline-block size-4 rounded border ${on ? "border-accent bg-accent" : "border-line"}`} />
        {words.course.preview}
      </button>
    </ActionForm>
  );
}

/** Deleting a course or a lesson, asked first. */
export function DeleteForm({ action, question, label, confirm, ids }: { action: Action; question: string; label: string; confirm: string; ids?: Ids }) {
  return (
    <ActionForm action={action}>
      <Hidden ids={ids} />
      <ConfirmButton kind="danger" question={question} confirm={confirm}>
        {label}
      </ConfirmButton>
    </ActionForm>
  );
}

/** A course's words, picture and address: Lisa's, under Customise. */
export function CourseDetailsForm({ action, words, course, ids }: { action: Action; words: W; course: { title: string; summary: string | null; imageUrl: string | null; slug: string }; ids?: Ids }) {
  const w = words.course;
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Hidden ids={ids} />
      <Field label={w.courseTitle} required>
        {(control) => <TextInput {...control} name="title" defaultValue={course.title} maxLength={COURSE_LIMITS.title} full />}
      </Field>
      <Field label={w.summary} hint={w.summaryHelp}>
        {(control) => <TextArea {...control} name="summary" defaultValue={course.summary ?? ""} maxLength={COURSE_LIMITS.summary} rows={3} full />}
      </Field>
      <Field label={w.image} hint={w.imageHelp}>
        {(control) => <TextInput {...control} name="imageUrl" type="url" defaultValue={course.imageUrl ?? ""} maxLength={COURSE_LIMITS.url} full />}
      </Field>
      <Field label={w.slug} hint={fillWords(w.slugHelp, { slug: course.slug })}>
        {(control) => <TextInput {...control} name="slug" defaultValue={course.slug} maxLength={80} pattern="[a-z0-9][a-z0-9-]*" full />}
      </Field>
      <div>
        <SubmitButton>{w.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Who may take a course: anyone, free with an email, or members of the store's plans (some or any). */
export function CourseAccessForm({
  action,
  words,
  access,
  chosenPlans,
  plans,
  ids,
}: {
  ids?: Ids;
  action: Action;
  words: W;
  access: CourseAccess;
  chosenPlans: readonly string[];
  /** The store's plans (Kaizena Flow's own on its own store), or null where it sells none. */
  plans: { id: string; name: string }[] | null;
}) {
  const w = words.course;
  const [choice, setChoice] = useState<CourseAccess>(access);
  const options: CourseAccess[] = ["anyone", "email", "members"];
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Hidden ids={ids} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{w.accessTitle}</legend>
        {options.map((option) => (
          <label key={option} className="flex min-h-11 items-start gap-3 rounded-md border border-line p-3">
            <input
              type="radio"
              name="access"
              value={option}
              checked={choice === option}
              onChange={() => setChoice(option)}
              disabled={option === "members" && !plans?.length}
              className="mt-1 size-4 accent-accent"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-body-strong">{words.access[option]}</span>
              <span className="text-sm text-muted">{option === "members" && !plans?.length ? w.noPlans : w.accessWords[option]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {choice === "members" && plans && plans.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-sm font-medium">{w.plans}</legend>
          <p className="text-xs text-muted">{w.plansHelp}</p>
          {plans.map((plan) => (
            <label key={plan.id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="plan" value={plan.id} defaultChecked={chosenPlans.includes(plan.id)} className="size-4 accent-accent" />
              {plan.name}
            </label>
          ))}
        </fieldset>
      )}
      <p className="text-sm text-muted">{w.previewNote}</p>
      <div>
        <SubmitButton>{w.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** A lesson written: its title, a video above the text, the text in the pages' editor, minutes and a free preview; its address is Lisa's. */
export function LessonForm({
  action,
  words,
  lesson,
  courseSlug,
  ids,
}: {
  ids?: Ids;
  action: Action;
  words: W;
  lesson: { title: string; videoUrl: string | null; minutes: number | null; preview: boolean; body: RichTextDoc; slug: string };
  courseSlug: string;
}) {
  const w = words.lesson;
  const [body, setBody] = useState<RichTextDoc>(lesson.body);
  return (
    <ActionForm action={action} className="flex flex-col gap-5">
      <Hidden ids={ids} />
      <Field label={w.lessonTitle} required>
        {(control) => <TextInput {...control} name="title" defaultValue={lesson.title} maxLength={COURSE_LIMITS.lessonTitle} full />}
      </Field>
      <Field label={w.video} hint={w.videoHelp}>
        {(control) => <TextInput {...control} name="videoUrl" type="url" defaultValue={lesson.videoUrl ?? ""} maxLength={COURSE_LIMITS.url} full />}
      </Field>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">{w.text}</span>
        <RichTextEditor value={body} onChange={setBody} label={w.text} />
        <input type="hidden" name="body" value={JSON.stringify(body)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={w.minutes} hint={w.minutesHelp}>
          {(control) => <TextInput {...control} name="minutes" type="number" min={1} max={COURSE_LIMITS.minutes} inputMode="numeric" defaultValue={lesson.minutes ?? ""} full />}
        </Field>
        <label className="flex min-h-11 items-start gap-3 pt-6">
          <input type="checkbox" name="preview" defaultChecked={lesson.preview} className="mt-1 size-4 accent-accent" />
          <span className="flex flex-col gap-0.5">
            <span className="text-body-strong">{w.preview}</span>
            <span className="text-sm text-muted">{w.previewHelp}</span>
          </span>
        </label>
      </div>
      <details className="rounded-md border border-line p-3">
        <summary className="cursor-pointer text-sm font-medium">{words.course.details}</summary>
        <div className="pt-3">
          <Field label={w.slug} hint={fillWords(w.slugHelp, { course: courseSlug, slug: lesson.slug })}>
            {(control) => <TextInput {...control} name="slug" defaultValue={lesson.slug} maxLength={80} pattern="[a-z0-9][a-z0-9-]*" full />}
          </Field>
        </div>
      </details>
      <div>
        <SubmitButton>{w.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}
