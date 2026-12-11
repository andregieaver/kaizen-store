import { ANIMATION_WORDS } from "../animation-words";

/**
 * The builder's words for the Animation component (D538, D312): their English is in `src/lib/animation-words.ts`. They come with the
 * settings panel's words in every language (`builderPanelTexts()`, bloat review step 2.27) and the fields read them with
 * `useAdminText("animation")`; the browser fetches this English only on a fault (`admin-text-later.ts`).
 */
export const animationEn = ANIMATION_WORDS;

export type AnimationMessages = typeof animationEn;
