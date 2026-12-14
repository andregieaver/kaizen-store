"use client";

import { lazy, Suspense, useEffect, useState } from "react";

import type { AdminLang } from "@/lib/admin-lang";
import { opensShortcutSheet } from "@/lib/shortcut-key";
import type { ShortcutAction, ShortcutGroup } from "@/lib/shortcut-sheet";
import { typingIn } from "@/lib/typing-in";

export type ShortcutWords = {
  title: string;
  close: string;
  hint: string;
  keys: Record<ShortcutAction, string>;
} & Record<ShortcutGroup, string>;

/**
 * The list itself, fetched when it is first asked for: through React's `lazy()`, not `next/dynamic`, whose loader would join the first
 * scripts of every screen this listener is on. Never drawn on the server, as nothing asks for it there.
 */
const ShortcutDialog = lazy(() => import("./shortcut-dialog").then((m) => ({ default: m.ShortcutDialog })));

/**
 * The admin's keyboard shortcuts, shown on `?` from any page of the admin (PSI UX-07). Every screen carries only this listener: the list
 * (`shortcut-dialog.tsx`) is fetched the first time it is asked for (D977), its words with it, and typing a question mark in a field types it.
 */
export function ShortcutSheet({ lang }: { lang: AdminLang }) {
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!opensShortcutSheet(event, typingIn(event.target)) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setAsked((n) => n + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return asked > 0 ? (
    <Suspense fallback={null}>
      <ShortcutDialog lang={lang} asked={asked} />
    </Suspense>
  ) : null;
}
