"use client";

import { Fragment, use, useEffect, useRef, useSyncExternalStore } from "react";

import type { AdminLang } from "@/lib/admin-lang";
import { SHORTCUTS, keyLabel, type ShortcutGroup } from "@/lib/shortcut-sheet";

import type { ShortcutWords } from "./shortcut-sheet";

const noChange = () => () => undefined;
const onMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const GROUPS: ShortcutGroup[] = ["everywhere", "builder", "writing"];

/**
 * The list's words, fetched with it: the layouts hand the shell's words without them (`SHELL_HANDED_WORDS`), so no screen carries them
 * unasked. One fetch per language, kept for the next press.
 */
const fetched: Partial<Record<AdminLang, Promise<ShortcutWords>>> = {};
function wordsIn(lang: AdminLang): Promise<ShortcutWords> {
  fetched[lang] ??=
    lang === "nb"
      ? import("@/lib/admin-messages/shell.nb").then((m) => m.shellNb.shortcuts)
      : import("@/lib/admin-messages/shell.en").then((m) => m.shellEn.shortcuts);
  return fetched[lang];
}

/**
 * The list of the admin's keyboard shortcuts (PSI UX-07): what `SHORTCUTS` holds, with the keys as this computer has them. Fetched the
 * first time `?` is pressed (`shortcut-sheet.tsx`), so no screen carries it unasked; each press after that (`asked`) opens it again.
 */
export function ShortcutDialog({ lang, asked }: { lang: AdminLang; asked: number }) {
  const words = use(wordsIn(lang));
  const dialog = useRef<HTMLDialogElement>(null);
  // The keys as this computer has them: ⌘ on a Mac.
  const mac = useSyncExternalStore(noChange, onMac, () => false);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [asked]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="shortcut-sheet-title"
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-panel border border-line bg-card p-6 text-ink shadow-xl backdrop:bg-black/40"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="shortcut-sheet-title" className="text-title">
          {words.title}
        </h2>
        <button type="button" className="rounded-button px-3 py-1 text-sm hover:bg-sunken" onClick={() => dialog.current?.close()}>
          {words.close}
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">{words.hint}</p>
      {GROUPS.map((group) => (
        <section key={group} className="mt-5">
          <h3 className="text-sm font-medium text-muted">{words[group]}</h3>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
            {SHORTCUTS.filter((s) => s.group === group).map((s) => (
              <Fragment key={s.action}>
                <dt>{words.keys[s.action]}</dt>
                <dd className="flex gap-1">
                  {s.keys.map((key) => (
                    <kbd key={key} className="min-w-7 rounded border border-line bg-sunken px-1.5 py-0.5 text-center font-mono text-xs">
                      {keyLabel(key, mac)}
                    </kbd>
                  ))}
                </dd>
              </Fragment>
            ))}
          </dl>
        </section>
      ))}
    </dialog>
  );
}
