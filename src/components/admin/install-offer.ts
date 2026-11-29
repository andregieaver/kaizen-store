/**
 * The browser's offer to install the admin (D920), kept for *Install the app* in the account menu and on Your account (`install-app.tsx`).
 * Chrome and Edge make it once, early in a page's load (`beforeinstallprompt`), and make none once the admin is installed on the device.
 * The menu draws its items only while open, so `NativeApp`, which the admin's root layout draws on every page, keeps the offer here. This
 * file stays this small: every admin page loads it.
 */

/** Chrome's offer to install (not in the DOM's types). */
export type InstallOffer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallOffer | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const installOffer = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  current: () => offer,
  installed: () => installed,
  /** The offer was answered: once accepted, the admin is installed and nothing more is offered. */
  used(accepted: boolean) {
    offer = null;
    installed ||= accepted;
    changed();
  },
};

/** Keeps the browser's offer (its own banner waits for the person's press) and notes an install. Returns the undo. */
export function catchInstallOffer(): () => void {
  const onOffer = (event: Event) => {
    event.preventDefault();
    offer = event as InstallOffer;
    changed();
  };
  const onInstalled = () => installOffer.used(true);
  addEventListener("beforeinstallprompt", onOffer);
  addEventListener("appinstalled", onInstalled);
  return () => {
    removeEventListener("beforeinstallprompt", onOffer);
    removeEventListener("appinstalled", onInstalled);
  };
}
