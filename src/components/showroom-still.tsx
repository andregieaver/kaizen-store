import type { CSSProperties } from "react";

import { isDrawing, mixColours, stillFrame, stillOf, STILL_WORKS, type ShowroomWork } from "@/lib/showroom";
import type { ShowroomLook } from "@/lib/showroom-choices";

/**
 * One work on a still picture: its picture's address, its shape where it is known, who it is for in a store that sells to both, whether
 * it hangs without a frame, the frame that suits it where each work has its own (D1080), and whether it is sold (D1052).
 */
export type StillWork = { key: string; url: string; aspect: number | null; only?: string; bare?: boolean; frame?: ShowroomWork["frame"]; sold?: boolean };

/**
 * A still picture of a showroom (D1047), drawn in HTML: a wall in the room's own colours with the first works hung on it, their frames and
 * the lamps' pools as the look says, over a band of the floor. It stands on the page where the room opens (`ShowroomDoor`, where a press
 * on it enters) and on the builder's canvas, so an owner sees the look they chose without loading 3D. Hook-free. It says nothing to a
 * screen reader: the works are in the list under it, and Enter is a button of its own. Each picture keeps its own shape, so a work is
 * never cut or stretched, and a drawing, which may say no size of its own, is given a spot to fill (`data-drawn`); `showroom-css.ts` has
 * the rest. A work that is sold has its sticker on the wall under it (D1052).
 */
export function ShowroomStill({
  look,
  works,
  sticker,
  eager = false,
  onEnter,
}: {
  look: ShowroomLook | undefined;
  works: readonly StillWork[];
  /** What a sold work's sticker says; without it no work shows one. */
  sticker?: string | null;
  /** It may be on the first screen: its pictures load at once. */
  eager?: boolean;
  /** A press on the picture enters the room; without it the picture is only a picture. */
  onEnter?: () => void;
}) {
  const still = stillOf(look);
  const style = {
    "--kfs-wall": still.wall,
    "--kfs-floor": still.floor,
    "--kfs-far": mixColours(still.floor, "#000000", 0.22),
    "--kfs-frame": still.frame,
    "--kfs-pool": still.pool,
    "--kfs-lamp": still.lamp,
  } as CSSProperties;
  const picture = (
    <>
      <span className="kfs-wall">
        {works.slice(0, STILL_WORKS).map((work, n) => (
          <span
            key={work.key}
            className={work.only ? `kfs-spot ${work.only}` : "kfs-spot"}
            data-drawn={isDrawing(work.url) ? "" : undefined}
            data-bare={work.bare || still.frameless || work.frame === "canvas" ? "" : undefined}
            style={still.frames && ({ "--kfs-frame": (work.frame && stillFrame(work.frame)) ?? still.frames[n % still.frames.length] } as CSSProperties)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own picture in its own shape, the file the list under it shows */}
            <img
              src={work.url}
              alt=""
              loading={eager ? "eager" : "lazy"}
              decoding="async"
              draggable={false}
              {...(work.aspect ? { width: Math.round(600 * work.aspect), height: 600 } : {})}
            />
            {work.sold && sticker && <span className="kfs-sticker">{sticker}</span>}
          </span>
        ))}
      </span>
      <span className="kfs-floor" />
    </>
  );
  const mount = still.mount ? "" : undefined;
  return onEnter ? (
    <button type="button" className="kfs-still" style={style} data-mount={mount} tabIndex={-1} aria-hidden="true" onClick={onEnter}>
      {picture}
    </button>
  ) : (
    <div className="kfs-still" style={style} data-mount={mount} aria-hidden="true">
      {picture}
    </div>
  );
}
