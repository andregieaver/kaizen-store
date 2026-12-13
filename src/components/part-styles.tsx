import { DEFAULT_BREAKPOINTS, type Breakpoints } from "@/lib/breakpoints";
import type { PageBlock, PageRow } from "@/lib/page-content";
import { breakpointClassCss, hasMoreMotion, hasScrollPath, hasStates, partCss } from "@/lib/part-css";
import { breakpointsFor } from "@/server/breakpoints";

/** A short name for a stylesheet's text, so the same rules are one stylesheet to React wherever they are drawn. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}${text.length.toString(36)}`;
}

type Drawn = { rows?: PageRow[]; blocks?: PageBlock[] };

/** The rules as a stylesheet in the head, with the page's other styles (each set once, however often it is drawn). */
function Sheet({ rows = [], blocks = [], breakpoints }: Drawn & { breakpoints: Breakpoints }) {
  const css = partCss(rows, "site", breakpoints, "media", blocks);
  if (!css) return null;
  return (
    <style href={`kz-parts-${hash(css)}`} precedence="parts">
      {css}
    </style>
  );
}

/**
 * The breakpoint classes (D179 phase 3, `BREAKPOINT_CLASSES`) at these screen sizes: components' own layout (field loops,
 * custom fields, plans, tabs, testimonials, the listing, the gallery, the standard header) from a size up. One sheet per
 * set of sizes, however often it is drawn.
 */
export function BreakpointSheet({ breakpoints }: { breakpoints: Breakpoints }) {
  const css = breakpointClassCss(breakpoints, "media");
  return (
    <style href={`kz-bp-${hash(css)}`} precedence="parts">
      {css}
    </style>
  );
}

/** A store's: its theme's screen sizes, read from the cached store. */
async function StoreSheet({ owner, ...drawn }: Drawn & { owner: string }) {
  const breakpoints = await breakpointsFor(owner);
  return <Sheet {...drawn} breakpoints={breakpoints} />;
}

/**
 * The breakpoint classes for site rows drawn where no site layout draws them: an admin preview. On the site the layout draws the
 * sheet once (StoreThemeStyles); the builder's canvas has its own (CanvasPartStyles).
 */
export async function PreviewBreakpoints({ owner }: { owner: string | null }) {
  return <BreakpointSheet breakpoints={await breakpointsFor(owner)} />;
}

/**
 * The part stylesheet of rows on the site (D179, `src/lib/part-css.ts`): what their settings say at each of the screen
 * sizes, a store's own (its theme) or Kaizen's (the defaults). Every place that draws rows draws this beside them
 * (`PageRowView`), and a listing its grid's (`blocks`). The breakpoint classes are not drawn here: the site's layout draws them once
 * (`StoreThemeStyles`), and an admin preview draws `PreviewBreakpoints`.
 */
export function PartStyles({ owner, ...drawn }: Drawn & { owner: string | null }) {
  return (
    <>
      {owner ? <StoreSheet owner={owner} {...drawn} /> : <Sheet {...drawn} breakpoints={DEFAULT_BREAKPOINTS} />}
      {hasScrollPath(drawn.rows, drawn.blocks) && <PathSheet />}
      {hasMoreMotion(drawn.rows, drawn.blocks) && <MoreSheet />}
      {hasStates(drawn.rows, drawn.blocks) && <StateSheet />}
    </>
  );
}

/** A scroll path's rules (D961, `PATH_CSS`), loaded only where a page has a path, so no other page's server code reaches them. */
async function PathSheet() {
  const { PATH_CSS } = await import("@/lib/motion-path-css");
  return (
    <style href="kz-path" precedence="parts">
      {PATH_CSS}
    </style>
  );
}

/** The rules of the scroll effects of D962 (`MORE_CSS`), loaded only where a page has one, as a path's are. */
async function MoreSheet() {
  const { MORE_CSS } = await import("@/lib/motion-more-css");
  return (
    <style href="kz-more" precedence="parts">
      {MORE_CSS}
    </style>
  );
}

/** A page a card opens: its picture (`kzg`) and heading (`kzh`) are where the card's move into it (D973, `MOVE_TARGET_CSS`). */
export async function MoveTargets() {
  const { MOVE_TARGET_CSS } = await import("@/lib/page-move");
  return (
    <style href="kz-move-targets" precedence="parts">
      {MOVE_TARGET_CSS}
    </style>
  );
}

/** The rules of parts hidden until a click shows them and of parts a click acts on (D966, `STATE_CSS`), loaded only where a page has one. */
async function StateSheet() {
  const { STATE_CSS } = await import("@/lib/part-states-css");
  return (
    <style href="kz-states" precedence="parts">
      {STATE_CSS}
    </style>
  );
}
