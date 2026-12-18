/**
 * The boxed site's settings words (D1051) in both languages: an editor's words action answers them when those settings open. Never import
 * this from a "use client" file: it holds both languages. An entry reaches it only through `import()` (`src/server/showroom-words.ts`).
 */
import type { AdminLang } from "../admin-lang";
import { siteBoxEn, type SiteBoxMessages } from "../admin-messages/site-box.en";
import { siteBoxNb } from "../admin-messages/site-box.nb";

export const SITE_BOX_WORDS: Record<AdminLang, SiteBoxMessages> = { en: siteBoxEn, nb: siteBoxNb };
