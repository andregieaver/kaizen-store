"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import type { AdminLang } from "@/lib/admin-lang";
import type { PhoneAppMessages } from "@/lib/admin-messages/phone-app.en";

import { useAdminLang } from "./admin-text";
import { installOffer } from "./install-offer";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

/**
 * *Install the app* (D920), in the account menu and on Your account, as Kaizen Life's *Install app* (`install-app-button.tsx` there): no
 * app store, the browser's own install of the admin (D361's manifest). It shows only while there is something to install: where Chrome
 * or Edge offers it (one press, from the offer `install-offer.ts` keeps), or in Safari on an iPhone or iPad, which never offers and is
 * told how. It is hidden once the admin is installed on the device: in the installed admin and the phone app (D908), once the install is
 * accepted, and in the browser after, which makes no more offers; and in a browser with no way to install.
 */

const noChange = () => () => {};

/** Where the admin runs, as Kaizen Life reads it: installed (on its own, or the phone app), Safari on an iPhone or iPad, or another browser. */
function place(): "installed" | "ios" | "browser" {
  const standalone = matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const app = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
  if (standalone || app) return "installed";
  const agent = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(agent) && !/CriOS|FxiOS|EdgiOS/.test(agent) ? "ios" : "browser";
}

/** Whether there is something to install here, the browser's offer if it made one, and the install itself. */
function useInstall() {
  const where = useSyncExternalStore(noChange, place, () => "installed" as const);
  const offer = useSyncExternalStore(installOffer.subscribe, installOffer.current, () => null);
  const installed = useSyncExternalStore(installOffer.subscribe, installOffer.installed, () => false);
  const shows = where !== "installed" && !installed && (offer !== null || where === "ios");
  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    installOffer.used((await offer.userChoice).outcome === "accepted");
  };
  return { shows, offer, install };
}

/** Your account's card (its words handed by the page). */
export function InstallCard({ words }: { words: PhoneAppMessages["install"] }) {
  const { shows, offer, install } = useInstall();
  if (!shows) return null;
  return (
    <Card title={words.title} description={words.description}>
      {offer ? (
        <Button kind="secondary" onClick={() => void install()}>
          {words.button}
        </Button>
      ) : (
        <p className="text-sm text-muted">{words.ios}</p>
      )}
    </Card>
  );
}

/** One language's words, from its own file, fetched once the item will show. */
const wordsOf = (lang: AdminLang): Promise<PhoneAppMessages> =>
  lang === "nb" ? import("@/lib/admin-messages/phone-app.nb").then((m) => m.phoneAppNb) : import("@/lib/admin-messages/phone-app.en").then((m) => m.phoneAppEn);

/**
 * The account menu's item, loaded by the menu when it opens (`AccountMenu`), so no admin page carries it or its words. `className` is the
 * menu's own row. On an iPhone or iPad the press shows how, under the item.
 */
export function InstallMenuItem({ className }: { className: string }) {
  const lang = useAdminLang();
  const { shows, offer, install } = useInstall();
  const [words, setWords] = useState<{ lang: AdminLang; w: PhoneAppMessages["install"] } | null>(null);
  const [how, setHow] = useState(false);
  const ready = words?.lang === lang;

  useEffect(() => {
    if (!shows || ready) return;
    let gone = false;
    wordsOf(lang)
      .then((w) => {
        if (!gone) setWords({ lang, w: w.install });
      })
      .catch(() => {
        // Not fetched (offline): the item stays away, and the card on Your account says the same.
      });
    return () => {
      gone = true;
    };
  }, [shows, ready, lang]);

  if (!shows || !words || !ready) return null;
  return (
    <>
      <button
        type="button"
        role="menuitem"
        aria-expanded={offer ? undefined : how}
        onClick={() => (offer ? void install() : setHow((shown) => !shown))}
        className={`${className} w-full text-left`}
      >
        {words.w.button}
      </button>
      {how && !offer && <p className="px-3 pb-2 text-xs text-muted">{words.w.ios}</p>}
    </>
  );
}
