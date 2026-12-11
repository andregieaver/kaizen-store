import "server-only";

import type { AdminLang } from "@/lib/admin-lang";
import { areaTexts } from "@/lib/admin-area";
import type { AdminAreaMessages } from "@/lib/admin-text";
import { ANIMATION_WORDS } from "@/lib/admin-words/animation";
import { BACKDROPS_WORDS } from "@/lib/admin-words/backdrops";
import { BLOCKS_PANEL_WORDS } from "@/lib/admin-words/blocks-panel";
import { BUILDER_PANEL_WORDS } from "@/lib/admin-words/builder-panel";

/**
 * The words only the page builder's settings panel reads (`src/lib/builder-panel-groups.ts`): its own groups of the builder's and the
 * components' words, the Animation component's fields (D538) and a background's layers (D534). An editor does not hand them with its page;
 * its context's `panelWords` action answers them, asked when the builder is idle after its first paint or when the panel first opens
 * (`LaterWords`, `later-words.tsx`), and the store's editor hands them with the page when its address opens a part (`?part=`).
 */
const BUILDER_PANEL_AREA_WORDS = { builderPanel: BUILDER_PANEL_WORDS, blocksPanel: BLOCKS_PANEL_WORDS, animation: ANIMATION_WORDS, backdrops: BACKDROPS_WORDS };

export type BuilderPanelTexts = Pick<AdminAreaMessages, keyof typeof BUILDER_PANEL_AREA_WORDS>;

/** The settings panel's words in one language. */
export function builderPanelTexts(lang: AdminLang): BuilderPanelTexts {
  return areaTexts(lang, BUILDER_PANEL_AREA_WORDS);
}
