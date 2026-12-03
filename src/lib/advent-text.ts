import { daAdvent } from "./messages/da-advent";
import { enAdvent, type AdventMessages } from "./messages/en-advent";
import { nbAdvent } from "./messages/nb-advent";
import { svAdvent } from "./messages/sv-advent";
import { overlayMessages } from "./ui-catalog";
import { registeredTexts } from "./ui-registry";

/**
 * A Christmas calendar's words (D928), apart from `t()` so only a page with a calendar loads them: `AdventSection` is imported where a
 * calendar is drawn, and the store layout's catalogue stays within its budget. A language translated by AI takes its `ui:advent.*`
 * texts, which the server keeps by key (`ui-text-read.ts`), laid over the English as `t()` would; else English.
 */
const HAND: Partial<Record<string, AdventMessages>> = { nb: nbAdvent, sv: svAdvent, da: daAdvent, en: enAdvent };

export function adventText(lang: string): AdventMessages {
  if (Object.hasOwn(HAND, lang)) return HAND[lang]!;
  const texts = registeredTexts(lang);
  return texts ? overlayMessages("ui", { advent: enAdvent }, texts, lang).advent : enAdvent;
}
