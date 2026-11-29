import type { Widen } from "./common.en";

/**
 * The phone app's and the installed admin's words (D919, D920), in English. The server reads them for Your account (`SERVER_AREAS`) and
 * hands its two cards what they show; the account menu's *Install the app* fetches its one language with `import()` once it will show. So
 * no admin page carries them (the frame's budgets, `admin-scripts.spec.ts`).
 */
export const phoneAppEn = {
  install: {
    title: "Install the app",
    description: "Put Kaizena Flow on your home screen or among your apps. It opens on its own, gets notifications and updates by itself.",
    button: "Install the app",
    ios: "On an iPhone or iPad: open this page in Safari, tap Share, then Add to Home Screen.",
  },
  push: {
    blocked: "Notifications are off for Kaizena Flow in the phone's settings.",
  },
};

export type PhoneAppMessages = Widen<typeof phoneAppEn>;
