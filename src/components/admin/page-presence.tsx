"use client";

import { useEffect, useEffectEvent, useRef } from "react";

import { PRESENCE_EVERY_MS, type PagePresence } from "@/lib/page-presence";

/** The editor's beat (D987): the page's server action, bound to its owner and kind; null where a page is edited by one person only. */
export type PresenceAction = (id: string, base: string | null, leaving: boolean) => Promise<PagePresence | null>;

/**
 * While a saved page is open and its tab is seen, says so every twenty seconds and hands what it hears to `onHear`; says it left when the
 * editor closes. `base` is the newest version the editor read (null: it does not ask about newer ones).
 */
export function usePagePresence(action: PresenceAction | null, page: string | null, base: string | null, onHear: (heard: PagePresence) => void) {
  // The base now: an answer to a beat sent before a save of this editor's says nothing about a newer version.
  const current = useRef(base);
  useEffect(() => {
    current.current = base;
  }, [base]);
  const beat = useEffectEvent(async () => {
    if (!action || !page || document.visibilityState !== "visible") return;
    const sent = base;
    const heard = await action(page, sent, false).catch(() => null);
    if (heard) onHear(sent === current.current ? heard : { ...heard, newer: null });
  });
  useEffect(() => {
    if (!action || !page) return;
    void beat();
    const timer = window.setInterval(() => void beat(), PRESENCE_EVERY_MS);
    const seen = () => {
      if (document.visibilityState === "visible") void beat();
    };
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", seen);
      void action(page, null, true).catch(() => null);
    };
  }, [action, page]);
}
