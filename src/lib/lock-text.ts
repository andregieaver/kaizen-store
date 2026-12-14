import { daLock } from "./messages/da-lock";
import { enLock, type LockMessages } from "./messages/en-lock";
import { nbLock } from "./messages/nb-lock";
import { svLock } from "./messages/sv-lock";
import { overlayMessages } from "./ui-catalog";
import { registeredTexts } from "./ui-registry";

/**
 * A locked page's words (D974): its email box and its card's badge, apart from `t()` as a Christmas calendar's are (`adventText()`), so only
 * a page or a list with a lock loads them. A language translated by AI takes its `ui:lock.*` texts, laid over the English; else English.
 */
const HAND: Partial<Record<string, LockMessages>> = { nb: nbLock, sv: svLock, da: daLock, en: enLock };

export function lockText(lang: string): LockMessages {
  if (Object.hasOwn(HAND, lang)) return HAND[lang]!;
  const texts = registeredTexts(lang);
  return texts ? overlayMessages("ui", { lock: enLock }, texts, lang).lock : enLock;
}
