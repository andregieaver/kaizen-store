"use client";

import { UNLOCK_BUTTON_MAX, UNLOCK_NEWS_TEXT_MAX, UNLOCK_NOTE_MAX } from "@/lib/content-lock";
import type { UnlockBlock } from "@/lib/page-content";

import { useAdminText } from "./admin-text";
import { TextField, type BlockEditorProps } from "./block-fields";
import { Check } from "./check-field";

/**
 * A lock's email box (D974, `docs/locked-content.md`): its button and the line under it, and the newsletter box offered beside it (unticked,
 * and offered unless taken away). Empty keeps the storefront's words in each reader's language.
 */
export function UnlockFields({ block, onChange }: BlockEditorProps<UnlockBlock>) {
  const w = useAdminText("blocksPanel").unlock;
  return (
    <>
      <p className="text-sm text-muted">{w.intro}</p>
      <TextField label={w.button} value={block.button ?? ""} max={UNLOCK_BUTTON_MAX} placeholder={w.buttonExample} onChange={(button) => onChange({ button: button || undefined })} />
      <TextField label={w.note} value={block.note ?? ""} max={UNLOCK_NOTE_MAX} placeholder={w.noteExample} multiline onChange={(note) => onChange({ note: note || undefined })} />
      <Check label={w.news} hint={w.newsHint} checked={block.news !== false} onChange={(on) => onChange({ news: on ? undefined : false })} />
      {block.news !== false && (
        <TextField
          label={w.newsText}
          value={block.newsText ?? ""}
          max={UNLOCK_NEWS_TEXT_MAX}
          placeholder={w.newsTextExample}
          multiline
          onChange={(newsText) => onChange({ newsText: newsText || undefined })}
        />
      )}
    </>
  );
}
