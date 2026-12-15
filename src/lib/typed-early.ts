/**
 * Words typed in a form before the page's scripts have it (15 December 2026).
 *
 * The page is drawn on the server and shown before React takes its parts over (hydration). Words typed in a field before then (or
 * filled in by the browser) stay on screen, and React leaves them there as it takes the form over; but the form's own state starts
 * from what the server drew, so its next drawing (pressing Send, which marks what is missing) puts every field back to that: the words
 * vanish and the send finds the fields empty (`e2e/signed-in/forms.spec.ts`, main's run 2328). So a form reads its fields as React
 * takes it over (`typedEarly()`) and keeps what was typed; and it counts the time a person took from the page's start rather than from
 * that moment (`shownAt()`), else one who typed while the scripts came and sent at once would be taken for a robot, told it was sent,
 * and dropped.
 *
 * Text fields only, those the form marks `data-field` with the key of its answer: a box or a round choice pressed that early is pressed
 * again for React (`early-press.ts`).
 */

/** The fields whose words are read: what a person types in (a `<textarea>`'s `type` is `textarea`). */
const TYPED = new Set(["text", "email", "tel", "number", "date", "url", "search", "textarea"]);

/**
 * The answers typed in a form's fields before React had it, by their `data-field` key: each text field whose words are no longer the
 * ones the server drew (`defaultValue`), a field emptied by the person included. Empty when nothing was typed, as on a form drawn in the
 * browser.
 */
export function typedEarly(root: Pick<ParentNode, "querySelectorAll"> | null | undefined): Record<string, string> {
  const typed: Record<string, string> = {};
  if (!root) return typed;
  for (const field of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[data-field], textarea[data-field]")) {
    const key = field.dataset.field;
    if (key && TYPED.has(field.type) && field.value !== field.defaultValue) typed[key] = field.value;
  }
  return typed;
}

/**
 * When the form has been on screen from, in whole milliseconds (`Date.now()`'s clock): the page's start when something was typed before
 * React had it, else now. The time sent with the form (`elapsed`) counts from it.
 */
export function shownAt(typed: Record<string, string>, origin = performance.timeOrigin, now = Date.now()): number {
  return Object.keys(typed).length > 0 ? Math.min(Math.floor(origin), now) : now;
}
