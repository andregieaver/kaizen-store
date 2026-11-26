import type { Widen } from "./common.en";

/**
 * The account menu's *Install the app* (D920), in English: the browser's own install, or on an iPhone or iPad the way to it. `InstallAppItem`
 * loads one language with `import()` only where the item shows, so no admin page carries these words; there is no table of both languages.
 */
export const installEn = {
  label: "Install the app",
  ios: "On an iPhone or iPad: open this page in Safari, tap Share, then Add to Home Screen.",
};

export type InstallMessages = Widen<typeof installEn>;
