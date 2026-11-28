"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import type { PhoneAppMessages } from "@/lib/admin-messages/phone-app.en";

import { Button } from "./ui/button";
import { Card } from "./ui/card";

/**
 * Install the app (D920), on Your account, as Kaizen Life's *Install app*: no app store, the browser's own install of the admin (D361's
 * manifest). Chrome and Edge offer it with `beforeinstallprompt` when a page of the admin loads; caught here, it is one press. Otherwise
 * (the offer came on a page before this one, or the browser never makes one) the card says how: the browser's menu, or on an iPhone
 * Safari's Share, Add to Home Screen. Nothing is drawn in the installed admin or in the phone app (D908). It lives on this page only, not
 * in the account menu, so the admin's other pages carry none of it (the frame's budgets, `admin-scripts.spec.ts`).
 */

/** Chrome's offer to install (not in the DOM's types). */
type InstallOffer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const noChange = () => () => {};

/** Where the admin runs: installed or in the phone app (nothing to offer), an iPhone or iPad's browser, or another browser. */
function place(): "installed" | "ios" | "browser" {
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const app = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
  if (standalone || app) return "installed";
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ? "ios" : "browser";
}

export function InstallCard({ words }: { words: PhoneAppMessages["install"] }) {
  const where = useSyncExternalStore(noChange, place, () => "installed" as const);
  const [offer, setOffer] = useState<InstallOffer | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onOffer = (event: Event) => {
      // The browser's own banner waits: the person installs here when they choose.
      event.preventDefault();
      setOffer(event as InstallOffer);
    };
    const onInstalled = () => {
      setInstalled(true);
      setOffer(null);
    };
    window.addEventListener("beforeinstallprompt", onOffer);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onOffer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (where === "installed" || installed) return null;

  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    setOffer(null);
    if (outcome === "accepted") setInstalled(true);
  };

  return (
    <Card title={words.title} description={words.description}>
      {offer ? (
        <Button kind="secondary" onClick={() => void install()}>
          {words.button}
        </Button>
      ) : (
        <p className="text-sm text-muted">{where === "ios" ? words.ios : words.how}</p>
      )}
    </Card>
  );
}
