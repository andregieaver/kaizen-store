"use client";

import type { UnlockBlock } from "@/lib/page-content";

import { useAdminText } from "./admin-text";
import { LockIcon } from "./page-builder-icons";

/**
 * A locked page on the builder's canvas (D974, `docs/locked-content.md`): the lock line above its gate row and the email box's stand-in.
 * Loaded where a page has a lock (`lazy/block-editors.tsx`), so the builder's first scripts do not carry them.
 */

/** The page's lock line: above its gate row, where readers without a key stop. */
export function LockLine() {
  const ew = useAdminText("builder").editor;
  return (
    <div
      aria-hidden
      data-builder-lock-line=""
      title={ew.lockStopHint}
      className="pointer-events-none absolute inset-x-0 -top-6 z-[1] flex items-center gap-2 text-caption font-medium text-brand-ink"
    >
      <span className="flex-1 border-t-2 border-dashed border-current" />
      <span className="flex items-center gap-1 rounded-pill border border-current bg-background px-2 py-0.5">
        <LockIcon small />
        {ew.lockStop}
      </span>
      <span className="flex-1 border-t-2 border-dashed border-current" />
    </div>
  );
}

/** The email box as the canvas draws it: the box and its button in the owner's words, or the storefront's in English. */
export function UnlockStandIn({ block }: { block: UnlockBlock }) {
  const sw = useAdminText("builder").standIns;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-2" data-unlock-stand-in="">
      <div className="flex gap-2">
        <div className="flex min-h-11 flex-1 items-center rounded-md border border-border bg-background px-3 text-sm text-muted">{sw.unlockEmail}</div>
        <div className="flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground">{block.button ?? sw.unlockButton}</div>
      </div>
      {block.news !== false && <p className="text-xs text-muted">{block.newsText ?? sw.unlockNews}</p>}
      <p className="text-xs text-muted">{block.note ?? sw.unlockHow}</p>
    </div>
  );
}
