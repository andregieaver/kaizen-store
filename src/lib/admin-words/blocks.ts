/**
 * The blocks area's words in both languages (bloat review step 2.25, in step 0.7's shape). Server code reads them as
 * BLOCKS_WORDS[lang], and several areas with areaTexts() (src/lib/admin-area.ts). Never import this from a "use client" file: it
 * holds both languages.
 *
 * BLOCKS_WORDS is every group but those only the builder's settings panel reads (`BLOCKS_PANEL_GROUPS`, the `blocksPanel` area in
 * `blocks-panel.ts`), which are handed when the panel first opens; BLOCKS_CATALOGUE is every group, for the cuts.
 */
import type { AdminLang } from "../admin-lang";
import { without } from "../admin-area";
import { blocksEn, type BlocksMessages } from "../admin-messages/blocks.en";
import { blocksNb } from "../admin-messages/blocks.nb";
import { BLOCKS_PANEL_GROUPS } from "../builder-panel-groups";

export const BLOCKS_CATALOGUE: Record<AdminLang, BlocksMessages> = { en: blocksEn, nb: blocksNb };

export const BLOCKS_WORDS = without(BLOCKS_CATALOGUE, BLOCKS_PANEL_GROUPS);
