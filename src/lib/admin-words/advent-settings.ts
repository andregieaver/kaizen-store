/**
 * A Christmas calendar's settings words (D928) in both languages: `adventChoicesAction()` answers them with the calendar's products, and
 * `saveAdventPrices()` names its campaigns with them. Never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { adventSettingsEn, type AdventSettingsMessages } from "../admin-messages/advent-settings.en";
import { adventSettingsNb } from "../admin-messages/advent-settings.nb";

export const ADVENT_SETTINGS_WORDS: Record<AdminLang, AdventSettingsMessages> = { en: adventSettingsEn, nb: adventSettingsNb };
