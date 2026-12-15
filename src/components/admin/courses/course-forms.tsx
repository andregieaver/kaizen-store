"use client";

import { useState } from "react";

import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { RichTextEditor } from "@/components/admin/lazy/editors";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { AdminLink } from "@/components/admin/ui/link";
import { Field, Select, TextArea, TextInput } from "@/components/admin/ui/field";
import { fillWords } from "@/lib/admin-fill";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import type { CourseAccess, LessonOpening } from "@/lib/courses";
import { COURSE_DAYS_MAX, COURSE_LIMITS } from "@/lib/courses-model";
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

/**
 * A new section (D1015): its name and where it goes, after the last lesson (Homer's default: the lessons added next are under it) or
 * before a lesson, which starts the section there.
 */
export function SectionForm({ action, ids, words, lessons }: { action: Action; ids?: Ids; words: W; lessons: { id: string; title: string }[] }) {
  const w = words.course;
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-3">
      <Hidden ids={ids} />
      <Field label={w.sectionName} required className="min-w-60 flex-1">
        {(control) => <TextInput {...control} name="title" maxLength={COURSE_LIMITS.sectionTitle} placeholder={w.sectionPlaceholder} full />}
      </Field>
      {lessons.length > 0 && (
        <Field label={w.sectionWhere} className="min-w-48">
          {(control) => (
            <Select {...control} name="before" defaultValue="">
              <option value="">{w.sectionAtEnd}</option>
              {lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {fillWords(w.sectionBefore, { title: lesson.title })}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <SubmitButton variant="secondary">{w.addSection}</SubmitButton>
    </ActionForm>
  );
}

/**
 * A section's heading renamed, and when all its lessons open (D1016), behind one small button on its row. The opening's first choice keeps
 * each lesson's own, so saving a new name changes nothing else.
 */
export function SectionRenameForm({ action, ids, words, title }: { action: Action; ids?: Ids; words: W; title: string }) {
  const w = words.course;
  return (
    <details className="group">
      <summary aria-label={fillWords(w.changeSection, { title })} className="inline-flex min-h-11 cursor-pointer items-center rounded-pill px-3 text-sm text-ink-2 hover:bg-sunken">
        {w.change}
      </summary>
      <ActionForm action={action} className="flex flex-col gap-4 pt-2">
        <Hidden ids={ids} />
        <Field label={fillWords(w.renameSection, { title })} required className="min-w-60">
          {(control) => <TextInput {...control} name="title" defaultValue={title} maxLength={COURSE_LIMITS.sectionTitle} full />}
        </Field>
        <OpeningFields words={words} legend={w.sectionOpens} help={w.sectionOpensHelp} opening={undefined} keep={w.sectionOpensKeep} />
        <div>
          <SubmitButton>{w.save}</SubmitButton>
        </div>
      </ActionForm>
    </details>
  );
}

/**
 * *When it opens* (D1016): right away (Homer's default), some days after the learner starts, or on a date for everyone. A section's form
 * starts on `keep`, which sends no choice. The days and the date are fields of their own, read only with their choice.
 */
function OpeningFields({ words, legend, help, opening, keep }: { words: W; legend: string; help: string; opening: LessonOpening | undefined; keep?: string }) {
  const w = words.lesson;
  const first = opening === undefined ? "" : opening === null ? "now" : "days" in opening ? "days" : "date";
  const [choice, setChoice] = useState(first);
  const options: { value: string; label: string }[] = [
    ...(keep ? [{ value: "", label: keep }] : []),
    { value: "now", label: w.opensNow },
    { value: "days", label: w.opensDays },
    { value: "date", label: w.opensDate },
  ];
  return (
    <fieldset className="flex flex-col gap-2" data-opening>
      <legend className="text-sm font-medium">{legend}</legend>
      <p className="text-xs text-muted">{help}</p>
      <div className="flex flex-wrap gap-x-5">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name="opens"
              value={option.value}
              checked={choice === option.value}
              onChange={() => setChoice(option.value)}
              className="size-4 accent-accent"
            />
            {option.label}
          </label>
        ))}
      </div>
      {choice === "days" && (
        <Field label={w.opensDaysField} className="w-48">
          {(control) => (
            <TextInput
              {...control}
              name="openDays"
              type="number"
              min={1}
              max={COURSE_LIMITS.openDays}
              inputMode="numeric"
              defaultValue={opening && "days" in opening ? opening.days : 7}
              full
            />
          )}
        </Field>
      )}
      {choice === "date" && (
        <Field label={w.opensDateField} className="w-56">
          {(control) => <TextInput {...control} name="openOn" type="date" defaultValue={opening && "on" in opening ? opening.on : ""} full />}
        </Field>
      )}
    </fieldset>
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

/** A voice as the list offers it: Azure's name and the words shown (its name, language and whether a woman or a man). */
export type VoiceChoice = { id: string; label: string };

/**
 * Reading a lesson or a whole course aloud (D1001): Homer's one button reads it in the store's language's voice at its own pace; Lisa opens
 * Customise for another voice or pace, sent with the same button.
 */
export function NarrationForm({
  action,
  ids,
  submit,
  primary,
  voices,
  voice,
  rate,
  rates,
  words,
}: {
  action: Action;
  ids?: Ids;
  submit: string;
  primary: boolean;
  voices: VoiceChoice[];
  voice: string;
  rate: number;
  rates: { value: number; label: string }[];
  words: { customise: string; voice: string; rate: string };
}) {
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <Hidden ids={ids} />
      <div>
        <SubmitButton variant={primary ? "primary" : "secondary"}>{submit}</SubmitButton>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-ink-2">{words.customise}</summary>
        <div className="flex flex-wrap gap-4 pt-3">
          <Field label={words.voice} className="min-w-60">
            {(control) => (
              <Select {...control} name="voice" defaultValue={voice}>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={words.rate}>
            {(control) => (
              <Select {...control} name="rate" defaultValue={String(rate)}>
                {rates.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </details>
    </ActionForm>
  );
}

/** A presenter as the list offers it: Azure's name for them and their poses, each with the words shown. */
export type PresenterChoiceView = { id: string; name: string; poses: { id: string; label: string }[] };

/**
 * Presenting a lesson or a whole course (D1004): Homer's one button has the first presenter say it in the store's language, in a circle
 * on the slides; Lisa opens Customise for another presenter, their look, the voice, the pace and where they stand, sent with the same
 * button. The voice left as the presenter's own follows the presenter chosen.
 */
export function PresenterForm({
  action,
  ids,
  submit,
  primary,
  presenters,
  presenter,
  pose,
  voices,
  voice,
  rate,
  rates,
  places,
  place,
  words,
}: {
  action: Action;
  ids?: Ids;
  submit: string;
  primary: boolean;
  presenters: PresenterChoiceView[];
  presenter: string;
  pose: string;
  voices: VoiceChoice[];
  /** The voice chosen, or "" for the presenter's own. */
  voice: string;
  rate: number;
  rates: { value: number; label: string }[];
  places: { value: string; label: string }[];
  place: string;
  words: { customise: string; presenter: string; pose: string; voice: string; ownVoice: string; rate: string; place: string };
}) {
  const [chosen, setChosen] = useState(presenter);
  const poses = presenters.find((p) => p.id === chosen)?.poses ?? [];
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <Hidden ids={ids} />
      <div>
        <SubmitButton variant={primary ? "primary" : "secondary"}>{submit}</SubmitButton>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-ink-2">{words.customise}</summary>
        <div className="flex flex-wrap gap-4 pt-3">
          <Field label={words.presenter}>
            {(control) => (
              <Select {...control} name="presenter" value={chosen} onChange={(event) => setChosen(event.currentTarget.value)}>
                {presenters.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={words.pose}>
            {(control) => (
              <Select {...control} key={chosen} name="pose" defaultValue={chosen === presenter ? pose : poses[0]?.id}>
                {poses.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={words.voice} className="min-w-60">
            {(control) => (
              <Select {...control} name="voice" defaultValue={voice}>
                <option value="">{words.ownVoice}</option>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={words.rate}>
            {(control) => (
              <Select {...control} name="rate" defaultValue={String(rate)}>
                {rates.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={words.place}>
            {(control) => (
              <Select {...control} name="place" defaultValue={place}>
                {places.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </details>
    </ActionForm>
  );
}

/** Where a made video's presenter stands on the slides (D1004), changed without making the video again. */
export function PresenterPlaceForm({ action, ids, places, place, words }: { action: Action; ids?: Ids; places: { value: string; label: string }[]; place: string; words: { place: string; placeSave: string } }) {
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-3">
      <Hidden ids={ids} />
      <Field label={words.place}>
        {(control) => (
          <Select {...control} name="place" defaultValue={place}>
            {places.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <SubmitButton variant="secondary">{words.placeSave}</SubmitButton>
    </ActionForm>
  );
}

/** A lesson's own slides as an outline (D1002): Lisa's, under Customise on the lesson's slide card. */
export function SlidesForm({ action, ids, outline, words }: { action: Action; ids?: Ids; outline: string; words: { outline: string; outlineHelp: string; save: string } }) {
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <Hidden ids={ids} />
      <Field label={words.outline} hint={words.outlineHelp}>
        {(control) => <TextArea {...control} name="outline" defaultValue={outline} rows={14} full className="font-mono text-sm" />}
      </Field>
      <div>
        <SubmitButton variant="secondary">{words.save}</SubmitButton>
      </div>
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

/**
 * A paid course's sale as its form shows it (D998): why it cannot be sold here (null when it can), the countries the store keeps prices in
 * (the main one first) with each one's name and, for the others, what an empty price means, the typed prices and the days.
 */
export type CourseSaleView = {
  off: "shop" | "rights" | "house" | null;
  /** A workspace's course site (D1005), which sells no plans. */
  site: boolean;
  /** Where the store's payments stand (D1008): live, in test mode or off; and where they are set up, for an owner. */
  payments: { mode: "live" | "test" | null; href: string | null };
  markets: { code: string; name: string; currency: string; empty: string }[];
  prices: Record<string, string>;
  days: number | null;
};

/**
 * Who may take a course: anyone, free with an email, members of the store's plans (some or any), or those who buy it (D998): Homer types one
 * price; the days and other countries' prices wait under Customise the sale.
 */
export function CourseAccessForm({
  action,
  words,
  access,
  chosenPlans,
  plans,
  sale,
  ids,
}: {
  ids?: Ids;
  action: Action;
  words: W;
  access: CourseAccess;
  chosenPlans: readonly string[];
  /** The store's plans (Kaizena Flow's own on its own store), or null where it sells none. */
  plans: { id: string; name: string }[] | null;
  sale: CourseSaleView;
}) {
  const w = words.course;
  const [choice, setChoice] = useState<CourseAccess>(access);
  const options: CourseAccess[] = ["anyone", "email", "members", "pass"];
  // The course's own choice is never disabled, even where it can no longer be offered (no plans, no sale): a disabled radio sends no
  // choice, which would make the course free.
  const shut = (option: CourseAccess) => option !== access && ((option === "members" && !plans?.length) || (option === "pass" && sale.off !== null));
  const note = (option: CourseAccess) =>
    option === "members" && !plans?.length
      ? sale.site
        ? w.noPlansSite
        : w.noPlans
      : option === "pass" && sale.off
        ? w.saleOff[sale.off]
        : w.accessWords[option];
  const [main, ...others] = sale.markets;
  const priceField = (market: CourseSaleView["markets"][number], first: boolean) => (
    <Field
      key={market.code}
      label={first ? fillWords(w.price, { country: market.name, currency: market.currency }) : `${market.name} (${market.currency})`}
      hint={first ? w.priceHelp : undefined}
      required={first}
    >
      {(control) => (
        <TextInput
          {...control}
          name={`price.${market.code}`}
          inputMode="decimal"
          defaultValue={sale.prices[market.code] ?? ""}
          placeholder={first ? undefined : market.empty}
          maxLength={12}
          className="w-40"
        />
      )}
    </Field>
  );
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
              disabled={shut(option)}
              className="mt-1 size-4 accent-accent"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-body-strong">{words.access[option]}</span>
              <span className="text-sm text-muted">{note(option)}</span>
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
      {choice === "pass" && sale.off === null && main && (
        <div className="flex flex-col gap-3" data-course-sale="">
          {priceField(main, true)}
          {sale.payments.mode !== "live" && (
            <p className="text-sm text-muted">
              {sale.payments.mode === "test" ? w.paymentsTest : w.paymentsOff}
              {sale.payments.href && (
                <>
                  {" "}
                  <AdminLink href={sale.payments.href} className="font-medium text-ink underline underline-offset-4">
                    {w.paymentsLink}
                  </AdminLink>
                </>
              )}
            </p>
          )}
          <details className="flex flex-col gap-3">
            <summary className="cursor-pointer text-sm font-medium">{w.sale}</summary>
            <div className="flex flex-col gap-4 pt-3">
              <Field label={w.days} hint={w.daysHelp}>
                {(control) => <TextInput {...control} name="days" type="number" min={1} max={COURSE_DAYS_MAX} defaultValue={sale.days ?? ""} className="w-32" />}
              </Field>
              {others.length > 0 && (
                <fieldset className="flex flex-col gap-3">
                  <legend className="text-sm font-medium">{w.otherPrices}</legend>
                  <p className="text-xs text-muted">{w.otherPricesHelp}</p>
                  {others.map((market) => priceField(market, false))}
                </fieldset>
              )}
            </div>
          </details>
        </div>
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
  lesson: { title: string; videoUrl: string | null; minutes: number | null; preview: boolean; body: RichTextDoc; slug: string; opening: LessonOpening };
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
      <OpeningFields words={words} legend={w.opens} help={w.opensHelp} opening={lesson.opening} />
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
