"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import type { AdminLang } from "@/lib/admin-lang";
import type { InstallMessages } from "@/lib/admin-messages/install.en";

import { MenuButton } from "./admin-menus";
import { installState } from "./install-prompt";

/**
 * The account menu's *Install the app* (D920), as Kaizen Life's *Install app*: no app store, the browser's own install (D361's manifest),
 * from the offer `InstallPromptCatcher` keeps. On an iPhone or iPad, which never offers it, it says how (Safari's Share, Add to Home
 * Screen). Nothing is shown in the installed admin, in the phone app (D908), or in a browser with no way to install. Its words, in the
 * account's language, are loaded with `import()` only once the item will show, so no admin page carries them (`admin-text-reach`).
 */

const noChange = () => () => {};

/** Where the admin runs: the installed admin or the phone app (nothing to offer), an iPhone or iPad's browser (how to), or another browser. */
function place(): "installed" | "ios" | "browser" {
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const app = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
  if (standalone || app) return "installed";
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ? "ios" : "browser";
}

/** One language's words, from its own file. */
const wordsOf = (lang: AdminLang): Promise<InstallMessages> =>
  lang === "nb" ? import("@/lib/admin-messages/install.nb").then((m) => m.installNb) : import("@/lib/admin-messages/install.en").then((m) => m.installEn);

export function InstallAppItem({ lang }: { lang: AdminLang }) {
  const where = useSyncExternalStore(noChange, place, () => "installed" as const);
  const offer = useSyncExternalStore(installState.subscribe, installState.offer, () => null);
  const installed = useSyncExternalStore(installState.subscribe, installState.installed, () => false);
  const [words, setWords] = useState<{ lang: AdminLang; w: InstallMessages } | null>(null);
  const [how, setHow] = useState(false);
  const shows = !(where === "installed" || installed || (where === "browser" && !offer));

  useEffect(() => {
    if (!shows || words?.lang === lang) return;
    let gone = false;
    wordsOf(lang)
      .then((w) => {
        if (!gone) setWords({ lang, w });
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [shows, lang, words]);

  if (!shows || !words) return null;

  const press = async () => {
    if (!offer) return setHow((shown) => !shown);
    await offer.prompt();
    installState.used((await offer.userChoice).outcome === "accepted");
  };

  return (
    <>
      <MenuButton onClick={() => void press()}>{words.w.label}</MenuButton>
      {how && (
        <p role="status" className="px-3 pb-2 text-xs text-muted">
          {words.w.ios}
        </p>
      )}
    </>
  );
}
