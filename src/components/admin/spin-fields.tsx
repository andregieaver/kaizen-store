"use client";

import { useId, useState } from "react";

import { countWords, fillWords } from "@/lib/admin-fill";
import { SPIN_FRAMES_MAX, SPIN_FRAMES_MIN, type SpinBlock, type SpinFrame } from "@/lib/page-content";

import { smallButton, TextField, type BlockEditorProps } from "./block-fields";
import { useBlocksPanelText } from "./builder-panel-text";
import { Check } from "./check-field";
import { uploadPicture } from "./upload-picture";

/** Photos by their file names, as a camera or a turntable numbers them: "2" before "10". */
const byName = (a: File, b: File) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

/**
 * Spin the product (D964): the photos, chosen all at once and uploaded one after another in the order of their file names (each shrunk in
 * the browser as any picture), what they show for a screen reader, which way it turns and whether "Drag to turn" shows.
 */
export function SpinFields({ block, onChange, context }: BlockEditorProps<SpinBlock>) {
  const w = useBlocksPanelText().spin;
  const id = useId();
  const [progress, setProgress] = useState<{ done: number; n: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async (list: FileList | null) => {
    const upload = context.upload;
    const files = [...(list ?? [])].filter((file) => file.type.startsWith("image/")).sort(byName).slice(0, SPIN_FRAMES_MAX);
    if (!upload || files.length === 0) return;
    setProblem(null);
    const frames: SpinFrame[] = [];
    for (const [index, file] of files.entries()) {
      setProgress({ done: index, n: files.length });
      const outcome = await uploadPicture(upload, file).catch(() => ({ ok: false as const, problem: file.name }));
      if (!outcome.ok) {
        setProblem(outcome.problem);
        break;
      }
      frames.push({ url: outcome.image.url, width: outcome.image.width, height: outcome.image.height });
    }
    setProgress(null);
    if (frames.length > 0) onChange({ frames });
  };
  const count = block.frames.length;
  return (
    <>
      <p className="text-sm text-muted">{w.intro}</p>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{w.photos}</p>
        {count > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {block.frames.slice(0, 6).map((frame, index) => (
              // eslint-disable-next-line @next/next/no-img-element -- the site's own photos, shown small
              <img key={index} src={frame.url} alt="" className="size-10 rounded-md object-cover" />
            ))}
            <span className="text-sm text-muted">{countWords(count, w.count)}</span>
          </div>
        )}
        {count > 0 && count < SPIN_FRAMES_MIN && <p className="text-sm text-danger-text">{w.tooFew}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={`${id}-files`} className={`${smallButton} inline-flex cursor-pointer items-center ${progress || !context.upload ? "pointer-events-none opacity-40" : ""}`}>
            {count > 0 ? w.another : w.upload}
          </label>
          <input
            id={`${id}-files`}
            type="file"
            accept="image/*"
            multiple
            disabled={progress !== null || !context.upload}
            className="sr-only"
            onChange={(event) => {
              void choose(event.target.files);
              event.target.value = "";
            }}
          />
          {count > 0 && !progress && (
            <button type="button" onClick={() => onChange({ frames: [] })} className={smallButton}>
              {w.clear}
            </button>
          )}
        </div>
        <p className="text-xs text-muted" role="status">
          {progress ? fillWords(w.uploading, { done: progress.done + 1, n: progress.n }) : w.order}
        </p>
        {problem && <p className="text-sm text-danger-text">{problem}</p>}
      </div>
      <TextField label={w.describe} value={block.alt} max={300} placeholder={w.describeExample} onChange={(alt) => onChange({ alt })} />
      <Check label={w.reverse} checked={block.reverse === true} onChange={(on) => onChange({ reverse: on || undefined })} />
      <Check label={w.hint} checked={block.hint !== false} onChange={(on) => onChange({ hint: on ? undefined : false })} />
    </>
  );
}
