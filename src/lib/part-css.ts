import { SIZES, SMALLER_SIZES, breakpointQueries, sizeRuns, sizesQuery, type Breakpoints, type QueryMode, type Size } from "./breakpoints";
import {
  ROW_LAYOUTS,
  ROW_PADDING,
  shadowCss,
  columnLines,
  animationDisplaySize,
  beforeAfterDisplaySize,
  hasPictureBox,
  imageDisplaySize,
  rowLayouts,
  type Border,
  type PageBlock,
  type PageColumn,
  type PageRow,
  type PartBase,
  type SiteBlock,
  type Sides,
  type Spacing,
  type VerticalAlign,
  columnsAsRow,
  isDualHeading,
  withChildren,
  withParts,
} from "./page-content";
import { carouselAnywhere, carouselAt, hiddenAt, neverStacks, spacingAt, stackAt, valueAt } from "./responsive";
import { areaCss, areaOn, fluidSize, GRID_CELL, isGridRow, pictureMark, pictureSizeAt, type PicturesAt } from "./part-styles";
import { sizesWhere, type SwitcherLook } from "./language-switch";
import { gridListStyle, named, perSize, type Decl, type ElementStyle, type PartRule } from "./grid-list-style";
import { snapAttribute } from "./carousel-settings";
import { showroomList } from "./showroom-choices";
import { colourCss } from "./colour";
import { shiftHue } from "./hue";
import { brandColumns } from "./brands";
import { galleryColumns } from "./gallery";
import { INNER_KEYS, INNER_SELECTORS, type ThemedBlock } from "./theme-elements";
import type { PartMotion, StateLook } from "./motion";
import type { Shadow } from "./grid-view";
import { colourCssAt, familyClassOf, familyStack, headingDefaultSize, textRoles, typographyAt, typographyDecl, typographyValueAt, type TextRole } from "./typography";

/**
 * The part stylesheet (D179, `docs/responsive-editing.md` 3): every setting of a row, column or block that can differ by
 * screen size is drawn by rules of a class of its own, written once per row with the store's screen sizes (media
 * queries on the site, container queries on the builder's canvas). Settings that never vary stay where they were.
 *
 * Two kinds of rule keep the cascade as it was, so owners' CSS (D100) and the page replicator's `#id` rules (D150) win
 * exactly where they did:
 *
 * - what was an inline style (spacing, borders, corners, shadows, colours, a picture's width) is `:where(.class) { …
 *   !important }`: like an inline style it beats every normal rule, and every important rule of the page beats it, as
 *   they beat an inline style;
 * - what was a Tailwind class (how columns stack, a grid's columns, alignment, what is hidden on phones) is
 *   `:where(.class) { … }` outside any layer: like a utility it gives way to any rule of the page with a selector of its
 *   own, and it beats the remaining utilities (unlayered rules beat layered ones).
 *
 * A part's rule class is named by a hash of what it says (`kzr-…`), so the same id on two pages (a copied page, an A/B
 * version, a page kept hidden after client navigation) can never take the other's rules; `kz-{id}` is the part's stable
 * hook for owners. Pure: the site, the canvas and tests use it alike.
 */

export { gridListStyle, type ElementStyle, type PartRule } from "./grid-list-style";

export type PartsMode = "site" | "canvas";


// ---------------------------------------------------------------------------
// Declarations
// ---------------------------------------------------------------------------

const SIDES = ["top", "right", "bottom", "left"] as const;

/** Margin and padding as declarations, only the sides that have some (as `spacingStyle()`). */
function spacingDecl(spacing: Spacing, dropMargin = false): Decl {
  const out: Decl = {};
  for (const kind of ["margin", "padding"] as const) {
    if (kind === "margin" && dropMargin) continue;
    const sides: Sides | undefined = spacing[kind];
    if (!sides) continue;
    for (const side of SIDES) if (kind === "margin" ? sides[side] !== 0 : sides[side] > 0) out[`${kind}-${side}`] = `${sides[side]}px`;
  }
  return out;
}

/**
 * A part's margin and padding at a size (as `spacingDecl()`, `padding` where none is set: a row's). Where its sizes scale with the
 * screen (D970), each side whose phone and computer values differ slides between them, at every size.
 */
function spacingDeclAt(part: PartBase, size: Size, padding?: Sides, dropMargin = false): Decl {
  const at = (s: Size): Spacing => {
    const spacing = spacingAt(part, s);
    return padding ? { ...spacing, padding: spacing.padding ?? padding } : spacing;
  };
  const out = spacingDecl(at(size), dropMargin);
  if (!part.fluid) return out;
  const [small, large] = [at("sm"), at("xl")];
  for (const kind of ["margin", "padding"] as const) {
    if (kind === "margin" && dropMargin) continue;
    for (const side of SIDES) {
      const [phone, computer] = [small[kind]?.[side] ?? 0, large[kind]?.[side] ?? 0];
      if (phone !== computer) out[`${kind}-${side}`] = fluidSize(phone, computer, "px");
    }
  }
  return out;
}

/** A border, rounded corners and a shadow as declarations (as `frameStyle()`). */
function frameDecl(border: Border | null | undefined, radius: number | undefined, shadow: PartBase["shadow"] | null, shadowOpacity?: number): Decl {
  const out: Decl = {};
  if (border) {
    out["border-style"] = border.style;
    out["border-color"] = border.color;
    for (const side of SIDES) out[`border-${side}-width`] = `${border.width[side]}px`;
  }
  if (radius) out["border-radius"] = `${radius}px`;
  if (shadow) out["box-shadow"] = shadowCss(shadow, shadowOpacity);
  return out;
}

const frameAt = (part: PartBase, size: Size): Decl =>
  frameDecl(valueAt(part, "border", size), valueAt(part, "radius", size), valueAt(part, "shadow", size), valueAt(part, "shadowOpacity", size));

/** A row's or column's colour, see-through with an opacity, and what is behind it blurred (D86), at a size. */
function colorDecl(part: PageRow | PageColumn, size: Size): Decl {
  const background = valueAt(part, "background", size);
  const blur = valueAt(part, "backdropBlur", size);
  const out: Decl = {};
  if (background?.type === "color") {
    // Its hue turned with the rest of the background's colours (D534).
    out["background-color"] = colourCss(shiftHue(background.color, part.backgroundHue), background.opacity);
  }
  if (blur && (!background || background.type === "color")) {
    out["backdrop-filter"] = `blur(${blur}px)`;
    out["-webkit-backdrop-filter"] = `blur(${blur}px)`;
  }
  return out;
}

/**
 * A part's pictures by screen size (D971): each picture (`data-kz-pic`, `pictureMark()`) left out at the sizes another of them is
 * for. A picture left out so is not loaded: they are all lazy (`BaseBackground`, the image block).
 */
function pictureRules(partId: string, at: PicturesAt | undefined): PartRule[] {
  if (!at) return [];
  const own = ["xl" as const, ...SMALLER_SIZES.filter((size) => at[size])];
  if (own.length === 1) return [];
  return own.flatMap((picture): PartRule[] => {
    const hidden = SIZES.filter((size) => pictureSizeAt(at, size) !== picture);
    return hidden.length > 0 ? [{ selector: `& [data-kz-pic="${pictureMark(partId, picture)}"]`, important: false, where: false, only: hidden, decl: { display: "none" } }] : [];
  });
}

/** A row's or column's background pictures by size (D971). */
const backgroundPictureRules = (part: PageRow | PageColumn): PartRule[] => (part.background?.type === "image" ? pictureRules(part.id, part.background.atSize) : []);

/** On the site, a part left out at the sizes it is hidden at (D179 4: `visibility.hideAt`); the canvas shows it (`canvasHiddenCss()`). */
function hiddenRules(part: PartBase, mode: PartsMode): PartRule[] {
  const hidden = mode === "site" ? SIZES.filter((size) => hiddenAt(part, size)) : [];
  return hidden.length > 0 ? [{ selector: "&", important: false, where: true, only: hidden, decl: { display: "none" } }] : [];
}


// ---------------------------------------------------------------------------
// Naming
// ---------------------------------------------------------------------------


/** A part's stable class (D179): its id, for owners' CSS; always there, on the site and the canvas. */
export const partClass = (part: { id: string }): string => `kz-${part.id}`;

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

// As the classes they replace (`[justify-content:start]`, `items-start`, …).
const JUSTIFY: Record<VerticalAlign, string> = { top: "start", middle: "center", bottom: "end" };
const ITEMS: Record<VerticalAlign, string> = { top: "flex-start", middle: "center", bottom: "flex-end" };

// ---------------------------------------------------------------------------
// States (D966)
// ---------------------------------------------------------------------------

/** What a look changes, which the part eases between (with the hover timing of D206, `--kz-hover-dur` and `--kz-hover-ease`). */
const LOOK_PROPERTIES = "background-color,color,border-color,box-shadow,translate,scale,rotate,opacity,filter,transform";

/** A look's declarations: its colours, shadow and moves; what it leaves out stays as it is. */
export function lookDecl(look: StateLook): Decl {
  const out: Decl = {};
  if (look.background) out["background-color"] = look.background;
  if (look.color) out.color = look.color;
  if (look.border) out["border-color"] = look.border;
  if (look.shadow) out["box-shadow"] = shadowCss(look.shadow as Shadow);
  if (look.x || look.y) out.translate = `${look.x ?? 0}px ${look.y ?? 0}px`;
  if (look.scale !== undefined && look.scale !== 100) out.scale = String(look.scale / 100);
  if (look.rotate) out.rotate = `${look.rotate}deg`;
  if (look.opacity !== undefined && look.opacity !== 100) out.opacity = String(look.opacity / 100);
  if (look.blur) out.filter = `blur(${look.blur}px)`;
  return out;
}

/**
 * A part's looks while pointed at (or while the keyboard is on something it holds) and while switched on (`[data-kz-on]`, set by
 * the click script, D966), at every size: important, as the part's own colours are, and named by its class, so they win over them;
 * switched on wins over pointed at. The part eases between its looks.
 */
export function stateRules(motion: PartMotion | undefined): PartRule[] {
  const states = motion?.states;
  const hover = states?.hover ? lookDecl(states.hover) : {};
  const on = states?.on ? lookDecl(states.on) : {};
  if (Object.keys(hover).length === 0 && Object.keys(on).length === 0) return [];
  const always = (decl: Decl) => perSize(() => decl);
  return [
    {
      selector: "&",
      important: false,
      where: false,
      sizes: always({
        "transition-property": LOOK_PROPERTIES,
        "transition-duration": "var(--kz-hover-dur,.3s)",
        "transition-timing-function": "var(--kz-hover-ease,ease)",
      }),
    },
    { selector: "&:is(:hover,:has(:focus-visible))", important: true, where: false, sizes: always(hover) },
    { selector: "&[data-kz-on]", important: true, where: false, sizes: always(on) },
  ];
}

/** Whether a part of these rows or blocks has states or a click (D966): then the page carries the state sheet (`STATE_CSS`), once. */
export function hasStates(rows: PageRow[] = [], blocks: PageBlock[] = []): boolean {
  return allParts(rows, blocks).some((part) => Boolean(part.motion?.states || part.motion?.click));
}

/** A row's own box: its spacing (20 px of padding until set), frame and colour; inside a modal's panel (D121) the panel takes its margin and frame. */
export function rowStyle(row: PageRow, inPanel = false, mode: PartsMode = "site"): ElementStyle {
  return named([
    ...hiddenRules(row, inPanel ? "canvas" : mode),
    ...backgroundPictureRules(row),
    {
      selector: "&",
      important: true,
      where: true,
      sizes: perSize((size) => {
        return {
          ...spacingDeclAt(row, size, ROW_PADDING, inPanel),
          // At least this share of the screen's height (D184): with a fixed background, a window onto it.
          ...(valueAt(row, "height", size) ? { "min-height": `${valueAt(row, "height", size)}vh` } : {}),
          ...(inPanel ? {} : frameAt(row, size)),
          ...colorDecl(row, size),
        };
      }),
    },
    ...typographyRules(row),
    ...stateRules(row.motion),
  ]);
}

/** A modal's panel (D121): the row's border, rounded corners and shadow, which it clips its content to. */
export const panelStyle = (row: PageRow): ElementStyle =>
  named([{ selector: "&", important: true, where: true, sizes: perSize((size) => frameAt(row, size)) }], "-p");

/** A column's share of its row at a size: its own, else the layout's (0 is as wide as what it holds, D80). */
const trackOf = (width: number) => (width === 0 ? "minmax(0, max-content)" : `minmax(0, ${width}fr)`);

// ---------------------------------------------------------------------------
// A row's columns as a carousel (D1049)
// ---------------------------------------------------------------------------

/**
 * A row whose columns are a carousel (D1049): its columns in one row that scrolls sideways, as a content grid's tiles are (D155,
 * `Carousel`, `CarouselSettings`, `display` per screen size), so each column can be a card. Pure, shared with the browser; here, in a module every page already loads, so the site's entries reach no new file.
 */

/** How many columns a carousel shows at once where the row sets none: three on a computer, two on a tablet, one on a phone. */
export const ROW_IN_VIEW: Record<Size, number> = { xl: 3, lg: 3, md: 2, sm: 1 };

/**
 * Whether the row can be a carousel: no grid row (D969), no modal (D121). A row of several lines of columns (D187) is one track of every
 * column, line after line, where it is a carousel (its lines' boxes `display: contents` there).
 */
export const carouselFits = (row: Pick<PageRow, "tracks" | "at" | "modal">): boolean => !isGridRow(row) && !row.modal;

/** Whether the row's columns are a carousel at some size, and can be. */
export const rowCarousel = (row: PageRow): boolean => carouselFits(row) && carouselAnywhere(row);

/** Whether the row's columns are a carousel at a size, and can be. */
export const rowCarouselAt = (row: PageRow, size: Size): boolean => carouselFits(row) && carouselAt(row, size);

/** How many columns are in view at once at a size: the row's, else `ROW_IN_VIEW`. */
export const inViewAt = (row: PageRow, size: Size): number => valueAt(row, "inView", size) ?? ROW_IN_VIEW[size];

/**
 * The row's columns: one under another where it stacks (on Small unless set), else side by side in its layout's widths; the
 * last first where reversed at a size, whichever way they lie (a column keeps its own width, and its own order where it sets
 * one); 32 px apart unless set. A row of several lines of columns (D187) draws each line in a box of
 * its own, one under another: the box of a line is the grid, or the stack, as the row itself is when it has one line.
 */
export function rowGridStyle(row: PageRow): ElementStyle {
  const align = row.align ?? "top";
  const layouts = rowLayouts(row);
  const lines = columnLines(row);
  /** A grid row's tracks at a size (D969): none on a row of lines, which is every row but a grid row. */
  const tracksAt = (size: Size): number | undefined => valueAt(row, "tracks", size);
  const gapOf = (size: Size) => {
    const gap = valueAt(row, "gap", size);
    return gap === undefined ? "2rem" : `${gap}px`;
  };
  /** One line's columns, side by side in its layout's widths or stacked; on a grid of its own where the row is a grid row (D969). */
  const arrange = (out: Decl, size: Size, line: PageColumn[], widths: readonly number[]) => {
    const tracks = tracksAt(size);
    if (stackAt(row, size)) {
      out.display = "flex";
      out["flex-direction"] = valueAt(row, "reverse", size) ? "column-reverse" : "column";
    } else if (tracks) {
      out.display = "grid";
      out["grid-template-columns"] = `repeat(${tracks}, minmax(0, 1fr))`;
      out["grid-auto-rows"] = `minmax(${valueAt(row, "cellHeight", size) ?? GRID_CELL.default}px, auto)`;
      // A column without an area takes the first free cell, earlier holes filled.
      out["grid-auto-flow"] = "row dense";
      out["align-items"] = "stretch";
    } else {
      out.display = "grid";
      const tracks = line.map((column, i) => trackOf(valueAt(column, "width", size) ?? widths[i] ?? 1));
      // Side by side and reversed: the tracks go right to left with their columns, which the order rules below place.
      out["grid-template-columns"] = (valueAt(row, "reverse", size) ? [...tracks].reverse() : tracks).join(" ");
      out["align-items"] = row.equalHeight ? "stretch" : ITEMS[align];
    }
  };
  // A carousel at some sizes (D1049): the track's own rules (`base.css`, `[data-carousel-track]`) are beaten by naming the track too.
  const carousel = rowCarousel(row);
  const grid: PartRule = {
    selector: carousel ? "&[data-carousel-track]" : "&",
    important: false,
    where: !carousel,
    sizes: perSize((size) => {
      const out: Decl = { gap: gapOf(size) };
      if (carousel && rowCarouselAt(row, size)) {
        // One row that scrolls sideways, so many columns in view (the track's `--cols` reads `--grid-cols`).
        out.display = "flex";
        out["flex-direction"] = "row";
        out["--gap"] = gapOf(size);
        out["--grid-cols"] = String(inViewAt(row, size));
        out["align-items"] = row.equalHeight ? "stretch" : ITEMS[align];
        return out;
      }
      if (carousel) {
        // Not a carousel at this size: it lies still as the row would, its columns their own width.
        out["overflow-x"] = "visible";
        out["scroll-snap-type"] = "none";
      }
      if (lines.length > 1) {
        // The lines one under another (the last first where the row stacks reversed); each is arranged by its own rule below.
        out.display = "flex";
        out["flex-direction"] = stackAt(row, size) && valueAt(row, "reverse", size) ? "column-reverse" : "column";
        out["justify-content"] = JUSTIFY[align];
      } else {
        arrange(out, size, lines[0], ROW_LAYOUTS[layouts[0]].widths);
        if (stackAt(row, size)) out["justify-content"] = JUSTIFY[align];
      }
      return out;
    }),
  };
  // Where the carousel lies still (D1049): its columns keep their own size, as in any row, and its arrows and dots are hidden.
  const still = carousel ? SIZES.filter((size) => !rowCarouselAt(row, size)) : [];
  const stillRules: PartRule[] =
    still.length > 0
      ? [
          { selector: "&[data-carousel-track] > *", important: false, where: false, only: still, decl: { flex: "none" } },
          { selector: "& ~ [data-carousel-controls]", important: false, where: false, only: still, decl: { display: "none" } },
        ]
      : [];
  // A line's own box, in a row of several (D187); where the row is a carousel, no box: its columns are the track's tiles, line after line.
  const rolling = carousel ? SIZES.filter((size) => rowCarouselAt(row, size)) : [];
  const lineRules: PartRule[] =
    lines.length > 1
      ? lines.map((line, l) => ({
          selector: `& > :nth-child(${l + 1})`,
          important: false,
          where: true,
          sizes: perSize((size) => {
            if (rolling.includes(size)) return { display: "contents" };
            const out: Decl = { gap: gapOf(size) };
            arrange(out, size, line, ROW_LAYOUTS[layouts[l]].widths);
            return out;
          }),
        }))
      : [];
  // The tiles of a carousel of several lines: each column takes a tile's width and rests where the track's do (`base.css`, `[data-carousel-track] > *`).
  const snap = snapAttribute(row.carousel);
  const tileRules: PartRule[] =
    lines.length > 1 && rolling.length > 0
      ? [
          {
            selector: "&[data-carousel-track] > * > *",
            important: false,
            where: false,
            only: rolling,
            decl: {
              flex: "0 0 calc((100% - (var(--cols) - 1 + var(--peek, 0)) * var(--gap, 0px)) / (var(--cols) + var(--peek, 0)))",
              "scroll-snap-align": snap === "center" ? "center" : "start",
            },
          },
        ]
      : [];
  // A column's place among the others of its line, where set (D179), and a column that stays in view while the row scrolls past,
  // where the columns are side by side: it fits its content (a stretched column has nowhere to move) and rests under the header.
  const order: PartRule[] = lines.flatMap((line, l) =>
    line.map((column, i) => ({
      selector: lines.length > 1 ? `& > :nth-child(${l + 1}) > :nth-child(${i + 1})` : `& > :nth-child(${i + 1})`,
      important: false,
      where: true,
      sizes: perSize((size) => {
        const out: Decl = {};
        const value = valueAt(column, "order", size);
        // In a carousel of several lines a column's place in its line means nothing among the others: they keep the lines' order.
        if (lines.length > 1 && rowCarouselAt(row, size)) return out;
        if (value !== undefined) out.order = String(value);
        // Side by side and reversed: the last column first in its line.
        else if (!stackAt(row, size) && valueAt(row, "reverse", size)) out.order = String(line.length - 1 - i);
        // On a grid row: the column's area, kept on the grid, and its layer over the others (D969).
        const tracks = tracksAt(size);
        if (tracks && !stackAt(row, size)) {
          const area = valueAt(column, "area", size);
          if (area) Object.assign(out, areaCss(areaOn(area, tracks)));
          const layer = valueAt(column, "layer", size);
          if (layer) out["z-index"] = String(layer);
          // It fills its area, so the row's Column content places what it holds: at the top, the middle or the bottom.
          if (align !== "top" && !column.inline) out["justify-content"] = JUSTIFY[align];
        }
        if (valueAt(column, "sticky", size) && !stackAt(row, size) && !rowCarouselAt(row, size)) {
          out.position = "sticky";
          const top = valueAt(column, "stickyTop", size);
          out.top = top === undefined ? "var(--kz-sticky-top, 6rem)" : `${top}px`;
          out["align-self"] = "start";
        }
        return out;
      }),
    })),
  );
  return named([grid, ...stillRules, ...lineRules, ...tileRules, ...order], "-g");
}

/**
 * How wide a row's content may be where the row sets it (`contentMax`, per size): the content width the row's own element
 * takes in place of the theme's (a custom property the element's `max-w-(--content-width)` reads, as a picture's width is).
 * None where it sets none: the theme's (`ThemeSettings.layout`) applies.
 */
export function rowWidthStyle(row: PageRow): ElementStyle {
  return named(
    [
      {
        selector: "&",
        important: false,
        where: true,
        sizes: perSize((size) => {
          const width = valueAt(row, "contentMax", size);
          return width ? { "--content-width": `${width}px` } : ({} as Decl);
        }),
      },
    ],
    "-w",
  );
}

/** Whether a row's or column's corners clip a picture, video, gradient or layers (D534) behind it: rounded at some size. */
export const clipsAnywhere = (part: PageRow | PageColumn): boolean =>
  SIZES.some((size) => Boolean(valueAt(part, "radius", size))) &&
  (part.background?.type === "image" || part.background?.type === "video" || part.background?.type === "gradient" || Boolean(part.backgroundLayers?.length));

/** A side-by-side column's components keep to one line in a row that never stacks (D80). */
export const inlineNowrap = (row: PageRow): boolean => neverStacks(row);

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export function columnStyle(column: PageColumn, mode: PartsMode = "site"): ElementStyle {
  return named([
    ...hiddenRules(column, mode),
    ...backgroundPictureRules(column),
    {
      selector: "&",
      important: true,
      where: true,
      sizes: perSize((size) => ({ ...spacingDeclAt(column, size), ...frameAt(column, size), ...colorDecl(column, size) })),
    },
    // How tall it is at least, where set (per size; 0 at a smaller size takes a larger size's back).
    {
      selector: "&",
      important: false,
      where: true,
      sizes: perSize((size) => {
        const height = valueAt(column, "minHeight", size);
        return height === undefined ? ({} as Decl) : { "min-height": `${height}px` };
      }),
    },
    ...typographyRules(column),
    ...stateRules(column.motion),
  ]);
}

// ---------------------------------------------------------------------------
// Typography (D179 phase 3)
// ---------------------------------------------------------------------------

/** What keeps its own colour inside a component whose colour is the colour of all it draws: buttons and what is in them. */
const FLATTEN_KEEPS = "button, button *, .button-primary, .button-primary *, [data-button-frame], [data-button-frame] *";

/**
 * A kind of text's size where the part's sizes scale with the screen (D970): from its size on Small to its size on Extra large (a
 * heading's by its level where none is set), in pixels or rem; none where they are the same or are not lengths (per cent, em, vw).
 */
function fluidFont(part: PartBase & { level?: number }, role: TextRole, heading: boolean): string | undefined {
  if (!part.fluid) return undefined;
  const sizeOf = (size: Size): { value: number; unit: "px" | "rem" } | undefined => {
    const set = typographyValueAt(part, role, "size", size);
    if (set) return set.unit === "px" || set.unit === "rem" ? { value: set.value, unit: set.unit } : undefined;
    return heading ? { value: parseFloat(headingDefaultSize(part.level ?? 2, size)), unit: "rem" } : undefined;
  };
  const [phone, computer] = [sizeOf("sm"), sizeOf("xl")];
  if (!phone || !computer) return undefined;
  if (phone.unit === computer.unit) return phone.value === computer.value ? undefined : fluidSize(phone.value, computer.value, phone.unit);
  const px = (m: { value: number; unit: "px" | "rem" }) => (m.unit === "rem" ? m.value * 16 : m.value);
  return px(phone) === px(computer) ? undefined : fluidSize(px(phone), px(computer), "px");
}

/** The headings a family's class also sets (its stylesheet's `.kf-… :where(h1, …)`), which a family by size must set too. */
const HEADINGS = ":where(h1, h2, h3, h4, h5, h6)";

/**
 * A part's typography (`src/lib/typography.ts`), per kind of text, on the element each names: what was a Tailwind class
 * (a heading's size and weight, a title's size) is `:where()` outside any layer, beating the utilities and giving way to
 * any rule of the page, as before; a kind of text that must win over a site rule of its own (rich text's line height) is
 * written with the part's class. A heading's size by its level, where nothing sets one, is written here too, by the
 * store's screen sizes (Tailwind's `md:` before). Alignment of a part's text is on the part's own element, as it was. A
 * family is its stylesheet's class (`blockBox()`, a grid's titles), unless it differs by size or has no element of its
 * own: then a rule here, which beats the class.
 */
export function typographyRules(part: PartBase & { type?: string; part?: string; level?: number }): PartRule[] {
  const rules: PartRule[] = [];
  for (const def of textRoles(part)) {
    const sliding = fluidFont(part, def.role, part.type === "heading" && def.role === "text");
    rules.push({
      selector: def.selector,
      important: false,
      where: !def.strong,
      sizes: perSize((size) => {
        const settings = typographyAt(part, def.role, size);
        const decl = typographyDecl(settings);
        if (part.type === "heading" && def.role === "text" && !decl["font-size"]) decl["font-size"] = headingDefaultSize(part.level ?? 2, size);
        if (sliding) decl["font-size"] = sliding;
        if (def.align === "self" && settings.align) decl["text-align"] = settings.align;
        if (settings.gradient) {
          // A gradient fills the letters across the width of the words, not of the whole column: the element fits its text and sits
          // where the text is aligned.
          decl.width = "fit-content";
          decl["max-width"] = "100%";
          if (settings.align === "center") decl["margin-inline"] = "auto";
          else if (settings.align === "right") decl["margin-left"] = "auto";
        }
        return decl;
      }),
    });
    if (def.colour !== false) {
      // Its colour (D180): as an inline style was (a heading's and a button's text colour were), it beats every normal rule
      // and gives way to every important rule of the page; the part's text inherits a row's or column's.
      rules.push({
        selector: def.selector,
        important: true,
        where: true,
        sizes: perSize((size) => {
          const color = colourCssAt(part, def, size);
          return color ? { color } : ({} as Decl);
        }),
      });
    }
    if (def.flatten) {
      // A size set is the size of all the component draws: its pieces' own sizes give way to it.
      rules.push({
        selector: "& *",
        important: false,
        where: true,
        sizes: perSize((size) => (typographyValueAt(part, def.role, "size", size) ? { "font-size": "inherit" } : ({} as Decl))),
      });
      // A weight set is the weight of all it draws: its links and pieces carry weights of their own (`font-medium`), which
      // a weight inherited from the part would never beat.
      rules.push({
        selector: "& *",
        important: false,
        where: true,
        sizes: perSize((size) => (typographyValueAt(part, def.role, "weight", size) !== undefined ? { "font-weight": "inherit" } : ({} as Decl))),
      });
      // And a colour set is the colour of all it draws but its buttons, which keep theirs on their own fill.
      rules.push({
        selector: `& :not(${FLATTEN_KEEPS})`,
        important: true,
        where: true,
        sizes: perSize((size) => (colourCssAt(part, def, size) ? { color: "inherit" } : ({} as Decl))),
      });
    }
    if (part.type === "heading" && def.role === "text") {
      // A heading's weight is also written with the part's class, so no rule of the site's or the owner's with a weight of its own
      // for headings (`.font-heading`, `h1 { … }`, a family's stylesheet) can leave it lighter than the builder shows.
      rules.push({
        selector: def.selector,
        important: false,
        where: false,
        sizes: perSize((size) => {
          const weight = typographyValueAt(part, def.role, "weight", size);
          return weight === undefined ? ({} as Decl) : { "font-weight": String(weight) };
        }),
      });
    }
    if (def.selector === "&" && part.type !== undefined && part.type !== "row") {
      // A component's pieces that carry a weight class of their own (`font-medium`, `font-semibold`, `font-heading`) would never
      // take a weight inherited from the component; a weight set on it is theirs too. The kinds of text that have an element of
      // their own (titles, names, buttons) come later in the sheet and keep theirs.
      rules.push({
        selector: '& [class*="font-"]',
        important: false,
        where: true,
        sizes: perSize((size) => (typographyValueAt(part, def.role, "weight", size) !== undefined ? { "font-weight": "inherit" } : ({} as Decl))),
      });
    }
    if (part.type === "richText" && def.role === "text") {
      // The site's own weight for a rich text's headings (`.rich-text h2`) is a rule on the element, which a weight inherited
      // from the text would never beat: a weight set is theirs too.
      rules.push({
        selector: "& .rich-text :is(h1, h2, h3, h4, h5, h6)",
        important: false,
        where: false,
        sizes: perSize((size) => {
          const weight = typographyValueAt(part, def.role, "weight", size);
          return weight === undefined ? ({} as Decl) : { "font-weight": String(weight) };
        }),
      });
    }
    if (def.align === "box") {
      rules.push({
        selector: "&",
        important: false,
        where: true,
        sizes: perSize((size) => {
          const align = typographyValueAt(part, def.role, "align", size);
          return align ? { "text-align": align } : ({} as Decl);
        }),
      });
    }
    if (!familyClassOf(part, def) && SIZES.some((size) => typographyValueAt(part, def.role, "family", size))) {
      const own = def.selector.replaceAll("&", "&&");
      rules.push({
        selector: def.selector === "&" ? `${own}, ${own} ${HEADINGS}` : own,
        important: false,
        where: false,
        sizes: perSize((size) => {
          const family = typographyValueAt(part, def.role, "family", size);
          return family ? { "font-family": familyStack(family) } : ({} as Decl);
        }),
      });
    }
  }
  return rules;
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

/** A margin or padding the theme sets for an element inside a rich text: every side written, zero too, over the site's own spacing. */
function innerSpacing(spacing: Spacing): Decl {
  const out: Decl = {};
  for (const kind of ["margin", "padding"] as const) {
    const sides = spacing[kind];
    if (sides) for (const side of SIDES) out[`${kind}-${side}`] = `${sides[side]}px`;
  }
  return out;
}

/**
 * The theme's paragraphs, headings and lists inside a rich text (`themedRows()` lays them under the block as
 * `themeInner`): the element's text, spacing and frame by size, written with the rich text's own class so they win over
 * the site's `.rich-text` rules, and without what the block, its column or its row set themselves (left out already).
 */
function themeInnerRules(block: PageBlock): PartRule[] {
  const inner = (block as ThemedBlock).themeInner;
  if (block.type !== "richText" || !inner) return [];
  const rules: PartRule[] = [];
  for (const key of INNER_KEYS) {
    const element = inner[key];
    if (!element) continue;
    const selector = INNER_SELECTORS[key].replace("&", "& .rich-text");
    const text = (size: Size): Decl => {
      const settings = typographyAt(element, "text", size);
      const color = colourCssAt(element, { role: "text" }, size);
      return {
        ...typographyDecl(settings),
        ...(settings.family ? { "font-family": familyStack(settings.family) } : {}),
        ...(settings.align ? { "text-align": settings.align } : {}),
        ...(color ? { color } : {}),
      };
    };
    rules.push({
      selector,
      important: false,
      where: false,
      sizes: perSize((size) => ({ ...text(size), ...innerSpacing(spacingAt(element, size)), ...frameAt(element as PartBase, size) })),
    });
    // A list item holds a paragraph of its own, which the paragraph element would otherwise style: inside a list the list's text wins.
    if (key === "list") rules.push({ selector: "& .rich-text :is(ul, ol) p", important: false, where: false, sizes: perSize(text) });
  }
  return rules;
}

/** Related products' columns by size (D79) unless set: two on Small, four above. */
const RELATED_COLUMNS: Record<Size, number> = { xl: 4, lg: 4, md: 4, sm: 2 };

/** Where a picture narrower than its column sits (D151): auto margins, which text alignment cannot do to a box. */
const PICTURE_SIDE = { left: {}, center: { "margin-left": "auto", "margin-right": "auto" }, right: { "margin-left": "auto" } } as const;
const JUSTIFY_LINKS = { left: "flex-start", center: "center", right: "flex-end" } as const;

/** The class a menu's side-by-side links take their place along the line from (`MenuSection`). */
export const MENU_JUSTIFY_CLASS = "kz-menu-justify";

/**
 * Around a block: its spacing and frame (a button's frame is the button's own), a picture's width, related products'
 * columns; its alignment (a picture's place, a menu's links), what is hidden at a size on the site, and a dual button's
 * two one under another. A content grid's columns are its list's (`gridListStyle()`).
 */
export function blockStyle(block: PageBlock, mode: PartsMode): ElementStyle {
  const rules: PartRule[] = [];
  const picture = hasPictureBox(block);
  rules.push({
    selector: "&",
    important: true,
    where: true,
    sizes: perSize((size) => {
      const out: Decl = { ...spacingDeclAt(block, size), ...(block.type === "button" ? {} : frameAt(block, size)) };
      if (picture && (block.type === "image" || block.type === "beforeAfter" || block.type === "animation")) {
        const maxWidth = valueAt(block, "maxWidth", size) ?? undefined;
        const shown =
          block.type === "image"
            ? imageDisplaySize({ ...block, maxWidth })
            : block.type === "animation"
              ? animationDisplaySize({ ...block, maxWidth })
              : beforeAfterDisplaySize({ ...block, maxWidth });
        if (shown) out["--picture-width"] = `${shown.width}px`;
      }
      if (block.type === "product" && block.part === "related") out["--grid-cols"] = String(valueAt(block, "columns", size) ?? RELATED_COLUMNS[size]);
      return out;
    }),
  });
  if (block.type === "button") {
    rules.push({ selector: "& [data-button-frame]", important: true, where: true, sizes: perSize((size) => frameAt(block, size)) });
  }
  rules.push(...typographyRules(block));
  rules.push(...themeInnerRules(block));
  if (block.type === "image") rules.push(...pictureRules(block.id, block.atSize));
  // A component's Position (D48): a button, a menu, a picture, a site component (text alignment is typography, above).
  if ("align" in block || (block.at && SMALLER_SIZES.some((s) => block.at?.[s]?.align))) {
    rules.push({
      selector: "&",
      important: false,
      where: true,
      sizes: perSize((size) => {
        const align = valueAt(block, "align", size);
        if (!align) return {} as Decl;
        return { "text-align": align, ...(picture ? PICTURE_SIDE[align] : {}) } as Decl;
      }),
    });
    if (block.type === "menu") {
      rules.push({
        selector: `& .${MENU_JUSTIFY_CLASS}`,
        important: false,
        where: true,
        sizes: perSize((size) => {
          const align = valueAt(block, "align", size);
          return align ? { "justify-content": JUSTIFY_LINKS[align] } : ({} as Decl);
        }),
      });
    }
  }
  if (block.type === "site" && block.part === "menuButton") {
    // The phone menu button's Position (D573): to that end of its column, first or last in a column of components side by side
    // (a header's logo and button), so Right puts it after the logo; text alignment cannot move a button.
    rules.push({
      selector: "&",
      important: false,
      where: true,
      sizes: perSize((size) => {
        const align = valueAt(block, "align", size);
        if (align === "left") return { order: "-1", "margin-right": "auto" } as Decl;
        if (align === "right") return { order: "99", "margin-left": "auto" } as Decl;
        if (align === "center") return { "margin-inline": "auto" } as Decl;
        return {} as Decl;
      }),
    });
  }
  if (mode === "site") {
    // A site's phone menu button is for Small; a part set so is left out at its sizes, leaving no gap (D80).
    const hidden = block.type === "site" && block.part === "menuButton" ? (["xl", "lg", "md"] as Size[]) : SIZES.filter((size) => hiddenAt(block, size));
    if (hidden.length > 0) rules.push({ selector: "&", important: false, where: true, only: hidden, decl: { display: "none" } });
  }
  if (block.type === "testimonials") {
    // One column on Small, at most two on Medium, all from Large (D91), on the store's screen sizes; a carousel takes them too.
    const columns = block.columns ?? 3;
    const at: Record<Size, number> = { xl: columns, lg: columns, md: Math.min(2, columns), sm: 1 };
    rules.push({ selector: "& [data-testimonial-list]", important: false, where: true, sizes: perSize((size) => ({ "--grid-cols": String(at[size]) })) });
  }
  if (block.type === "gallery") {
    // Tiles in a row by screen size (D209): the owner's, else three, three on Medium, two on Small; a carousel's tiles in view.
    rules.push({ selector: "& [data-gallery]", important: false, where: true, sizes: perSize((size) => ({ "--grid-cols": String(galleryColumns(block, size)) })) });
  }
  if (block.type === "brands") {
    // Logos in a row by screen size (D204): the owner's, else five, four on Medium, two on Small.
    rules.push({ selector: "& [data-brands]", important: false, where: true, sizes: perSize((size) => ({ "--brand-cols": String(brandColumns(block, size)) })) });
  }
  if (block.type === "heading" && isDualHeading(block)) {
    // A dual heading's parts one under the other where it stacks (D425), else side by side on one line.
    const stacked = SIZES.filter((size) => valueAt(block, "stack", size) === true);
    if (stacked.length > 0) {
      rules.push({ selector: "& [data-kz-text]", important: false, where: true, only: stacked, decl: { display: "block" } });
    }
  }
  if (block.type === "dualButton") {
    const stacked = SIZES.filter((size) => valueAt(block, "stack", size) === true);
    if (stacked.length > 0) {
      rules.push({
        selector: "& [data-dual-buttons]",
        important: false,
        where: true,
        only: stacked,
        decl: { display: "flex", "flex-direction": "column", "align-items": "stretch" },
      });
    }
  }
  rules.push(...stateRules(block.motion));
  return named(rules);
}

/** What a screen reader still reads, hidden from sight (as Tailwind's `sr-only`). */
const READ_ONLY: Decl = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: "0",
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  "white-space": "nowrap",
  "border-width": "0",
};

/**
 * The language switcher (D479, `src/lib/language-switch.ts`): its list or its drop-down list, the list side by side or one under another,
 * each language's name, short code and flag, each at the sizes that ask for it. The list and the menu are both drawn; the one a size does
 * not use is not shown there (nor read). In the open menu each language keeps its name: only the list and the menu's button take the
 * short code or no words. The name a size does not show is still read, so every link keeps its name.
 */
export function languageSwitchStyle(block: SiteBlock): ElementStyle {
  const at = (test: (look: SwitcherLook) => boolean) => sizesWhere(block, test);
  const only = (selector: string, sizes: Size[], decl: Decl): PartRule => ({ selector, important: false, where: false, only: sizes, decl });
  const hide: Decl = { display: "none" };
  const shown = ["& [data-ls-list]", "& [data-ls-menu] > summary"];
  return named(
    [
      only("& [data-ls-list]", at((look) => look.layout === "dropdown"), hide),
      only("& [data-ls-menu]", at((look) => look.layout !== "dropdown"), hide),
      only("& [data-ls-list]", at((look) => look.layout === "column"), { "flex-direction": "column", "align-items": "flex-start" }),
      ...shown.flatMap((where) => [
        only(`${where} [data-ls-name]`, at((look) => look.text !== "name"), READ_ONLY),
        only(`${where} [data-ls-code]`, at((look) => look.text !== "code"), hide),
      ]),
      only("& [data-ls-flag]", at((look) => !look.flag), hide),
    ],
    "-s",
  );
}

/** Every rule of these blocks: their boxes, and a content grid's list. */
export function blockRules(blocks: PageBlock[], mode: PartsMode): PartRule[] {
  return blocks.flatMap((block) => [
    ...blockStyle(block, mode).rules,
    ...(block.type === "contentGrid" ? gridListStyle(block).rules : []),
    // A showroom lists the same works as a product grid (D1047, `showroomList()`): that list's columns and gap are rules as any grid's are.
    ...(block.type === "showroom" ? gridListStyle(showroomList(block, true, true)).rules : []),
    ...(block.type === "site" && block.part === "languages" ? languageSwitchStyle(block).rules : []),
    // A Columns component (D294): its columns laid out as a row's, and each column's own box (what they hold is in `blocks` too).
    ...(block.type === "columns" ? [...rowGridStyle(columnsAsRow(block)).rules, ...block.columns.flatMap((column) => columnStyle(column, mode).rules)] : []),
  ]);
}

// ---------------------------------------------------------------------------
// The stylesheet
// ---------------------------------------------------------------------------

/** Every rule of these rows: each row's box (in its modal's panel on the site, D121), grid, columns and blocks. */
export function partRules(rows: PageRow[], mode: PartsMode): PartRule[] {
  const out: PartRule[] = [];
  for (const row of rows) {
    const panel = mode === "site" && Boolean(row.modal);
    out.push(...rowStyle(row, panel, mode).rules, ...rowGridStyle(row).rules, ...rowWidthStyle(row).rules);
    if (row.modal) out.push(...panelStyle(row).rules);
    // The canvas also previews a modal in its panel (`ModalBar`).
    if (row.modal && mode === "canvas") out.push(...rowStyle(row, true, mode).rules);
    for (const column of row.columns) out.push(...columnStyle(column, mode).rules, ...blockRules(withChildren(column.blocks), mode));
  }
  return out;
}

const body = (decl: Decl, important: boolean) =>
  Object.entries(decl)
    .map(([property, value]) => `${property}:${value}${important ? "!important" : ""}`)
    .join(";");

/**
 * The rules as CSS: the base of each, then each smaller size's changes in its `upTo` query (larger first, so smaller
 * sizes win), then the rules that hold at some sizes only. A property a larger size sets and a smaller one does not is
 * given back (`revert-layer`) to whatever else styles the element. Each rule once, however often it is given.
 */
export function renderPartCss(rules: PartRule[], breakpoints: Breakpoints, mode: QueryMode = "media"): string {
  const seen = new Set<string>();
  const unique = rules.filter((rule) => {
    const key = JSON.stringify(rule);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const queries = breakpointQueries(breakpoints, mode);
  const selectorOf = (rule: PartRule) => (rule.where ? `:where(${rule.selector})` : rule.selector);
  const base: string[] = [];
  const bySize: Record<"lg" | "md" | "sm", string[]> = { lg: [], md: [], sm: [] };
  const only = new Map<string, string[]>();
  for (const rule of unique) {
    if ("only" in rule) {
      for (const run of sizeRuns(rule.only)) {
        const query = sizesQuery(breakpoints, run, mode);
        if (query === null) continue;
        const text = `${selectorOf(rule)}{${body(rule.decl, false)}}`;
        if (query === "always") base.push(text);
        else only.set(query, [...(only.get(query) ?? []), text]);
      }
      continue;
    }
    const first = body(rule.sizes.xl, rule.important);
    if (first) base.push(`${selectorOf(rule)}{${first}}`);
    let above = rule.sizes.xl;
    for (const size of SMALLER_SIZES) {
      const here = rule.sizes[size];
      const changed: Decl = {};
      for (const [property, value] of Object.entries(here)) if (above[property] !== value) changed[property] = value;
      for (const property of Object.keys(above)) if (!(property in here)) changed[property] = "revert-layer";
      const text = body(changed, rule.important);
      if (text) bySize[size].push(`${selectorOf(rule)}{${text}}`);
      above = here;
    }
  }
  const blocks = [base.join("\n")];
  for (const size of SMALLER_SIZES) if (bySize[size].length > 0) blocks.push(`${queries.upTo[size]}{\n${bySize[size].join("\n")}\n}`);
  for (const [query, texts] of only) blocks.push(`${query}{\n${texts.join("\n")}\n}`);
  return blocks.filter(Boolean).join("\n");
}

/** Every row, column and component of these rows and blocks, nested ones too. */
const allParts = (rows: PageRow[], blocks: PageBlock[]) => [
  ...rows,
  ...rows.flatMap((row) => row.columns.flatMap((column) => [column, ...withParts(column.blocks)])),
  ...withParts(blocks),
];

/** Whether a part of these rows or blocks moves along a scroll path (D961): then the page carries the path's rules (`PATH_CSS`), once. */
export function hasScrollPath(rows: PageRow[] = [], blocks: PageBlock[] = []): boolean {
  return allParts(rows, blocks).some((part) => part.motion?.scroll?.effect === "path");
}

/** The scroll effects of D962 (`MORE_SCROLL` in motion.ts, held equal by `scroll-effects.test.ts`): named here, so this file reaches no catalogue. */
export const MORE_SCROLL_NAMES: ReadonlySet<string> = new Set(["read", "unveil", "draw", "sideways"]);

/** Whether a part of these rows or blocks has a scroll effect of D962, or a row holds: then the page carries their rules (`MORE_CSS`), once. */
export function hasMoreMotion(rows: PageRow[] = [], blocks: PageBlock[] = []): boolean {
  return allParts(rows, blocks).some((part) => MORE_SCROLL_NAMES.has(part.motion?.scroll?.effect ?? "") || Boolean(part.motion?.hold));
}

/** The stylesheet of these rows (and blocks drawn on their own, such as a listing's grid), for a `<style>` beside them. */
export const partCss = (
  rows: PageRow[],
  mode: PartsMode,
  breakpoints: Breakpoints,
  query: QueryMode = mode === "canvas" ? "container" : "media",
  blocks: PageBlock[] = [],
): string => renderPartCss([...partRules(rows, mode), ...blockRules(blocks, mode)], breakpoints, query);

// ---------------------------------------------------------------------------
// Hidden parts on the canvas (D179 phase 2)
// ---------------------------------------------------------------------------

/** An attribute selector's value, quoted. */
const quoted = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;

/**
 * The builder's canvas keeps a part that is hidden at a size (`visibility.hideAt`) where it can be edited: faded, with its
 * grey eye (`[data-builder-hidden]`, shown only at those sizes), or, with `hide`, left out as on the site. Container
 * queries on the canvas (`kz-page`), so they follow the size being edited; the canvas's items carry `data-builder-id`.
 */
export function canvasHiddenCss(rows: PageRow[], breakpoints: Breakpoints, hide: boolean): string {
  const parts: PartBase[] = rows.flatMap((row) => [row, ...row.columns.flatMap((column) => [column, ...withParts(column.blocks)])]);
  const byQuery = new Map<string, string[]>();
  for (const part of parts as (PartBase & { id: string })[]) {
    const sizes = SIZES.filter((size) => hiddenAt(part, size));
    if (sizes.length === 0) continue;
    const item = `[data-builder-id=${quoted(part.id)}]`;
    const rules = hide
      ? [`${item}{display:none}`]
      : [`${item} > [class~=${quoted(partClass(part as { id: string }))}]{opacity:.4}`, `${item} > [data-builder-hidden]{display:inline-flex}`];
    for (const run of sizeRuns(sizes)) {
      const query = sizesQuery(breakpoints, run, "container");
      if (query === null) continue;
      byQuery.set(query, [...(byQuery.get(query) ?? []), ...rules]);
    }
  }
  // A part hidden until a click shows it (D966): faded with its eye, at every size, unless the canvas leaves hidden parts out.
  for (const part of parts as (PartBase & { id: string })[]) {
    if (!part.motion?.states?.hidden) continue;
    const item = `[data-builder-id=${quoted(part.id)}]`;
    const rules = hide
      ? [`${item}{display:none}`]
      : [`${item} > [class~=${quoted(partClass(part))}]{opacity:.4}`, `${item} > [data-builder-hidden]{display:inline-flex}`];
    byQuery.set("always", [...(byQuery.get("always") ?? []), ...rules]);
  }
  // Who sees a part (D179 phase 4), at every size: a Never part faded (or, with the switch, every part some visitors do
  // not see left out); its eye (`DisplayBadge`) is always there.
  for (const part of parts as (PartBase & { id: string })[]) {
    const show = part.visibility?.show;
    if (show === undefined || show === "always" || (!hide && show !== "never")) continue;
    const item = `[data-builder-id=${quoted(part.id)}]`;
    const rule = hide ? `${item}{display:none}` : `${item} > [class~=${quoted(partClass(part as { id: string }))}]{opacity:.4}`;
    byQuery.set("always", [...(byQuery.get("always") ?? []), rule]);
  }
  return [...byQuery].map(([query, rules]) => (query === "always" ? rules.join("\n") : `${query}{\n${rules.join("\n")}\n}`)).join("\n");
}

// ---------------------------------------------------------------------------
// Breakpoint classes (D179 phase 3): components' own layout by the store's screen sizes
// ---------------------------------------------------------------------------

/**
 * Classes that change a component's own layout from a screen size up, by the store's screen sizes (and on the builder's
 * canvas by its width): what Tailwind's `sm:`, `md:` and `lg:` did at the window's fixed widths in field loops, custom
 * fields, Kaizen's plans, tabs, testimonials, the product listing and gallery, and the standard header. Tailwind's `sm:`
 * (640 px) is Medium now. Written as `:where()` outside any layer, as the part rules are: they beat the utilities they
 * stand beside and give way to any rule of the page. A component takes one by name (`kzb-md-cols-2`); a new one is a line
 * here.
 */
export const BREAKPOINT_CLASSES: Record<string, { from: "md" | "lg"; decl: Decl }> = {
  "kzb-md-cols-2": { from: "md", decl: { "grid-template-columns": "repeat(2, minmax(0, 1fr))" } },
  "kzb-md-cols-3": { from: "md", decl: { "grid-template-columns": "repeat(3, minmax(0, 1fr))" } },
  "kzb-md-cols-4": { from: "md", decl: { "grid-template-columns": "repeat(4, minmax(0, 1fr))" } },
  "kzb-md-cols-5": { from: "md", decl: { "grid-template-columns": "repeat(5, minmax(0, 1fr))" } },
  "kzb-md-cols-label": { from: "md", decl: { "grid-template-columns": "minmax(0, 1fr) minmax(0, 2fr)" } },
  "kzb-md-gap-3": { from: "md", decl: { gap: "0.75rem" } },
  "kzb-md-gap-4": { from: "md", decl: { gap: "1rem" } },
  "kzb-md-size-20": { from: "md", decl: { width: "5rem", height: "5rem" } },
  "kzb-md-hidden": { from: "md", decl: { display: "none" } },
  "kzb-md-flex": { from: "md", decl: { display: "flex" } },
  // A table that stacks on a phone (D194): its table parts are blocks until Medium.
  "kzb-md-table": { from: "md", decl: { display: "table" } },
  "kzb-md-table-row": { from: "md", decl: { display: "table-row" } },
  "kzb-md-table-cell": { from: "md", decl: { display: "table-cell" } },
  "kzb-md-table-header-group": { from: "md", decl: { display: "table-header-group" } },
  "kzb-md-not-sr": { from: "md", decl: { "clip-path": "none", position: "static", width: "auto", height: "auto", margin: "0", overflow: "visible", clip: "auto", "white-space": "normal" } },
  "kzb-md-table-row-group": { from: "md", decl: { display: "table-row-group" } },
  "kzb-md-text-base": { from: "md", decl: { "font-size": "1rem", "line-height": "var(--tw-leading, 1.5)" } },
  // An article's title (`ArticleView`): Tailwind's `text-4xl`.
  "kzb-md-text-4xl": { from: "md", decl: { "font-size": "2.25rem", "line-height": "var(--tw-leading, calc(2.5 / 2.25))" } },
  "kzb-md-grid-cols-2": { from: "md", decl: { "--grid-cols": "2" } },
  "kzb-lg-cols-1": { from: "lg", decl: { "grid-template-columns": "repeat(1, minmax(0, 1fr))" } },
  "kzb-lg-cols-2": { from: "lg", decl: { "grid-template-columns": "repeat(2, minmax(0, 1fr))" } },
  "kzb-lg-cols-3": { from: "lg", decl: { "grid-template-columns": "repeat(3, minmax(0, 1fr))" } },
  "kzb-lg-cols-4": { from: "lg", decl: { "grid-template-columns": "repeat(4, minmax(0, 1fr))" } },
  "kzb-lg-grid-cols-3": { from: "lg", decl: { "--grid-cols": "3" } },
  "kzb-lg-grid-cols-4": { from: "lg", decl: { "--grid-cols": "4" } },
};

/**
 * A carousel's columns where its grid sets none (`globals.css`'s `--grid-mobile` and the rest, D91): from Medium the
 * tablet's, from Large the computer's. The attribute twice, to win over the track's own rule wherever the sheets are.
 */
const CAROUSEL_FALLBACKS: { from: "md" | "lg"; decl: Decl }[] = [
  { from: "md", decl: { "--cols": "var(--grid-cols, var(--grid-tablet, 2))" } },
  { from: "lg", decl: { "--cols": "var(--grid-cols, var(--grid-desktop, 3))" } },
];

/** The stylesheet of the breakpoint classes for a store's screen sizes: media queries on the site, container queries on the canvas. */
export function breakpointClassCss(breakpoints: Breakpoints, mode: QueryMode = "media"): string {
  const out: string[] = [];
  for (const from of ["md", "lg"] as const) {
    const query = sizesQuery(breakpoints, from === "md" ? ["xl", "lg", "md"] : ["xl", "lg"], mode);
    if (!query || query === "always") continue;
    const rules = Object.entries(BREAKPOINT_CLASSES)
      .filter(([, rule]) => rule.from === from)
      .map(([name, rule]) => `:where(.${name}){${body(rule.decl, false)}}`);
    rules.push(...CAROUSEL_FALLBACKS.filter((rule) => rule.from === from).map((rule) => `[data-carousel-track][data-carousel-track]{${body(rule.decl, false)}}`));
    out.push(`${query}{\n${rules.join("\n")}\n}`);
  }
  return out.join("\n");
}

// ---------------------------------------------------------------------------
// A boxed site (D1051)
// ---------------------------------------------------------------------------

/*
 * The whole site (header, page and footer) in a box of so many pixels in the middle of the window, a colour around it, the box's
 * width the most any row spreads, a full-width one too. Set for the site in the theme (`layout.box`), with exceptions for a kind of
 * page, a category or a tag (`rules`), and on a page itself (`PageContent.box`): the page's own choice first, then a category's or a
 * tag's, then its kind's, then the site's. Every choice is in the theme's stylesheet (`boxCss()`, drawn by
 * `StoreThemeStyles` on a site's routes), never a lookup per page: a page only says what it is (`boxMark()`), and the rules ask that of
 * `<body>` (`:has()`),
 * each level a step more specific. A page's own choice is a rule the page draws itself (`ownBoxCss()`).
 *
 * All of it lives here, never in `theme.ts`: the admin's Design page loads that file whole and its bundle has no room for the box
 * (`scripts/bundle-budget.mjs`); a file of its own would add one to the site's pages, which have none to spare (`route-load.baseline.json`).
 * The Theme tab's box, and the box as a theme keeps it, are `site-box-tab.ts`'s.
 */

/** The kinds of page an exception can name: pages, articles, products, and lists (a category's or tag's page, the blog). */
export const BOX_KINDS = ["page", "article", "product", "listing"] as const;
export type BoxKind = (typeof BOX_KINDS)[number];

/** The box's width in pixels: the content's own bounds (`CONTENT_MAX_MIN`, `CONTENT_MAX_MAX`, written here so a site's pages load no more), 1280 unless set. */
export const BOX_WIDTH = { min: 320, max: 3200, fallback: 1280 } as const;

/** A choice: boxed or not, and the box's width where it is boxed (the site's unless set). */
export type BoxChoice = { boxed: boolean; width?: number };

/** An exception: for a kind of page, or for the pages, articles, products and lists of a category or tag (its id). */
export type BoxRule = BoxChoice & { kind?: BoxKind; term?: string };

/** The site's choice, the colour around the box (`#rrggbb`; a shade of the page's background unless set) and the exceptions. */
export type SiteBox = BoxChoice & { outside?: string; rules?: BoxRule[] };

/** At most this many exceptions. */
export const BOX_RULES_MAX = 40;

/** A category's or tag's id, as an exception names it. */
const BOX_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BOX_HEX = /^#[0-9a-f]{6}$/i;

/** A width as the stylesheet writes it: a whole number within the bounds, else none. */
const boxPx = (width: number | undefined): string | null =>
  typeof width === "number" && Number.isFinite(width) ? `${Math.min(BOX_WIDTH.max, Math.max(BOX_WIDTH.min, Math.round(width)))}px` : null;

/** One level's rules: on `<html>` (the colour around the box: set, it stops the body's colour filling the window), on `<body>` (the box) and on a header that lies over the page. */
function boxLevel(choice: BoxChoice, has: string, weight: string): string {
  const html = `html${weight}${has ? `:has(${has})` : ""}`;
  const body = `${weight ? `html${weight} ` : ""}body${has ? `:has(${has})` : ""}`;
  if (!choice.boxed) return `${html}{background:none}\n${body},${body} [data-header-wrap]{max-width:none;margin-inline:0}`;
  const width = boxPx(choice.width);
  return [
    `${html}{background:var(--kz-box-outside,color-mix(in oklab,var(--background) 88%,var(--foreground)))}`,
    `${body}{${width ? `--kz-box:${width};` : ""}max-width:var(--kz-box,${BOX_WIDTH.fallback}px);margin-inline:auto;width:100%}`,
    `${body} [data-header-wrap]{max-width:var(--kz-box,${BOX_WIDTH.fallback}px);margin-inline:auto}`,
  ].join("\n");
}

/** What a rule asks of the page: its kind, or a category or tag it is in; none for a rule that names neither rightly. */
function boxRuleMark(rule: BoxRule): string | null {
  if (rule.term !== undefined) return BOX_ID.test(rule.term) ? `[data-box-terms~="${rule.term.toLowerCase()}"]` : null;
  return rule.kind && (BOX_KINDS as readonly string[]).includes(rule.kind) ? `[data-box-kind="${rule.kind}"]` : null;
}

/**
 * The theme's rules for the box: none where neither the site nor an exception boxes anything. The site's on `body`; a kind's a step
 * more specific; a category's or tag's another (`:root`), so it wins over a kind's; within a level the later exception wins; a page's
 * own the most (`ownBoxCss()`). Every value is a bounded number, a checked colour or a checked id, never free text.
 */
export function boxCss(box: SiteBox | undefined): string {
  if (!box || !(box.boxed || box.rules?.some((rule) => rule.boxed))) return "";
  const outside = box.outside && BOX_HEX.test(box.outside) ? `;--kz-box-outside:${box.outside}` : "";
  const out = [`:root{--kz-box:${boxPx(box.width) ?? `${BOX_WIDTH.fallback}px`}${outside}}`];
  if (box.boxed) out.push(boxLevel(box, "", ""));
  const rules = box.rules ?? [];
  for (const [terms, weight] of [[false, ""], [true, ":root"]] as const) {
    for (const rule of rules.filter((r) => (r.term !== undefined) === terms)) {
      const mark = boxRuleMark(rule);
      if (mark) out.push(boxLevel(rule, mark, weight));
    }
  }
  return out.join("\n");
}

/** The rules of a page's own choice (`PageContent.box`), drawn by the page: the most specific, over every exception. */
export const ownBoxCss = (own: BoxChoice | undefined): string => (own ? boxLevel(own, "[data-box-own]", ":root:root") : "");

/**
 * The box a page is drawn in, as the theme's sheet and the page's own rule decide it (`boxCss()`, `ownBoxCss()`), for the builder's
 * canvas: the page's own choice, else the last exception for one of its categories or tags, else the last for its kind, else the site's;
 * null where that leaves it full width. Its width is the choice's, else the site's, else 1280; the colour around it the site's, if set.
 */
export function boxOf(box: SiteBox | undefined, kind: BoxKind, terms: readonly string[], own?: BoxChoice): { width: number; outside?: string } | null {
  const ids = new Set(terms.map((id) => id.toLowerCase()));
  const rules = box?.rules ?? [];
  const last = (match: (rule: BoxRule) => boolean): BoxRule | undefined => rules.filter(match).pop();
  const choice =
    own ?? last((rule) => rule.term !== undefined && ids.has(rule.term.toLowerCase())) ?? last((rule) => rule.term === undefined && rule.kind === kind) ?? box;
  if (!choice?.boxed) return null;
  const width = parseInt(boxPx(choice.width) ?? boxPx(box?.width) ?? `${BOX_WIDTH.fallback}`, 10);
  return { width, ...(box?.outside && BOX_HEX.test(box.outside) && { outside: box.outside }) };
}

/** The attributes that say what a page is, on its outermost element: its kind, its categories' and tags' ids, and whether it chose for itself. */
export function boxMark(kind: BoxKind, terms: readonly string[] = [], own?: BoxChoice): Record<string, string> {
  const ids = terms.filter((id) => BOX_ID.test(id)).map((id) => id.toLowerCase());
  return {
    "data-box-kind": kind,
    ...(ids.length > 0 && { "data-box-terms": ids.join(" ") }),
    ...(own && { "data-box-own": "" }),
  };
}
