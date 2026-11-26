"use client";

import { useEffect } from "react";

/**
 * The browser's offer to install the admin (D920), kept for the account menu's *Install the app* (`install-app.tsx`). Chrome and Edge make
 * it once, early in a page's load (`beforeinstallprompt`), and the menu draws its items only while open, so the admin's root layout draws
 * `InstallPromptCatcher`, which keeps it here. Kept apart from the menu item so the root layout, sign-in included, loads only this.
 */

/** Chrome's offer to install (not in the DOM's types). */
export type InstallOffer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallOffer | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const installState = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  offer: () => offer,
  installed: () => installed,
  /** The offer was used: once accepted, the admin is installed and nothing more is offered. */
  used(accepted: boolean) {
    offer = null;
    if (accepted) installed = true;
    changed();
  },
};

/** Keeps the browser's offer to install for the account menu. Draws nothing. */
export function InstallPromptCatcher() {
  useEffect(() => {
    const onOffer = (event: Event) => {
      // The browser's own banner waits: the person installs from the menu when they choose.
      event.preventDefault();
      offer = event as InstallOffer;
      changed();
    };
    const onInstalled = () => installState.used(true);
    window.addEventListener("beforeinstallprompt", onOffer);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onOffer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
