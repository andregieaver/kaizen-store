/**
 * The blocksPanel cut: the groups of the components' words that only the builder's settings panel reads (`BLOCKS_PANEL_GROUPS`), handed when
 * the panel first opens (`builderPanelTexts()`, `src/server/builder-panel-words.ts`). Server code reads it as BLOCKS_PANEL_WORDS[lang].
 * Never import this from a "use client" file: it holds both languages.
 */
import { cut } from "../admin-area";
import { BLOCKS_PANEL_GROUPS } from "../builder-panel-groups";
import { BLOCKS_CATALOGUE } from "./blocks";

export const BLOCKS_PANEL_WORDS = cut(BLOCKS_CATALOGUE, BLOCKS_PANEL_GROUPS);
