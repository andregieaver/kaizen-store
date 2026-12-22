/**
 * What the page model and the server check of an Animation (D538, D972): its smallest side, what can play in it and when, and how
 * large a file may be. A leaf with no imports, so a page or a server entry that only reads or checks content carries these few lines,
 * not the player's or the maker's code (`animation.ts`, `animation-vector.ts`; `route-load.graph.scan.test.ts`).
 */

/** An animation's picture is at least this many pixels each way. */
export const ANIMATION_SIDE_MIN = 16;

/**
 * A Lottie or Rive file, or a Spline scene (D972): what an Animation plays in place of the see-through video, drawn by its own
 * player in the visitor's browser. A Lottie (a `.json`, or a `.lottie` the owner's browser unpacks to one) and a Rive (`.riv`) are
 * the owner's uploaded files, played from the store's own storage by players served from the site itself, so they start by
 * themselves; a Spline scene is Spline's own viewer at its public address, loaded only when the visitor presses (it comes from
 * another company, as a YouTube video does). Its size is its shape: vectors draw sharp at any size, so it is kept as
 * `VECTOR_SIDE` (`animation-vector.ts`) on its longer side and sized and placed as a picture of that size.
 */
export const VECTOR_KINDS = ["lottie", "rive", "spline"] as const;
export type VectorKind = (typeof VECTOR_KINDS)[number];
export type AnimationVector = {
  kind: VectorKind;
  /** The uploaded file; a Spline scene's public address (`https://my.spline.design/…`). */
  url: string;
  width: number;
  height: number;
  /** A Rive file's state machine to run; its first, else its first timeline, unless named. */
  stateMachine?: string;
};

/**
 * When a Lottie or Rive plays (D972): when it comes into view (D538's way, and the default), while the pointer is over it (backwards
 * again when it leaves), when it is pressed (and back on the next press), or with the scroll, its timeline following the page as it
 * crosses the screen. A Rive file only comes into view or follows the scroll: its state machine answers the pointer itself. A Spline
 * scene plays as its own file says.
 */
export const VECTOR_PLAYS = ["view", "hover", "click", "scroll"] as const;
export type VectorPlay = (typeof VECTOR_PLAYS)[number];

/** A Lottie or Rive file is small: a larger one is a film. The server holds an upload to it (`startVectorUpload()`), so it is here. */
export const VECTOR_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** A Spline scene's address as it is kept: Spline's own viewer, one scene, nothing else (`splineFrameUrl()` writes it). */
export const SPLINE_SCENE = /^https:\/\/my\.spline\.design\/[\w-]{1,200}\/$/;
