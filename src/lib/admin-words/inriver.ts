/**
 * The inriver area's words in both languages (D925), in the shape of bloat review step 0.7. Server code reads them as INRIVER_WORDS[lang].
 * Never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { inriverEn, type InriverMessages } from "../admin-messages/inriver.en";
import { inriverNb } from "../admin-messages/inriver.nb";

export const INRIVER_WORDS: Record<AdminLang, InriverMessages> = { en: inriverEn, nb: inriverNb };
