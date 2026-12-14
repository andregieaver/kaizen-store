"use client";

import { fillWords } from "@/lib/admin-fill";
import type { PagePresence } from "@/lib/page-presence";

import { useAdminText } from "./admin-text";

/**
 * Above the canvas (D987): a newer version saved since the page was read, with the way to load it and, with changes of one's own, to save
 * over it (the newer one stays in Versions); otherwise who else has the page open. Nothing while one is alone with the newest version.
 */
export function CoEditBar({
  presence,
  dirty,
  busy,
  onLoad,
  onSaveOver,
}: {
  presence: PagePresence;
  dirty: boolean;
  busy: boolean;
  onLoad: () => void;
  onSaveOver: () => void;
}) {
  const cw = useAdminText("builderPanel").coEdit;
  if (presence.newer) {
    const said = presence.newer.mine ? cw.newerMine : fillWords(cw.newer, { name: presence.newer.by ?? cw.someone });
    return (
      <div role="status" data-co-edit="newer" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-text">
        <span>{said}</span>
        <button type="button" onClick={onLoad} disabled={busy} className="font-medium underline underline-offset-2 disabled:opacity-60">
          {cw.load}
        </button>
        {dirty && (
          <>
            <button type="button" onClick={onSaveOver} disabled={busy} className="font-medium underline underline-offset-2 disabled:opacity-60">
              {cw.saveOver}
            </button>
            <span className="text-xs">{cw.saveOverHint}</span>
          </>
        )}
      </div>
    );
  }
  if (presence.others.length === 0) return null;
  return (
    <p role="status" data-co-edit="here" className="flex flex-wrap items-center gap-2 rounded-md bg-insight-soft px-3 py-2 text-sm text-insight-text">
      {fillWords(cw.here, { names: presence.others.map((name) => name ?? cw.someone).join(", ") })}
    </p>
  );
}
