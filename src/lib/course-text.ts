import { daCourse } from "./messages/da-course";
import { enCourse, type CourseMessages } from "./messages/en-course";
import { nbCourse } from "./messages/nb-course";
import { svCourse } from "./messages/sv-course";
import { overlayMessages } from "./ui-catalog";
import { registeredTexts } from "./ui-registry";

/**
 * A store's courses' words on its site (D995): apart from `t()` as a locked page's are (`lockText()`), so only a course's pages load them.
 * A language translated by AI takes its `ui:course.*` texts, laid over the English; else English.
 */
const HAND: Partial<Record<string, CourseMessages>> = { nb: nbCourse, sv: svCourse, da: daCourse, en: enCourse };

export function courseText(lang: string): CourseMessages {
  if (Object.hasOwn(HAND, lang)) return HAND[lang]!;
  const texts = registeredTexts(lang);
  return texts ? overlayMessages("ui", { course: enCourse }, texts, lang).course : enCourse;
}

/** A word with its numbers filled in (`{n}`, `{done}`, `{total}`, `{title}`, a paid course's `{price}` and `{days}`). */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : all));
}
