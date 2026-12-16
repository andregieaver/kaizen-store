import { adminDate, type ZoneOf } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { PrivacyMessages } from "@/lib/admin-messages/privacy.en";
import type { Period } from "@/lib/retention";

/** The privacy pages' shared classes and day formatting (admin tokens only, D149). */
export const input = "min-h-10 w-full rounded-md border border-line bg-card px-3 text-sm font-normal disabled:opacity-60";
export const label = "flex flex-col gap-1 text-sm font-medium";
export const hint = "font-normal text-muted";
export const card = "flex flex-col gap-4 rounded-lg border border-line bg-card p-5";
/** A button that is a plain form submit (a download is a POST the browser follows, so it cannot be an `ActionForm`). */
export const buttonPrimary = "inline-flex min-h-10 items-center rounded-pill bg-brand px-4 text-sm font-medium text-brand-ink";
export const buttonSecondary = "inline-flex min-h-10 items-center rounded-pill border border-edge bg-card px-4 text-sm";
/** Overdue text: red, and always with words beside it (never colour alone). */
export const alertText = "text-danger-text";

/**
 * A day for people ("3 Oct 2026"), in the given time zone for an instant (the store's, or the platform's on its own pages and where none is
 * given, D786) and as it is for a `yyyy-mm-dd` day, in the admin's language (`locale`, `ADMIN_LANG_FACTS[lang].locale`).
 */
export function dayText(value: Date | string | null | undefined, timeZone: ZoneOf, locale = "en-GB"): string {
  return adminDate(timeZone, value, "day", locale);
}

/** "12 days left", "Due today", "3 days overdue": the clock in words. */
export function clockWords(daysLeft: number | null, overdue: boolean, words: PrivacyMessages["common"]["clock"]): string {
  if (daysLeft === null) return "";
  if (overdue) return countWords(Math.max(1, Math.abs(daysLeft)), words.overdue);
  if (daysLeft <= 0) return words.today;
  return countWords(daysLeft, words.left);
}

/** What a rule row says in one line in the admin's language, as `describePeriod()` writes it in English. */
export function periodText(p: Period, w: PrivacyMessages["retention"]["period"]): string {
  if (p.periodUnit === "months" && p.periodValue % 12 === 0) {
    const base = countWords(p.periodValue / 12, w.years);
    return p.countsFrom === "end_of_year" ? fillWords(w.fromYearEnd, { period: base }) : base;
  }
  return countWords(p.periodValue, p.periodUnit === "months" ? w.months : w.days);
}
