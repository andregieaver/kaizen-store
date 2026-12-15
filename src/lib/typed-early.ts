/**
 * Words typed in a form before the page's scripts have it (15 December 2026, D1003).
 *
 * The page is drawn on the server and shown before React takes its parts over (hydration). Words typed in a field before then (or
 * filled in by the browser) stay on screen, and React leaves them there as it takes the form over; but the form's own state starts
 * from what the server drew, so its next drawing (pressing Send, which marks what is missing) puts every field back to that: the words
 * vanish and the send finds the fields empty (`e2e/signed-in/forms.spec.ts`, main's run 2328). So a form reads its fields as React
 * takes it over (`typedEarly()`) and keeps what was typed; and it counts the time a person took from the page's start rather than from
 * that moment (`shownAt()`), else one who typed while the scripts came and sent at once would be taken for a robot, told it was sent,
 * and dropped.
 *
 * Fields the form marks `data-field` with the key of their answer, a box (`checkbox`) aside: its `value` is not whether it was pressed,
 * and a press made that early is pressed again for React (`early-press.ts`). Small on purpose: the site form carries it on every store
 * page, whose first scripts have a budget that left it little room (`e2e/performance.spec.ts`, main's run 2364).
 */

/**
 * The answers typed in a form's fields before React had it, by their `data-field` key: each field whose words are no longer the ones
 * the server drew (`defaultValue`), a field emptied by the person included. Nothing when nothing was typed, as on a form drawn in the
 * browser.
 */
export function typedEarly(root: Pick<ParentNode, "querySelectorAll"> | null | undefined): Record<string, string> | undefined {
  let typed: Record<string, string> | undefined;
  for (const field of root?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[data-field],textarea[data-field]") ?? []) {
    if (field.type !== "checkbox" && field.value !== field.defaultValue) (typed ??= {})[field.dataset.field!] = field.value;
  }
  return typed;
}

/**
 * When the form has been on screen from, in whole milliseconds on `Date.now()`'s clock: the page's start when something was typed before
 * React had it (`performance.now()` counts from there), else now. The time sent with the form (`elapsed`) counts from it.
 */
export const shownAt = (typed: object | undefined): number => Date.now() - (typed ? Math.floor(performance.now()) : 0);
