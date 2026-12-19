import { emailText } from "./email-text";
import { t } from "./i18n";
import { enAdvent } from "./messages/en-advent";
import { enCourse } from "./messages/en-course";
import { enLock } from "./messages/en-lock";
import { enAuction } from "./messages/en-auction";
import { enShowroom } from "./messages/en-showroom";
import { catalogOf, type CatalogEntry } from "./ui-catalog";

export { BUILT_IN_LANGUAGES, isBuiltIn } from "./built-in-languages";

let memo: CatalogEntry[] | null = null;

/**
 * Every text and message of the storefront and the emails, from English: what a language is translated from. A Christmas calendar's
 * words (D928), a locked page's (D974), a course's (D995) and a showroom's (D1047) are not in `t()`, so only a page with one loads them (`adventText()`, `lockText()`, `courseText()`,
 * `showroomText()`); they are translated with the rest.
 */
export function fullCatalog(): CatalogEntry[] {
  return (memo ??= [...catalogOf("ui", t("en")), ...catalogOf("ui", { advent: enAdvent }), ...catalogOf("ui", { lock: enLock }), ...catalogOf("ui", { course: enCourse }), ...catalogOf("ui", { showroom: enShowroom }), ...catalogOf("ui", { auction: enAuction }), ...catalogOf("email", emailText("en"))]);
}

let index: Map<string, CatalogEntry> | null = null;

export function catalogEntry(key: string): CatalogEntry | undefined {
  return (index ??= new Map(fullCatalog().map((entry) => [entry.key, entry]))).get(key);
}
