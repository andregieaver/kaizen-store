import { z } from "zod";

import { type SmallerSize } from "./breakpoints";
import { CONTENT_MAX_MAX, CONTENT_MAX_MIN } from "./content-width";
import { SHADOWS, type Shadow } from "./grid-view";
import type { TypographyGroups, TypographyGroupsAt } from "./typography";
import { typographyAtSchema, typographyGroupsSchema } from "./typography-schema";

/**
 * The style settings every part of a page can have (D47 to D49, D179): spacing, a border, rounded corners, a shadow, a colour
 * behind it and what changes per screen size, with their limits and schemas, and the theme's element built from them
 * (`themeElementSchema`, D182). A leaf of the page model: it imports no block schema and never `page-content.ts`, which
 * re-exports every name here, so that reading a store's theme (`src/lib/theme-elements.ts`, `src/server/stores.ts`) does not
 * build the whole page model (bloat review step 2.22; code review step 3.2 keeps it as the page model's leaf).
 */

/** Space on each side, in pixels (D47). */
export type Sides = { top: number; right: number; bottom: number; left: number };

/** A row's, column's or block's margin (outside) and padding (inside); none when left out. */
export type Spacing = { margin?: Sides; padding?: Sides };

export const SPACING_MAX = 240;

/** A row's height as a share of the screen's, in per cent (D184). */
export const ROW_HEIGHT_VH = { min: 5, max: 300 } as const;

/** A column's share is a whole number up to this; dragging the edges between columns makes shares of 100 (a percent each). */
export const COLUMN_SHARE_MAX = 100;

/** A colour as `#rrggbb`. */
export type Color = string;

export const BORDER_STYLES = { solid: "Solid", dashed: "Dashed", dotted: "Dotted" } as const;

export type BorderStyle = keyof typeof BORDER_STYLES;

/** A border (D49): its width on each side, in pixels, its colour and its line. */
export type Border = { width: Sides; color: Color; style: BorderStyle };

export const BORDER_MAX = 20;

export const RADIUS_MAX = 200;

/** Shadows to choose from (D49), each with its CSS: a plain constant in `grid-view.ts`, which the grid's tiles read without a schema. */
export { SHADOWS, type Shadow } from "./grid-view";

/** The one kind of background a part can take per screen size (D179): a colour; a picture, video or gradient is the part's own. */
export type ColorBackground = { type: "color"; color: Color; opacity?: number };

/**
 * What a part can set per screen size (D179, `docs/responsive-editing.md` 3): its spacing, frame and colour; a row's
 * stacking, order and gap; a column's share of the row and its place; a block's alignment, a picture's width, a grid's
 * columns, gap and carousel, a dual button's stacking. Each kind of part reads the keys that concern it.
 */
export type PartSizeSettings = {
  style?: Spacing;
  /** `null` at a size: none there, though a larger size has one (D179 phase 2); the same for a shadow, colour, blur and width. */
  border?: Border | null;
  radius?: number;
  shadow?: Shadow | null;
  shadowOpacity?: number;
  background?: ColorBackground | null;
  backdropBlur?: number | null;
  /** A row's columns (or a dual button's two) one under another. */
  stack?: boolean;
  /** A row's stacked columns, last first. */
  reverse?: boolean;
  /** Pixels between a row's columns, or a grid's tiles. */
  gap?: number;
  /** A column's share of its row (as a layout's widths: 0 is as wide as what it holds); the row's layout unless set. */
  width?: number;
  /** A column's place in its row. */
  order?: number;
  /** A column stays in view while its row scrolls past, where the row's columns are side by side. */
  sticky?: boolean;
  /** How far under the top of the screen a sticky column rests, in pixels; `--kz-sticky-top` (6rem) unless set. */
  stickyTop?: number;
  /** How tall a column is at least, in pixels; 0 at a smaller size: as tall as what it holds there. */
  minHeight?: number;
  /** How many of a carousel row's columns are in view at once (D1049). */
  inView?: number;
  /** A grid row's tracks (D969). */
  tracks?: number;
  /** How tall a grid row's rows are at least, in pixels (D969). */
  cellHeight?: number;
  /** A column's area on its grid row (D969); `null`: placed in the next free cell at this size, though a larger size places it. */
  area?: GridArea | null;
  /** A column's layer on its grid row (D969): the higher is drawn over the lower where areas overlap. */
  layer?: number;
  align?: TextAlign;
  maxWidth?: number | null;
  /** A row's content width in pixels, over the theme's (null: the theme's, though a larger size sets one). */
  contentMax?: number | null;
  /** A row's height as a share of the screen's, in per cent (D184); at least that tall. null: as tall as its content. */
  height?: number | null;
  /** A grid's columns. */
  columns?: number;
  /** A grid shown as a grid or as a carousel. */
  display?: "grid" | "carousel";
  /** The language switcher's languages side by side, one under another or in a drop-down list (D479). */
  switcher?: SwitcherLayout;
  /** The language switcher's words for each language: its name, its short code, or none beside its flag (D479). */
  langText?: SwitcherText;
  /** The language switcher shows each language's flag (D479). */
  langFlag?: boolean;
  /** Its typography at the size, per kind of text: what differs (D179 phase 3). */
  typography?: TypographyGroupsAt;
};

/** How the language switcher lays its languages out (D479): side by side (the default), one under another, or a drop-down list. */
export type SwitcherLayout = "row" | "column" | "dropdown";

/** The words the language switcher gives each language (D479): its name in itself (the default), its short code (`EN`), or none. */
export type SwitcherText = "name" | "code" | "none";

/** Per smaller size, what differs from the size above (D179). */
export type SizeOverrides = Partial<Record<SmallerSize, PartSizeSettings>>;

/** How much what is behind a part may be blurred (D86): kept low, as a large backdrop blur is costly for the browser to draw. */
export const BACKDROP_BLUR_MAX = 20;

export type TextAlign = "left" | "center" | "right";

/** A picture is drawn at its own size and never larger (D151); `maxWidth` makes it narrower, in pixels. */
export const IMAGE_WIDTH_MIN = 16;

/** The bound `image.width` already has. */
export const IMAGE_WIDTH_MAX = 10_000;

export const GRID_GAP_MAX = 96;

export const GRID_COLUMNS_MAX = { mobile: 2, tablet: 4, desktop: 8 } as const;

export const side = z
  .number()
  .int("Spacing is whole pixels.")
  .min(0, "Spacing cannot be below 0.")
  .max(SPACING_MAX, `Keep spacing at ${SPACING_MAX} pixels or less.`);

const sides = z.object({ top: side, right: side, bottom: side, left: side });

// A margin may be negative, to pull a part over its neighbour (D197).
const marginSide = z
  .number()
  .int("Spacing is whole pixels.")
  .min(-SPACING_MAX, `Keep a margin at -${SPACING_MAX} pixels or more.`)
  .max(SPACING_MAX, `Keep spacing at ${SPACING_MAX} pixels or less.`);

const marginSides = z.object({ top: marginSide, right: marginSide, bottom: marginSide, left: marginSide });

export const spacing = z.object({ margin: marginSides.optional(), padding: sides.optional() }).optional();

export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A colour is written as # and six hex digits, like #1f2937.");

const borderWidth = z
  .number()
  .int("A border is whole pixels.")
  .min(0, "A border cannot be below 0.")
  .max(BORDER_MAX, `Keep a border at ${BORDER_MAX} pixels or less.`);

export const borderSchema = z
  .object({
    width: z.object({ top: borderWidth, right: borderWidth, bottom: borderWidth, left: borderWidth }),
    color,
    style: z.enum(Object.keys(BORDER_STYLES) as [BorderStyle, ...BorderStyle[]]),
  })
  .optional();

export const radiusSchema = z
  .number()
  .int("Rounded corners are whole pixels.")
  .min(0)
  .max(RADIUS_MAX, `Keep rounded corners at ${RADIUS_MAX} pixels or less.`)
  .optional();

export const shadowSchema = z.enum(Object.keys(SHADOWS) as [Shadow, ...Shadow[]]).optional();

export const shadowOpacitySchema = z.number().int("A shadow's opacity is whole per cents.").min(0).max(100, "A shadow's opacity is 0 to 100%.").optional();

export const colorBackground = z.object({ type: z.literal("color"), color, opacity: z.number().int().min(0).max(99).optional() });

/** How much what is behind a part is blurred (D86), with no background or a colour. */
export const backdropBlur = z.number().int().min(1).max(BACKDROP_BLUR_MAX).optional();

export const textAlign = z.enum(["left", "center", "right"]).optional();

export const pictureWidth = z
  .number()
  .int("A picture's width is whole pixels.")
  .min(IMAGE_WIDTH_MIN, `Make a picture at least ${IMAGE_WIDTH_MIN} pixels wide.`)
  .max(IMAGE_WIDTH_MAX, `Keep a picture at most ${IMAGE_WIDTH_MAX} pixels wide.`)
  .optional();

export const gridColumnCount = z.number().int().min(1, "A grid has at least one column.").max(GRID_COLUMNS_MAX.desktop, `A grid has at most ${GRID_COLUMNS_MAX.desktop} columns.`);

/** Pixels between a row's columns or a grid's tiles. */
export const partGap = z.number().int().min(0).max(GRID_GAP_MAX, `Keep the space at ${GRID_GAP_MAX} pixels or less.`).optional();

/** A column's share of its row and its place among the others (D179); dragging its edge in the canvas gives shares of 100. */
export const columnShare = z.number().int().min(0).max(COLUMN_SHARE_MAX, `A column's share is 0 to ${COLUMN_SHARE_MAX}.`).optional();

/** A row's height in per cent of the screen's (`PageRow.height`). */
export const rowHeightVh = z.number().int("A height is whole per cents.").min(ROW_HEIGHT_VH.min, `Make a row at least ${ROW_HEIGHT_VH.min}% of the screen high.`).max(ROW_HEIGHT_VH.max, `Keep a row at most ${ROW_HEIGHT_VH.max}% of the screen high.`);

/** How wide a row's content may be (`PageRow.contentMax`), in pixels. */
export const contentMaxWidth = z
  .number()
  .int("A width is whole pixels.")
  .min(CONTENT_MAX_MIN, `Make the content at least ${CONTENT_MAX_MIN} pixels wide.`)
  .max(CONTENT_MAX_MAX, `Keep the content at most ${CONTENT_MAX_MAX} pixels wide.`);

export const columnOrder = z.number().int().min(-12).max(12, "A column's place is -12 to 12.").optional();
/** How far under the top of the screen a sticky column rests (12 December 2026): whole pixels, 0 to 400. */
export const STICKY_TOP_MAX = 400;
export const stickyTop = z.number().int().min(0).max(STICKY_TOP_MAX, `A sticky column rests at most ${STICKY_TOP_MAX} pixels under the top.`).optional();
/** How many of a carousel row's columns are in view at once (`PageRow.inView`, D1049): 1 to a grid's most columns. */
export const rowInView = z.number().int().min(1).max(GRID_COLUMNS_MAX.desktop, `A carousel shows at most ${GRID_COLUMNS_MAX.desktop} columns at once.`).optional();
/** How tall a column is at least (`PageColumn.minHeight`): whole pixels, 0 (as tall as what it holds) to 2000. */
export const COLUMN_MIN_HEIGHT_MAX = 2000;
export const columnMinHeight = z
  .number()
  .int("A height is whole pixels.")
  .min(0, "A height cannot be below 0.")
  .max(COLUMN_MIN_HEIGHT_MAX, `Keep a column's height at ${COLUMN_MIN_HEIGHT_MAX} pixels or less.`)
  .optional();

// ---------------------------------------------------------------------------
// Grid rows (D969)
// ---------------------------------------------------------------------------
// A row whose columns are laid on a grid of its own rather than side by side in a line: each column takes an area (a first
// track and grid row, and how many of each it spans), areas may overlap, and a column's layer says which is on top. Per screen
// size like the rest of a row (`at`); where the row stacks (phones, unless set) its columns are one under another as in any
// row. A grid row holds one line of columns, so every edit of a row's columns works on it unchanged. Here, in the leaf every
// page loads, so the stylesheet, the page's edits and the builder read it without a file more.

/** Where a column sits on its row's grid: its first track (`x`) and grid row (`y`), from 1, and how many of each it spans. */
export type GridArea = { x: number; y: number; w: number; h: number };

/** A grid row's tracks: at least 2, at most 12. */
export const GRID_TRACKS = { min: 2, max: 12 } as const;
/** How tall one grid row is at least, in pixels (it grows with what its columns hold): 160 unless set. */
export const GRID_CELL = { min: 40, max: 800, default: 160 } as const;
/** A column's area starts at most this far down, and spans at most this many grid rows. */
export const GRID_ROWS_MAX = 24;
/** Layers above the others: 0 (none, the default) to 10. */
export const GRID_LAYER_MAX = 10;

/** Whether a row is a grid row at some size: it has tracks of its own, or at a smaller size. */
export const isGridRow = (row: { tracks?: number; at?: Partial<Record<string, { tracks?: number } | undefined>> }): boolean =>
  row.tracks !== undefined || Object.values(row.at ?? {}).some((at) => at?.tracks !== undefined);

/** An area kept on a grid of `tracks` tracks: never wider than the grid, never past its right edge. */
export function areaOn(area: GridArea, tracks: number): GridArea {
  const w = Math.min(Math.max(1, area.w), tracks);
  const x = Math.min(Math.max(1, area.x), tracks - w + 1);
  return { x, y: Math.max(1, area.y), w, h: Math.max(1, area.h) };
}

/** The CSS that places a column in its area. */
export const areaCss = ({ x, y, w, h }: GridArea) => ({ "grid-column": `${x} / span ${w}`, "grid-row": `${y} / span ${h}` });

/** The rows of a grid its areas fill: the lowest area's last grid row. */
export const gridRowsOf = (areas: readonly GridArea[]): number => areas.reduce((most, a) => Math.max(most, a.y + a.h - 1), 1);

/**
 * The grids a row can take in one press (the row's Layout, under Grid): bento tiles and layered compositions. Each lists its
 * columns' areas in order, and the layers of those on top; the builder keeps what the row's columns hold, adding empty ones or
 * asking about those that go (as a layout with fewer columns does).
 */
export const GRID_PRESETS = {
  feature: { tracks: 3, cell: 200, areas: [{ x: 1, y: 1, w: 2, h: 2 }, { x: 3, y: 1, w: 1, h: 1 }, { x: 3, y: 2, w: 1, h: 1 }] },
  tall: {
    tracks: 3,
    cell: 180,
    areas: [{ x: 1, y: 1, w: 1, h: 2 }, { x: 2, y: 1, w: 2, h: 1 }, { x: 2, y: 2, w: 1, h: 1 }, { x: 3, y: 2, w: 1, h: 1 }],
  },
  mosaic: {
    tracks: 4,
    cell: 180,
    areas: [
      { x: 1, y: 1, w: 2, h: 2 },
      { x: 3, y: 1, w: 1, h: 1 },
      { x: 4, y: 1, w: 1, h: 2 },
      { x: 3, y: 2, w: 1, h: 1 },
      { x: 1, y: 3, w: 4, h: 1 },
    ],
  },
  tiles: {
    tracks: 4,
    cell: 180,
    areas: [
      { x: 1, y: 1, w: 2, h: 1 },
      { x: 3, y: 1, w: 1, h: 2 },
      { x: 4, y: 1, w: 1, h: 1 },
      { x: 1, y: 2, w: 1, h: 1 },
      { x: 2, y: 2, w: 1, h: 1 },
      { x: 4, y: 2, w: 1, h: 1 },
    ],
  },
  card: { tracks: 12, cell: 80, areas: [{ x: 1, y: 1, w: 8, h: 5 }, { x: 7, y: 2, w: 6, h: 3 }], layers: [0, 1] },
  layers: {
    tracks: 12,
    cell: 80,
    areas: [{ x: 1, y: 1, w: 7, h: 6 }, { x: 6, y: 2, w: 7, h: 4 }, { x: 3, y: 5, w: 5, h: 3 }],
    layers: [0, 1, 2],
  },
} as const satisfies Record<string, { tracks: number; cell: number; areas: readonly GridArea[]; layers?: readonly number[] }>;

export type GridPreset = keyof typeof GRID_PRESETS;
export const GRID_PRESET_IDS = Object.keys(GRID_PRESETS) as [GridPreset, ...GridPreset[]];

/** A grid row (D969): its tracks, its rows' height, a column's area and layer. */
export const gridTracks = z.number().int().min(GRID_TRACKS.min, `A grid has at least ${GRID_TRACKS.min} tracks.`).max(GRID_TRACKS.max, `A grid has at most ${GRID_TRACKS.max} tracks.`).optional();
export const gridCellHeight = z.number().int().min(GRID_CELL.min, `A grid's rows are at least ${GRID_CELL.min} pixels tall.`).max(GRID_CELL.max, `A grid's rows are at most ${GRID_CELL.max} pixels tall.`).optional();
const gridStep = (max: number) => z.number().int().min(1).max(max, `A place on the grid is 1 to ${max}.`);
export const gridArea = z.object({ x: gridStep(GRID_TRACKS.max), y: gridStep(GRID_ROWS_MAX), w: gridStep(GRID_TRACKS.max), h: gridStep(GRID_ROWS_MAX) });
export const gridLayer = z.number().int().min(0).max(GRID_LAYER_MAX, `A layer is 0 to ${GRID_LAYER_MAX}.`).optional();

// ---------------------------------------------------------------------------
// Sizes that scale with the screen (D970)
// ---------------------------------------------------------------------------

/**
 * A part whose sizes scale with the screen (`PartBase.fluid`): from a phone's width to a computer's, a text size or a side's spacing
 * slides from its phone value (Small's) to its computer value (Extra large's), and holds them beyond. The screen's width is
 * `var(--kz-vw, 1vw)`: the builder's canvas sets it to a hundredth of its page's width in pixels, so it slides there as the canvas narrows.
 */
export const FLUID = { from: 375, to: 1440 } as const;
export const fluid = z.literal(true).optional();

const short = (n: number) => String(Math.round(n * 10_000) / 10_000);

/** A size that slides from `small` on a phone to `large` on a computer, as CSS (`clamp()`); the one where both are the same. */
export function fluidSize(small: number, large: number, unit: "px" | "rem"): string {
  if (small === large) return `${short(small)}${unit}`;
  // Per 1vw past a phone's width, the size grows by this many pixels times its unit's.
  const per = ((large - small) * (unit === "rem" ? 16 : 1) * 100) / (FLUID.to - FLUID.from);
  const slide = `calc(${short(small)}${unit} + ${short(per)} * (var(--kz-vw, 1vw) - ${short(FLUID.from / 100)}px))`;
  return `clamp(${short(Math.min(small, large))}${unit}, ${slide}, ${short(Math.max(small, large))}${unit})`;
}

// ---------------------------------------------------------------------------
// A picture per screen size, and its focal point (D971)
// ---------------------------------------------------------------------------

/** Where a picture's subject is (D971): whole per cent across and down from its top left. Where the picture is cut to fit, it stays in view. */
export type Focus = { x: number; y: number };
/**
 * A picture of its own at a smaller screen size (D971): its file and its focal point. Its description and what is drawn over it
 * are the main picture's. `small` and `medium`: the library's copies, set when the page is read for the site, never saved.
 */
export type PictureAt = { url: string; width: number; height: number; focus?: Focus; small?: string; medium?: string };
/** The smaller screen sizes that show a picture of their own, and theirs (D971); a size without one shows the next larger size's. */
export type PicturesAt = Partial<Record<SmallerSize, PictureAt>>;

export const focusSchema = z.object({ x: z.number().int().min(0).max(100), y: z.number().int().min(0).max(100) });
const pictureAtSchema = z.object({
  url: z.url({ protocol: /^https?$/, error: "A picture has an invalid address." }).max(1000),
  width: z.number().int().min(1).max(10_000),
  height: z.number().int().min(1).max(10_000),
  focus: focusSchema.optional(),
});
/** Pictures by size: none is kept where no size has one. */
export const picturesAtSchema = z
  .object({ lg: pictureAtSchema.optional(), md: pictureAtSchema.optional(), sm: pictureAtSchema.optional() })
  .optional()
  .transform((at) => (at && (at.lg || at.md || at.sm) ? (Object.fromEntries(Object.entries(at).filter(([, p]) => p)) as PicturesAt) : undefined));

/** The size whose picture is shown at `size` (D971): its own, else the next larger size's that has one, else Extra large's (the main picture). */
export function pictureSizeAt(at: PicturesAt | undefined, size: "xl" | SmallerSize): "xl" | SmallerSize {
  const order = ["sm", "md", "lg"] as const;
  if (size === "xl" || !at) return "xl";
  for (const s of order.slice(order.indexOf(size))) if (at[s]) return s;
  return "xl";
}

/** A focal point as CSS (`object-position`); none for the middle, which is where a picture is cut from anyway. */
export const focusCss = (focus: Focus | undefined): string | undefined => (focus && (focus.x !== 50 || focus.y !== 50) ? `${focus.x}% ${focus.y}%` : undefined);

/** The mark on each of a part's pictures (`data-kz-pic`) that its rules show at its sizes: the part's id and the picture's size. */
export const pictureMark = (partId: string, size: "xl" | SmallerSize): string => `${partId}:${size}`;

/** What a part may set at a smaller size (D179): the same rules as its own settings, each optional. */
const sizeSettings = z.object({
  style: spacing,
  // `null`: none at this size, though a larger size has one (D179 phase 2).
  border: borderSchema.or(z.null()),
  radius: radiusSchema,
  shadow: shadowSchema.or(z.null()),
  shadowOpacity: shadowOpacitySchema,
  background: colorBackground.nullable().optional(),
  backdropBlur: backdropBlur.or(z.null()),
  stack: z.boolean().optional(),
  reverse: z.boolean().optional(),
  gap: partGap,
  width: columnShare,
  order: columnOrder,
  sticky: z.boolean().optional(),
  stickyTop,
  minHeight: columnMinHeight,
  inView: rowInView,
  tracks: gridTracks,
  cellHeight: gridCellHeight,
  area: gridArea.or(z.null()).optional(),
  layer: gridLayer,
  align: textAlign,
  maxWidth: pictureWidth.or(z.null()),
  contentMax: contentMaxWidth.or(z.null()).optional(),
  height: rowHeightVh.or(z.null()).optional(),
  columns: gridColumnCount.optional(),
  display: z.enum(["grid", "carousel"]).optional(),
  switcher: z.enum(["row", "column", "dropdown"]).optional(),
  langText: z.enum(["name", "code", "none"]).optional(),
  langFlag: z.boolean().optional(),
  typography: typographyAtSchema,
});

/** A part's overrides by size, with sizes that set nothing left out. */
export const sizeOverrides = z
  .object({ lg: sizeSettings.optional(), md: sizeSettings.optional(), sm: sizeSettings.optional() })
  .optional()
  .transform((at) => {
    if (!at) return undefined;
    const kept = Object.fromEntries(
      Object.entries(at).flatMap(([size, settings]) => {
        const own = settings ? Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined)) : {};
        return Object.keys(own).length > 0 ? [[size, own]] : [];
      }),
    ) as SizeOverrides;
    return Object.keys(kept).length > 0 ? kept : undefined;
  });

/**
 * What the theme says for a kind of element (`ThemeSettings.elements`, `src/lib/theme-elements.ts`): the settings of a part
 * that make sense for every row, heading, paragraph, list or button of a store, each at the sizes a part can set them at.
 */
export type ThemeElement = {
  style?: Spacing;
  border?: Border;
  radius?: number;
  shadow?: Shadow;
  shadowOpacity?: number;
  /** A row's colour behind it. */
  background?: ColorBackground;
  /** A row's width (D190): the content's (the default) or the whole screen's, as `PageRow.width`; a row's own choice wins. */
  width?: "content" | "full";
  /** In a full-width row, whether what is in it spreads too (D190), as `PageRow.contentWidth`; a row's own choice wins. */
  contentWidth?: "content" | "full";
  at?: SizeOverrides;
  typography?: TypographyGroups;
};

/** Settings left out are none; an element with nothing set is left out. */
export const themeElementSchema = z
  .object({
    style: spacing,
    border: borderSchema,
    radius: radiusSchema,
    shadow: shadowSchema,
    shadowOpacity: shadowOpacitySchema,
    background: colorBackground.optional(),
    width: z.enum(["content", "full"]).optional(),
    contentWidth: z.enum(["content", "full"]).optional(),
    at: sizeOverrides,
    typography: typographyGroupsSchema,
  })
  .transform((value) => {
    const kept = Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as ThemeElement;
    return Object.keys(kept).length > 0 ? kept : undefined;
  });
