"use server";

import type { LaterPart } from "@/components/admin/page-context";
import type { ShowroomSettingsMessages } from "@/lib/admin-messages/showroom-settings.en";
import { builderPanelTexts, type BuilderPanelTexts } from "@/server/builder-panel-words";
import { showroomSettingsWords } from "@/server/showroom-words";
import { platformAction } from "@/server/store-action";

/**
 * The builder's settings panel's words for Kaizena Flow's own pages (`builderPanelTexts()`), as a store's builder has them: asked when the
 * builder is idle after its first paint, or when the panel first opens. Null for someone who may not read the website (the panel then reads
 * English). Asked with `"showroom"` it answers a showroom's settings words alone (D1047), when those settings first open, as a store's does.
 */
export async function platformPanelWordsAction(part?: LaterPart): Promise<BuilderPanelTexts | { showroomSettings: ShowroomSettingsMessages } | null> {
  return platformAction({ area: "website", access: "read", action: "builder.panel_words", answer: () => null }, async (_account, lang) =>
    part === "showroom" ? { showroomSettings: await showroomSettingsWords(lang) } : builderPanelTexts(lang),
  );
}
