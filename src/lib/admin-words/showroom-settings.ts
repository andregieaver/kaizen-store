/**
 * A showroom's settings words (D1047) in both languages: an editor's words action answers them when a showroom's settings open. Never import
 * this from a "use client" file: it holds both languages. An entry reaches it only through `import()` (`src/server/showroom-words.ts`), so
 * no admin screen's own words grow by a component few pages hold.
 */
import type { AdminLang } from "../admin-lang";
import { showroomSettingsEn, type ShowroomSettingsMessages } from "../admin-messages/showroom-settings.en";
import { showroomSettingsNb } from "../admin-messages/showroom-settings.nb";

export const SHOWROOM_SETTINGS_WORDS: Record<AdminLang, ShowroomSettingsMessages> = { en: showroomSettingsEn, nb: showroomSettingsNb };
