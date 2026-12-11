"use server";

import { builderPanelTexts, type BuilderPanelTexts } from "@/server/builder-panel-words";
import { platformAction } from "@/server/store-action";

/**
 * The builder's settings panel's words for Kaizena Flow's own pages (`builderPanelTexts()`), as a store's builder has them: asked when the
 * builder is idle after its first paint, or when the panel first opens. Null for someone who may not read the website (the panel then reads English).
 */
export async function platformPanelWordsAction(): Promise<BuilderPanelTexts | null> {
  return platformAction({ area: "website", access: "read", action: "builder.panel_words", answer: () => null }, async (_account, lang) => builderPanelTexts(lang));
}
