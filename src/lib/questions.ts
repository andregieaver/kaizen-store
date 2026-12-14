/**
 * The answer rules a checkout question (D357) and a form's question (D705) share: a whole number within its bounds, a day of the calendar
 * within its earliest and latest day counted from today. Pure and free of zod, so the cart (a pay route) and the storefront's forms import
 * them (D211). `checkout-rules.ts` and `forms.ts` both check answers with these, so the browser and the server agree. A form's kinds of
 * question and its limits are here too, so the forms editor reads them without `page-content.ts` and its zod rules, which re-exports them.
 */

/** A form's kinds answered from their options (D705 F3): a dropdown and radio buttons by one, a tick list by any number. */
export const OPTION_FIELD_KINDS: readonly string[] = ["select", "radio", "checklist"];

/** A number's lowest and highest value, or a date's earliest and latest day counted from today (0 is today), each optional. */
export type AnswerBounds = { min?: number; max?: number };

/** The largest number a number question takes, either way. */
export const NUMBER_LIMIT = 1_000_000_000;
/** The furthest day, in days from today, a date question's bounds may name. */
export const DATE_DAYS_MAX = 730;

/** A day `n` days after `day` (`YYYY-MM-DD`), counted on the calendar. */
export function daysAfter(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Today's day (`YYYY-MM-DD`) in a time zone. */
export const todayInZone = (timeZone: string, now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(now);

/** A real day of the calendar written `YYYY-MM-DD`. */
export const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && daysAfter(s, 0) === s;

/** A number's or a date's bounds as an input takes them (`min`, `max`): a number's values, a date's days from `today` (none without a today). */
export function boundsAsInput(kind: string, bounds: AnswerBounds | undefined, today?: string): [string | null, string | null] {
  const b = bounds ?? {};
  if (kind === "number") return [b.min === undefined ? null : String(b.min), b.max === undefined ? null : String(b.max)];
  if (kind === "date" && today) return [b.min === undefined ? null : daysAfter(today, b.min), b.max === undefined ? null : daysAfter(today, b.max)];
  return [null, null];
}

/** A typed whole number within its bounds, as kept, or null. */
export function numberAnswer(typed: string, bounds: AnswerBounds | undefined): string | null {
  const [min, max] = boundsAsInput("number", bounds);
  if (!/^-?\d{1,10}$/.test(typed)) return null;
  const n = Number(typed);
  if (Math.abs(n) > NUMBER_LIMIT || (min !== null && n < Number(min)) || (max !== null && n > Number(max))) return null;
  return String(n);
}

/** A typed day within its earliest and latest day from `today` (no bounds without a today), as kept, or null. */
export function dateAnswer(typed: string, bounds: AnswerBounds | undefined, today?: string): string | null {
  const [min, max] = boundsAsInput("date", bounds, today);
  if (!isDay(typed) || (min !== null && typed < min) || (max !== null && typed > max)) return null;
  return typed;
}

/** Kinds of question a form asks (D93). */
export const FORM_FIELD_KINDS = {
  name: "Name",
  text: "Short text",
  email: "Email address",
  phone: "Phone number",
  textarea: "Long text",
  select: "Choice from a list",
  checkbox: "Tick box",
  // A form's own kinds (D705 F3), as the checkout's questions have them (D357).
  radio: "One choice",
  checklist: "Tick list",
  number: "Number",
  date: "Date",
  // A form's own (D738 F6): not asked, its answer read from the address the form is sent on, such as a campaign code.
  hidden: "From the address",
  // A form's own (D738 F6b): one picture or PDF, kept privately for the owner.
  file: "File",
} as const;
export type FormFieldKind = keyof typeof FORM_FIELD_KINDS;
export const FORM_FIELDS_MAX = 20;
export const FORM_OPTIONS_MAX = 20;
export const FORM_LABEL_MAX = 200;
export const FORM_TEXT_MAX = 500;
export const FORM_RECIPIENTS_MAX = 5;

/** Kinds whose words must be written: the others have their usual name in the page's language. */
export const LABELLED_KINDS: readonly FormFieldKind[] = ["text", "select", "checkbox", "radio", "checklist", "number", "date", "hidden", "file"];
/** A page's own email form asks these (D93): a hidden field from the address and a file are a form's only (D738). */
export const PAGE_FORM_KINDS = (Object.keys(FORM_FIELD_KINDS) as FormFieldKind[]).filter((k) => k !== "hidden" && k !== "file");
/** An address parameter a hidden field reads (D738), such as `utm_campaign` or `code`. */
export const ADDRESS_PARAM = /^[A-Za-z0-9_.-]{1,64}$/;

/**
 * When a form's question is asked (D705 F3): an earlier question of the form `is` (or `is_not`) one of its options, is `any_of` them, is
 * `answered`, or (a tick box or tick list) `ticked`. Options are named by their place in the list, as answers are.
 */
export const SHOW_WHEN_OPS = ["is", "is_not", "any_of", "answered", "ticked"] as const;
export type ShowWhenOp = (typeof SHOW_WHEN_OPS)[number];
export type ShowWhen = { question: string; op: ShowWhenOp; values?: number[] };

/** Tags a sign-up form puts on an address (D304 J3). */
export const SIGNUP_TAGS_MAX = 5;
