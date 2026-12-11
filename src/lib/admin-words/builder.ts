/**
 * The builder area's words in both languages (bloat review step 2.25, in step 0.7's shape). Server code reads them as
 * BUILDER_WORDS[lang], and several areas with areaTexts() (src/lib/admin-area.ts). Never import this from a "use client" file: it
 * holds both languages.
 *
 * BUILDER_WORDS is every group but those only the settings panel reads (`BUILDER_PANEL_GROUPS`, the `builderPanel` area in
 * `builder-panel.ts`), which are handed when the panel first opens; BUILDER_CATALOGUE is every group, for the cuts.
 */
import type { AdminLang } from "../admin-lang";
import { without } from "../admin-area";
import { builderEn, type BuilderMessages } from "../admin-messages/builder.en";
import { builderNb } from "../admin-messages/builder.nb";
import { BUILDER_PANEL_GROUPS } from "../builder-panel-groups";

export const BUILDER_CATALOGUE: Record<AdminLang, BuilderMessages> = { en: builderEn, nb: builderNb };

export const BUILDER_WORDS = without(BUILDER_CATALOGUE, BUILDER_PANEL_GROUPS);
