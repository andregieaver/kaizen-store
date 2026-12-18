import { daShowroom } from "./messages/da-showroom";
import { enShowroom, type ShowroomMessages } from "./messages/en-showroom";
import { nbShowroom } from "./messages/nb-showroom";
import { svShowroom } from "./messages/sv-showroom";
import { overlayMessages } from "./ui-catalog";
import { registeredTexts } from "./ui-registry";

/**
 * A showroom's words (D1047), apart from `t()` as a Christmas calendar's are (`adventText()`), so only a page with a showroom loads them.
 * A language translated by AI takes its `ui:showroom.*` texts, laid over the English; else English.
 */
const HAND: Partial<Record<string, ShowroomMessages>> = { nb: nbShowroom, sv: svShowroom, da: daShowroom, en: enShowroom };

export function showroomText(lang: string): ShowroomMessages {
  if (Object.hasOwn(HAND, lang)) return HAND[lang]!;
  const texts = registeredTexts(lang);
  return texts ? overlayMessages("ui", { showroom: enShowroom }, texts, lang).showroom : enShowroom;
}
