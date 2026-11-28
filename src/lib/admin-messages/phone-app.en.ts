import type { Widen } from "./common.en";

/**
 * The phone app's and the installed admin's words on Your account (D919, D920), in English. Only the server reads them (`SERVER_AREAS`) and
 * hands the two cards what they show, so no other admin page carries them (the frame's budgets, `admin-scripts.spec.ts`).
 */
export const phoneAppEn = {
  install: {
    title: "Install the app",
    description: "Put Kaizena Flow on your home screen or among your apps. It opens on its own, gets notifications and updates by itself.",
    button: "Install the app",
    how: "In Chrome or Edge, open the browser's menu (⋮) and choose Install app, or press the install icon in the address bar.",
    ios: "On an iPhone or iPad: open this page in Safari, tap Share, then Add to Home Screen.",
  },
  push: {
    blocked: "Notifications are off for Kaizena Flow in the phone's settings.",
  },
};

export type PhoneAppMessages = Widen<typeof phoneAppEn>;
