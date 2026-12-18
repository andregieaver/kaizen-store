import "server-only";

import type { AdminLang } from "@/lib/admin-lang";
import type { ShowroomSettingsMessages } from "@/lib/admin-messages/showroom-settings.en";
import type { SiteBoxMessages } from "@/lib/admin-messages/site-box.en";

/**
 * A showroom's settings words in one language (D1047), loaded when they are asked for (`import()`): the page editors' entries hold the
 * action that answers them, and a static import would put both languages behind every one of them, where the admin's words only fall
 * (`src/lib/admin-text-reach.scan.test.ts`).
 */
export async function showroomSettingsWords(lang: AdminLang): Promise<ShowroomSettingsMessages> {
  const { SHOWROOM_SETTINGS_WORDS } = await import("@/lib/admin-words/showroom-settings");
  return SHOWROOM_SETTINGS_WORDS[lang];
}

/** The boxed site's settings words in one language (D1051), loaded when they are asked for, as a showroom's are. */
export async function siteBoxWords(lang: AdminLang): Promise<SiteBoxMessages> {
  const { SITE_BOX_WORDS } = await import("@/lib/admin-words/site-box");
  return SITE_BOX_WORDS[lang];
}
