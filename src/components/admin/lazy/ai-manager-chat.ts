"use client";

import type { AiManagerChat } from "../ai-manager";

type ChatComponent = typeof AiManagerChat;

/**
 * The chat itself (`ai-manager.tsx`, with the admin map it names the page from), fetched when the panel is first opened, beside the
 * start call rather than after it. The launcher is on every admin screen and the chat is drawn only after a click, so no screen loads it
 * first: 0.51 to 0.76 MB of each screen's first scripts (`e2e/signed-in/admin-scripts.spec.ts`, D444). A failed fetch is forgotten, so
 * the next opening tries again; meanwhile the panel offers the AI manager's own page, a whole page load. Here, so the hand-down scan sees
 * the words the chat reads under the layout that draws the launcher (`assistantAnswer`, D1012, bloat review step 2.30).
 */
let chatModule: Promise<ChatComponent> | null = null;
export function loadChat(): Promise<ChatComponent> {
  chatModule ??= import("../ai-manager").then(
    (module) => module.AiManagerChat,
    (error: unknown) => {
      chatModule = null;
      throw error;
    },
  );
  return chatModule;
}
