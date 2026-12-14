/**
 * The style guide's words in both languages (D976). Server code reads them as STYLE_GUIDE_WORDS[lang] on the two style guide pages. Never
 * import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { styleGuideEn, type StyleGuideMessages } from "../admin-messages/style-guide.en";
import { styleGuideNb } from "../admin-messages/style-guide.nb";

export const STYLE_GUIDE_WORDS: Record<AdminLang, StyleGuideMessages> = { en: styleGuideEn, nb: styleGuideNb };
