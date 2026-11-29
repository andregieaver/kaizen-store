/**
 * A plan's own app's words in both languages (D922, in step 0.7's shape). Server code reads them as OWN_APP_WORDS[lang]. Never import this
 * from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { ownAppEn, type OwnAppMessages } from "../admin-messages/own-app.en";
import { ownAppNb } from "../admin-messages/own-app.nb";

export const OWN_APP_WORDS: Record<AdminLang, OwnAppMessages> = { en: ownAppEn, nb: ownAppNb };
