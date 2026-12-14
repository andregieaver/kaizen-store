"use client";

import { fillWords } from "@/lib/admin-fill";
import type { PagePresence } from "@/lib/page-presence";

import { useAdminText } from "./admin-text";
import type { LivePeer } from "./page-live";

/** A person's initials, as their face in the bar: the first letters of their first two names. */
const initials = (name: string | null) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("") || "?";

/**
 * Above the canvas (D987): a newer version saved since the page was read, with the way to load it and, with changes of one's own, to save
 * over it (the newer one stays in Versions); otherwise who edits it live with this editor (D989), each a face in their colour, or who
 * else has it open. Nothing while one is alone with the newest version.
 */
export function CoEditBar({
  presence,
  live = [],
  dirty,
  busy,
  onLoad,
  onSaveOver,
}: {
  presence: PagePresence;
  /** Who edits the page live with this editor (D989). */
  live?: readonly LivePeer[];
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
  if (live.length > 0) {
    const me = presence.live?.me.id;
    const names = live.map((peer) => (peer.account === me ? cw.elsewhere : (peer.name ?? cw.someone)));
    return (
      <p role="status" data-co-edit="live" className="flex flex-wrap items-center gap-2 rounded-md bg-insight-soft px-3 py-1.5 text-sm text-insight-text">
        <span className="flex">
          {live.map((peer, i) => (
            <span
              key={peer.session}
              title={names[i]}
              data-live-face=""
              className="flex size-6 items-center justify-center rounded-full text-xs font-medium text-white"
              // Overlapping faces, each ringed in the bar's colour: inline, so the one stylesheet gains no rule (docs/rules/budgets.md).
              style={{ backgroundColor: peer.colour, boxShadow: "0 0 0 2px var(--insight-soft)", marginInlineStart: i > 0 ? "-0.375rem" : undefined }}
            >
              {initials(peer.name)}
            </span>
          ))}
        </span>
        {fillWords(cw.live, { names: names.join(", ") })}
      </p>
    );
  }
  if (presence.others.length === 0) return null;
  return (
    <p role="status" data-co-edit="here" className="flex flex-wrap items-center gap-2 rounded-md bg-insight-soft px-3 py-2 text-sm text-insight-text">
      {fillWords(cw.here, { names: presence.others.map((name) => name ?? cw.someone).join(", ") })}
    </p>
  );
}
