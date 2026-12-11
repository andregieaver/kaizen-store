"use client";

import { Suspense, useContext, useEffect, useState, type ReactNode } from "react";

import type { AdminLang } from "@/lib/admin-lang";
import type { AdminArea, AdminAreaMessages } from "@/lib/admin-text";

import { AdminTextScope, useAdminLang } from "./admin-text";
import { AdminTextContext } from "./admin-text-context";

type Texts = Partial<AdminAreaMessages>;
type Load = () => Promise<Texts | null>;
type Ask = { answer: Promise<Texts | null>; came?: Texts | null };

/**
 * Words a part reads only once it is opened (the builder's settings panel, `src/lib/builder-panel-groups.ts`): not handed with the page but
 * asked of the editor's own action (`panelWords`), once per language and page load. The builder asks when the browser is idle after its first
 * paint (`warmLaterWords()`), beside the panel's scripts, so a press finds them here; a press before that asks itself, and the part is drawn
 * when they come. A refusal or a failure is asked again at the next open, and meanwhile the part reads English (`useAdminText()`'s fallback).
 */
const asked = new Map<AdminLang, Ask>();

function ask(lang: AdminLang, load: Load): Ask {
  const found = asked.get(lang);
  if (found) return found;
  const fresh: Ask = { answer: load().catch(() => null) };
  void fresh.answer.then((texts) => {
    fresh.came = texts;
    if (!texts) asked.delete(lang);
  });
  asked.set(lang, fresh);
  return fresh;
}

/** Asks for the words ahead of a press; nothing where there is no action to ask (a unit test's editor). */
export function warmLaterWords(lang: AdminLang, load: Load | null | undefined): void {
  if (load) ask(lang, load);
}

/**
 * Draws its children with the words `load` answers, from the first time `open` is true; until they come it draws nothing. Where the page
 * handed them already (`has` is in the words handed down: the address opened a part) or there is no action, it draws its children at once.
 * Once drawn they stay drawn, so a part that keeps state between openings (the panel's tabs and folds) keeps it.
 */
export function LaterWords({ load, open, has, children }: { load: Load | null | undefined; open: boolean; has: AdminArea; children: ReactNode }) {
  const lang = useAdminLang();
  const handed = has in useContext(AdminTextContext).texts;
  const [got, setGot] = useState<{ lang: AdminLang; texts: Texts | null } | null>(null);
  // Words asked ahead (`warmLaterWords()`) and already here draw at once; none of this runs before hydration, so server and browser agree.
  const texts = got?.lang === lang ? got.texts : asked.get(lang)?.came;
  const waiting = !handed && Boolean(load) && !texts;
  useEffect(() => {
    if (!waiting || !open || !load) return;
    let live = true;
    void ask(lang, load).answer.then((found) => {
      if (live) setGot({ lang, texts: found });
    });
    return () => {
      live = false;
    };
  }, [waiting, open, lang, load]);
  if (handed || !load) return <>{children}</>;
  if (texts === undefined) return null;
  return texts ? <AdminTextScope texts={texts}>{children}</AdminTextScope> : <Suspense fallback={null}>{children}</Suspense>;
}
