"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

import { useBuilderPanelText } from "@/components/admin/builder-panel-text";
import { fillWords } from "@/lib/admin-fill";
import type { Size, SmallerSize } from "@/lib/breakpoints";
import type { Focus, PictureAt, PicturesAt } from "@/lib/page-content";

import { ImageUploadButton, type Upload } from "./image-upload";
import { useSizeEdit } from "./responsive-edit";

/** A button as the admin draws one (docs/admin-style.md 5.2): a pill; the plain one bordered on the card. */
const PILL = "inline-flex min-h-10 items-center justify-center gap-2 rounded-pill px-4 text-sm font-medium";
const SECONDARY = `${PILL} border border-edge bg-card hover:bg-sunken`;

/** The picture a size shows: its own, else the next larger size's (D971, as `pictureSizeAt()`; types only here, so the panel carries no schema). */
function shownFrom(at: PicturesAt | undefined, size: Size): Size {
  const order = ["sm", "md", "lg"] as const;
  if (size === "xl" || !at) return "xl";
  for (const s of order.slice(order.indexOf(size))) if (at[s]) return s;
  return "xl";
}

type Picture = { url: string; width: number; height: number; focus?: Focus };

/**
 * A picture's focal point (D971): the picture whole, and a dot where its subject is. A press or a drag puts the dot there; the arrow
 * keys move it (Shift: by one). Where the picture is cut to fit, that part stays in view.
 */
export function FocusPicker({ picture, onChange }: { picture: Picture; onChange: (focus: Focus | undefined) => void }) {
  const w = useBuilderPanelText().pictureSizes;
  const frame = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const focus = picture.focus ?? { x: 50, y: 50 };
  // As wide as the panel allows up to 320 pixels, and no taller than 240: a tall picture is shown narrower.
  const frameWidth = Math.min(320, Math.round((240 * picture.width) / Math.max(1, picture.height)));
  const set = (next: Focus) => {
    const x = Math.round(Math.min(100, Math.max(0, next.x)));
    const y = Math.round(Math.min(100, Math.max(0, next.y)));
    // The middle is where a picture is cut from anyway: nothing is kept for it.
    onChange(x === 50 && y === 50 ? undefined : { x, y });
  };
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    set({ x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 });
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 1 : 5;
    const moves: Record<string, Focus> = {
      ArrowLeft: { x: focus.x - step, y: focus.y },
      ArrowRight: { x: focus.x + step, y: focus.y },
      ArrowUp: { x: focus.x, y: focus.y - step },
      ArrowDown: { x: focus.x, y: focus.y + step },
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    set(next);
  };
  const dot: CSSProperties = {
    position: "absolute",
    left: `${focus.x}%`,
    top: `${focus.y}%`,
    width: 22,
    height: 22,
    marginLeft: -11,
    marginTop: -11,
    borderRadius: 9999,
    border: "3px solid #fff",
    boxShadow: "0 0 0 1.5px rgb(0 0 0 / 0.55), 0 2px 6px rgb(0 0 0 / 0.35)",
    background: "var(--color-brand)",
    pointerEvents: "none",
  };
  return (
    <div className="flex flex-col gap-2" data-focus-picker="">
      <span className="text-sm font-medium">{w.focus}</span>
      <div
        ref={frame}
        role="group"
        tabIndex={0}
        aria-label={fillWords(w.focusLabel, focus)}
        onKeyDown={keys}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
          at(event);
        }}
        onPointerMove={(event) => dragging && at(event)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        style={{ position: "relative", width: "100%", maxWidth: frameWidth, aspectRatio: `${picture.width} / ${picture.height}`, cursor: "crosshair", touchAction: "none", borderRadius: 8, overflow: "hidden" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the owner's picture, whole, to point at */}
        <img src={picture.url} alt="" draggable={false} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />
        <span aria-hidden style={dot} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted">{fillWords(w.focusAt, focus)}</span>
        {picture.focus && (
          <button type="button" className={SECONDARY} onClick={() => onChange(undefined)}>
            {w.centre}
          </button>
        )}
      </div>
      <p className="text-xs text-muted">{w.focusHint}</p>
    </div>
  );
}

/** A small picture beside a size's words, as the page shows it there. */
function Thumb({ picture }: { picture: Picture }) {
  const position = picture.focus ? `${picture.focus.x}% ${picture.focus.y}%` : undefined;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the owner's picture, small
    <img src={picture.url} alt="" style={{ width: 56, height: 56, objectFit: "cover", objectPosition: position, borderRadius: 8, flex: "none" }} />
  );
}

/**
 * One smaller size's picture (D971): the one it shows (its own, or a larger size's), a picture of its own to choose, and with one its
 * focal point (where it is cut) and the way back to the larger screens' picture.
 */
function SizeSlot({
  size,
  main,
  atSize,
  upload,
  cut,
  open,
  onAtSize,
}: {
  size: SmallerSize;
  main: Picture;
  atSize: PicturesAt | undefined;
  upload: Upload | null;
  cut: boolean;
  /** Its focal point shown (the size being edited, or a phone's picture of its own at Extra large). */
  open: boolean;
  onAtSize: (at: PicturesAt | undefined) => void;
}) {
  const w = useBuilderPanelText().pictureSizes;
  const own = atSize?.[size];
  const from = shownFrom(atSize, size);
  const shown: Picture = from === "xl" ? main : (atSize?.[from] ?? main);
  const write = (picture: PictureAt | undefined) => {
    const next: PicturesAt = { ...atSize };
    if (picture) next[size] = picture;
    else delete next[size];
    onAtSize(Object.keys(next).length > 0 ? next : undefined);
  };
  return (
    <div className="flex flex-col gap-3 rounded-panel border border-line p-3" data-picture-size={size}>
      <div className="flex flex-wrap items-center gap-3">
        <Thumb picture={shown} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-medium">{size === "sm" ? w.phones : fillWords(w.onSize, { size: w.sizes[size] })}</span>
          <span className="text-xs text-muted">{own ? w.own : from === "xl" ? w.same : fillWords(w.sameAs, { size: w.sizes[from as SmallerSize] })}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ImageUploadButton
          upload={upload}
          label={own ? w.change : w.choose}
          current={own ?? null}
          onUploaded={(uploaded) => write({ url: uploaded.url, width: uploaded.width, height: uploaded.height })}
        />
        {own && (
          <button type="button" className={SECONDARY} onClick={() => write(undefined)}>
            {w.useLarger}
          </button>
        )}
      </div>
      {own && cut && open && <FocusPicker picture={own} onChange={(focus) => write({ url: own.url, width: own.width, height: own.height, ...(focus ? { focus } : {}) })} />}
      {!own && size === "sm" && <p className="text-xs text-muted">{w.phonesHint}</p>}
    </div>
  );
}

/**
 * A picture's focal point and its pictures by screen size (D971), under a picture background's fields and a picture component's
 * picture. At Extra large (Homer's): the main picture's focal point, then a phone's picture; tablets and large screens one press away
 * (Lisa's). At a smaller size the builder is at: that size's picture, its own or the one it takes from a larger size. `cut`: the
 * picture is cut to fit (a background always, a component with a shape), so a focal point means something.
 */
export function PictureSizes({
  main,
  atSize,
  upload,
  cut,
  onFocus,
  onAtSize,
}: {
  main: Picture;
  atSize: PicturesAt | undefined;
  upload: Upload | null;
  cut: boolean;
  onFocus: (focus: Focus | undefined) => void;
  onAtSize: (at: PicturesAt | undefined) => void;
}) {
  const w = useBuilderPanelText().pictureSizes;
  const { size } = useSizeEdit();
  const [more, setMore] = useState(Boolean(atSize?.md || atSize?.lg));
  if (size !== "xl") return <SizeSlot size={size} main={main} atSize={atSize} upload={upload} cut={cut} open onAtSize={onAtSize} />;
  return (
    <div className="flex flex-col gap-4" data-picture-sizes="">
      {cut && <FocusPicker picture={main} onChange={onFocus} />}
      <SizeSlot size="sm" main={main} atSize={atSize} upload={upload} cut={cut} open onAtSize={onAtSize} />
      {more ? (
        <>
          <SizeSlot size="md" main={main} atSize={atSize} upload={upload} cut={cut} open={false} onAtSize={onAtSize} />
          <SizeSlot size="lg" main={main} atSize={atSize} upload={upload} cut={cut} open={false} onAtSize={onAtSize} />
        </>
      ) : (
        <button type="button" className={`${SECONDARY} self-start`} onClick={() => setMore(true)}>
          {w.more}
        </button>
      )}
    </div>
  );
}
