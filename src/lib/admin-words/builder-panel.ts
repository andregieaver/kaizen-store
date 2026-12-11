/**
 * The builderPanel cut: the groups of the builder's words that only its settings panel reads (`BUILDER_PANEL_GROUPS`), handed when the panel
 * first opens (`builderPanelTexts()`, `src/server/builder-panel-words.ts`). Server code reads it as BUILDER_PANEL_WORDS[lang]. Never import
 * this from a "use client" file: it holds both languages.
 */
import { cut } from "../admin-area";
import { BUILDER_PANEL_GROUPS } from "../builder-panel-groups";
import { BUILDER_CATALOGUE } from "./builder";

export const BUILDER_PANEL_WORDS = cut(BUILDER_CATALOGUE, BUILDER_PANEL_GROUPS);
