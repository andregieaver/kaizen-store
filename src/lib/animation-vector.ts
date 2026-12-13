/**
 * Lottie, Rive and Spline in the Animation component (D972): how a chosen file is told apart, sized and made safe, how a Spline
 * address is read, and how far a scroll-played timeline has gone. Pure: the builder's upload and the site's player use these; the
 * page model needs only `animation-model.ts`.
 */

import { ANIMATION_STILL_MAX } from "./animation";
import { ANIMATION_SIDE_MIN, VECTOR_PLAYS, type VectorKind, type VectorPlay } from "./animation-model";

/** A vector's longer side as kept: what a page's pictures are kept at (`ANIMATION_STILL_MAX`), so it is sized as one. */
export const VECTOR_SIDE = ANIMATION_STILL_MAX;

/** What the owner may choose, by name: Lottie's two files and Rive's. */
export const VECTOR_FILE_ACCEPT = [".json", ".lottie", ".riv"] as const;

/** How each stored file is kept in Storage (`page-videos`, D972), by its extension: a `.lottie` is stored as the JSON inside it. */
export const VECTOR_STORED_TYPES = { json: "application/json", riv: "application/octet-stream" } as const;
export type VectorExtension = keyof typeof VECTOR_STORED_TYPES;

/** What a chosen file is, by its name: a Lottie, a packed Lottie (`.lottie`, a zip) or a Rive; null for anything else. */
export function vectorFileKind(name: string): "lottie" | "dotlottie" | "rive" | null {
  const extension = /\.([a-z]+)$/i.exec(name.trim())?.[1]?.toLowerCase();
  return extension === "json" ? "lottie" : extension === "lottie" ? "dotlottie" : extension === "riv" ? "rive" : null;
}

/** A vector's kept size: its own shape, `VECTOR_SIDE` on its longer side. Null for a shape it cannot have. */
export function vectorSize(width: number, height: number): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return null;
  const scale = VECTOR_SIDE / Math.max(width, height);
  return { width: Math.max(ANIMATION_SIDE_MIN, Math.round(width * scale)), height: Math.max(ANIMATION_SIDE_MIN, Math.round(height * scale)) };
}

/**
 * A Lottie document's size, or null when it is not one: Lottie's own fields (frame rate, first and last frame, width, height and
 * layers), which every exporter writes.
 */
export function lottieSize(doc: unknown): { width: number; height: number } | null {
  if (!doc || typeof doc !== "object") return null;
  const { fr, ip, op, w, h, layers } = doc as Record<string, unknown>;
  if (typeof fr !== "number" || typeof ip !== "number" || typeof op !== "number" || !Array.isArray(layers)) return null;
  if (typeof w !== "number" || typeof h !== "number" || !(op > ip)) return null;
  return vectorSize(w, h);
}

/** A Spline scene's public address as the frame loads it, or null when it is not one (`https://my.spline.design/{name}`). */
export function splineFrameUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "my.spline.design" || url.username || url.password || url.port) return null;
  const name = url.pathname.split("/").filter(Boolean);
  if (name.length !== 1 || !/^[A-Za-z0-9_-]{1,200}$/.test(name[0])) return null;
  return `https://my.spline.design/${name[0]}/`;
}

/** The ways a kind plays: a Rive file answers the pointer through its own state machine, and a Spline scene plays as its file says. */
export const vectorPlays = (kind: VectorKind): readonly VectorPlay[] => (kind === "spline" ? [] : kind === "rive" ? ["view", "scroll"] : VECTOR_PLAYS);

/**
 * How far an animation is through its crossing of the screen, from 0 as its top comes up from the bottom to 1 as its bottom leaves at
 * the top: what a scroll-played timeline follows.
 */
export function scrollShare(box: { top: number; height: number }, screenHeight: number): number {
  const path = screenHeight + box.height;
  if (!(path > 0)) return 0;
  return Math.min(1, Math.max(0, (screenHeight - box.top) / path));
}

/**
 * A Lottie document made safe to store (D972): it draws only what is inside it. A picture it names by address (`u` and `p`, which a
 * player fetches from wherever they point) is emptied, so a visitor's browser loads nothing from another site; a picture packed inside
 * it stays when it is a picture (`data:image/`). A font's address (`fPath`) is dropped: the text draws in the font the browser has.
 */
export function lottieSafe(doc: unknown): unknown {
  if (!doc || typeof doc !== "object") return doc;
  const { assets, fonts } = doc as { assets?: unknown; fonts?: { list?: unknown } };
  if (Array.isArray(assets)) {
    for (const asset of assets) {
      if (!asset || typeof asset !== "object" || !("p" in asset)) continue;
      const picture = asset as { p?: unknown; u?: unknown; e?: unknown };
      const packed = picture.e === 1 && typeof picture.p === "string" && picture.p.startsWith("data:image/");
      if (!packed) {
        picture.p = "";
        picture.u = "";
        picture.e = 1;
      }
    }
  }
  if (fonts && Array.isArray(fonts.list)) {
    for (const font of fonts.list) if (font && typeof font === "object") delete (font as { fPath?: unknown }).fPath;
  }
  return doc;
}
