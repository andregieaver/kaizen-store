import { SECTION_STYLE_NAME } from "./section-styles";
import { z } from "zod";

import { BUTTON_HOVER_IDS, type ButtonHover } from "./hover-timing";
import { cssProblem } from "./custom-css";
import {
  GRADIENT_COLORS_MAX,
  GRADIENT_COLORS_MIN,
  GRADIENT_FLOWS,
  GRADIENT_STYLES,
  type BackgroundMotion,
  type GradientFlow,
  type GradientFocus,
  type GradientStyle,
  type PartMotion,
} from "./motion";
import { backgroundMotionSchema, gradientFocusSchema, partMotionSchema } from "./motion-schema";
import type { AnimationFile } from "./animation";
import { ANIMATION_SIDE_MIN, SPLINE_SCENE, VECTOR_KINDS, VECTOR_PLAYS, type AnimationVector, type VectorPlay } from "./animation-model";
import { layersShow, type BackgroundLayer } from "./background-layers";
import { MENU_SIDES, MENU_TYPES, type MenuSide, type MenuType } from "./menu-drawer";
import { backgroundHueSchema, backgroundLayersSchema } from "./background-layers-schema";
import { type CarouselSettings } from "./carousel-settings";
import { carouselSettingsSchema } from "./carousel-settings-schema";
import { type FieldStyle } from "./form-field-style";
import { fieldStyleSchema } from "./form-field-style-schema";
export * from "./rich-text-doc";
import { cleanRichText, isLinkAddress, richTextIsEmpty, richTextPlain, type RichTextDoc } from "./rich-text-doc";
export { RESERVED_STORE_PAGE_SLUGS, RESERVED_ARTICLE_SLUGS } from "./reserved-slugs";
import { RESERVED_ARTICLE_SLUGS, RESERVED_STORE_PAGE_SLUGS } from "./reserved-slugs";
export { CONTENT_MAX_MIN, CONTENT_MAX_MAX } from "./content-width";
export { focusCss, pictureMark, type Focus, type PictureAt, type PicturesAt } from "./part-styles";
export { BACKDROP_BLUR_MAX, BORDER_MAX, BORDER_STYLES, COLUMN_SHARE_MAX, STICKY_TOP_MAX, COLUMN_MIN_HEIGHT_MAX, GRID_COLUMNS_MAX, GRID_GAP_MAX, IMAGE_WIDTH_MAX, IMAGE_WIDTH_MIN, RADIUS_MAX, ROW_HEIGHT_VH, SHADOWS, SPACING_MAX, themeElementSchema, type Border, type BorderStyle, type Color, type ColorBackground, type PartSizeSettings, type Shadow, type Sides, type SizeOverrides, type Spacing, type SwitcherLayout, type SwitcherText, type TextAlign, type ThemeElement } from "./part-styles";
// What a content grid's tiles read, in a module with no schema (bloat review step 2.10).
export { contentSides, gridImageShape, shadowCss, shadowOpacityOf } from "./grid-view";
import { BACKDROP_BLUR_MAX, backdropBlur, borderSchema, color, colorBackground, columnOrder, columnShare, stickyTop, columnMinHeight, rowInView, fluid, focusSchema, picturesAtSchema, type Focus, type PicturesAt, gridArea, gridCellHeight, gridLayer, gridTracks, isGridRow, type GridArea, contentMaxWidth, GRID_GAP_MAX, gridColumnCount, partGap, pictureWidth, radiusSchema, rowHeightVh, shadowOpacitySchema, shadowSchema, side, sizeOverrides, spacing, SPACING_MAX, textAlign, type Border, type Color, type ColorBackground, type Shadow, type Sides, type SizeOverrides, type Spacing, type SwitcherLayout, type SwitcherText, type TextAlign, type ThemeElement } from "./part-styles";
import { holdsPanels } from "./block-walk";
export { holdsPanels, mapChildBlocks, mapInnerColumns } from "./block-walk";
import { customPictureProblem } from "./custom-picture";
import { isSafeAddress } from "./field-parts";
import { inlinePlain } from "./inline-text";
import { type MenuHover } from "./menu-hover";
import { menuHoverSchema } from "./menu-hover-schema";
import type { MenuLink } from "./navigation";
import { menuLinkSchema } from "./navigation-schema";
import { modalDomId, repeatedModalKey, type RowModal } from "./page-modal";
import { rowModalSchema } from "./page-modal-schema";
import { upgradeBlock, upgradeColumn, upgradeRow } from "./responsive";
import { QUANTITY_PICKERS, type QuantityPicker } from "./quantity-stepper";
import { LOCK_FREE_MAX, LOCK_KEYS, LOCK_PLANS_MAX, lockProblem, UNLOCK_BUTTON_MAX, UNLOCK_NEWS_TEXT_MAX, UNLOCK_NOTE_MAX, type RowGate } from "./content-lock";
import { displaysProblem, publicRows, type Show } from "./visibility";
import { showSchema } from "./visibility-schema";
import { withoutIcons } from "./table-icons";
import { foldTypography, typographyFamilies, type TextGradient, type TypographyGroups } from "./typography";
import { textGradientSchema, typographyGroupsSchema } from "./typography-schema";
import { SIZES, type Size } from "./breakpoints";
import { DESCRIPTION_MAX, EXCERPT_FIELD_MAX, TITLE_MAX, summarize } from "./seo";
import { slugify } from "./slug";
import type { ShopTiles } from "./shop-tiles";
import { SHOP_PART_KEYS, type ShopPart } from "./store-parts";
import {
  SHOWROOM_BENCHES,
  SHOWROOM_BLINDS,
  SHOWROOM_CANVAS_EDGES,
  SHOWROOM_CEILINGS,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAMES,
  SHOWROOM_MOODS,
  SHOWROOM_PASSAGES,
  SHOWROOM_PLAQUES,
  SHOWROOM_HANGINGS,
  SHOWROOM_HUNG_MAX,
  SHOWROOM_SCALE,
  SHOWROOM_ROOFS,
  SHOWROOM_OUTSIDES,
  SHOWROOM_SEASONS,
  SHOWROOM_SIDE_CM,
  SHOWROOM_SKYLIGHTS,
  SHOWROOM_SORTS,
  SHOWROOM_STICKER_MAX,
  SHOWROOM_SURFACES,
  SHOWROOM_TEXT_MAX,
  SHOWROOM_TINTS,
  SHOWROOM_WALL_NAMES,
  SHOWROOM_WALLS,
  SHOWROOM_WORKS_MAX,
  type ShowroomHanging,
  type ShowroomLook,
  type ShowroomSort,
} from "./showroom-choices";
import { THEME_PART_HEADING_MAX, THEME_PART_TEXT_MAX, THEME_STORE_PARTS, type ThemeStorePart } from "./theme-store-parts";
import { termIdsSchema } from "./taxonomy-schema";
import { ICONS, type IconName } from "./icons";
import { SOCIAL_NETWORKS, socialHref, type SocialNetwork } from "./social-links";
import { embedUrl } from "./video-embed";
import type { FeatureRequirement } from "./store-features";
import type { BoxChoice } from "./part-css";

/**
 * A page built from blocks (D42): its title, address, picture, search texts,
 * whether search engines and AI assistants may use it, and its content:
 * rows, each divided into columns (D43), each holding blocks: rich text, a
 * picture (D47), a heading or a button (D49), with settings of their own
 * (D48, D49). Shared by the admin
 * editor (in the browser) and the server, which checks everything again.
 */

export const PAGE_TITLE_MAX = 200;
export const PAGE_SLUG_MAX = 80;
export { EXCERPT_FIELD_MAX };
/** A page's whole address (parents and own part, `projects/project-a`), and how deep pages may nest. */
export const PAGE_PATH_MAX = 240;
export const PAGE_DEPTH_MAX = 4;
export const ALT_MAX = 300;
export const AUTHOR_MAX = 100;
export const BLOCKS_MAX = 100;

/** Kept in step with the `pages_slug_not_reserved` check: the platform's own routes at the root. */
export const RESERVED_PAGE_SLUGS: readonly string[] = [
  "account",
  "admin",
  "api",
  "app",
  "auth",
  "blog",
  "category",
  "cookies",
  "da",
  // The docs portal (D442): `/docs` on Kaizena Flow's site until the docs have their own host, then moved there.
  "docs",
  "en",
  "forgot-password",
  "get-domain",
  "help",
  "holding",
  "mail",
  "nb",
  "nn",
  "no",
  "platform",
  "report",
  "robots",
  "s",
  "setup",
  "sign-in",
  "sign-up",
  "sitemap",
  "status",
  "stores",
  "support",
  "sv",
  "tag",
  "themes",
  "unsubscribe",
  "www",
];

// ---------------------------------------------------------------------------
// Rows and columns
// ---------------------------------------------------------------------------

/**
 * How a row divides its width: each column's share, 0 for a column as wide
 * as what it holds (D80, such as a header's logo and icons beside a menu
 * that takes the rest). A page is rows, one under another; each row has
 * these columns, and each column holds blocks. On phones the columns stack
 * unless the row keeps them side by side.
 */
export const ROW_LAYOUTS = {
  "1": { label: "1 column", widths: [1] },
  "2": { label: "2 columns", widths: [1, 1] },
  "3": { label: "3 columns", widths: [1, 1, 1] },
  "4": { label: "4 columns", widths: [1, 1, 1, 1] },
  "5": { label: "5 columns", widths: [1, 1, 1, 1, 1] },
  "6": { label: "6 columns", widths: [1, 1, 1, 1, 1, 1] },
  "left-sidebar": { label: "Left sidebar", widths: [1, 2] },
  "right-sidebar": { label: "Right sidebar", widths: [2, 1] },
  "both-sidebars": { label: "Left and right sidebars", widths: [1, 2, 1] },
  "fit-sides": { label: "Sides fit, middle fills", widths: [0, 1, 0] },
  "fit-middle": { label: "Middle fits", widths: [1, 0, 1] },
  "fit-end": { label: "Last fits", widths: [1, 0] },
} as const satisfies Record<string, { label: string; widths: readonly number[] }>;

export type RowLayout = keyof typeof ROW_LAYOUTS;
export const ROW_LAYOUT_KEYS = Object.keys(ROW_LAYOUTS) as [RowLayout, ...RowLayout[]];
/** A line of a row's columns holds at most this many (the widest layout's), and a row at most this many lines (D187). */
export const LINE_COLUMNS_MAX = 6;
export const ROW_LINES_MAX = 6;

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

/**
 * A row's padding until it is given its own: 20 px on each side, so rows
 * keep off the window's edges now that the page adds no room of its own at
 * the sides. A row set to 0 keeps 0.
 */
export const ROW_PADDING: Sides = { top: 20, right: 20, bottom: 20, left: 20 };
/** Where a picture or video background is anchored when it is cut to fit (D184). */
export const BACKGROUND_ALIGNS = ["top", "middle", "bottom"] as const;
export type BackgroundAlign = (typeof BACKGROUND_ALIGNS)[number];
/** A row's spacing as drawn: its own, with the default padding where it has none. */
export const rowSpacing = (style: Spacing | undefined): Spacing => ({ ...style, padding: style?.padding ?? ROW_PADDING });

/**
 * What every row, column and block can have (D47–D49): margin and padding,
 * a border, rounded corners and a shadow, and an id and classes of its own
 * for the site (the editor leaves those out, so a class cannot hide what
 * is being edited).
 */
export type PartBase = {
  style?: Spacing;
  border?: Border;
  /** Corner radius in pixels. */
  radius?: number;
  shadow?: Shadow;
  /** The shadow's opacity in per cent (D262, `shadowCss()`): the shadow's own unless set. */
  shadowOpacity?: number;
  htmlId?: string;
  className?: string;
  /** Its name in the builder's Layers (D978): never shown to visitors; without one the builder names it (Row 2, Heading). */
  layerName?: string;
  /** Entrance, hover and scroll effects (D128, `src/lib/motion.ts`). */
  motion?: PartMotion;
  /**
   * A use of a global row, column or component (D98): the saved part's id,
   * on the part the use starts at. What it holds is the global's own, the
   * same on every page (`src/lib/global-parts.ts`).
   */
  global?: string;
  /** Inside a global's use: this part is the page's own, not shared with the global's other uses (D98). */
  local?: true;
  /**
   * A component inside a global (D967): its words, picture and link are each page's own (`OWN_CONTENT` in
   * `src/lib/global-parts.ts`), its look the global's.
   */
  ownContent?: true;
  /**
   * Its sizes scale with the screen (D970, `fluidSize()`): its text sizes and spacing slide from their phone values to their
   * computer values between a phone's width and a computer's, where they differ, in place of steps at the screen sizes between.
   */
  fluid?: true;
  /**
   * The settings that differ at the smaller screen sizes (D179, `src/lib/responsive.ts`): the part's own are its Extra large
   * values, and each size holds only what it changes, read with `valueAt()` from smaller to larger.
   */
  at?: SizeOverrides;
  /** Where the part shows (D179): `hideAt` leaves it out at those sizes (CSS); `show` by sign-in or conditions (phase 4, the server). */
  visibility?: Visibility;
  /**
   * Its text's look per kind of text (D179 phase 3, `src/lib/typography.ts`): family, weight, size, line height, alignment,
   * letter spacing, transform, decoration, style, variant and shadow; a row's or column's is inherited by what it holds.
   */
  typography?: TypographyGroups;
};

/** Where a part shows (D179 6): by screen size for now. */
/**
 * Where a part shows (D179): `hideAt` leaves it out at those sizes (CSS); `show` is who sees it (phase 4, `src/lib/visibility.ts`):
 * never, signed in, signed out or by conditions, decided by the server (`<VisiblePart>`); always when unset.
 */
export type Visibility = { hideAt?: Size[]; show?: Show };
/**
 * A row's or column's background (D48): a colour, or a picture with an
 * optional colour over it. A colour can be see-through (`opacity` 0–99; solid
 * when left out), so what is behind shows through it, blurred if the part
 * has `backdropBlur` (D86).
 */
export type Background =
  | { type: "color"; color: Color; opacity?: number }
  | {
      type: "image";
      /**
       * `small`: the library's 480 px copy, set when the page is read for the site (`withSmallCopies()`), never saved.
       * `medium`: the library's 800 px copy, set the same way, never saved.
       */
      image: { url: string; width: number; height: number; small?: string; medium?: string; focus?: Focus };
      /** A colour laid over the picture, `opacity` 0–100, so text on it can be read. */
      overlay: { color: Color; opacity: number } | null;
      /** How soft the picture is drawn, in pixels (up to `BLUR_MAX`); none when left out. */
      blur?: number;
      /** Pictures of their own at smaller screen sizes (D971); the overlay and the softness are this picture's. */
      atSize?: PicturesAt;
    }
  | GradientBackground;
/** Colours that move (D128): no picture to load; `flow` is how fast they move by themselves. */
export type GradientBackground = {
  type: "gradient";
  style: GradientStyle;
  colors: Color[];
  /** Degrees, for the shifting kind; 135 when left out. */
  angle?: number;
  /** Where a radial blur's colours spread from (D531), anywhere in the part; the centre when left out. */
  focus?: GradientFocus;
  flow?: GradientFlow;
  /** A fine noise over it. */
  grain?: boolean;
  /** How solid the gradient is, 0 to 100 (D183); solid unless set, so what is behind the part shows through. */
  opacity?: number;
  /** A colour over the gradient, as a picture takes one (D183). */
  overlay?: { color: Color; opacity: number } | null;
};
/** How soft a background picture or video may be drawn, in pixels. */
export const BLUR_MAX = 100;
/**
 * A row's background video: plays without sound, on a loop, with a colour
 * and blur over it as a picture takes. `poster` is a still from it, shown
 * until it plays and instead of it for people who prefer less motion.
 */
export type VideoBackground = {
  type: "video";
  video: { url: string };
  poster: { url: string; width: number; height: number } | null;
  overlay: { color: Color; opacity: number } | null;
  blur?: number;
};
/** A row's background: a column's, or a video (rows only). */
export type RowBackground = Background | VideoBackground;

/**
 * Text alignment by screen as pages had it before D179 (D48): phones, from tablets (768 px) and from computers (1024 px) up;
 * each unset follows the smaller. Read on load into a part's `align` and its overrides (`upgradeBlock()`); the editor's
 * three screens still show it so (`alignView()`) until the per-size editor.
 */
export type TextAlignments = { mobile?: TextAlign; tablet?: TextAlign; desktop?: TextAlign };

/** How a picture is cropped (D48); none keeps its own shape. */
export const IMAGE_SHAPES = {
  landscape: "Landscape",
  portrait: "Portrait",
  panorama: "Panorama",
  square: "Square",
  circle: "Circle",
} as const;
export type ImageShape = keyof typeof IMAGE_SHAPES;

/** Each crop's width over its height. Kept in step with the aspect classes in `SHAPES` (page-block.tsx); a test holds them. */
export const IMAGE_SHAPE_RATIO: Record<ImageShape, number> = { landscape: 4 / 3, portrait: 3 / 4, panorama: 3, square: 1, circle: 1 };
/** A picture taken from a custom field is not known by its size where it is drawn (`field-binding.ts`); this stands in for it. */
export const BOUND_PICTURE_SIZE = { width: 1600, height: 1200 } as const;


/**
 * A block taking what it shows from a custom field of the thing the page
 * belongs to (D118, `src/lib/field-binding.ts`): a heading's text, a rich
 * text's words, a picture, a button's address. The block's own content is
 * what shows where the field has none, when `fallback` is on; else such a
 * block is left out. Kept only on the blocks that can take a field.
 */
export type FieldBinding = {
  fieldId: string;
  fallback?: boolean;
  /** Whose field: the thing the page is on (none), or the store itself (D120), which any store page, layout, header or footer can take. */
  source?: FieldSource;
};
export type Bindable = { bind?: FieldBinding };
/** Whose custom fields a component shows (D120): the thing it is on, or the store itself. */
export type FieldSource = "store";

/** Rich text (D42); its alignment, font and the rest of its look are its typography (D179). */
export type RichTextBlock = PartBase & Bindable & { id: string; type: "richText"; doc: RichTextDoc };
/**
 * A picture (D47): uploaded and shrunk in the browser; none yet while it is being set up. It is drawn at its own size and
 * never larger (D151), shrinking only to fit a narrower column or a phone; `maxWidth` makes it narrower and `align` places it.
 */
export type ImageBlock = PartBase & Bindable & {
  id: string;
  type: "image";
  /**
   * `small`: the library's 480 px copy, set when the page is read for the site (`withSmallCopies()`, D336), never saved.
   * `medium`: the library's 800 px copy, set the same way, never saved.
   */
  image: { url: string; width: number; height: number; alt: string; small?: string; medium?: string; focus?: Focus } | null;
  /** Pictures of their own at smaller screen sizes (D971), described by the main picture's words. */
  atSize?: PicturesAt;
  caption: string;
  /** Where the picture leads when pressed (a web address, a page like /about, #anchor, mailto: or tel:); none for a plain picture. */
  href?: string;
  newTab?: boolean;
  shape?: ImageShape;
  /** The widest it is drawn, in pixels. Left out: the picture's own width (for a crop, the crop's own width). Never enlarges. */
  maxWidth?: number;
  /** Where it sits when narrower than its column, as text is aligned; left unless set. The caption follows. */
  align?: TextAlign;
};

/** A picture a component shows, as an image block's: uploaded and shrunk in the browser, its description for screen readers. */
export type BlockPicture = { url: string; width: number; height: number; alt: string; small?: string; medium?: string };
/** Where a Before and after's slider starts unless set: the middle. */
export const BEFORE_AFTER_START = 50;
export const BEFORE_AFTER_LABEL_MAX = 40;

/**
 * Before and after: two pictures of the same view, one over the other, with a slider down the middle. The visitor drags it (or moves it with
 * the arrow keys) to show more of the before picture on the left or of the after picture on the right. It is drawn at the before picture's
 * size, or the crop `shape` chooses, never enlarged (as an image block, D151), no wider than `maxWidth`; the after picture is fitted to it.
 * Each picture has its words in a corner, "Before" and "After" in the visitor's language unless the owner writes their own, or none.
 */
export type BeforeAfterBlock = PartBase & {
  id: string;
  type: "beforeAfter";
  before: BlockPicture | null;
  after: BlockPicture | null;
  /** The words on each picture; the visitor's language's "Before" and "After" unless written. */
  beforeLabel?: string;
  afterLabel?: string;
  /** No words on the pictures. */
  hideLabels?: boolean;
  /** Where the slider starts, in percent of the width from the left: the middle unless set. */
  start?: number;
  shape?: ImageShape;
  /** The widest it is drawn, in pixels; the before picture's own width unless set. Never enlarges. */
  maxWidth?: number;
  align?: TextAlign;
};

/** Whether a Before and after has both its pictures, which it needs to show. */
export const beforeAfterShows = (block: Pick<BeforeAfterBlock, "before" | "after">): boolean => Boolean(block.before && block.after);

/**
 * An animation (D538, `src/lib/animation.ts`): a picture that moves, with a see-through background, such as an animated logo. It plays
 * by itself without sound or controls when it comes into view, once unless `loop` is set, and rests on its last frame; visitors who
 * prefer less motion, and browsers that cannot play it, get that last frame as a picture. Its description names it to screen
 * readers. It is sized, placed and linked as a picture is, by its still.
 */
export type AnimationBlock = PartBase & {
  id: string;
  type: "animation";
  /** What the owner's browser made of the WebM they chose (`makeAnimation()`); none until one is uploaded. */
  animation: AnimationFile | null;
  /** A Lottie or Rive file, or a Spline scene, played in its place (D972); `animation` is then null. */
  vector?: AnimationVector;
  /** When a Lottie or Rive plays: when it comes into view unless set (D972). */
  play?: VectorPlay;
  /** What it shows, for screen readers. */
  alt: string;
  /** Goes round and round instead of playing once. */
  loop?: boolean;
  /** Where it leads when pressed, as a picture's link; none unless set. */
  href?: string;
  newTab?: boolean;
  /** The widest it is drawn, in pixels; its own width unless set. Never enlarges. */
  maxWidth?: number;
  /** Where it sits when narrower than its column; left unless set. */
  align?: TextAlign;
};

/** An animation as the picture it is sized and placed as: its still, or a Lottie's, Rive's or Spline's shape (D972), with its description. Null without one. */
export const animationPicture = (block: Pick<AnimationBlock, "animation" | "vector" | "alt">): BlockPicture | null =>
  block.animation
    ? { url: block.animation.still.url, width: block.animation.still.width, height: block.animation.still.height, alt: block.alt }
    : block.vector
      ? { url: block.vector.url, width: block.vector.width, height: block.vector.height, alt: block.alt }
      : null;

/** Whether an animation has something to play: its see-through video, or a Lottie, Rive or Spline (D972). */
export const animationShows = (block: Pick<AnimationBlock, "animation" | "vector">): boolean => block.animation !== null || Boolean(block.vector);

/** How big an animation is drawn: as a picture block of its still would be. */
export const animationDisplaySize = (block: Pick<AnimationBlock, "animation" | "vector" | "alt" | "maxWidth">): { width: number; height: number } | null =>
  imageDisplaySize({ image: animationPicture(block), maxWidth: block.maxWidth });

/**
 * How big a picture block draws its picture, in pixels, and the only place that is worked out: the picture's own size (for a
 * crop, the largest crop of that shape inside it, so a crop is never enlarged), no wider than `maxWidth`. Null without a picture.
 */
export function imageDisplaySize(block: Pick<ImageBlock, "image" | "shape" | "maxWidth">): { width: number; height: number } | null {
  const picture = block.image;
  if (!picture) return null;
  const ratio = block.shape ? IMAGE_SHAPE_RATIO[block.shape] : picture.width / picture.height;
  const own = Math.min(picture.width, picture.height * ratio);
  const width = Math.max(1, Math.round(Math.min(own, block.maxWidth ?? Infinity)));
  return { width, height: Math.max(1, Math.round(width / ratio)) };
}
/** How big a Before and after is drawn: as an image block of its before picture would be, the after picture fitted to it. */
export const beforeAfterDisplaySize = (block: Pick<BeforeAfterBlock, "before" | "shape" | "maxWidth">): { width: number; height: number } | null =>
  imageDisplaySize({ image: block.before, shape: block.shape, maxWidth: block.maxWidth });

/** Whether a block draws a picture whose own width is its box's (D151): a picture, a Before and after with its before picture, or an animation. */
export const hasPictureBox = (block: PageBlock): boolean =>
  (block.type === "image" && block.image !== null) ||
  (block.type === "beforeAfter" && block.before !== null) ||
  (block.type === "animation" && animationShows(block));

/** Heading levels: 1 is the page's main heading, used once (D49). */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
/** How large a heading looked, apart from its level, before the Typography panel (D49; folded into it on read, D179). */
export const HEADING_SIZES = { sm: "Small", md: "Medium", lg: "Large", xl: "Extra large", "2xl": "Huge" } as const;
export type HeadingSize = keyof typeof HEADING_SIZES;
export const FONT_WEIGHTS = { normal: "Normal", medium: "Medium", semibold: "Semibold", bold: "Bold" } as const;
export type FontWeight = keyof typeof FONT_WEIGHTS;
export const HEADING_MAX = 300;

/** A heading (D49): one line of text at a level, with its look. */
export type HeadingBlock = PartBase & Bindable & {
  id: string;
  type: "heading";
  text: string;
  level: HeadingLevel;
  /** Its size, weight (the theme's unless set, D60), alignment, font and colour are its typography (D179, D180); its size by level unless set. */
  /**
   * A dual heading (D425): words after the first, in the same heading, such as "We are" and "Kaizena Flow". Each part has a
   * look of its own (typography `first` and `second`, over the heading's `text`); the heading is one heading to a screen reader.
   */
  second?: string;
  /** A dual heading's two parts one under the other, rather than side by side on one line (per size in `at`, D179). */
  stack?: boolean;
  /**
   * Words that take turns with the second part (D963, `heading-turns.ts`): "We make" "shoes", then "bags", then "hats", one at a time
   * every `turnSeconds` (`TURN_SECONDS` unless set), each in the second part's look. Only with a second part; empty words are skipped.
   */
  turns?: string[];
  turnSeconds?: number;
};

/** The most words that take turns with a heading's second part (D963), and each one's length. */
export const HEADING_TURNS_MAX = 5;
export const HEADING_TURN_MAX = 60;

/** The words of a heading that take turns (D963): the second part, then each written word; none without a second part or another word. */
export function headingTurns(block: Pick<HeadingBlock, "second" | "turns">): string[] {
  const others = (block.turns ?? []).map((word) => word.trim()).filter(Boolean);
  return isDualHeading(block) && others.length > 0 ? [block.second!.trim(), ...others] : [];
}

/** Whether a heading has a second part to draw (D425). */
export const isDualHeading = (block: Pick<HeadingBlock, "second">): boolean => Boolean(block.second?.trim());

export const BUTTON_VARIANTS = { filled: "Filled", outline: "Outline", text: "Text link" } as const;
export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
export const BUTTON_SIZES = { sm: "Small", md: "Medium", lg: "Large" } as const;
export type ButtonSize = keyof typeof BUTTON_SIZES;
export const BUTTON_SHAPES = { rounded: "Rounded", pill: "Pill", square: "Square" } as const;
export type ButtonShape = keyof typeof BUTTON_SHAPES;
export const BUTTON_LABEL_MAX = 100;

/**
 * A button (D49): a link that looks like a button. Shown once it has both
 * its text and its address; the defaults are filled, medium and rounded.
 */
export type ButtonBlock = PartBase & Bindable & {
  id: string;
  type: "button";
  label: string;
  /** Its weight (medium unless set) and font are its typography (D179). */
  href: string;
  newTab?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  fullWidth?: boolean;
  /** Where the button sits, as text is aligned. */
  align?: TextAlign;
  /** The fill (or an outline's line and text); the site's text colour unless chosen. Its text colour is its typography (D180). */
  fill?: Color;
  /** How it answers the pointer (D206); the theme's choice unless set. */
  hover?: ButtonHover;
};

/** What a content grid shows (D51): its kinds of content; articles come with the articles themselves. */
export const GRID_CONTENT = { pages: "Pages", articles: "Articles", products: "Products", custom: "Custom items", entries: "Content entries" } as const;
export type GridContent = keyof typeof GRID_CONTENT;
/**
 * Where a grid's items come from: the pages of the page's owner, or
 * products. On Kaizen's pages a store and market are named; on a store's
 * own pages (D53) they are the store's products in the shopper's market.
 */
export type GridSource =
  /** `parent`: only the pages nested directly under that address (`projects`), or `@this` for the page the grid is on. */
  | { type: "pages"; parent?: string }
  /** `blog`: only one of the store's blogs' articles (D341), by id; none, every blog's. */
  | { type: "articles"; blog?: string }
  /** Items the owner writes by hand (D155): they live in the block (`ContentGridBlock.items`), as testimonials' do. */
  | { type: "custom" }
  /** The published entries of one of the owner's content types (D326), named by the type's fixed key, so a copied page needs no remapping. */
  | { type: "entries"; contentType: string }
  | { type: "products"; storeId?: string; market?: string; /** Products picked for each shopper by the store's recommendations (D139), on a store's own pages. */ recommend?: GridRecommend };

/**
 * A product grid that recommends (D139): which of upsells, cross-sells and complements it mixes, and whether a line says why
 * each product is shown. The grid's categories and tags keep it to those products, its limit says how many.
 */
export type GridRecommend = { mix: { upsell: boolean; crossSell: boolean; complement: boolean }; explain: boolean };
export const DEFAULT_GRID_RECOMMEND: GridRecommend = { mix: { upsell: true, crossSell: true, complement: true }, explain: true };
/** A grid's source with only what moves between stores: no store or market, the recommendation options kept. */
export const ownProducts = (source: GridSource): GridSource =>
  source.type === "products"
    ? { type: "products", ...(source.recommend && { recommend: source.recommend }) }
    : // Another owner's parent page is not this one's; "the page it is on" moves with the grid.
      source.type === "pages" && source.parent !== "@this"
      ? { type: "pages" }
      : source;
export const GRID_SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  title: "Title, A to Z",
  priceLow: "Price, low to high",
  priceHigh: "Price, high to low",
  /** The owner's order of the grid's one category or tag (D319); with none or several, newest first. */
  manual: "Your order (one category or tag)",
} as const;
export type GridSort = keyof typeof GRID_SORTS;
/** Sorts that need prices: products only. */
export const PRICE_SORTS: readonly GridSort[] = ["priceLow", "priceHigh"];
/** Sorts a grid of products only can have: the price sorts and the owner's order of a category or tag (D319). */
export const PRODUCT_SORTS: readonly GridSort[] = [...PRICE_SORTS, "manual"];
export const GRID_LIMIT_MAX = 48;
/** The most custom fields a content grid's tile shows (D120). */
export const TILE_FIELDS_MAX = 3;
/** A grid's columns by screen as pages had them before D179: now its `columns` (Extra large) and overrides (`upgradeBlock()`). */
export type GridColumns = { mobile: number; tablet: number; desktop: number };
/** A tile's parts, each on or off per grid. */
export const GRID_ELEMENTS = { image: "Picture", heading: "Heading", excerpt: "Excerpt", price: "Price", button: "Button" } as const;
export type GridElement = keyof typeof GRID_ELEMENTS;
/** A tile's own box: background, padding, border, corners and shadow. */
export type GridTile = {
  background?: Color;
  /** The card's text colour: its words, and (through the muted colour) its secondary words. */
  color?: Color;
  /** Space inside the card, around the picture and the words. */
  padding?: number;
  /** Space around the words only (not the picture), so a picture can reach the card's edge while the words keep clear of it: one number for every side, or each side's. */
  contentPadding?: number | Sides;
  border?: Border;
  radius?: number;
  shadow?: Shadow;
  shadowOpacity?: number;
};

/** Custom grid items (D155): the most one grid holds, beyond `ITEMS_MAX` because a copied grid can be large; still one block. */
export const CUSTOM_ITEMS_MAX = 60;
export const CUSTOM_TITLE_MAX = 200;
export const CUSTOM_TEXT_MAX = 600;
export const CUSTOM_ALT_MAX = 200;
export const CUSTOM_BUTTON_MAX = 60;
export const CUSTOM_BADGE_MAX = 40;
export const CUSTOM_PRICE_TEXT_MAX = 60;
export const CUSTOM_DETAIL_LABEL_MAX = 60;
export const CUSTOM_DETAIL_TEXT_MAX = 120;

/** Where a custom item goes: the menu link shape (D52, D85), by slug, resolved where it is shown so a copy never carries another store's ids. */
export type ItemLink = MenuLink;

/**
 * One item of a grid of custom items (D155): the fields a tile of a page, an article or a product shows, in the owner's own
 * words. `priceText` is plain text, never a price: no VAT label, no cart, nothing a shopper pays.
 */
export type CustomGridItem = {
  /** Keeps the item's texts' translations. */
  id: string;
  title: string;
  /** Plain text, clamped by the grid's `excerptLines`. */
  text: string;
  picture: { url: string; width: number; height: number; alt: string } | null;
  link: ItemLink | null;
  /** Empty uses the grid's, then "Read more". */
  buttonLabel: string;
  /** YYYY-MM-DD, drawn like an article's date. */
  date: string | null;
  /** The owner's words over the picture ("New", "-20 %"). */
  badge: string;
  /** Plain text in a price's place ("From 199 kr"): not a live price. */
  priceText: string;
  /**
   * At most `TILE_FIELDS_MAX` lines, one each, as custom fields' tile lines. Each has an id of its own (unique in the item),
   * which its translations are kept by, so taking a line out or moving one never puts a translation on another line.
   */
  details: { id: string; label: string; text: string }[];
};

/** An item shows once it has something to show: a title, a picture or text. */
export const customItemShows = (item: CustomGridItem): boolean =>
  item.title.trim() !== "" || item.text.trim() !== "" || item.picture !== null;

/**
 * A content grid (D51): items of one kind, chosen by categories and tags
 * (a category includes its subcategories; with both, an item needs one of
 * each), sorted and limited, shown as tiles in columns by screen. Each
 * tile has a picture, heading, excerpt, price (products) and button,
 * each switched on or off, styled like the components they resemble.
 */
export type ContentGridBlock = PartBase & {
  id: string;
  type: "contentGrid";
  /** The tiles' fonts and sizes are its typography (D179): the tiles' text, their titles, excerpts and prices. */
  source: GridSource;
  categories: string[];
  tags: string[];
  sort: GridSort;
  limit: number;
  /** Columns at Extra large; the smaller sizes' in `at` (D179). */
  columns: number;
  show: Record<GridElement, boolean>;
  /** The button's text; empty uses "Read more" or "View product" in the content's language. */
  buttonLabel: string;
  /** Shown when nothing matches; empty shows nothing. */
  emptyText: string;
  /**
   * A "Filter and sort" button over a product grid on a store's page
   * (D83): shoppers narrow and order its products, the grid following at
   * once, with the choices in the address as on the listing pages (D78).
   */
  filters?: boolean;
  /**
   * A product grid's own choice for its tiles' stock left and quantity chooser with Add to cart (D557): absent, each follows the store's
   * product settings (Settings, Products); `show` or `hide` says otherwise for this grid.
   */
  shopTiles?: ShopTiles;
  /** Pictures cropped alike keep the tiles even; landscape unless chosen. */
  /**
   * `theme` draws product tiles as the store theme's product cards (D60):
   * their picture shape, card style and alignment. The default for
   * products; landscape for pages and articles.
   */
  imageShape?: ImageShape | "original" | "theme";
  headingLevel: Exclude<HeadingLevel, 1>;
  /** Lines of excerpt at most. */
  excerptLines: number;
  /**
   * Custom fields (D120) a tile shows under its title, one line each (up to
   * `TILE_FIELDS_MAX`, by field id): only the plain ones of products, pages and articles.
   */
  tileFields?: string[];
  button?: Pick<ButtonBlock, "variant" | "size" | "shape" | "fill">;
  tile?: GridTile;
  /** Space between tiles, in pixels. */
  gap: number;
  /**
   * Tiles in a row that scrolls sideways (`Carousel`), the columns as many to a screen; a grid unless set. Per size in `at`
   * (D179): a carousel on Small only is a grid from Medium up (the replicator's copy of a page whose product rows scroll on
   * a phone only).
   */
  display?: "carousel";
  /** A carousel shows part of the next tile, so it is seen to scroll. */
  peek?: boolean;
  /** What a carousel does besides scrolling (D155, B): arrows, dots, where a tile rests, going round, autoplay. The default is arrows only. */
  carousel?: CarouselSettings;
  /** The items of a grid of custom items (D155; `source.type` "custom"), in the owner's order; never with another source. */
  items?: CustomGridItem[];
};

/**
 * The parts of a product's page (D79), each a component a product layout
 * places: they show the product the layout is used for, so they belong
 * only in product layouts.
 */
export const PRODUCT_PARTS = {
  back: "Back link",
  gallery: "Pictures",
  title: "Title",
  price: "Price",
  campaigns: "Campaigns",
  rating: "Rating",
  reviews: "Reviews",
  notice: "Business-only notice",
  host: "Host",
  buy: "Buy",
  description: "Description",
  withdrawal: "Right of withdrawal",
  safety: "Product safety",
  related: "Related products",
  fields: "Custom fields",
  field: "Custom field",
  loop: "Field loop",
  question: "Product question",
  free_shipping: "Free shipping",
  you_saved: "You saved",
} as const;
export type ProductPart = keyof typeof PRODUCT_PARTS;
export const RELATED_MAX = 12;

/**
 * The product parts that stand behind a store feature (D178): drawn only while it is on, left out of the builder's palette while it is
 * off, and shown as switched off on the canvas of a layout that holds one (`src/lib/part-features.ts`).
 */
export const PRODUCT_PART_FEATURES: Partial<Record<ProductPart, FeatureRequirement>> = {
  notice: "business",
  // A stay's or rental's host (D71): hosts are part of Stays and rentals.
  host: "bookings",
  // Product reviews (D301): the stars by the title and the reviews themselves.
  rating: "reviews",
  reviews: "reviews",
};

/** How custom fields (D118) are drawn: a specification table, `label: value` lines or small cards. */
export const FIELD_DISPLAYS = { table: "Table", list: "List", cards: "Cards" } as const;
export type FieldDisplay = keyof typeof FIELD_DISPLAYS;

/**
 * The field loop (D120): a repeater's rows, each drawn as a small layout made
 * of slots filled from the row's sub fields (a picture, a title, a text, a
 * link, a badge), in a product layout (the `loop` part) or on a page.
 */
export const LOOP_LAYOUTS = { cards: "Cards", list: "List", grid: "Grid of pictures", columns: "Columns" } as const;
export type LoopLayout = keyof typeof LOOP_LAYOUTS;
export const LOOP_SLOTS = { image: "Picture", title: "Title", text: "Text", link: "Link", badge: "Badge" } as const;
export type LoopSlot = keyof typeof LOOP_SLOTS;
/** Which sub field (by id) fills each slot of a row; a slot left out draws nothing. */
export type LoopSlots = Partial<Record<LoopSlot, string>>;
export const LOOP_COLUMNS = [2, 3, 4] as const;
export type LoopColumns = (typeof LOOP_COLUMNS)[number];
/** What a field loop is set to, in a page's block and (its layout, columns, slots and link) in a product layout's part. */
export type LoopConfig = {
  /** The repeater (a top-level field, by id) and its group. */
  fieldId?: string;
  groupId?: string;
  layout?: LoopLayout;
  /** Columns on larger screens, for the grid and columns layouts. */
  columns?: LoopColumns;
  slots?: LoopSlots;
  /** The whole card is the link (else the title is); never a link inside a link. */
  linkWholeCard?: boolean;
  showHeading?: boolean;
  heading?: string;
};

/**
 * A part of the product's page (D79). Each part takes only the settings
 * that concern it, all optional, with defaults that draw the page as it
 * was before layouts: the title (with the wishlist heart) at the theme's
 * heading size, a large price, headings over the description, safety
 * information and related products in the shopper's language unless one
 * of the store's own is given.
 */
export type ProductBlock = PartBase & {
  id: string;
  type: "product";
  part: ProductPart;
  /** The title's size and the text's alignment are its typography (D179). */
  /** The title: the wishlist heart beside it; on unless off. */
  wishlist?: boolean;
  /** The price: large unless off. */
  large?: boolean;
  /** The pictures: the strip of small pictures below; on unless off. */
  thumbnails?: boolean;
  /** Description, safety, related: a heading over them; on unless off. */
  showHeading?: boolean;
  /** That heading's own text; empty uses the built-in one in the shopper's language. */
  heading?: string;
  /** Related products: how many at most, and columns (Extra large; the smaller sizes' in `at`, two on Small and four above unless set). */
  limit?: number;
  columns?: number;
  /** Custom fields (D118): the group (none: all the product's groups in order); a single `field` names its group too. */
  groupId?: string;
  /** A single custom field: its id (`f_…`). */
  fieldId?: string;
  /** Custom fields: how they are drawn; a table unless set. */
  display?: FieldDisplay;
  /** Custom fields: each field's label beside its value; on unless off. */
  showLabel?: boolean;
  /** Custom fields: the store's own (D120) rather than the product's. */
  source?: FieldSource;
  /** The field loop part (D120): a repeater's rows (`fieldId`, `groupId`, `heading` as above) as cards, a list or columns. */
  loop?: Pick<LoopConfig, "layout" | "columns" | "slots" | "linkWholeCard">;
  /** Buy: from this many variants each option is a list of its own (D320); 12 unless set (`OPTIONS_FROM`). */
  optionsFrom?: number;
  /** Buy: how the shopper chooses how many (D430): − and + buttons, the number box alone, or none; the store's (`stores.quantity_picker`) unless set. */
  quantity?: QuantityPicker;
  /** Buy: where the store offers quotes (D431), Request a quote beside Add to cart or instead of it; beside unless set. */
  quote?: "beside" | "instead";
  /** Product question (D431): a question to the store's inbox (unless set), or a request for a quote of the product. */
  questionKind?: "question" | "quote";
  /** Product question: the words under its heading, its button's and what the shopper reads once sent; empty uses the shopper's language's. */
  intro?: string;
  buttonLabel?: string;
  successMessage?: string;
  /** Product question: whether each field is asked and needed (`hidden`, `optional`, `required`); the email address always is. */
  questionFields?: { name?: ProductFieldNeed; phone?: ProductFieldNeed; company?: ProductFieldNeed; message?: ProductFieldNeed };
  /** Product question: addresses a copy of each question is emailed to (never shown on the site), at most 5. */
  recipients?: string[];
};

/** Whether a product question's field is asked, and needed (D431). */
export type ProductFieldNeed = "hidden" | "optional" | "required";

/**
 * The parts of a site's header and footer (D80), each a component a header
 * or footer layout places: they show the site's own logo, menus, countries
 * and details, so they belong only in headers and footers. A store's cart,
 * wishlist, search, countries and buyer switch are a store's alone;
 * Kaizen's sign-up button is Kaizen's.
 */
export const SITE_PARTS = {
  logo: "Logo",
  menuButton: "Phone menu button",
  search: "Search",
  account: "Account or sign in",
  wishlist: "Wishlist",
  cart: "Cart",
  markets: "Countries",
  buyerSwitch: "Business or private",
  colorMode: "Light or dark",
  signUp: "Start your store",
  business: "Business details",
  cookies: "Cookies link",
  withdrawal: "Withdrawal link",
  /** A link to the page in each of the site's languages, where the owner places it (D312 for Kaizena Flow's own site, D479 for a store). */
  languages: "Languages",
} as const;
export type SitePart = keyof typeof SITE_PARTS;
/** The site parts that stand behind a store feature (D178), as `PRODUCT_PART_FEATURES` for a header's or footer's parts. */
export const SITE_PART_FEATURES: Partial<Record<SitePart, FeatureRequirement>> = {
  buyerSwitch: "business",
  // The online shop's own (D178 step 5): a website has no My account, wishlists or cart to link to, and its header no search icon:
  // its search finds its pages (D1027 part 3), reached by the search component or a link to /search, not on every page's header.
  search: "shop",
  account: "shop",
  wishlist: "shop",
  cart: "shop",
};
const STORE_PARTS: readonly SitePart[] = ["search", "wishlist", "cart", "markets", "buyerSwitch", "colorMode", "withdrawal"];
// The languages are every site's (D479): a store's switcher as Kaizena Flow's (D312).
const KAIZEN_PARTS: readonly SitePart[] = ["signUp"];

/**
 * The site parts an owner's headers and footers offer: a store's (with a store id) or Kaizen's (null). Kaizena Flow's own store (D466,
 * `house`) serves Kaizena Flow's site (D484), so it offers both: a store's parts and Kaizena Flow's *Start your store*.
 */
export const sitePartsFor = (storeId: string | null, house = false): SitePart[] =>
  (Object.keys(SITE_PARTS) as SitePart[]).filter((part) => house || !(storeId === null ? STORE_PARTS : KAIZEN_PARTS).includes(part));

export const LOGO_HEIGHT = { min: 16, max: 160, header: 40, footer: 32 } as const;

/**
 * A part of the site's header or footer (D80). Each takes only the settings
 * that concern it, all optional: the logo's height, and the countries as a
 * drop-down list or as links, side by side or one under another. Menus are
 * menu components (`MenuBlock`, D85), which any page can have.
 */
export type SiteBlock = PartBase & {
  id: string;
  type: "site";
  part: SitePart;
  align?: TextAlign;
  /** The logo's height in pixels; the header's or footer's usual one unless set. */
  height?: number;
  /**
   * The logo as an animation (D538): played once a visit where the logo part is, then resting on its last frame, which is the logo
   * there. It is drawn at the logo's height, so it is framed on the logo itself. The site's logo stays what every other place shows.
   */
  animation?: AnimationFile;
  /**
   * The search part as its field in the header (code review FF8): a shopper types at once, suggestions coming as they type; on phones it
   * stays the icon to the search page. Unset, the icon everywhere, as before.
   */
  searchField?: boolean;
  /** The countries as links: side by side (the default) or one under another. */
  direction?: "row" | "column";
  /** The countries: a drop-down list (the default) or links to each. */
  display?: "dropdown" | "list";
  /**
   * The language switcher (D479, `src/lib/language-switch.ts`): its languages side by side (the default), one under another or in a
   * drop-down list; each by its name (the default), its short code or no words; with its flag or not. Each can differ by screen size (`at`).
   */
  switcher?: SwitcherLayout;
  langText?: SwitcherText;
  langFlag?: boolean;
  /**
   * The phone menu button's menu, or the Cart component's slide-out cart (D571), `src/lib/menu-drawer.ts`: how it opens, from where,
   * and on what background.
   */
  drawer?: MenuDrawer;
};

export { MENU_SIDES, MENU_TYPES, type MenuSide, type MenuType } from "./menu-drawer";

/**
 * The phone menu a menu button opens: its kind, the edge it comes from and its background, which is a column's (a colour, picture or
 * gradient, with layers over it and a hue, D534). Each is left out while it is the default, so a button with none set opens the menu as before.
 */
export type MenuDrawer = {
  type?: MenuType;
  side?: MenuSide;
  background?: Background;
  backgroundLayers?: BackgroundLayer[];
  backgroundHue?: number;
  /** What is behind the menu blurred, in pixels (D86): with no background or a see-through colour, the page shows through as frosted glass. */
  backdropBlur?: number;
  /** The phone menu button's: which of the owner's menus (D85) it opens; unset, the header's menu (`phoneMenuIds()`). */
  menuId?: string;
};

/**
 * One of the owner's menus (D85), chosen by id, in any page, header or
 * footer: its links side by side (links under a link open below it) or one
 * under another, optionally left out on phones (where the phone's menu has
 * the main one).
 */
export type MenuBlock = PartBase & {
  id: string;
  type: "menu";
  /** The menu; none chosen yet shows nothing. */
  menuId?: string;
  direction?: "row" | "column";
  align?: TextAlign;
  /** How the links answer the pointer and show the page shown (D207); the links' own grey hover unless set. */
  itemHover?: MenuHover;
};

/**
 * The store's search (D112): its search box and, unless `results` is off,
 * what was searched for, as the standard search page shows it. A store's own
 * search page is built with it (its address `/search`), and a page that is
 * only about finding something, such as the 404 page, takes just the box.
 * A store's pages only.
 */
export type SearchBlock = PartBase & {
  id: string;
  type: "search";
  /** Show the results as well as the box (on by default); the box alone leads to the search page. */
  results?: boolean;
};

/**
 * The email box of a lock's gate row (D974, `docs/locked-content.md`): the visitor types their email, gets the store's sign-in code and
 * reads on. Stands only in the gate row (`lockProblem()`), which brings it; not in the palette. Its words are the visitor's language's
 * (`t(lang).lock`) until the owner writes their own.
 */
export type UnlockBlock = PartBase & {
  id: string;
  type: "unlock";
  /** The button's words: *Read on* unless written. */
  button?: string;
  /** The line under the box, what happens next: *We will email you a code. No password.* unless written. */
  note?: string;
  /** Offer a box to tick for the store's newsletter beside the email: on unless `false`. Never ticked, never the price of reading. */
  news?: false;
  /** That box's sentence, kept with the consent: the store's usual one unless written. */
  newsText?: string;
};

/**
 * Plans: what each plan costs and includes, as cards and, if wanted, the comparison table (D132), read where the page is shown. Kaizena
 * Flow's plans on its pages (D142, `commerce.plans`, `plan_prices`, `plan_features`); a store's plan products on its pages (D912).
 */
export type PlansBlock = PartBase & {
  id: string;
  type: "plans";
  /** The currency the prices show in; none: the platform's first. */
  currency?: string;
  /**
   * Which price each card shows; both (the default) shows the monthly price and the yearly one under it. With `switcher` it is the one
   * the cards start on (monthly unless yearly).
   */
  interval?: "month" | "year";
  /** Visitors switch between monthly and yearly prices above the cards (D481). */
  switcher?: boolean;
  /** `hide_whole` leaves the decimals off whole amounts (€20, not €20.00); an amount with cents keeps them, so nothing is rounded (D481). */
  decimals?: "hide_whole";
  /** The plan marked as the one to choose ("Most popular"); an id of Kaizena Flow's plans, or of the store's plan products. */
  highlightId?: string;
  /**
   * On a store's page (D914), only the plans in this product category or one under it, so each of the store's products has a pricing table of
   * its own plans; none shows every plan the store sells. Kaizena Flow's own plans are one set and take none.
   */
  categoryId?: string;
  /** Only these plans (D979): a members lock's gate shows the plans that open it; absent shows every plan (or the category's). */
  planIds?: string[];
  /** Show the comparison table of features under the cards. */
  comparison?: boolean;
  /**
   * Each card's *What's included*, its list of features (on unless false): off where the comparison table says it, so the cards keep only
   * their prices and limits (the owner, 11 December 2026).
   */
  included?: boolean;
  /** The words on each card's button, and where it leads (sign-up unless chosen). */
  buttonLabel: string;
  buttonHref: string;
};

/**
 * Kaizena Flow's paid extensions (D748 E8, `docs/extensions.md` 11): a card for each extension on offer with its line, its price (and its
 * founding price while founding prices are offered), what its smallest size includes, which plans include it, whether it is sold on its own,
 * and a free trial; then the bundles with what each saves. The catalogue is the platform's (`commerce.extensions`, their sizes, prices and
 * bundles, `plan_extension_grants`), read where the page is shown (`ExtensionsSection`), so a price changed shows with no edit to the page.
 * Kaizena Flow's own pages only, as plans are.
 */
export type ExtensionsBlock = PartBase & {
  id: string;
  type: "extensions";
  /** The currency the prices show in; none: the one most prices are in. */
  currency?: string;
  /**
   * Which price each card shows, as on the Plans block: both (the default) shows the monthly price and the yearly one under it. With
   * `switcher` it is the one the cards start on (monthly unless yearly).
   */
  interval?: "month" | "year";
  /** Visitors switch between monthly and yearly prices above the cards, as on the Plans block. */
  switcher?: boolean;
  /** `hide_whole` leaves the decimals off whole amounts, as on the Plans block. */
  decimals?: "hide_whole";
  /** The extension (its id) or bundle (its uuid) marked as the one to choose. */
  highlightId?: string;
  /** Under the cards, a table with every extension shown in a row and a tick for each bundle and plan that includes it. */
  comparison?: boolean;
  /** The bundles under the extensions; shown unless set false. */
  bundles?: boolean;
  /**
   * The extensions and bundles switched off on this block, by id (an extension's id, a bundle's uuid): everything else shows, so one added to
   * the catalogue later shows until it is switched off here too.
   */
  hide?: string[];
  /** The words on each card's button, and where it leads (sign-up unless chosen). */
  buttonLabel: string;
  buttonHref: string;
};

/**
 * A domain search (D315, `docs/domains.md` 16): a visitor types a name and sees which endings are free and what each costs a year with a
 * store on Kaizena Flow, from the same search and prices the admin uses, read as they search. Kaizena Flow's own pages only. The words are the
 * page's own; empty ones take the language's (`DOMAIN_SEARCH_WORDS`).
 */
export type DomainSearchBlock = PartBase & {
  id: string;
  type: "domainSearch";
  /** A line above the search box. */
  heading?: string;
  placeholder?: string;
  /** The search button's words. */
  buttonLabel: string;
  /** The endings suggested first, without the dot (`com`, `shop`); none: Kaizena Flow's own list. */
  tlds?: string[];
  /** The currency prices show in; none: the page's language's (NOK in Norwegian, else EUR). */
  currency?: string;
  /** The words and address of each free name's button; the address gets `?domain=` the name (sign-up unless chosen). */
  ctaLabel: string;
  ctaHref: string;
};

/**
 * A part of the theme store (D285, `src/lib/theme-store-parts.ts`): the list of themes, or one part of a theme's page drawn for the
 * theme the address names. The themes are the platform's, read where the page is shown; the heading and the line are the page's own,
 * drawn only when the part has something to show. Kaizena Flow's own pages only.
 */
export type ThemeStoreBlock = PartBase & {
  id: string;
  type: "themeStore";
  part: ThemeStorePart;
  heading?: string;
  text?: string;
};

/**
 * The custom fields (D118) of the page or article it is on: one group, one
 * field of it, or with none chosen all the groups that apply to the page, as a
 * table, list or cards. Only fields the owner made public are drawn, in the
 * shopper's language, and it draws nothing when the page has no value for
 * them. A store's pages and articles only.
 */
export type CustomFieldBlock = PartBase & {
  id: string;
  type: "customField";
  /** The group; none chosen: every group that applies to the page. */
  groupId?: string;
  /** One field of the group; none: the whole group. */
  fieldId?: string;
  display?: FieldDisplay;
  /** Each field's label beside its value; on unless off. */
  showLabel?: boolean;
  /** The group's name over the fields, or `heading`'s own words; on unless off. */
  showHeading?: boolean;
  heading?: string;
  /** Whose fields (D120): the page's own, or the store's, which headers, footers and product layouts hold too. */
  source?: FieldSource;
};

/**
 * A repeater's rows of the page or article it is on (D120), each drawn as a
 * card, a list line or a column made of the row's sub fields (`slots`): the
 * builder's answer to ACF's repeater loop. It draws nothing when the field is
 * missing, private or has no rows. A store's pages and articles only.
 */
export type FieldLoopBlock = PartBase & LoopConfig & {
  id: string;
  type: "fieldLoop";
};

/**
 * One of a store's working pages (D113): the cart, checkout, order
 * confirmation, My account, sign-in, wishlists, a subscription, weekly
 * deliveries or the cookies page, drawn where a page built in the page
 * builder holds it; or (D117) one piece of the cart, checkout or order page,
 * to lay out as the owner likes. It draws only on its own route (the page chosen for that
 * role, `src/lib/page-roles.ts`), so it does nothing elsewhere. A store's
 * pages only.
 */
export type StorePartBlock = PartBase & {
  id: string;
  type: "storePart";
  part: ShopPart;
};

/** A separator line's look (D91). */
export const SEPARATOR_LINES = { solid: "Solid", dashed: "Dashed", dotted: "Dotted", double: "Double" } as const;
export type SeparatorLine = keyof typeof SEPARATOR_LINES;
export const SEPARATOR_THICKNESS_MAX = 16;
/** Where a line narrower than its column sits. */
export const SEPARATOR_POSITIONS = { left: "Left", center: "Centre", right: "Right" } as const;
export type SeparatorPosition = keyof typeof SEPARATOR_POSITIONS;

/**
 * A separator line (D91): a thematic break between parts of a page, drawn
 * as a line of its own style, thickness, colour and width. The defaults
 * are a solid, one-pixel line in the site's border colour across the column.
 */
export type SeparatorBlock = PartBase & {
  id: string;
  type: "separator";
  line?: SeparatorLine;
  /** Pixels; 1 unless set. */
  thickness?: number;
  /** The site's border colour unless chosen. */
  color?: Color;
  /** Its share of the column, 10–100 %; the whole column unless set. */
  width?: number;
  position?: SeparatorPosition;
};

/** One of a dual button's two (D91): its text, address and colours; the pair share size, corners and weight. */
export type DualButtonSide = Pick<ButtonBlock, "label" | "href" | "newTab" | "variant" | "fill">;

/**
 * Two buttons side by side (D91), such as "Shop now" and "Read more": each
 * its own text, address and style (a new one's second is an outline),
 * sharing size, corners, weight, the space between and
 * their place; one under another on phones if set. Each shows once it has
 * both its text and its address.
 */
export type DualButtonBlock = PartBase & {
  id: string;
  type: "dualButton";
  first: DualButtonSide;
  second: DualButtonSide;
  size?: ButtonSize;
  shape?: ButtonShape;
  /** Their weight (medium unless set) and font are its typography (D179). */
  /** Pixels between them; 12 unless set. */
  gap?: number;
  /** One under another, each the column's width (per size in `at`, D179). */
  stack?: boolean;
  align?: TextAlign;
  /** How both answer the pointer (D206); the theme's choice unless set. */
  hover?: ButtonHover;
};
export const DUAL_GAP_MAX = 64;

/** Whether a button (or a dual button's side) shows: it has its text and its address. */
export const buttonShows = (button: { label: string; href: string }) => button.label.trim() !== "" && button.href.trim() !== "";

/** Items a component holds at most (tabs, sections, questions, testimonials). */
export const ITEMS_MAX = 30;
export const ITEM_TITLE_MAX = 200;

/**
 * A titled piece of rich text: an accordion's section, a tab (D91) or an FAQ's question. Its id keeps its texts' translations.
 * Under its text it may hold components of its own (`blocks`, D208 for answers, and for sections and tabs since 9 December 2026):
 * at most `PANEL_CHILDREN_MAX` of the kinds in `PANEL_CHILD_TYPES`, blocks like a column's with ids of the page's own, styled and
 * translated like any other, but never moving, global, bound to a field or shown only to some visitors.
 */
export type PanelItem = { id: string; title: string; body: RichTextDoc; blocks?: PageBlock[] };

export const ACCORDION_LOOKS = { lines: "Lines between", boxed: "Boxes" } as const;
export type AccordionLook = keyof typeof ACCORDION_LOOKS;

/**
 * An accordion (D91): sections that open and close under their titles,
 * drawn as the browser's own `details`, so they work without script and
 * the browser's find opens the one holding what was searched for. The
 * first may start open, and only one may be open at a time if set.
 */
export type AccordionBlock = PartBase & {
  id: string;
  type: "accordion";
  items: PanelItem[];
  openFirst?: boolean;
  /** Opening one closes the others. */
  single?: boolean;
  look?: AccordionLook;
  /** The titles' size is the `title` typography (D179). */
};

export const TABS_LOOKS = { underline: "Underline", pills: "Pills", boxed: "Boxed" } as const;
export type TabsLook = keyof typeof TABS_LOOKS;
export const TABS_ALIGNS = { start: "Start", center: "Centre", stretch: "Spread across" } as const;
export type TabsAlign = keyof typeof TABS_ALIGNS;

/** How long tabs that move on by themselves show each tab, in seconds (`tabsCycle()`). */
export const TABS_CYCLE_MIN = 3;
export const TABS_CYCLE_MAX = 20;
export const TABS_CYCLE_DEFAULT = 6;
/** Seconds on each tab, whole and held between the limits. */
export const tabsCycle = (seconds: number): number => Math.min(TABS_CYCLE_MAX, Math.max(TABS_CYCLE_MIN, Math.round(Number.isFinite(seconds) ? seconds : TABS_CYCLE_DEFAULT)));

/**
 * Tabs (D91): titled pieces of rich text, one shown at a time under a row
 * of tabs, as the ARIA tabs pattern has them. Each panel is in the page,
 * so search engines read them all; tabs without a title are left out.
 * A tab's panel may hold components under its text (D208), such as an
 * app preview of what the tab describes.
 */
export type TabsBlock = PartBase & {
  id: string;
  type: "tabs";
  items: PanelItem[];
  look?: TabsLook;
  tabsAlign?: TabsAlign;
  /**
   * Moves on by itself (9 December 2026): the next tab every `cycle` seconds while the tabs are on screen, a line on the chosen
   * tab filling as its time runs; pointing at or focusing the tabs pauses it, and choosing a tab stops it for good (WCAG 2.2.2).
   * Never for visitors who prefer less motion. Off unless set.
   */
  cycle?: number;
};

/**
 * Frequently asked questions (D91): each a question and its answer, drawn
 * as the accordion is, with the questions and answers also given to search
 * engines and AI assistants as schema.org's FAQPage unless switched off.
 * A question shows once it has both.
 */
export type FaqBlock = PartBase & {
  id: string;
  type: "faq";
  /** Each item's title is the question and its text the answer, with components under it (D208). */
  items: FaqItem[];
  openFirst?: boolean;
  single?: boolean;
  look?: AccordionLook;
  /** The FAQPage data; on unless off. */
  structuredData?: boolean;
};

/**
 * A question and its answer (D208): the answer's text and, under it, components of their own (a button, a picture, a table…), as
 * any panel holds them (`PanelItem`). An answer is the same for everyone: its words are in the page's FAQPage data.
 */
export type FaqItem = PanelItem;
/** What a panel (a section, a tab, an answer) may hold under its text: a picture of the product among them, so a tab can show it. */
export const PANEL_CHILD_TYPES = ["richText", "heading", "image", "button", "dualButton", "separator", "iconList", "table", "video", "socialLinks", "appPreview"] as const;
export type PanelChildType = (typeof PANEL_CHILD_TYPES)[number];
export const PANEL_CHILDREN_MAX = 12;
export const isPanelChildType = (type: BlockType): type is PanelChildType => (PANEL_CHILD_TYPES as readonly string[]).includes(type);
/** The blocks whose items hold components (D208): an FAQ, an accordion and tabs (`holdsPanels()`). */
export type PanelHolder = Extract<PageBlock, { type: "faq" | "accordion" | "tabs" }>;

/**
 * Columns inside a column (D294, Beaver Builder's nested columns): a component holding lines of columns of its own, laid out as a
 * row's are (`layout` and `moreLines`, `stack`, `reverse`, `gap`, `equalHeight`, `align`, per size in `at`), each column a column
 * like a row's with its own settings. One level deep: a nested column holds any component but another Columns, and it and what it
 * holds are the page's own (never global).
 */
export type ColumnsBlock = PartBase & {
  id: string;
  type: "columns";
  layout: RowLayout;
  columns: PageColumn[];
  moreLines?: RowLayout[];
  /** One under another rather than side by side (per size in `at`): unless set, on Small only, as a row's. */
  stack?: boolean;
  reverse?: boolean;
  /** Pixels between the columns (per size in `at`); 32 unless set. */
  gap?: number;
  equalHeight?: boolean;
  /** Where the columns' content sits, top (the default), middle or bottom: a row's `align` (a block's `align` is its text's). */
  verticalAlign?: VerticalAlign;
};

/** A Columns component's columns as a row lays them out (D294): what drawing and styling a row's columns reads. */
export const columnsAsRow = (block: ColumnsBlock): PageRow => ({
  id: block.id,
  type: "row",
  layout: block.layout,
  columns: block.columns,
  ...(block.moreLines && { moreLines: block.moreLines }),
  ...(block.stack !== undefined && { stack: block.stack }),
  ...(block.reverse !== undefined && { reverse: block.reverse }),
  ...(block.gap !== undefined && { gap: block.gap }),
  ...(block.equalHeight && { equalHeight: true }),
  ...(block.verticalAlign && { align: block.verticalAlign }),
  ...(block.at && { at: block.at }),
});

/** The columns a block holds (a Columns component's, D294); none for every other block. */
export const innerColumns = (block: PageBlock): PageColumn[] => (block.type === "columns" ? block.columns : []);

/** The components a block holds inside it (the panels' of an FAQ, accordion or tabs, D208; a Columns component's columns', D294), in order; none for every other block. */
export function childBlocks(block: PageBlock): PageBlock[] {
  if (block.type === "columns") return block.columns.flatMap((column) => column.blocks);
  return holdsPanels(block) ? block.items.flatMap((item) => item.blocks ?? []) : [];
}

/**
 * A column's blocks with the components each holds after it (D208, D294), at every depth: every block a walker of the page must
 * see. A Columns component's own columns are not blocks: `withParts()` lists them too.
 */
export const withChildren = (blocks: PageBlock[]): PageBlock[] => blocks.flatMap((block) => [block, ...withChildren(childBlocks(block))]);

/** A column's blocks, each followed by the nested columns and components it holds (D294), in page order: every part a walker must style or name. */
export const withParts = (blocks: PageBlock[]): (PageColumn | PageBlock)[] =>
  blocks.flatMap((block): (PageColumn | PageBlock)[] =>
    block.type === "columns"
      ? [block, ...block.columns.flatMap((column) => [column, ...withParts(column.blocks)])]
      : [block, ...withChildren(childBlocks(block))],
  );

/** Every nested column on a page (D294), in page order. */
export const nestedColumns = (rows: PageRow[]): PageColumn[] =>
  rows.flatMap((row) => row.columns.flatMap((column) => column.blocks.flatMap(innerColumns)));

/** A question that shows: it has both its question and an answer (its text or a component with something to show). */
export const faqShows = (item: FaqItem) =>
  item.title.trim() !== "" && (!richTextIsEmpty(item.body) || (item.blocks ?? []).some((child) => blockHasContent(child)));

export const VIDEO_SOURCES = { upload: "Uploaded video", youtube: "YouTube", vimeo: "Vimeo" } as const;
export type VideoSource = keyof typeof VIDEO_SOURCES;
export const VIDEO_RATIOS = { "16:9": "16:9", "4:3": "4:3", "1:1": "Square", "9:16": "Upright 9:16", "21:9": "Wide 21:9" } as const;
export type VideoRatio = keyof typeof VIDEO_RATIOS;
export const VIDEO_TITLE_MAX = 200;

/**
 * A video (D91): one uploaded to the site, played by the browser with or
 * without controls (and, if set, starting muted and looping, still for
 * those who prefer less motion; or, D536, playing once and resting on its
 * last frame, as an animated logo does); or one on YouTube or Vimeo, shown
 * as its poster and a play button, whose player loads only when pressed.
 * Its title names it to screen readers and the player. How the settings
 * play out is `videoPlay()` (`src/lib/video-play.ts`).
 */
export type VideoBlock = PartBase & {
  id: string;
  type: "video";
  source: VideoSource;
  /** The uploaded video. */
  video: { url: string } | null;
  /** A YouTube or Vimeo address. */
  link: string;
  /** Shown before it plays: an uploaded video's still, or a picture chosen. */
  poster: { url: string; width: number; height: number } | null;
  title: string;
  /** 16:9 unless set. */
  ratio?: VideoRatio;
  /** An uploaded video: the browser's controls, on unless off. */
  controls?: boolean;
  /** An uploaded video: starts by itself, muted, looping. */
  autoplay?: boolean;
  loop?: boolean;
  /** One that starts by itself plays once and rests on its last frame instead of looping (D536). */
  once?: boolean;
};

export const HTML_MAX = 50_000;
export const HTML_HEIGHT_MAX = 4000;

/**
 * The owner's own HTML (D91), with its styles and scripts, run in a
 * sandboxed frame of its own origin (`HtmlFrame`, `src/lib/html-frame.ts`)
 * so nothing in it can reach the site's or the admin's cookies and
 * storage. It grows to its content unless a height is set; content from
 * other services can wait until the visitor presses Show. Its title names
 * the frame to screen readers.
 */
export type HtmlBlock = PartBase & {
  id: string;
  type: "html";
  html: string;
  title: string;
  /** Pixels; fits its content unless set. */
  height?: number;
  /** Shows a button first and loads nothing until it is pressed. */
  waitForClick?: boolean;
};

export const TESTIMONIAL_QUOTE_MAX = 1000;
export const TESTIMONIAL_NAME_MAX = 100;
export const TESTIMONIAL_LOOKS = { cards: "Cards", plain: "Plain", quote: "Large quotes" } as const;
export type TestimonialLook = keyof typeof TESTIMONIAL_LOOKS;
export const TESTIMONIAL_COLUMNS = [1, 2, 3, 4] as const;
export type TestimonialColumns = (typeof TESTIMONIAL_COLUMNS)[number];

/** One testimonial: what someone said, who they are, and if given their stars (1–5) and picture. */
export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  /** Their title, company or town. */
  role: string;
  rating?: number;
  picture: { url: string; width: number; height: number } | null;
};

/**
 * Testimonials (D91): what customers said, written in by the owner or
 * their business's reviews on Google (fetched as the page is shown), as
 * cards, plain or large quotes in up to four columns (one on phones), with
 * their stars if given. A testimonial shows once it has its words.
 */
export type TestimonialsBlock = PartBase & {
  id: string;
  type: "testimonials";
  /** The owner's own (`items`) unless Google's reviews of their business (set up under Integrations). */
  source?: "google";
  items: Testimonial[];
  /** Google reviews: only those with at least these stars, and at most this many (Google gives five). */
  minRating?: number;
  limit?: number;
  /** 3 unless set; phones show one. */
  columns?: TestimonialColumns;
  look?: TestimonialLook;
  /** Stars show unless off. */
  showRating?: boolean;
  /** Side by side in a row that scrolls sideways (`Carousel`), the columns as many to a screen. */
  display?: "carousel";
  /** What the carousel does besides scrolling (D155, B), as a content grid's. */
  carousel?: CarouselSettings;
};

/** A testimonial that shows: it has its words. */
export const testimonialShows = (item: Testimonial) => item.quote.trim() !== "";

export const SOCIAL_LOOKS = { plain: "Icons", filled: "Filled", outline: "Outlined" } as const;
export type SocialLook = keyof typeof SOCIAL_LOOKS;
export const SOCIAL_SHAPES = { circle: "Circle", rounded: "Rounded", square: "Square" } as const;
export type SocialShape = keyof typeof SOCIAL_SHAPES;
export const SOCIAL_COLORS = { brand: "Each network's own", theme: "The site's", custom: "Chosen" } as const;
export type SocialColors = keyof typeof SOCIAL_COLORS;
export const SOCIAL_GAP_MAX = 48;

/** One link: the network and what the owner typed (an address; an email address or phone number for those). */
export type SocialLink = { id: string; network: SocialNetwork; href: string };

/**
 * Social media buttons (D91): links to the business's profiles, each its
 * network's logo named for screen readers (and in words if set), opening
 * in a new tab, as plain icons or in a filled or outlined circle, rounded
 * or square, in each network's own colour, the site's or one chosen.
 */
export type SocialLinksBlock = PartBase & {
  id: string;
  type: "socialLinks";
  links: SocialLink[];
  look?: SocialLook;
  shape?: SocialShape;
  colors?: SocialColors;
  /** With `colors: "custom"`. */
  color?: string;
  size?: ButtonSize;
  /** Pixels between; 12 unless set. */
  gap?: number;
  position?: SeparatorPosition;
  /** The network's name beside its logo. */
  showNames?: boolean;
};

/** A link that shows: its address is one. */
export const socialLinkShows = (link: SocialLink) => socialHref(link.network, link.href) !== null;

export const ICON_LIST_TEXT_MAX = 300;
/** A line's description, under its words. */
export const ICON_LIST_DESCRIPTION_MAX = 500;
export const ICON_LIST_LAYOUTS = { column: "One under another", row: "Side by side" } as const;
export type IconListLayout = keyof typeof ICON_LIST_LAYOUTS;

/** One line of an icon list: its icon, its words, a description under them if written, and where it links if anywhere. */
export type IconListItem = { id: string; icon: IconName; text: string; href: string; description?: string };

/**
 * An icon list (D91): lines of text, each after an icon (the theme's
 * accent unless a colour is chosen), one under another or side by side,
 * each a link if given an address. The icons are decorative: the words
 * say what each line means.
 */
export type IconListBlock = PartBase & {
  id: string;
  type: "iconList";
  items: IconListItem[];
  layout?: IconListLayout;
  iconColor?: string;
  /** The icons filled with a gradient (D199), over the icon colour; two to four colours at an angle. */
  iconGradient?: TextGradient;
  iconSize?: ButtonSize;
  /** Pixels between lines; 12 unless set. */
  gap?: number;
  /** Side by side: where the lines sit. */
  position?: SeparatorPosition;
};

/** A line that shows: it has words. */
export const iconItemShows = (item: IconListItem) => item.text.trim() !== "";

export const TIMELINE_DATE_MAX = 60;
export const TIMELINE_TITLE_MAX = 200;
export const TIMELINE_TEXT_MAX = 1000;
export const TIMELINE_LAYOUTS = { side: "Along one side", alternate: "Alternating sides" } as const;
export type TimelineLayout = keyof typeof TIMELINE_LAYOUTS;

/** One event on a timeline (D414): when, as the owner writes it ("1998", "Spring 2024"), what happened, a few words more, and an icon if chosen. */
export type TimelineItem = { id: string; date: string; title: string; text: string; icon?: IconName };

/**
 * A timeline (D414): events over time, in the order written, along a line with a dot (or the event's icon) at each. Along one side, or
 * alternating sides on wide screens (one side on a phone). An ordered list, so a screen reader hears how many and which comes where. The line
 * and dots are the theme's accent unless a colour is chosen.
 */
export type TimelineBlock = PartBase & {
  id: string;
  type: "timeline";
  items: TimelineItem[];
  layout?: TimelineLayout;
  markerColor?: string;
};

/** An event that shows: it has a title or words. */
export const timelineItemShows = (item: TimelineItem) => item.title.trim() !== "" || item.text.trim() !== "";

export const CARD_EYEBROW_MAX = 60;
export const CARD_TITLE_MAX = 200;
export const CARD_TEXT_MAX = 1000;
export const CARD_POINT_MAX = 200;
export const CARD_POINTS_MAX = 12;
export const CARD_BADGE_MAX = 40;
export const CARD_LETTER_MAX = 3;
export const CARD_COLUMNS = [1, 2, 3, 4] as const;
/** What leads each card (D916): an icon in a soft circle, its number, a letter or two on a colour of its own, a round picture, or nothing. */
export const CARD_MARKERS = { icon: "Icon", number: "Number", letter: "Letters", picture: "Picture", none: "None" } as const;
export type CardMarker = keyof typeof CARD_MARKERS;
export const CARD_LOOKS = { boxed: "Boxed", plain: "Plain" } as const;
export type CardLook = keyof typeof CARD_LOOKS;
/** How a card's points are marked: a tick, or a dot. */
export const CARD_POINT_MARKS = { check: "Ticks", dot: "Dots" } as const;
export type CardPointMark = keyof typeof CARD_POINT_MARKS;
/** A badge's colour, from the theme or the usual signal colours (live, planned, on demand). */
export const CARD_BADGE_TONES = { neutral: "Neutral", accent: "Accent", success: "Green", warning: "Orange" } as const;
export type CardBadgeTone = keyof typeof CARD_BADGE_TONES;

/**
 * One card (D916): its marker (the block's kind: an icon, letters with their colour, or a picture), a small line over the title, the
 * title, words, points each a line of its own with an id its translations are kept by, a badge, the group a filter chip shows it in, and
 * a link with its words.
 */
export type CardItem = {
  id: string;
  icon?: IconName;
  letters?: string;
  color?: string;
  picture?: { url: string; width: number; height: number; alt: string } | null;
  eyebrow: string;
  title: string;
  text: string;
  points: { id: string; text: string }[];
  badge: string;
  badgeTone?: CardBadgeTone;
  group: string;
  linkLabel: string;
  href: string;
};

/**
 * Cards (D916, the owner's Kaizena Life pages): a grid of cards alike, each led by its marker, as feature lists, numbered steps, a team,
 * a roadmap with its states or a directory of integrations need. Columns on wide screens (at most two on a tablet, one on a phone); boxed
 * in the theme's surface and border, or plain; filter chips by the cards' groups when `filters` is on (all shown without script). `allLabel`
 * is the first chip's words, the owner's own, so it is translated with the page.
 */
export type CardsBlock = PartBase & {
  id: string;
  type: "cards";
  items: CardItem[];
  marker: CardMarker;
  columns: (typeof CARD_COLUMNS)[number];
  look?: CardLook;
  pointMark?: CardPointMark;
  /** The cards' contents centred (a team, steps), else from the start. */
  centred?: boolean;
  /** The ticks' or dots' colour; the theme's accent unless chosen. */
  pointColor?: string;
  filters?: boolean;
  allLabel?: string;
};

/** A card that shows: a title, words or points. */
export const cardShows = (item: CardItem) => item.title.trim() !== "" || item.text.trim() !== "" || item.points.some((point) => point.text.trim() !== "");

export const PREVIEW_PARTS_MAX = 12;
export const PREVIEW_LINES_MAX = 8;
export const PREVIEW_VALUES_MAX = 12;
export const PREVIEW_TEXT_MAX = 200;
export const PREVIEW_SHORT_MAX = 60;
export const PREVIEW_WEEKS = [4, 5] as const;
/** The kinds of part an app preview is drawn from (D916), as Kaizena Life's illustrations of its app are. */
export const PREVIEW_PART_KINDS = {
  title: "Title",
  briefing: "Briefing",
  checklist: "Checklist",
  progress: "Progress bar",
  bars: "Bar chart",
  pairs: "Paired bars",
  chat: "Chat",
  rings: "Rings",
  heatmap: "Calendar",
  kanban: "Board",
  rows: "Status rows",
} as const;
export type PreviewPartKind = keyof typeof PREVIEW_PART_KINDS;
/** A note's or a row's colour: the theme's muted text or accent, or the usual signal colours, named as a card's badge tones are. */
export const PREVIEW_TONES = CARD_BADGE_TONES;
export type PreviewTone = CardBadgeTone;
/** How a checklist marks its lines: a round dot, a box, or a tick in a circle. */
export const PREVIEW_MARKS = { circle: "Circles", box: "Boxes", tick: "Ticks" } as const;
export type PreviewMark = keyof typeof PREVIEW_MARKS;
export const PREVIEW_FRAMES = { window: "Window", card: "Card" } as const;
export type PreviewFrame = keyof typeof PREVIEW_FRAMES;

/** A line of a part (a task, a message, a ring's name, a board's card), with the id its translations are kept by. */
export type PreviewLine = { id: string; text: string };
/** What every part has: `half` sits beside the next half part on wider screens; `boxed` draws it in a box of its own. */
type PreviewBase = { id: string; half?: boolean; boxed?: boolean };
/**
 * One part of an app preview (D916). Its figures (bars, rings, the calendar's days) are the owner's, from 0 to 100, and drawn as they are:
 * an illustration, never data read from anywhere.
 */
export type PreviewPart = PreviewBase &
  (
    | { kind: "title"; title: string; aside: string; asideTone?: PreviewTone; asidePill?: boolean }
    | { kind: "briefing"; icon?: IconName; title: string; lines: number; dots?: boolean }
    | { kind: "checklist"; title: string; items: (PreviewLine & { done: boolean })[]; mark?: PreviewMark; divided?: boolean }
    | { kind: "progress"; value: number }
    | { kind: "bars"; icon?: IconName; title: string; aside: string; asideTone?: PreviewTone; values: number[]; soft: number; tall?: boolean; captionStart: string; captionEnd: string }
    | { kind: "pairs"; title: string; legendFirst: string; legendSecond: string; values: [number, number][]; caption: string }
    | { kind: "chat"; title: string; messages: (PreviewLine & { mine: boolean })[] }
    | { kind: "rings"; items: (PreviewLine & { value: number })[] }
    | { kind: "heatmap"; weeks: (typeof PREVIEW_WEEKS)[number]; on: number[] }
    | { kind: "kanban"; columns: { id: string; cards: PreviewLine[] }[] }
    | { kind: "rows"; icon?: IconName; title: string; items: (PreviewLine & { tone: PreviewTone })[] }
  );

/**
 * An app preview (D916, Kaizena Life's pages): a picture of an app drawn from parts, in the theme's colours, so its words are the page's
 * own and translated with it instead of a screenshot per language. A window (three dots and a bar with an address or a title) or a plain
 * card; a sidebar (the app's name and its menu, the first item chosen) on wide screens when it has items; and its parts, one under the
 * other, two half parts side by side. `alt` is what a screen reader is told it shows; the drawing itself is not read out.
 */
export type AppPreviewBlock = PartBase & {
  id: string;
  type: "appPreview";
  frame: PreviewFrame;
  bar: string;
  /** The bar's words as a title, else as an address. */
  barTitle?: boolean;
  sideTitle: string;
  side: PreviewLine[];
  parts: PreviewPart[];
  alt: string;
};

/** A part's words, in the order they are drawn. */
export function previewPartWords(part: PreviewPart): string[] {
  switch (part.kind) {
    case "title":
      return [part.title, part.aside];
    case "briefing":
      return [part.title];
    case "checklist":
      return [part.title, ...part.items.map((item) => item.text)];
    case "bars":
      return [part.title, part.aside, part.captionStart, part.captionEnd];
    case "pairs":
      return [part.title, part.legendFirst, part.legendSecond, part.caption];
    case "chat":
      return [part.title, ...part.messages.map((message) => message.text)];
    case "rings":
      return part.items.map((item) => item.text);
    case "kanban":
      return part.columns.flatMap((column) => column.cards.map((card) => card.text));
    case "rows":
      return [part.title, ...part.items.map((item) => item.text)];
    default:
      return [];
  }
}

/** Every word an app preview draws: its bar, sidebar and parts. */
export const appPreviewWords = (block: AppPreviewBlock): string[] =>
  [block.bar, block.sideTitle, ...block.side.map((item) => item.text), ...block.parts.flatMap(previewPartWords)].map((t) => t.trim()).filter(Boolean);

export const TABLE_ROWS_MAX = 60;
export const TABLE_COLUMNS_MAX = 12;
export const TABLE_CELL_MAX = 500;
/** How a table behaves on a narrow screen: scrolls sideways, or each row becomes a card with its column names beside the values. */
/** Whether a table scrolls inside itself with its header kept in view (D203): in pop-ups only, always, or never. */
export const TABLE_FIXED = { popup: "In pop-ups only", always: "Always", never: "Never" } as const;
export type TableFixed = keyof typeof TABLE_FIXED;
export const TABLE_MAX_HEIGHT_MAX = 2000;
export const TABLE_MOBILE = { stack: "Stack each row", scroll: "Scroll sideways" } as const;
export type TableMobile = keyof typeof TABLE_MOBILE;

/**
 * A table: rows of cells (plain text that may hold inline markup), the first row its header when `header` is on. Every row has
 * as many cells as the first. On a phone it stacks (each row a card, cells labelled by their column's header) or scrolls sideways.
 */
export type TableBlock = PartBase & {
  id: string;
  type: "table";
  rows: string[][];
  /** The first row is the header: column names, read by screen readers and shown beside the values when stacked. */
  header?: boolean;
  /** The first column names its row (a row header). */
  rowHeaders?: boolean;
  striped?: boolean;
  /** A title for the table, read by screen readers and shown above it. */
  caption?: string;
  /** Phones: stack by default. */
  mobile?: TableMobile;
  /** The header row's text and background colours (`#rrggbb`); the theme's look unless set. */
  headerColor?: string;
  headerBackground?: string;
  /** The shaded rows' text and background colours (`#rrggbb`), while `striped` is on. */
  stripeColor?: string;
  stripeBackground?: string;
  /**
   * Section dividers (D197): by row, the title of a divider drawn above that row (an empty title is a plain line), null or missing for
   * none. Kept in step with `rows` by `table-edit.ts`; never above the header row.
   */
  sections?: (string | null)[];
  /** The section dividers' text and background colours (`#rrggbb`). */
  sectionColor?: string;
  sectionBackground?: string;
  /** The icons in cells (`{{check}}`, D201): their colour (`#rrggbb`), the text's unless set. */
  iconColor?: string;
  /** The table scrolls inside itself, its header and the section titles kept in view (D203): in pop-ups unless set. */
  fixedHeader?: TableFixed;
  /** How tall it is before it scrolls, in pixels; 70 % of the screen's height unless set. */
  maxHeight?: number;
};

// ---------------------------------------------------------------------------
// Brands (D204)
// ---------------------------------------------------------------------------

/** A brand: its logo, uploaded, and its name, shown under it. */
export type BrandItem = {
  id: string;
  name: string;
  picture: { url: string; width: number; height: number } | null;
  /** Where the logo links (D205): a web address, a page of the site, mailto: or tel:; none unless set. */
  href?: string;
};

export const BRANDS_VIEWS = { grid: "Grid", carousel: "Carousel" } as const;
export type BrandsView = keyof typeof BRANDS_VIEWS;
export const BRANDS_MOTIONS = { continuous: "Keeps moving", snap: "One logo at a time", none: "None: visitors move it" } as const;
export type BrandsMotion = keyof typeof BRANDS_MOTIONS;
/** What unset means, and the limits. */
export const BRANDS_DEFAULTS = { columns: 5, gap: 24, logoHeight: 64, speed: 4, interval: 3 } as const;
export const BRANDS_LIMITS = { logoHeight: { min: 16, max: 300 }, speed: { min: 1, max: 30 }, interval: { min: 1, max: 15 } } as const;

/**
 * Brands (D204): the logos of the brands a store carries or its partners, with each name under its logo, as a grid or a carousel. The
 * logos in a row are the block's `columns` and, per screen size, `at.*.columns` (how many are seen at once in a carousel). A carousel
 * either keeps moving (`speed`: seconds each logo takes to pass) or moves one logo at a time (`interval`: seconds between steps).
 */
export type BrandsBlock = PartBase & {
  id: string;
  type: "brands";
  items: BrandItem[];
  /** Logos in a row at Extra large (five unless set); smaller sizes in `at`. */
  columns?: number;
  /** Pixels between the logos. */
  gap?: number;
  view?: BrandsView;
  movement?: BrandsMotion;
  speed?: number;
  interval?: number;
  /** How tall a logo may be, in pixels. */
  logoHeight?: number;
  /** The names under the logos; shown unless off. */
  showNames?: boolean;
  /** Logos drawn in greys (D205); with `colourOnHover`, in their colours under the pointer or focus. */
  greyscale?: boolean;
  colourOnHover?: boolean;
  /**
   * Logos in one colour (D206): the store's brand colour (the theme's accent), white, black or `tintColor`, drawn through
   * each logo's shape (a logo with a see-through background keeps its shape), or `invert` for logos made for light
   * backgrounds shown on a dark one. Over `greyscale`; `colourOnHover` shows the logo as it is under the pointer.
   */
  tint?: BrandTint;
  tintColor?: string;
};
export const BRAND_TINTS = { brand: "Brand colour", white: "White", black: "Black", invert: "Inverted", custom: "Custom colour" } as const;
export type BrandTint = keyof typeof BRAND_TINTS;

/** A brand shows once it has a logo or a name. */
export const brandShows = (item: BrandItem): boolean => item.picture !== null || item.name.trim() !== "";

// ---------------------------------------------------------------------------
// Gallery (D209)
// ---------------------------------------------------------------------------

export const GALLERY_KINDS = { image: "Picture", video: "Video" } as const;
export type GalleryKind = keyof typeof GALLERY_KINDS;
export const GALLERY_VIEWS = { grid: "Grid", carousel: "Carousel" } as const;
export type GalleryView = keyof typeof GALLERY_VIEWS;
/** The tiles' shape; `auto` keeps each picture's own (a grid then lines them up at the top). */
export const GALLERY_RATIOS = { "1:1": "Square", "4:3": "4:3", "3:2": "3:2", "16:9": "16:9", "3:4": "Upright 3:4", auto: "Each its own" } as const;
export type GalleryRatio = keyof typeof GALLERY_RATIOS;
export const GALLERY_DEFAULTS = { columns: 3, gap: 12, ratio: "1:1" as GalleryRatio, fadeMs: 600, hoverZoom: 3, hoverZoomMs: 400 } as const;
/** How a carousel of one tile in view goes from tile to tile (D210): sliding sideways, or fading one into the next. */
export const GALLERY_TRANSITIONS = { slide: "Slide", fade: "Fade" } as const;
export type GalleryTransition = keyof typeof GALLERY_TRANSITIONS;
export const GALLERY_LIMITS = { fadeMs: { min: 150, max: 3000 }, hoverZoom: { min: 0, max: 30 }, hoverZoomMs: { min: 0, max: 3000 } } as const;
export const GALLERY_ITEMS_MAX = 60;
export const GALLERY_TEXT_MAX = 300;

/**
 * One piece of a gallery: a picture, or a video (uploaded, or on YouTube or Vimeo) with a picture shown for it. `alt` says what a
 * picture shows, or names a video; `caption` is shown under the tile and in the lightbox.
 */
export type GalleryItem = {
  id: string;
  kind: GalleryKind;
  /** The picture, or a video's picture (its still, or one chosen). */
  picture: { url: string; width: number; height: number } | null;
  alt: string;
  caption: string;
  /** A video: where it comes from (an upload unless set), the uploaded file, or the YouTube or Vimeo address. */
  source?: VideoSource;
  video?: { url: string } | null;
  link?: string;
};

/**
 * A gallery (D209): pictures and videos mixed, in the order the owner drags them into, as a grid of `columns` (by screen size in
 * `at.*.columns`, read only through `galleryColumns()`) or a carousel of as many in view, with a lightbox that shows each full size,
 * with the previous and the next, unless `lightbox` is off.
 */
export type GalleryBlock = PartBase & {
  id: string;
  type: "gallery";
  items: GalleryItem[];
  view?: GalleryView;
  /** Tiles in a row at Extra large (three unless set); smaller sizes in `at`. */
  columns?: number;
  /** Pixels between the tiles. */
  gap?: number;
  ratio?: GalleryRatio;
  /** Opens a tile full size; on unless off. */
  lightbox?: boolean;
  /** Captions under the tiles; shown unless off (the lightbox shows them still). */
  showCaptions?: boolean;
  /** What the carousel does besides scrolling (D155): arrows only unless set. */
  carousel?: CarouselSettings;
  /** A carousel with one tile in view at every size may fade from tile to tile (D210, `galleryFades()`); slides unless set. */
  transition?: GalleryTransition;
  /** How long a fade takes, in milliseconds. */
  fadeMs?: number;
  /** How much a tile's picture grows under the pointer, in percent (0 for none); 3 unless set (D210). */
  hoverZoom?: number;
  /** How long it takes to grow, in milliseconds; the site's hover time (D206) unless set. */
  hoverZoomMs?: number;
};

/** A gallery's piece that shows: a picture with its picture, an uploaded video with its file, or a video address that plays. */
export function galleryItemShows(item: GalleryItem): boolean {
  if (item.kind === "image") return item.picture !== null;
  const source = item.source ?? "upload";
  return source === "upload" ? Boolean(item.video) : embedUrl(source, item.link ?? "") !== null;
}

/** A table that shows: some cell has words. */
export const tableShows = (block: Pick<TableBlock, "rows">) => block.rows.some((row) => row.some((cell) => cell.trim() !== ""));

// A form's kinds of question and its limits live in questions.ts, which the forms editor reads without the schemas.
import {
  FORM_FIELDS_MAX,
  FORM_OPTIONS_MAX,
  FORM_LABEL_MAX,
  FORM_TEXT_MAX,
  FORM_RECIPIENTS_MAX,
  LABELLED_KINDS,
  PAGE_FORM_KINDS,
  OPTION_FIELD_KINDS,
  SIGNUP_TAGS_MAX,
  type FormFieldKind,
  type ShowWhen,
} from "./questions";
export {
  FORM_FIELD_KINDS,
  FORM_FIELDS_MAX,
  FORM_OPTIONS_MAX,
  FORM_LABEL_MAX,
  FORM_TEXT_MAX,
  FORM_RECIPIENTS_MAX,
  LABELLED_KINDS,
  PAGE_FORM_KINDS,
  ADDRESS_PARAM,
  OPTION_FIELD_KINDS,
  SHOW_WHEN_OPS,
  SIGNUP_TAGS_MAX,
  type FormFieldKind,
  type ShowWhenOp,
  type ShowWhen,
} from "./questions";

/**
 * One question: its kind, the words beside it (a name's, email's, phone's
 * or message's usual name in the page's language unless written), whether it must be answered, the
 * greyed hint inside it, and a choice's options.
 */
export type FormField = {
  id: string;
  kind: FormFieldKind;
  label: string;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  /** A line of help under the question (a form's, D705 F3). */
  help?: string;
  /** Half the form's width, beside the next half (D705 F3). */
  width?: "half";
  /** A number's lowest and highest value, or a date's earliest and latest day counted from today (D705 F3). */
  min?: number;
  max?: number;
  /** Asked only when every one holds (D705 F3); always asked without. */
  showWhen?: ShowWhen[];
  /** A hidden field's address parameter (D738): its answer is that parameter's value in the address the form is sent on. */
  param?: string;
};

/** How a form's button looks: a button's look (D49). */
export type FormButton = Pick<ButtonBlock, "variant" | "size" | "shape" | "fill" | "fullWidth">;

/**
 * An email form (D93): the owner's questions; what a visitor sends is
 * emailed to the owner's `recipients` (never shown on the site), with the
 * visitor's email address to reply to when the form asks for one.
 * Texts left empty read in the page's language.
 */
export type EmailFormBlock = PartBase & {
    id: string;
    type: "emailForm";
    /** Where submissions are emailed: 1 to 5 addresses. */
    recipients: string[];
    /** The email's subject; the page's title unless written. */
    subject: string;
    fields: FormField[];
    submitLabel: string;
    /** Shown in place of the form once sent. */
    successMessage: string;
    /** A tick box the visitor must tick to send, such as agreeing to how their message is used. */
    consent?: string;
    button?: FormButton;
    /** How its fields and labels look (D878). */
    fieldStyle?: FieldStyle;
  };

export const NEWSLETTER_LAYOUTS = { inline: "Side by side", stacked: "One under another" } as const;
export type NewsletterLayout = keyof typeof NEWSLETTER_LAYOUTS;

/**
 * A newsletter sign-up (D93): an email address (and a name if asked),
 * with the visitor's consent in words they tick. Unless switched off, the
 * address is confirmed first (double opt-in): the visitor gets an email
 * with a link, and only then is the sign-up emailed to the `recipients`,
 * with the words consented to and when.
 */
/**
 * An Instagram feed (D560, `src/lib/instagram.ts`): the owner's own latest posts (a store's connected account, or Kaizena Flow's), as square
 * pictures linking to each post on Instagram, narrowed by hashtags in their captions (`hashtags`, any of them unless `match` is `all`).
 * Nothing shows without a connected account or a matching post. The pictures come through the site, so visitors load nothing from Meta.
 */
export type InstagramBlock = PartBase & {
  id: string;
  type: "instagram";
  /** Hashtags without `#`, lower case (`cleanHashtags()`); empty shows every post. */
  hashtags: string[];
  /** A post must carry every hashtag; any of them unless set. */
  match?: "all";
  /** Posts at most, in all. */
  limit: number;
  /** Posts across on larger screens: a grid's columns, or how many a carousel shows at a time. */
  columns: number;
  /** Posts across on phones; two unless set. */
  phoneColumns?: number;
  /** A row that scrolls sideways (`Carousel`); a grid unless set. */
  display?: "carousel";
  /** A carousel shows part of the next post, so it is seen to scroll. */
  peek?: boolean;
  /** A carousel's arrows, dots, rest, going round and autoplay (D155); arrows only unless set. */
  carousel?: CarouselSettings;
  /** Video posts play in place when pressed (with controls, sound off until turned on); off shows their cover linking to Instagram. On unless off. */
  videos?: boolean;
  /** The start of each post's caption under its picture; off unless set. */
  captions?: boolean;
  /** A *Follow @account* link under the feed; on unless off. */
  follow?: boolean;
};

/**
 * A countdown timer (D561, `src/lib/countdown.ts`): days, hours, minutes and seconds left until a fixed moment the owner chose (`endsAt`,
 * an ISO moment in UTC), the same for every visitor, with the owner's words above it. Gone at zero. In boxes unless `look` is `plain`.
 */
export type CountdownBlock = PartBase & {
  id: string;
  type: "countdown";
  endsAt: string | null;
  title: string;
  look?: "plain";
};

/** One of a Christmas calendar's doors (D928), its day the door's place in the list: the product behind it, and its day price. */
export type AdventDoor = {
  /** The store's product behind the door; none: the door opens on a Christmas greeting. */
  productId: string | null;
  /**
   * The door's day price: a percentage campaign the builder made for this door (`saveAdventPrices()`), one product for its day where the
   * store is. The door shows it only while the campaign is active, running and still the product's, read where the door opens.
   */
  campaignId?: string;
};

/** The owner's words above a Christmas calendar, at most this long. */
export const ADVENT_TEXT_MAX = 300;

/**
 * A Christmas calendar (D928, `src/lib/advent.ts`, `AdventSection`): 24 doors, one a day from 1 December (or the owner's `start`) at
 * midnight where the store is, each hiding a product of the store and, if the owner chose one, a price for that day only. The page holds
 * the doors closed and empty; what a door hides is asked of the server once its day has come (`/api/shop/advent`), so nobody can peek.
 * Mixed numbers unless `inOrder`; winter night unless another `look`; snow and lights unless `snow` is false; a bell the shopper may turn
 * on unless `sound` is false; a grid unless another `layout`; every part unless `hide` names it. A store's pages only: Kaizena Flow sells
 * plans, not products behind doors.
 */
export type AdventBlock = PartBase & {
  id: string;
  type: "advent";
  /** Exactly 24, door 1 first. */
  doors: AdventDoor[];
  /** The owner's heading and words above the doors; the calendar's own in the page's language when empty. */
  title: string;
  text: string;
  /** The first day, `YYYY-MM-DD`; none: 1 December of each year. */
  start?: string;
  inOrder?: true;
  look?: "gilded" | "frost" | "workshop" | "hygge" | "gingerbread" | "market" | "riviera" | "neon" | "candy" | "paper" | "theme";
  snow?: false;
  sound?: false;
  /** How the doors are laid out (D930, `ADVENT_LAYOUTS`): none is the grid; any layout takes any look. */
  layout?: "coverflow" | "carousel";
  /** The parts the owner turned off (`ADVENT_PARTS`), down to the doors alone; none: all of them show. */
  hide?: ("words" | "progress" | "buttons" | "note")[];
  /** A coverflow or a carousel starts at door 1 (D931); none: at today's door. */
  from?: 1;
  /** How many doors a coverflow or a carousel shows at once (`ADVENT_IN_VIEW`, D931); none: seven, or as many as fit. */
  inView?: number;
};

/** One of the animated stats' figures (D561): the owner's own number, with words before and after it and a label under it. */
export type StatItem = { id: string; value: number; decimals?: number; prefix: string; suffix: string; label: string };

/**
 * Animated stats (D561, `src/lib/stats-count.ts`): the owner's figures ("12 000+ happy customers") counting up from zero as they come
 * into view, `columns` across on larger screens (at most two on phones), in `duration` seconds.
 */
export type StatsBlock = PartBase & {
  id: string;
  type: "stats";
  items: StatItem[];
  columns: number;
  /** Seconds a count takes; two unless set. */
  duration?: number;
};

/** A ticker band's line (D963). */
export type TickerItem = { id: string; text: string };
/** How fast a ticker band travels (D963); normal unless set. */
export const TICKER_SPEEDS = { slow: "Slow", normal: "Normal", fast: "Fast" } as const;
export type TickerSpeed = keyof typeof TICKER_SPEEDS;
export const TICKER_ITEMS_MAX = 12;
export const TICKER_TEXT_MAX = 120;
export const TICKER_MARK_MAX = 3;

/**
 * A ticker band (D963, `ticker-view.tsx`): the owner's short lines passing across the screen without end, a dot between them (or the
 * owner's own mark, or nothing), drawn by CSS alone. It stops under the pointer, on focus and with its Pause switch, and is a still,
 * wrapped line for a visitor who prefers less motion.
 */
export type TickerBlock = PartBase & {
  id: string;
  type: "ticker";
  items: TickerItem[];
  speed?: Exclude<TickerSpeed, "normal">;
  /** From left to right, rather than right to left. */
  reverse?: true;
  /** What sits between the lines; a dot unless written, nothing when empty. */
  mark?: string;
};

/** A scroll story's step (D963): a title, words and the picture the stage shows while it is read. */
export type StoryStep = { id: string; title: string; text: string; picture: { url: string; width: number; height: number; alt: string } | null };
export const STORY_STEPS_MAX = 8;
export const STORY_TITLE_MAX = 120;
export const STORY_TEXT_MAX = 600;

/**
 * A scroll story (D963, `story-view.tsx`): steps read one after another while a picture beside them stays on the screen and changes to
 * each step's as it comes to the middle, drawn by CSS scroll timelines alone. Where it cannot be drawn so (a narrow part, less motion, no
 * scroll timelines) each step shows its own picture above its words.
 */
export type StoryBlock = PartBase & {
  id: string;
  type: "story";
  steps: StoryStep[];
  /** The pictures on the left of the steps; on the right unless set. */
  side?: "left";
};

/**
 * A photo a spin turns through (D964): uploaded and shrunk in the browser as any picture. `small` and `medium`: the library's 480 and
 * 800 px copies, set when the page is read for the site (`withSmallCopies()`), never saved.
 */
export type SpinFrame = { url: string; width: number; height: number; small?: string; medium?: string };
/** The fewest photos a spin needs and the most it holds (D964): a turn in 5° steps. */
export const SPIN_FRAMES_MIN = 2;
export const SPIN_FRAMES_MAX = 72;

/**
 * Spin the product (D964, `spin-view.tsx`): photos of one thing taken from all around, in turning order, that the visitor turns through
 * by dragging across the picture (or with the arrow keys). Drawn at the first photo's shape, no wider than `maxWidth`.
 */
export type SpinBlock = PartBase & {
  id: string;
  type: "spin";
  frames: SpinFrame[];
  /** What it shows, for screen readers ("A blue mug, from every side"). */
  alt: string;
  /** Turns the other way as the visitor drags to the right (photos taken turning the other way). */
  reverse?: true;
  /** The "Drag to turn" hint over the photo until the visitor first turns it; shown unless off. */
  hint?: false;
};

/**
 * A spot on a shoppable picture (D964): where it sits, in percent of the picture from its left and top, and what it opens: a product of
 * the store (`productId`: its name, price and picture, read where the page is shown, never written here) or the owner's note, a title
 * and words with a link if any.
 */
export type Spot = { id: string; x: number; y: number; productId: string | null; title: string; text: string; href?: string };
export const SPOTS_MAX = 8;
export const SPOT_TITLE_MAX = 80;
export const SPOT_TEXT_MAX = 300;

/**
 * A shoppable picture (D964, `spots-view.tsx`): a picture with spots on it, each opening a card at its place: a product with its price
 * and a link to it, or a note. Drawn by the server with no script: each card is a popover its spot opens.
 */
export type SpotsBlock = PartBase & {
  id: string;
  type: "spots";
  image: BlockPicture | null;
  spots: Spot[];
};

/**
 * A showroom (D1047, `src/lib/showroom-choices.ts`, `ShowroomSection`): the store's products hung as works in a 3D gallery room, each with a wall
 * label that sells it. Which products is a product grid's own choice (`categories`, `tags`, `sort`, `limit`: those in one of the categories
 * and one of the tags, all of them when neither is chosen), read where the page is shown, never written here. The page holds a still
 * picture with the heading and a button, and the same works as a product grid under it; the room and Three.js load only when a visitor
 * enters. On a store's page its own products hang, in the shopper's market; on Kaizena Flow's own pages, a chosen store's (`from`), as a
 * product grid there shows a store's.
 */
export type ShowroomBlock = PartBase & {
  id: string;
  type: "showroom";
  categories: string[];
  tags: string[];
  sort: ShowroomSort;
  /** How many works hang at most (`SHOWROOM_WORKS_MAX`). */
  limit: number;
  /** The owner's heading and words on the still picture; the showroom's own in the page's language when empty. */
  title: string;
  text: string;
  /** How the owner set the room; none is the gallery as it comes. */
  look?: ShowroomLook;
  /** The longest side a work without a size of its own hangs at, in centimetres; none: as large as suits the walls (D1080). */
  sideCm?: number;
  /** The works as the owner hung them by hand (D1068): each one's wall, place and size; none: the room hangs them all. */
  hang?: ShowroomHanging;
  /** A work that is sold keeps hanging, with a sticker (D1052); `false` hangs none. */
  sticker?: false;
  /**
   * The same works as a list under the door (D1077); `false` keeps the page to the door, with a link that opens the list. Where the room
   * cannot be shown the list is there whatever this says.
   */
  list?: false;
  /** The sticker's words, the owner's own ("Acquired"); none: the page language's "Sold". */
  stickerText?: string;
  /**
   * The moments its works can be bought from and until (D1053), each an ISO moment in UTC as `Date.toISOString()` writes it; none: always.
   * They hold for a showroom of chosen categories or tags only (`blockDates()`), and wherever its works are sold: the room stays open to
   * look at, and the cart and checkout refuse the works outside the dates (`commerce.buying_dates()`).
   */
  buyFrom?: string;
  buyUntil?: string;
  /** Sold by auction (D1055): a store's own chosen works, bid for until `buyUntil` (`commerce.auction_windows()`), never put in a cart. */
  auction?: true;
  /** How bidding works (D1062): "open", each bid the amount offered and every bid shown; none, each bid a hidden limit. Kept by a lot from its first bid. */
  bidding?: "open";
  /**
   * On Kaizena Flow's own pages: whose works hang, and in which market, as a product grid there names a store (`GridSource`). A store's own
   * page hangs its own in the shopper's market, and keeps none.
   */
  from?: { storeId: string; market: string };
};

/** Whether a spin has photos enough to turn (D964). */
export const spinTurns = (block: Pick<SpinBlock, "frames">): boolean => block.frames.length >= SPIN_FRAMES_MIN;

export type NewsletterBlock = PartBase & {
    id: string;
    type: "newsletter";
    recipients: string[];
    askName?: boolean;
    /** The email field's greyed hint; the language's "Your email address" unless written. */
    placeholder: string;
    submitLabel: string;
    successMessage: string;
    /** The words the visitor ticks; the language's usual consent unless written. */
    consent: string;
    /** Double opt-in, on unless switched off. */
    confirm?: boolean;
    layout?: NewsletterLayout;
    button?: FormButton;
    /** How its fields look (D878); its email field's words stay inside it. */
    fieldStyle?: FieldStyle;
    /** A discount with single-use codes (D304 J3): each confirmed address is emailed one code, once. The store's own only. */
    incentive?: string;
    /** Customer tags put on each confirmed address (D304 J3), at most `SIGNUP_TAGS_MAX`. */
    tags?: string[];
    /** The store's email topics a sign-up here is in (email plan M4.2, D882), kept as the reader's choice with the words they agreed to. */
    topics?: string[];
  };

/**
 * A form (D705, `docs/forms.md`): one of the owner's forms (`commerce.forms`, a message form or a newsletter sign-up), picked by id; what
 * it asks and where it sends are the form's, so only its look is here. Shows nothing until a form is picked, or while its form is archived,
 * gone or cannot deliver.
 */
export type FormBlock = PartBase & {
  id: string;
  type: "form";
  formId: string | null;
  /** The button's look (D49). */
  button?: FormButton;
  /** A sign-up's email field and button side by side (the default) or one under another. */
  layout?: NewsletterLayout;
  /** How its fields and labels look (D878). */
  fieldStyle?: FieldStyle;
};


/** A form that shows: it has somewhere to send to, and something to ask. */
export const formShows = (block: EmailFormBlock | NewsletterBlock) =>
  block.recipients.length > 0 && (block.type === "newsletter" || block.fields.length > 0);

/** One piece of a page's content. */
export type PageBlock =
  | RichTextBlock
  | ImageBlock
  | BeforeAfterBlock
  | AnimationBlock
  | HeadingBlock
  | ButtonBlock
  | ContentGridBlock
  | ProductBlock
  | SiteBlock
  | MenuBlock
  | SearchBlock
  | UnlockBlock
  | PlansBlock
  | ExtensionsBlock
  | DomainSearchBlock
  | ThemeStoreBlock
  | CustomFieldBlock
  | FieldLoopBlock
  | StorePartBlock
  | SeparatorBlock
  | DualButtonBlock
  | AccordionBlock
  | TabsBlock
  | FaqBlock
  | VideoBlock
  | HtmlBlock
  | TestimonialsBlock
  | SocialLinksBlock
  | IconListBlock
  | TimelineBlock
  | CardsBlock
  | AppPreviewBlock
  | TableBlock
  | BrandsBlock
  | GalleryBlock
  | EmailFormBlock
  | NewsletterBlock
  | FormBlock
  | InstagramBlock
  | CountdownBlock
  | AdventBlock
  | StatsBlock
  | TickerBlock
  | StoryBlock
  | SpinBlock
  | SpotsBlock
  | ShowroomBlock
  | ColumnsBlock;
export type BlockType = PageBlock["type"];

/** The whole column is a link (D48); `label` names it for screen readers, else its text does. */
export type ColumnLink = { href: string; label: string };

/** Where a column's components sit when side by side (D80). */
export const COLUMN_JUSTIFY = { start: "Start", center: "Centre", end: "End", between: "Spread out" } as const;
export type ColumnJustify = keyof typeof COLUMN_JUSTIFY;

/**
 * Where a column's components sit from its top to its bottom, one under another, when it is taller than they are (a `minHeight`,
 * or a row of equal columns): at its top (the default), its middle, its bottom, or spread out from top to bottom, the first at
 * the top and the last at the bottom (a heading over a picture and a button at its foot). Its words are the builder's (`justify`).
 */
export const COLUMN_VERTICAL = ["top", "middle", "bottom", "spread"] as const;
export type ColumnVertical = (typeof COLUMN_VERTICAL)[number];

export type PageColumn = PartBase & {
  id: string;
  blocks: PageBlock[];
  background?: Background;
  /** How the background moves (D128), with a picture, video or gradient. */
  backgroundMotion?: BackgroundMotion;
  /** Layers drawn over the background and under what the column holds (D534, `src/lib/background-layers.ts`); the first is the lowest. */
  backgroundLayers?: BackgroundLayer[];
  /** Every colour of the background and its layers turned by this many degrees (D534, `src/lib/hue.ts`). */
  backgroundHue?: number;
  /** What is behind the column blurred, in pixels (D86); only with no background or a colour. */
  backdropBlur?: number;
  link?: ColumnLink;
  /** Its components side by side, wrapping as needed, rather than one under another (D80). */
  inline?: boolean;
  /** Side by side, where they sit along the column: at its start unless set. */
  justify?: ColumnJustify;
  /** Its share of the row at Extra large (D179; as a layout's widths, 0 is as wide as what it holds): the layout's unless set. */
  width?: number;
  /** Its place among the row's columns at Extra large (D179). */
  order?: number;
  /**
   * Stays in view while the rest of its row scrolls past (9 December 2026, per size in `at`): it rests below the top of the
   * screen (`--kz-sticky-top`, 6rem unless the page's CSS says otherwise) until the row's end carries it away. Only where the
   * row's columns are side by side: stacked, a column that stayed would cover the others.
   */
  sticky?: boolean;
  /** How far under the top of the screen it rests, in pixels (12 December 2026, per size): `--kz-sticky-top` unless set. */
  stickyTop?: number;
  /** How tall it is at least, in pixels (per size in `at`): as tall as what it holds, or its row lets it be, unless set. */
  minHeight?: number;
  /** Where its components sit from top to bottom, one under another (`COLUMN_VERTICAL`): the row's place unless set. */
  vertical?: ColumnVertical;
  /** Its area on its row's grid, where the row is a grid row (D969, per size in `at`): the next free cell unless set. */
  area?: GridArea;
  /** Its layer there (D969, per size): where areas overlap, the higher is on top; the later column unless set. */
  layer?: number;
};

export type VerticalAlign = "top" | "middle" | "bottom";

export type PageRow = PartBase & {
  id: string;
  type: "row";
  /** The layout of the row's first line of columns (its only line unless `moreLines` has others). */
  layout: RowLayout;
  columns: PageColumn[];
  /**
   * The layouts of the lines of columns under the first (D187, as Beaver Builder's column groups): a row's columns are one line,
   * or several, each with a layout of its own that divides its width. `columns` holds them all, line after line, each line the
   * number of columns its layout has. None for a row of one line, which is how rows were always.
   */
  moreLines?: RowLayout[];
  /**
   * The theme's section style the row is drawn in (D242, `src/lib/section-styles.ts`): a name only, never CSS. The live theme's style of that
   * name is laid under the row and what it holds, its `plain` when it has none of that name; none keeps the row on the site's elements.
   */
  sectionStyle?: string;
  /** The row's own width: the content's (the default) or the whole screen's (D48). */
  width?: "content" | "full";
  /** In a full-width row, whether what is in it keeps to the content's width (the default) or spreads too. */
  contentWidth?: "content" | "full";
  /** How wide the row's content may be, in pixels (per size in `at`); the theme's content width unless set. */
  contentMax?: number;
  /**
   * At least this tall, as a per cent of the screen's height (D184, per size in `at`): with a fixed background, a window
   * onto it.
   */
  height?: number;
  /** The background stays where it is on the screen while the page scrolls, and the row's content moves over it (D184). */
  backgroundFixed?: boolean;
  /** Which part of a picture or video background shows where it is cut to fit (D184): its top, middle (the default) or bottom. */
  backgroundAlign?: BackgroundAlign;
  /**
   * A fixed picture or video is as tall as the screen at its tallest (`100lvh`), not as the screen is now, so it stays put when a
   * phone's address bar slides away instead of growing and cutting again (D951). Off unless set; read only while the background is fixed.
   */
  backgroundSteady?: boolean;
  /** At least as tall as the screen. */
  fullHeight?: boolean;
  /**
   * Columns one under another rather than side by side (D179, per size in `at`): unless set, they stack on Small only. A
   * row kept side by side everywhere (D80, a header's) is `false`.
   */
  stack?: boolean;
  /** Where columns stack, the last comes first (per size in `at`). */
  reverse?: boolean;
  /** Pixels between the columns (per size in `at`); 32 unless set. */
  gap?: number;
  /**
   * A grid row (D969, `part-styles.ts`, per size in `at`): its columns are laid on this many equal tracks, each in its
   * `area`, rather than side by side in a line. Set only on a row of one line; it stacks where any row does.
   */
  tracks?: number;
  /** How tall a grid row's rows are at least, in pixels (D969, per size): `GRID_CELL.default` unless set. */
  cellHeight?: number;
  /**
   * Its columns in one row that scrolls sideways, as a content grid's carousel (D1049, `src/lib/row-carousel.ts`), per size in `at`:
   * side by side or stacked unless set. Only on a row of one line that is no grid row.
   */
  display?: "carousel";
  /** How many columns a carousel shows at once (per size in `at`): `ROW_IN_VIEW` unless set. */
  inView?: number;
  /** A carousel shows part of the next column, so it is seen to scroll. */
  peek?: boolean;
  /** What a carousel does besides scrolling (D155): arrows, dots, where a column rests, going round, autoplay. Arrows only unless set. */
  carousel?: CarouselSettings;
  /** Columns as tall as the tallest; what is in them sits at `align`. */
  equalHeight?: boolean;
  /** Where columns' content sits, top (the default), middle or bottom. */
  align?: VerticalAlign;
  background?: RowBackground;
  /** How the background moves (D128), with a picture, video or gradient. */
  backgroundMotion?: BackgroundMotion;
  /** Layers drawn over the background and under what the row holds (D534, `src/lib/background-layers.ts`); the first is the lowest. */
  backgroundLayers?: BackgroundLayer[];
  /** Every colour of the background and its layers turned by this many degrees (D534, `src/lib/hue.ts`). */
  backgroundHue?: number;
  /** What is behind the row blurred, in pixels (D86): a header over a picture, say. Only with no background or a colour. */
  backdropBlur?: number;
  /**
   * The row is a modal (D121): taken out of the page's flow and drawn in a
   * dialog that a link, a class, a timer or exit intent opens.
   */
  modal?: RowModal;
  /**
   * The row is the page's lock line (D974, `src/lib/content-lock.ts`): the rows under it are drawn only for a visitor who holds one of
   * its keys, and this row in their place for anyone else. One a page, in its flow, shown to everyone.
   */
  gate?: RowGate;
};

/** The layouts of a row's lines of columns: its own, then those of the lines under it (D187). */
export const rowLayouts = (row: Pick<PageRow, "layout" | "moreLines">): RowLayout[] => [row.layout, ...(row.moreLines ?? [])];

/** How many columns lines with these layouts hold. */
export const columnsOfLayouts = (layouts: readonly RowLayout[]): number => layouts.reduce((sum, layout) => sum + ROW_LAYOUTS[layout].widths.length, 0);

/**
 * A row's columns by line, as its layouts divide them (D187). A row of one line is all its columns; where the columns do not
 * match the layouts (never in a saved page), the last line takes what is left, so nothing is left out.
 */
export function columnLines(row: Pick<PageRow, "layout" | "moreLines" | "columns">): PageColumn[][] {
  const layouts = rowLayouts(row);
  let at = 0;
  return layouts.map((layout, i) => {
    const count = ROW_LAYOUTS[layout].widths.length;
    const line = i === layouts.length - 1 ? row.columns.slice(at) : row.columns.slice(at, at + count);
    at += count;
    return line;
  });
}

/** The field a block takes its content from, if it has one (D118). */
export const bindingOf = (block: PageBlock): FieldBinding | undefined =>
  block.type === "heading" || block.type === "richText" || block.type === "image" || block.type === "button" ? block.bind : undefined;

/**
 * Whether a block shows anything; empty ones are left out of the page. A block
 * bound to a field counts as having content: the field decides (D118).
 */
export function blockHasContent(block: PageBlock): boolean {
  return bindingOf(block) !== undefined || blockOwnContent(block);
}

/**
 * Whether a block shows where no field is read (a header or footer, Kaizen's
 * own pages, a preview): its own content, and for a bound block only when it
 * keeps that content when its field is empty.
 */
export function blockShowsUnbound(block: PageBlock): boolean {
  const bind = bindingOf(block);
  return bind ? Boolean(bind.fallback) && blockOwnContent(block) : blockOwnContent(block);
}

/**
 * Whether a row is drawn on the site: something in it shows, or it has a
 * background of its own. A row with nothing to show is left out of the page,
 * a modal's row (D121) too: its dialog is not there for a link or a class to
 * open (a row whose only component is a form with no address to send to).
 */
export const rowShows = (row: PageRow): boolean =>
  Boolean(row.background) ||
  layersShow(row.backgroundLayers) ||
  row.columns.some((c) => c.background || layersShow(c.backgroundLayers) || c.blocks.some(blockShowsUnbound));

/** Whether a block has content of its own, whatever it is bound to. */
export function blockOwnContent(block: PageBlock): boolean {
  switch (block.type) {
    case "richText":
      return !richTextIsEmpty(block.doc);
    case "image":
      return block.image !== null;
    case "beforeAfter":
      return beforeAfterShows(block);
    case "animation":
      return animationShows(block);
    case "heading":
      return block.text.trim() !== "" || isDualHeading(block);
    case "button":
      return block.label.trim() !== "" && block.href.trim() !== "";
    case "contentGrid":
      // Its items are looked up when it is shown; with none, it says so (or nothing). Custom items (D155) are the block's own words.
      return block.source.type !== "custom" || (block.items ?? []).some(customItemShows);
    case "product":
      // The product decides what shows: a part it has nothing for draws nothing.
      return true;
    case "site":
      // The site decides: a store's countries with one draws nothing.
      return true;
    case "menu":
      // A menu with no links draws nothing.
      return Boolean(block.menuId);
    case "search":
    case "storePart":
      return true;
    case "unlock":
      // A lock's email box always shows where it stands (D974): its words are the visitor's language's until written.
      return true;
    case "plans":
      // The platform's plans decide: with none on offer it draws nothing (D142).
      return true;
    case "extensions":
      // The platform's extensions decide: with none priced it draws nothing (D748 E8).
      return true;
    case "domainSearch":
      // The search box always shows (D315).
      return true;
    case "themeStore":
      // The platform's themes decide: a part with nothing for the theme draws nothing (D285).
      return true;
    case "customField":
      // The page's own values decide: with none for these fields it draws nothing (D118).
      return true;
    case "fieldLoop":
      // Configured once a repeater is chosen; the page's own rows decide what it draws (D120).
      return Boolean(block.fieldId);
    case "separator":
      return true;
    case "dualButton":
      return buttonShows(block.first) || buttonShows(block.second);
    case "accordion":
    case "tabs":
      return block.items.some((item) => item.title.trim() !== "");
    case "faq":
      return block.items.some(faqShows);
    case "video":
      return block.source === "upload" ? block.video !== null : embedUrl(block.source, block.link) !== null;
    case "html":
      return block.html.trim() !== "";
    case "socialLinks":
      return block.links.some(socialLinkShows);
    case "iconList":
      return block.items.some(iconItemShows);
    case "timeline":
      return block.items.some(timelineItemShows);
    case "cards":
      return block.items.some(cardShows);
    case "appPreview":
      return block.parts.length > 0;
    case "table":
      return tableShows(block);
    case "brands":
      return block.items.some(brandShows);
    case "gallery":
      return block.items.some(galleryItemShows);
    case "emailForm":
    case "newsletter":
      return formShows(block);
    // The form is read when the page is shown (D705): one is picked.
    case "form":
      return block.formId !== null;
    // The owner's posts are known only when the page is shown (D560).
    case "instagram":
      return true;
    // A countdown with an end, and stats with a figure (D561); a countdown past its end is gone in the browser.
    case "countdown":
      return block.endsAt !== null;
    // A calendar always shows its doors, a door without a product opening on a greeting (D928).
    case "advent":
      return true;
    case "stats":
      return block.items.length > 0;
    case "ticker":
      return block.items.some((item) => item.text.trim());
    case "story":
      return block.steps.some((step) => Boolean(step.title.trim() || step.text.trim() || step.picture));
    case "spin":
      return block.frames.length > 0;
    case "spots":
      return block.image !== null;
    // Its works are looked up where the page is shown (D1047); a showroom of none draws nothing there.
    case "showroom":
      return true;
    case "testimonials":
      // Google's reviews are known only when the page is shown.
      return block.source === "google" || block.items.some(testimonialShows);
    case "columns":
      // As a row: something in a column shows, or a column has a background of its own (D294).
      return block.columns.some((c) => Boolean(c.background) || layersShow(c.backgroundLayers) || c.blocks.some(blockShowsUnbound));
  }
}

/**
 * A block's words, for the page's excerpt and llms.txt: its text, a
 * picture's description and caption, a heading. A button's few words say
 * nothing about the page, so they are left out.
 */
export function blockText(block: PageBlock): string {
  switch (block.type) {
    case "richText":
      return richTextPlain(block.doc);
    case "image":
      return [block.image?.alt, block.caption && inlinePlain(block.caption)].filter(Boolean).join(" ");
    case "beforeAfter":
      return [block.before?.alt, block.after?.alt].filter(Boolean).join(" ");
    case "animation":
      return block.alt;
    case "heading":
      return [inlinePlain(block.text), isDualHeading(block) ? inlinePlain(block.second!) : "", ...(isDualHeading(block) ? (block.turns ?? []).map((word) => inlinePlain(word).trim()) : [])]
        .filter(Boolean)
        .join(" ");
    case "accordion":
    case "tabs":
      return [panelText(block.items), ...childBlocks(block).map(blockText)].filter(Boolean).join(" ");
    case "faq":
      return [panelText(block.items.filter(faqShows)), ...childBlocks(block).map(blockText)].filter(Boolean).join(" ");
    case "columns":
      return childBlocks(block).map(blockText).filter(Boolean).join(" ");
    case "video":
      return block.title;
    case "timeline":
      return block.items
        .filter(timelineItemShows)
        .map((item) => [item.date, item.title, item.text].map((t) => t.trim()).filter(Boolean).join(" "))
        .join(" ");
    case "appPreview":
      return appPreviewWords(block).join(" ");
    case "cards":
      return block.items
        .filter(cardShows)
        .map((item) => [item.eyebrow, item.title, item.text, ...item.points.map((point) => point.text), item.badge].map((t) => t.trim()).filter(Boolean).join(" "))
        .join(" ");
    case "iconList":
      return block.items
        .filter(iconItemShows)
        .map((item) => [inlinePlain(item.text), item.description?.trim()].filter(Boolean).join(" "))
        .join(" ");
    case "brands":
      return block.items.map((item) => item.name.trim()).filter(Boolean).join(" ");
    case "gallery":
      return block.items
        .filter(galleryItemShows)
        .flatMap((item) => [item.alt.trim(), item.caption.trim()])
        .filter(Boolean)
        .join(" ");
    case "table":
      return [block.caption && inlinePlain(block.caption), ...block.rows.map((row) => row.map((cell) => withoutIcons(inlinePlain(cell), true)).filter(Boolean).join(" "))].filter(Boolean).join(" ");
    case "testimonials":
      // Google's reviews are Google's words, not the page's.
      if (block.source === "google") return "";
      return block.items
        .filter(testimonialShows)
        .map((item) => [inlinePlain(item.quote), item.name].filter(Boolean).join(" "))
        .join(" ");
    case "button":
    case "contentGrid":
    case "product":
    case "site":
    case "menu":
    case "search":
    case "plans":
    case "extensions":
    case "domainSearch":
    case "themeStore":
    case "storePart":
    case "customField":
    case "fieldLoop":
    case "separator":
    // A lock's email box says how to read on, not what the page says (D974).
    case "unlock":
    case "dualButton":
    case "socialLinks":
    // A form's words are questions, not what the page says.
    case "emailForm":
    case "newsletter":
    case "form":
    // Its words are in its own frame, not the page's.
    case "html":
    // The posts' captions are Instagram's, not the page's (D560).
    case "instagram":
      return "";
    // A countdown's words say what ends; they are about the offer, not the page (D561).
    case "countdown":
      return block.title;
    // The owner's words above the doors; what the doors hide is not the page's to tell (D928).
    case "advent":
      return [block.title, block.text].map((t) => t.trim()).filter(Boolean).join(" ");
    case "stats":
      return block.items.map((item) => `${item.prefix}${item.value}${item.suffix} ${item.label}`.trim()).join(". ");
    case "ticker":
      return block.items.map((item) => item.text.trim()).filter(Boolean).join(". ");
    case "story":
      return block.steps.map((step) => `${step.title} ${step.text}`.trim()).filter(Boolean).join(" ");
    case "spin":
      return block.alt.trim();
    case "spots":
      return [block.image?.alt ?? "", ...block.spots.map((spot) => `${spot.title} ${spot.text}`)].map((t) => t.trim()).filter(Boolean).join(" ");
    // The owner's words on the still picture; the works' names and prices are the catalogue's, not the page's (D1047).
    case "showroom":
      return [block.title, block.text].map((t) => t.trim()).filter(Boolean).join(" ");
  }
}

/** Titled items' words: each title and its text. */
const panelText = (items: PanelItem[]) => items.map((item) => `${inlinePlain(item.title)} ${richTextPlain(item.body)}`.trim()).join(" ");

/** CSS for a spacing: only the sides that have some. */
export function spacingStyle(style: Spacing | undefined): Record<string, string> {
  const css: Record<string, string> = {};
  for (const kind of ["margin", "padding"] as const) {
    const sides = style?.[kind];
    if (!sides) continue;
    for (const side of ["top", "right", "bottom", "left"] as const) {
      if (kind === "margin" ? sides[side] !== 0 : sides[side] > 0) css[`${kind}${side[0].toUpperCase()}${side.slice(1)}`] = `${sides[side]}px`;
    }
  }
  return css;
}

export const ROWS_MAX = 50;

export type PageThumbnail = { url: string; width: number; height: number; alt: string };

export type PageContent = {
  title: string;
  slug: string;
  /** Shown at the top of the page, in lists and when the page is shared. */
  thumbnail: PageThumbnail | null;
  /** A short text of its own for lists and content grids (a tile's excerpt); empty uses the search description, then the start of the content. */
  excerpt?: string;
  /** Search texts; empty uses the title and the start of the content. */
  seo: { title: string; description: string };
  /** Search engines may list it (else `noindex`, and left out of the sitemap). */
  searchEngines: boolean;
  /** AI assistants and AI crawlers may read it (else left out of llms.txt and closed to them in robots.txt). */
  aiAssistants: boolean;
  /** Its categories and tags, by id (D50); published with the page. */
  categories: string[];
  tags: string[];
  /** An article's author, by name (D57); empty shows the store or Kaizen. Pages have none. */
  author?: string;
  /**
   * The countries a store's page or article is for (D338), as market codes (`NO`, `SE`); absent or empty, every country. In another country it
   * is not drawn, not in the sitemap and not in a content grid's list (`pageInMarket()`); a store's own countries only, checked on save.
   */
  markets?: string[];
  /** An article's blog (D341), by id: one of the store's blogs, else (none, or one that is gone) its first blog at `/blog`. */
  blogId?: string;
  /** An article's author record (D341), by id: shown on it and in its JSON-LD; without one, `author` (the free-text name) stands. */
  authorId?: string;
  /** An article's reading bar (D962), the thin bar at the top that fills as it is read: on unless `false`. */
  readingBar?: false;
  /** Its layout is locked (D986, `src/lib/layout-lock.ts`): who may not lock it changes its words, pictures and links only. */
  layoutLocked?: true;
  /** The content: rows of columns of blocks. */
  rows: PageRow[];
  /** A header's place over the page (D80); only headers have one. */
  overlay?: HeaderOverlay;
  /** A footer is revealed from under the page as it scrolls (D184); only footers have it. */
  footerReveal?: boolean;
  /**
   * Its texts in the owner's other languages (D55), by locale: only those
   * that differ from the page's own (`src/lib/page-translation.ts`).
   */
  translations?: Record<string, PageTranslation>;
  /** The owner's own CSS for this page, header, footer or layout (D100), checked by `cssProblem()`. */
  css?: string;
  /**
   * A page's own header (21 November 2026), by id: one of the owner's headers built in the page builder, drawn on this page in place of the
   * site's (the special pages' *Header* setting, but any page may have one). Absent: the site's header, whichever it is at the time. Only
   * pages have it; one that is not the owner's, or no longer published, shows the site's.
   */
  header?: string;
  /** A page's, article's or layout's own box (D1051, `ownBoxCss()`): boxed or not, over the site's and every exception; absent: the site's. */
  box?: BoxChoice;
};

/**
 * Where a header lies over the page rather than above it (D80): on every
 * page, on the front page, or on pages in these page categories or tags
 * (by id) — and only on a page whose first row has a background of its own,
 * which then runs up behind the header. At the top of the page the header
 * is see-through, its text in `textColor` if set; scrolled, it has its
 * background again.
 */
export type HeaderOverlay = {
  where: "everywhere" | "front" | "terms";
  categories: string[];
  tags: string[];
  /** The text colour at the top of the page, as it was kept before the stages (D533); `top.textColor` wins over it. */
  textColor?: Color;
  /** How the header looks at the top of the page, over the first row (D533); what it leaves out is as it was. */
  top?: HeaderStage;
  /** How the header looks when it comes back as the visitor scrolls (D533); what it leaves out is the header row's own. */
  revealed?: HeaderStage;
};

/**
 * How a header over the page looks at one stage (D533, `src/lib/header-stages.ts`). Each setting is a fallback when left
 * out: the header row's own colour, gradient, opacity and blur still draw, as they did before. A background of its own
 * (a colour see-through by its `opacity`, a gradient with its own, or `none` for none at all) is drawn over the header in
 * place of the theme's header background and the header's rows' own; `blur` (0 for none) in place of the rows' blur.
 */
export type HeaderStage = {
  background?: ColorBackground | GradientBackground | { type: "none" };
  /** What is behind the header blurred, in pixels (up to `BACKDROP_BLUR_MAX`); 0 is none, over the rows' own blur. */
  blur?: number;
  textColor?: Color;
};

/** A text of a page in another language: plain, or rich text for a rich text block (D55). */
export type PageText = string | RichTextDoc;
/** A page's texts in one language, by their place on the page (`block.{id}.text`, …). */
export type PageTranslation = Record<string, PageText>;

/** Every row, column and block, in page order. */
export function pageParts(rows: PageRow[]): (PageRow | PageColumn | PageBlock)[] {
  return rows.flatMap((row) => [row, ...row.columns.flatMap((column) => [column, ...withParts(column.blocks)])]);
}

/** A custom id used by more than one part, if any. */
export function repeatedHtmlId(rows: PageRow[]): string | null {
  // A modal's dialog has the id `modal-{key}` (D121), which no other part may use.
  const seen = new Set<string>(rows.flatMap((row) => (row.modal ? [modalDomId(row.modal.key)] : [])));
  for (const part of pageParts(rows)) {
    const id = part.htmlId?.trim();
    if (!id) continue;
    if (seen.has(id)) return id;
    seen.add(id);
  }
  return null;
}

/** The typeface a Christmas calendar's look draws its numbers and heading in (D928), installed with the page as a block's own font is. */
export const ADVENT_LOOK_FONTS: Partial<Record<NonNullable<AdventBlock["look"]>, string>> = {
  gilded: "Cormorant Garamond",
  frost: "Josefin Sans",
  workshop: "Alfa Slab One",
  hygge: "Jost",
  gingerbread: "Fredoka",
  market: "Bree Serif",
  riviera: "Fraunces",
  neon: "Unbounded",
};

/** The Google Fonts families a row, column or block uses (D59): its typography's, at every size and for every kind of text (D179). */
export const partFonts = (part: PageRow | PageColumn | PageBlock): string[] => {
  // A rich text drawn with the theme's paragraphs, headings and lists (D182) also uses the families those name.
  const inner = Object.values((part as { themeInner?: Record<string, ThemeElement> }).themeInner ?? {});
  const own = inner.length > 0 ? [...new Set([...typographyFamilies(part), ...inner.flatMap((element) => typographyFamilies(element))])] : typographyFamilies(part);
  const look = "type" in part && part.type === "advent" && part.look ? ADVENT_LOOK_FONTS[part.look] : undefined;
  return look && !own.includes(look) ? [...own, look] : own;
};
/** The families a block uses. */
export const blockFonts = (block: PageBlock): string[] => partFonts(block);

/** Every family a page's rows, columns and blocks use, once each. */
export const pageFonts = (content: Pick<PageContent, "rows">) => [...new Set(pageParts(content.rows).flatMap(partFonts))];

/** Every block on the page, row by row and column by column. */
export function pageBlocks(content: Pick<PageContent, "rows">): PageBlock[] {
  return content.rows.flatMap((row) => row.columns.flatMap((column) => withChildren(column.blocks)));
}

/**
 * What is built in the page builder: pages, articles in the blog (D57), product layouts (D79), the site's headers and footers (D80), A/B test
 * variants of pages (D148) and content types' entry layouts (D326).
 */
export const PAGE_TYPES = ["page", "article", "product_layout", "header", "footer", "variant", "entry_layout"] as const;
/** The types that are parts of the site rather than pages at addresses of their own; a `variant` (D148) is a copy of a page made for an A/B test. */
export const LAYOUT_TYPES: readonly PageType[] = ["product_layout", "header", "footer", "variant", "entry_layout"];
export type PageType = (typeof PAGE_TYPES)[number];

/**
 * The content whose categories and tags (D50) a page type uses: its own for
 * pages and articles. Product layouts (D79), headers and footers (D80) have
 * none; they read as pages
 * where a type is asked for, and saving one with any is refused.
 */
export const termContentOf = (type: PageType): "page" | "article" => (type === "article" ? "article" : "page");

/** The addresses an owner's pages (Kaizen's with null, or a store's) or articles cannot take. */
export const reservedPageSlugs = (storeId: string | null, type: PageType = "page"): readonly string[] =>
  LAYOUT_TYPES.includes(type)
    ? NO_RESERVED_SLUGS
    : type === "article"
      ? RESERVED_ARTICLE_SLUGS
      : storeId === null
        ? RESERVED_PAGE_SLUGS
        : RESERVED_STORE_PAGE_SLUGS;

/** Product layouts (D79), headers and footers (D80) have no address on the site: their name's own is only a key. */
const NO_RESERVED_SLUGS: readonly string[] = [];

/** Why an address is not well formed, or null. A page's address is its parents' and its own part, joined by `/` (`projects/project-a`). */
function slugFormatProblem(slug: string): string | null {
  if (slug.length === 0) return "Give the page an address.";
  if (slug.length > PAGE_PATH_MAX) return `Keep the address under ${PAGE_PATH_MAX} characters.`;
  const parts = slug.split("/");
  if (parts.length > PAGE_DEPTH_MAX) return `Pages nest at most ${PAGE_DEPTH_MAX} levels deep.`;
  for (const part of parts) {
    if (part.length === 0) return "An address cannot have an empty part.";
    if (part.length > PAGE_SLUG_MAX) return `Keep each part of the address under ${PAGE_SLUG_MAX} characters.`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(part)) {
      return "An address is lowercase letters and digits, with single hyphens between words.";
    }
  }
  return null;
}

/** The parent part of a nested address (`projects` of `projects/project-a`); empty for a page at the top. */
export function pageParentPath(slug: string): string {
  const at = slug.lastIndexOf("/");
  return at < 0 ? "" : slug.slice(0, at);
}

/** A page's own part of its address (`project-a` of `projects/project-a`). */
export function pageSegment(slug: string): string {
  return slug.slice(slug.lastIndexOf("/") + 1);
}

/** A parent's address and a page's own part, joined. */
export function joinPagePath(parent: string, segment: string): string {
  return parent ? `${parent}/${segment}` : segment;
}

/** Why an address cannot be used, or null if it is fine; `reserved` is the owner's (Kaizen's by default). */
export function pageSlugProblem(slug: string, reserved: readonly string[] = RESERVED_PAGE_SLUGS): string | null {
  const problem = slugFormatProblem(slug);
  if (problem) return problem;
  // Only the first part is the platform's: `products/x` would be under a working page's address.
  const first = slug.split("/")[0];
  if (reserved.includes(first)) {
    return reserved === RESERVED_PAGE_SLUGS
      ? `The address /${first} is used by Kaizena Flow itself. Choose another.`
      : reserved === RESERVED_ARTICLE_SLUGS
        ? `The address blog/${first} is used by the blog itself. Choose another.`
        : `The address ${first} is used by the store itself. Choose another.`;
  }
  return null;
}

/** The address suggested from a title: "Om oss & priser" becomes "om-oss-priser". */
export function pageSlugFromTitle(title: string, reserved: readonly string[] = RESERVED_PAGE_SLUGS): string {
  const slug = slugify(title, PAGE_SLUG_MAX);
  return reserved.includes(slug) ? `${slug}-page` : slug;
}

const itemId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, "Part of the page could not be read. Reload the page and try again.");
/**
 * The longest place a translated text can have (D55): a board's card is `block.{block}.{part}.{column}.{card}`, four ids of up
 * to 64 characters, so 265. The builder names each part with a UUID (36), which already took a card past the old 120.
 */
export const TRANSLATION_KEY_MAX = 300;

/** Ids the site's own layout uses, which a part of a page cannot take. */
export const RESERVED_HTML_IDS: readonly string[] = ["main"];
export const HTML_ID_MAX = 64;
export const CLASS_NAMES_MAX = 20;

/** Why an id cannot be used, or null. */
export function htmlIdProblem(value: string): string | null {
  if (value.length > HTML_ID_MAX) return `Keep an id under ${HTML_ID_MAX} characters.`;
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(value)) {
    return "An id starts with a letter, followed by letters, digits, hyphens or underscores, without spaces.";
  }
  if (RESERVED_HTML_IDS.includes(value)) return `The id "${value}" is used by the site itself. Choose another.`;
  return null;
}

/** Why a list of classes cannot be used, or null. */
export function classNameProblem(value: string): string | null {
  const names = value.trim().split(/\s+/).filter(Boolean);
  if (names.length > CLASS_NAMES_MAX) return `Use at most ${CLASS_NAMES_MAX} classes.`;
  if (names.some((name) => name.length > 64 || /["'<>`\\]/.test(name))) {
    return "A class is up to 64 characters, without quotes, backslashes or angle brackets.";
  }
  return null;
}

/** The longest name a part can be given in the builder's Layers (D978). */
export const LAYER_NAME_MAX = 60;

/** Empty text is the same as none. */
const optionalText = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.optional());

const visibility = z
  .object({ hideAt: z.array(z.enum(SIZES)).max(SIZES.length).optional(), show: showSchema.optional() })
  .optional()
  .transform((value): Visibility | undefined => {
    const hideAt = SIZES.filter((size) => value?.hideAt?.includes(size));
    // Always is what nothing set means (D179 phase 4), so it is not stored.
    const show = value?.show === "always" ? undefined : value?.show;
    const kept: Visibility = { ...(hideAt.length > 0 && { hideAt }), ...(show !== undefined && { show }) };
    return Object.keys(kept).length > 0 ? kept : undefined;
  });

const partBase = {
  motion: partMotionSchema,
  style: spacing,
  border: borderSchema,
  radius: radiusSchema,
  shadow: shadowSchema,
  shadowOpacity: shadowOpacitySchema,
  at: sizeOverrides,
  visibility,
  typography: typographyGroupsSchema,
  global: z.uuid().optional(),
  local: z.literal(true).optional(),
  ownContent: z.literal(true).optional(),
  fluid,
  layerName: optionalText(z.string().trim().max(LAYER_NAME_MAX, `A layer's name has at most ${LAYER_NAME_MAX} characters.`)),
  htmlId: optionalText(
    z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        const problem = htmlIdProblem(value);
        if (problem) ctx.addIssue({ code: "custom", message: problem });
      }),
  ),
  className: optionalText(
    z
      .string()
      .superRefine((value, ctx) => {
        const problem = classNameProblem(value);
        if (problem) ctx.addIssue({ code: "custom", message: problem });
      })
      .transform((value) => value.trim().split(/\s+/).join(" ")),
  ),
};

// One side of a picture or a film in pixels. One rule for every part that keeps a size: the page model is in every builder screen's first
// scripts, where each copy of a rule is paid for again.
const pictureSide = z.number().int().min(1).max(10_000);
const picture = z.object({
  url: z.url({ protocol: /^https?$/, error: "A background picture has an invalid address." }).max(1000),
  width: pictureSide,
  height: pictureSide,
});
const overlay = z.object({ color, opacity: z.number().int().min(0).max(100) }).nullable();
const blur = z.number().int().min(1).max(BLUR_MAX).optional();
const imageBackground = z.object({ type: z.literal("image"), image: picture.extend({ focus: focusSchema.optional() }), overlay, blur, atSize: picturesAtSchema });
const gradientBackground = z.object({
  type: z.literal("gradient"),
  style: z.enum(Object.keys(GRADIENT_STYLES) as [GradientStyle, ...GradientStyle[]]),
  colors: z.array(color).min(GRADIENT_COLORS_MIN).max(GRADIENT_COLORS_MAX),
  angle: z.number().int().min(0).max(360).optional(),
  focus: gradientFocusSchema.optional(),
  flow: z.enum(Object.keys(GRADIENT_FLOWS) as [GradientFlow, ...GradientFlow[]]).optional(),
  grain: z.boolean().optional(),
  opacity: z.number().int().min(0).max(99).optional(),
  overlay: overlay.optional(),
});
const videoBackground = z.object({
  type: z.literal("video"),
  video: z.object({ url: z.url({ protocol: /^https?$/, error: "A background video has an invalid address." }).max(1000) }),
  poster: picture.nullable(),
  overlay,
  blur,
});

/** How a header over the page looks at one stage (D533); an empty one is left out. */
const headerStageSchema = z
  .object({
    background: z
      .discriminatedUnion("type", [colorBackground, gradientBackground, z.object({ type: z.literal("none") })], {
        error: "A header's background at a stage is a colour, a gradient or none.",
      })
      .optional(),
    blur: z.number().int().min(0).max(BACKDROP_BLUR_MAX).optional(),
    textColor: color.optional(),
  })
  .optional()
  .transform((stage) => (stage && (stage.background || stage.blur !== undefined || stage.textColor) ? stage : undefined));

/** A column's background: a colour or a picture; only rows take a video. */
const background = z
  .discriminatedUnion("type", [colorBackground, imageBackground, gradientBackground], {
    error: (issue) =>
      (issue.input as { type?: unknown } | undefined)?.type === "video" ? "Only rows can have a background video." : undefined,
  })
  .optional();
const rowBackground = z.discriminatedUnion("type", [colorBackground, imageBackground, gradientBackground, videoBackground]).optional();


/** A custom field's id, as the store's field groups make them (`newFieldId()`). */
const FIELD_ID = /^f_[a-z0-9]{6,24}$/;
const fieldIdRule = z.string().regex(FIELD_ID, "A custom field component names an unknown field.");

/** A block taking its content from a custom field (D118); only the blocks that can take one have it. */
const bindRule = z
  .object({
    fieldId: z.string().regex(FIELD_ID, "A block takes its content from an unknown field."),
    fallback: z.boolean().optional(),
    source: z.literal("store").optional(),
  })
  .optional();

const richTextBlock = z.object({
  id: itemId,
  type: z.literal("richText"),
  doc: z.unknown().transform((value, ctx) => {
    const cleaned = cleanRichText(value);
    if (cleaned.ok) return cleaned.doc;
    ctx.addIssue({ code: "custom", message: cleaned.problem });
    return z.NEVER;
  }),
  bind: bindRule,
  ...partBase,
});

const imageBlock = z.object({
  id: itemId,
  type: z.literal("image"),
  image: z
    .object({
      url: z.url({ protocol: /^https?$/, error: "A picture has an invalid address." }).max(1000),
      width: pictureSide,
      height: pictureSide,
      alt: z.string().trim().max(ALT_MAX, `Keep a picture's description under ${ALT_MAX} characters.`),
      focus: focusSchema.optional(),
    })
    .nullable(),
  atSize: picturesAtSchema,
  caption: z.string().trim().max(ALT_MAX, `Keep a caption under ${ALT_MAX} characters.`).default(""),
  href: z
    .string()
    .trim()
    .max(2000)
    .refine((href) => href === "" || isLinkAddress(href), "A picture's link must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
    .optional(),
  newTab: z.boolean().optional(),
  shape: z.enum(Object.keys(IMAGE_SHAPES) as [ImageShape, ...ImageShape[]]).optional(),
  maxWidth: pictureWidth,
  align: textAlign,
  bind: bindRule,
  ...partBase,
});

const blockPicture = z
  .object({
    url: z.url({ protocol: /^https?$/, error: "A picture has an invalid address." }).max(1000),
    width: pictureSide,
    height: pictureSide,
    alt: z.string().trim().max(ALT_MAX, `Keep a picture's description under ${ALT_MAX} characters.`),
  })
  .nullable();

const animationAddress = (what: string) => z.url({ protocol: /^https?$/, error: `An animation's ${what} has an invalid address.` }).max(1000);
const animationSide = z.number().int().min(ANIMATION_SIDE_MIN).max(10_000);

const animationFile = z.object({
  video: z.object({ url: animationAddress("video") }),
  still: z.object({ url: animationAddress("picture"), width: pictureSide, height: pictureSide }),
  width: animationSide,
  height: animationSide,
});

/** A Lottie or Rive file, or a Spline scene (D972): a Spline scene only at its public address on Spline's own viewer. */
const animationVector = z
  .object({
    kind: z.enum(VECTOR_KINDS),
    url: animationAddress("file"),
    width: animationSide,
    height: animationSide,
    stateMachine: z.string().trim().max(200).optional(),
  })
  .refine((vector) => vector.kind !== "spline" || SPLINE_SCENE.test(vector.url), "A Spline scene's address starts https://my.spline.design/.");

const animationBlock = z.object({
  id: itemId,
  type: z.literal("animation"),
  animation: animationFile.nullable(),
  vector: animationVector.optional(),
  play: z.enum(VECTOR_PLAYS).optional(),
  alt: z.string().trim().max(ALT_MAX, `Keep an animation's description under ${ALT_MAX} characters.`).default(""),
  loop: z.boolean().optional(),
  href: z
    .string()
    .trim()
    .max(2000)
    .refine((href) => href === "" || isLinkAddress(href), "An animation's link must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
    .optional(),
  newTab: z.boolean().optional(),
  maxWidth: pictureWidth,
  align: textAlign,
  ...partBase,
});

const beforeAfterLabel = z.string().trim().max(BEFORE_AFTER_LABEL_MAX, `Keep the words on a picture under ${BEFORE_AFTER_LABEL_MAX} characters.`).optional();

const beforeAfterBlock = z.object({
  id: itemId,
  type: z.literal("beforeAfter"),
  before: blockPicture,
  after: blockPicture,
  beforeLabel: beforeAfterLabel,
  afterLabel: beforeAfterLabel,
  hideLabels: z.boolean().optional(),
  start: z.number().int().min(0).max(100).optional(),
  shape: z.enum(Object.keys(IMAGE_SHAPES) as [ImageShape, ...ImageShape[]]).optional(),
  maxWidth: pictureWidth,
  align: textAlign,
  ...partBase,
});

const headingBlock = z.object({
  id: itemId,
  type: z.literal("heading"),
  text: z.string().trim().max(HEADING_MAX, `Keep a heading under ${HEADING_MAX} characters.`),
  level: z.literal([1, 2, 3, 4, 5, 6], "A heading has an unknown level."),
  second: z.string().trim().max(HEADING_MAX, `Keep a heading's second part under ${HEADING_MAX} characters.`).optional(),
  stack: z.boolean().optional(),
  turns: z
    .array(z.string().trim().max(HEADING_TURN_MAX, `Keep a word that takes turns under ${HEADING_TURN_MAX} characters.`))
    .max(HEADING_TURNS_MAX, `At most ${HEADING_TURNS_MAX} words take turns with the second part.`)
    .optional(),
  turnSeconds: z.number().int().min(1).max(8).optional(),
  bind: bindRule,
  ...partBase,
});

const buttonBlock = z.object({
  id: itemId,
  type: z.literal("button"),
  label: z.string().trim().max(BUTTON_LABEL_MAX, `Keep a button's text under ${BUTTON_LABEL_MAX} characters.`),
  href: z
    .string()
    .trim()
    .refine((href) => href === "" || isLinkAddress(href), "A button's address must be https://…, a page like /about, an anchor like #contact, mailto: or tel:."),
  newTab: z.boolean().optional(),
  variant: z.enum(Object.keys(BUTTON_VARIANTS) as [ButtonVariant, ...ButtonVariant[]]).optional(),
  size: z.enum(Object.keys(BUTTON_SIZES) as [ButtonSize, ...ButtonSize[]]).optional(),
  shape: z.enum(Object.keys(BUTTON_SHAPES) as [ButtonShape, ...ButtonShape[]]).optional(),
  fullWidth: z.boolean().optional(),
  align: textAlign,
  fill: color.optional(),
  hover: z.enum(BUTTON_HOVER_IDS).optional(),
  bind: bindRule,
  ...partBase,
});

/** A custom item's text: trimmed, at most `max` characters. */
const customText = (what: string, max: number) => z.string().trim().max(max, `Keep ${what} under ${max} characters.`).default("");

/** A custom grid item (D155): checked here and again where it is drawn. A link is the menu link's shape; a web address passes `isSafeAddress()`. */
export const customGridItemSchema = z.object({
  id: itemId,
  title: customText("an item's title", CUSTOM_TITLE_MAX),
  text: customText("an item's text", CUSTOM_TEXT_MAX),
  picture: z
    .object({
      // The library's or the site's own (`custom-picture.ts`): another site's would be fetched by every visitor's browser, with no consent.
      url: z
        .string()
        .max(1000, "An item's picture has an invalid address.")
        .superRefine((url, ctx) => {
          const problem = customPictureProblem(url);
          if (problem) ctx.addIssue({ code: "custom", message: problem });
        }),
      width: pictureSide,
      height: pictureSide,
      alt: z.string().trim().max(CUSTOM_ALT_MAX, `Keep a picture's description under ${CUSTOM_ALT_MAX} characters.`),
    })
    .nullable()
    .default(null),
  link: menuLinkSchema
    .refine((link) => link.kind !== "url" || isSafeAddress(link.url), "An item's link has an unsafe address.")
    .nullable()
    .default(null),
  buttonLabel: customText("an item's button text", CUSTOM_BUTTON_MAX),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "An item's date is written year-month-day.")
    .refine((day) => !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day), "An item's date is not a real day.")
    .nullable()
    .default(null),
  badge: customText("an item's badge", CUSTOM_BADGE_MAX),
  priceText: customText("an item's price text", CUSTOM_PRICE_TEXT_MAX),
  details: z
    .array(
      z.object({
        id: itemId,
        label: customText("a detail's label", CUSTOM_DETAIL_LABEL_MAX),
        text: customText("a detail's text", CUSTOM_DETAIL_TEXT_MAX),
      }),
    )
    .max(TILE_FIELDS_MAX, `An item shows at most ${TILE_FIELDS_MAX} detail lines.`)
    .refine((lines) => new Set(lines.map((line) => line.id)).size === lines.length, "Two detail lines have the same id. Reload the page and try again.")
    .default([]),
});

// A block's button text, written once for the five blocks that have one (D931: the site's chunks carry it once).
const buttonText = z.string().trim().max(BUTTON_LABEL_MAX, `Keep the button's text under ${BUTTON_LABEL_MAX} characters.`).default("");

const contentGridBlock = z
  .object({
  id: itemId,
  type: z.literal("contentGrid"),
  source: z.discriminatedUnion(
    "type",
    [
      z.object({
        type: z.literal("pages"),
        parent: z
          .union([z.literal("@this"), z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,2}$/).max(240)], {
            error: "Choose the parent page whose pages the grid shows.",
          })
          .optional(),
      }),
      z.object({ type: z.literal("articles"), blog: z.uuid("Choose one of the store's blogs.").optional() }),
      z.object({ type: z.literal("custom") }),
      z.object({ type: z.literal("entries"), contentType: z.string().regex(/^t_[0-9a-f]{12}$/, "Choose the content type whose entries the grid shows.") }),
      z.object({
        type: z.literal("products"),
        storeId: z.uuid("Choose the store whose products the grid shows.").optional(),
        market: z.string().regex(/^[A-Z]{2}$/, "Choose the market whose prices the grid shows.").optional(),
        recommend: z
          .object({
            mix: z.object({ upsell: z.boolean(), crossSell: z.boolean(), complement: z.boolean() }),
            explain: z.boolean(),
          })
          .optional(),
      }),
    ],
    "A content grid shows an unknown kind of content.",
  ),
  ...termIdsSchema.shape,
  sort: z.enum(Object.keys(GRID_SORTS) as [GridSort, ...GridSort[]]).default("newest"),
  // A grid of custom items may show as many as it can hold; one that looks its items up, `GRID_LIMIT_MAX` (checked below).
  limit: z.number().int().min(1, "A grid shows at least one item.").max(CUSTOM_ITEMS_MAX, `A grid shows at most ${GRID_LIMIT_MAX} items.`),
  columns: gridColumnCount,
  show: z.object({
    image: z.boolean(),
    heading: z.boolean(),
    excerpt: z.boolean(),
    price: z.boolean(),
    button: z.boolean(),
  }),
  buttonLabel: buttonText,
  emptyText: z.string().trim().max(300, "Keep the text for an empty grid under 300 characters.").default(""),
  filters: z.boolean().optional(),
  shopTiles: z
    .object({ stock: z.enum(["show", "hide"]).optional(), quantity: z.enum(["show", "hide"]).optional() }, "A grid's stock and quantity choices are unknown.")
    .optional(),
  display: z.literal("carousel", "A content grid is shown in an unknown way.").optional(),
  peek: z.boolean().optional(),
  carousel: carouselSettingsSchema.optional(),
  imageShape: z.enum(["original", "theme", ...(Object.keys(IMAGE_SHAPES) as ImageShape[])]).optional(),
  headingLevel: z.literal([2, 3, 4, 5, 6], "A tile's heading has an unknown level."),
  excerptLines: z.number().int().min(1).max(6),
  tileFields: z
    .array(z.string().regex(FIELD_ID, "A grid's tile names an unknown field."))
    .max(TILE_FIELDS_MAX, `A tile shows at most ${TILE_FIELDS_MAX} fields.`)
    .optional(),
  button: z
    .object({
      variant: buttonBlock.shape.variant,
      size: buttonBlock.shape.size,
      shape: buttonBlock.shape.shape,
      fill: color.optional(),
    })
    .optional(),
  tile: z
    .object({
      background: color.optional(),
      color: color.optional(),
      padding: z.number().int().min(0).max(SPACING_MAX).optional(),
      contentPadding: z.union([z.number().int().min(0).max(SPACING_MAX), z.object({ top: side, right: side, bottom: side, left: side })]).optional(),
      border: partBase.border,
      radius: partBase.radius,
      shadow: partBase.shadow,
      shadowOpacity: partBase.shadowOpacity,
    })
    .optional(),
  gap: z.number().int().min(0).max(GRID_GAP_MAX, `Keep the space between tiles at ${GRID_GAP_MAX} pixels or less.`),
  items: z
    .array(customGridItemSchema)
    .max(CUSTOM_ITEMS_MAX, `A grid holds at most ${CUSTOM_ITEMS_MAX} custom items.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again.")
    .optional(),
  ...partBase,
  })
  .superRefine((block, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: "custom", message, path });
    if (block.source.type === "custom") {
      // The owner's order and all of it: nothing to choose or sort (D155), and filters are for products.
      if (block.categories.length > 0 || block.tags.length > 0) issue("A grid of custom items has no categories or tags.", ["categories"]);
      if (block.filters) issue("Filters are for grids of products.", ["filters"]);
      if (block.tileFields && block.tileFields.length > 0) issue("A grid of custom items has no custom fields on its tiles.", ["tileFields"]);
    } else {
      if (block.source.type === "entries") {
        // A type's entries have no categories, tags or filters of their own (D326); the owner's order is the type's.
        if (block.categories.length > 0 || block.tags.length > 0) issue("A grid of content entries has no categories or tags.", ["categories"]);
        if (block.filters) issue("Filters are for grids of products.", ["filters"]);
        if (PRICE_SORTS.includes(block.sort)) issue("Entries have no price to sort by.", ["sort"]);
      }
      if (block.items && block.items.length > 0) issue("Custom items belong to a grid of custom items.", ["items"]);
      if (block.limit > GRID_LIMIT_MAX) issue(`A grid shows at most ${GRID_LIMIT_MAX} items.`, ["limit"]);
    }
  });

const fieldDisplay = z.enum(Object.keys(FIELD_DISPLAYS) as [FieldDisplay, ...FieldDisplay[]]);

/** A field loop's layout, columns, slots and link (D120): the slots name sub fields by id. */
const loopSettings = z.object({
  layout: z.enum(Object.keys(LOOP_LAYOUTS) as [LoopLayout, ...LoopLayout[]]).optional(),
  columns: z.literal([...LOOP_COLUMNS]).optional(),
  slots: z
    .object({
      image: z.string().regex(FIELD_ID).optional(),
      title: z.string().regex(FIELD_ID).optional(),
      text: z.string().regex(FIELD_ID).optional(),
      link: z.string().regex(FIELD_ID).optional(),
      badge: z.string().regex(FIELD_ID).optional(),
    })
    .optional(),
  linkWholeCard: z.boolean().optional(),
});

const productBlock = z.object({
  id: itemId,
  type: z.literal("product"),
  part: z.enum(Object.keys(PRODUCT_PARTS) as [ProductPart, ...ProductPart[]], "A product component shows an unknown part."),
  wishlist: z.boolean().optional(),
  large: z.boolean().optional(),
  thumbnails: z.boolean().optional(),
  showHeading: z.boolean().optional(),
  heading: z.string().trim().max(HEADING_MAX, `Keep a heading under ${HEADING_MAX} characters.`).optional(),
  limit: z.number().int().min(1, "Show at least one related product.").max(RELATED_MAX, `Show at most ${RELATED_MAX} related products.`).optional(),
  columns: gridColumnCount.optional(),
  groupId: z.uuid().optional(),
  fieldId: fieldIdRule.optional(),
  display: fieldDisplay.optional(),
  showLabel: z.boolean().optional(),
  source: z.literal("store").optional(),
  loop: loopSettings.optional(),
  optionsFrom: z.number().int().min(2, "Lists per option start at 2 variants or more.").max(2048, "Lists per option start at 2,048 variants at most.").optional(),
  quantity: z.enum(QUANTITY_PICKERS as [QuantityPicker, ...QuantityPicker[]], "Choose how shoppers pick a quantity.").optional(),
  quote: z.enum(["beside", "instead"]).optional(),
  questionKind: z.enum(["question", "quote"]).optional(),
  intro: z.string().trim().max(500, "Keep the words over the form under 500 characters.").optional(),
  buttonLabel: z.string().trim().max(BUTTON_LABEL_MAX, `Keep a button's text under ${BUTTON_LABEL_MAX} characters.`).optional(),
  successMessage: z.string().trim().max(500, "Keep the thank-you message under 500 characters.").optional(),
  questionFields: z
    .object({
      name: z.enum(["hidden", "optional", "required"]).optional(),
      phone: z.enum(["hidden", "optional", "required"]).optional(),
      company: z.enum(["hidden", "optional", "required"]).optional(),
      message: z.enum(["hidden", "optional", "required"]).optional(),
    })
    .optional(),
  recipients: z
    .array(z.email("A copy goes to an address that is not an email address.").trim().toLowerCase().max(254))
    .max(5, "A copy goes to at most 5 addresses.")
    .refine((list) => new Set(list).size === list.length, "A copy goes to the same address twice.")
    .optional(),
  ...partBase,
});

const siteBlock = z.object({
  id: itemId,
  type: z.literal("site"),
  part: z.enum(Object.keys(SITE_PARTS) as [SitePart, ...SitePart[]], "A site component shows an unknown part."),
  align: textAlign,
  height: z
    .number()
    .int()
    .min(LOGO_HEIGHT.min, `Make the logo at least ${LOGO_HEIGHT.min} pixels tall.`)
    .max(LOGO_HEIGHT.max, `Keep the logo at most ${LOGO_HEIGHT.max} pixels tall.`)
    .optional(),
  animation: animationFile.optional(),
  direction: z.enum(["row", "column"]).optional(),
  display: z.enum(["dropdown", "list"]).optional(),
  searchField: z.boolean().optional(),
  switcher: z.enum(["row", "column", "dropdown"]).optional(),
  langText: z.enum(["name", "code", "none"]).optional(),
  langFlag: z.boolean().optional(),
  drawer: z
    .object({
      type: z.enum(MENU_TYPES).optional(),
      side: z.enum(MENU_SIDES).optional(),
      background,
      backgroundLayers: backgroundLayersSchema,
      backgroundHue: backgroundHueSchema,
      backdropBlur,
      menuId: z.uuid("Choose a menu for the phone menu button.").optional(),
    })
    .optional()
    // A drawer with nothing set is left out (the builder leaves out what equals the part's standard look, `ownDrawer()`).
    .transform((drawer) => {
      if (!drawer) return undefined;
      const kept = Object.fromEntries(Object.entries(drawer).filter(([, value]) => value !== undefined)) as MenuDrawer;
      return Object.keys(kept).length > 0 ? kept : undefined;
    }),
  ...partBase,
});

const menuBlock = z.object({
  id: itemId,
  type: z.literal("menu"),
  menuId: z.uuid("Choose a menu for each menu component.").optional(),
  direction: z.enum(["row", "column"]).optional(),
  align: textAlign,
  itemHover: menuHoverSchema,
  ...partBase,
});

const searchBlock = z.object({
  id: itemId,
  type: z.literal("search"),
  results: z.boolean().optional(),
  ...partBase,
});

const unlockBlock = z.object({
  id: itemId,
  type: z.literal("unlock"),
  button: z.string().trim().max(UNLOCK_BUTTON_MAX, `Keep the button's words under ${UNLOCK_BUTTON_MAX} characters.`).optional().transform((v) => v || undefined),
  note: z.string().trim().max(UNLOCK_NOTE_MAX, `Keep the line under the box under ${UNLOCK_NOTE_MAX} characters.`).optional().transform((v) => v || undefined),
  news: z.literal(false).optional(),
  newsText: z.string().trim().max(UNLOCK_NEWS_TEXT_MAX, `Keep the newsletter sentence under ${UNLOCK_NEWS_TEXT_MAX} characters.`).optional().transform((v) => v || undefined),
  ...partBase,
});

const themeStoreBlock = z.object({
  id: itemId,
  type: z.literal("themeStore"),
  part: z.enum(THEME_STORE_PARTS),
  heading: z.string().trim().max(THEME_PART_HEADING_MAX, `Keep the heading under ${THEME_PART_HEADING_MAX} characters.`).optional(),
  text: z.string().trim().max(THEME_PART_TEXT_MAX, `Keep the line under ${THEME_PART_TEXT_MAX} characters.`).optional(),
  ...partBase,
});

const plansBlock = z.object({
  id: itemId,
  type: z.literal("plans"),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "Choose a currency such as NOK or EUR.").optional(),
  interval: z.enum(["month", "year"]).optional(),
  switcher: z.boolean().optional(),
  decimals: z.literal("hide_whole").optional(),
  highlightId: z.uuid().optional(),
  categoryId: z.uuid().optional(),
  planIds: z
    .array(z.uuid())
    .max(LOCK_PLANS_MAX)
    .optional()
    .transform((ids) => (ids?.length ? [...new Set(ids)] : undefined)),
  comparison: z.boolean().optional(),
  included: z.boolean().optional(),
  buttonLabel: buttonText,
  buttonHref: z
    .string()
    .trim()
    .refine((href) => href === "" || isLinkAddress(href), "A button's address must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
    .default(""),
  ...partBase,
});

const extensionsBlock = z.object({
  id: itemId,
  type: z.literal("extensions"),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "Choose a currency such as NOK or EUR.").optional(),
  interval: z.enum(["month", "year"]).optional(),
  switcher: z.boolean().optional(),
  decimals: z.literal("hide_whole").optional(),
  highlightId: z.string().trim().min(1).max(64).optional(),
  comparison: z.boolean().optional(),
  bundles: z.boolean().optional(),
  hide: z.array(z.string().trim().min(1).max(64)).max(40).optional(),
  buttonLabel: buttonText,
  buttonHref: z
    .string()
    .trim()
    .refine((href) => href === "" || isLinkAddress(href), "A button's address must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
    .default(""),
  ...partBase,
});

/** At most this many endings a domain search suggests first (D315). */
export const DOMAIN_SEARCH_TLDS_MAX = 8;

const domainSearchBlock = z.object({
  id: itemId,
  type: z.literal("domainSearch"),
  heading: z.string().trim().max(160, "Keep the line under 160 characters.").optional(),
  placeholder: z.string().trim().max(80, "Keep the placeholder under 80 characters.").optional(),
  buttonLabel: buttonText,
  tlds: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .transform((t) => t.replace(/^\./, ""))
        .refine((t) => /^[a-z][a-z0-9-]{1,62}(\.[a-z][a-z0-9-]{1,62})?$/.test(t), "Write an ending like com or shop."),
    )
    .max(DOMAIN_SEARCH_TLDS_MAX, `At most ${DOMAIN_SEARCH_TLDS_MAX} endings.`)
    .optional(),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "Choose a currency such as NOK or EUR.").optional(),
  ctaLabel: buttonText,
  ctaHref: z
    .string()
    .trim()
    .refine((href) => href === "" || isLinkAddress(href), "A button's address must be https://…, a page like /sign-up, an anchor like #contact, mailto: or tel:.")
    .default(""),
  ...partBase,
});

const customFieldBlock = z.object({
  id: itemId,
  type: z.literal("customField"),
  groupId: z.uuid().optional(),
  fieldId: fieldIdRule.optional(),
  display: fieldDisplay.optional(),
  showLabel: z.boolean().optional(),
  showHeading: z.boolean().optional(),
  heading: z.string().trim().max(HEADING_MAX, `Keep a heading under ${HEADING_MAX} characters.`).optional(),
  source: z.literal("store").optional(),
  ...partBase,
});

const fieldLoopBlock = z.object({
  id: itemId,
  type: z.literal("fieldLoop"),
  groupId: z.uuid().optional(),
  fieldId: fieldIdRule.optional(),
  ...loopSettings.shape,
  showHeading: z.boolean().optional(),
  heading: z.string().trim().max(HEADING_MAX, `Keep a heading under ${HEADING_MAX} characters.`).optional(),
  ...partBase,
});

const storePartBlock = z.object({
  id: itemId,
  type: z.literal("storePart"),
  part: z.enum(SHOP_PART_KEYS as [ShopPart, ...ShopPart[]]),
  ...partBase,
});

const separatorBlock = z.object({
  id: itemId,
  type: z.literal("separator"),
  line: z.enum(Object.keys(SEPARATOR_LINES) as [SeparatorLine, ...SeparatorLine[]]).optional(),
  thickness: z
    .number()
    .int()
    .min(1)
    .max(SEPARATOR_THICKNESS_MAX, `Keep a line at most ${SEPARATOR_THICKNESS_MAX} pixels thick.`)
    .optional(),
  color: color.optional(),
  width: z.number().int().min(10, "Make a line at least 10 % of its column.").max(100).optional(),
  position: z.enum(Object.keys(SEPARATOR_POSITIONS) as [SeparatorPosition, ...SeparatorPosition[]]).optional(),
  ...partBase,
});

const dualButtonSide = z.object({
  label: buttonBlock.shape.label,
  href: buttonBlock.shape.href,
  newTab: z.boolean().optional(),
  variant: buttonBlock.shape.variant,
  fill: color.optional(),
});

const dualButtonBlock = z.object({
  id: itemId,
  type: z.literal("dualButton"),
  first: dualButtonSide,
  second: dualButtonSide,
  size: buttonBlock.shape.size,
  shape: buttonBlock.shape.shape,
  gap: z.number().int().min(0).max(DUAL_GAP_MAX, `Keep the space between the buttons at ${DUAL_GAP_MAX} pixels or less.`).optional(),
  stack: z.boolean().optional(),
  align: textAlign,
  hover: z.enum(BUTTON_HOVER_IDS).optional(),
  ...partBase,
});

const panelItems = z
  .array(
    z.object({
      id: itemId,
      title: z.string().trim().max(ITEM_TITLE_MAX, `Keep a title under ${ITEM_TITLE_MAX} characters.`),
      body: richTextBlock.shape.doc,
      // Defined below with the kinds it may hold; nothing here refers back to a panel.
      blocks: z.lazy(() => panelChildren).optional(),
    }),
  )
  .max(ITEMS_MAX, `A component holds at most ${ITEMS_MAX} items.`)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again.");

const accordionBlock = z.object({
  id: itemId,
  type: z.literal("accordion"),
  items: panelItems,
  openFirst: z.boolean().optional(),
  single: z.boolean().optional(),
  look: z.enum(Object.keys(ACCORDION_LOOKS) as [AccordionLook, ...AccordionLook[]]).optional(),
  ...partBase,
});

const tabsBlock = z.object({
  id: itemId,
  type: z.literal("tabs"),
  items: panelItems,
  look: z.enum(Object.keys(TABS_LOOKS) as [TabsLook, ...TabsLook[]]).optional(),
  tabsAlign: z.enum(Object.keys(TABS_ALIGNS) as [TabsAlign, ...TabsAlign[]]).optional(),
  cycle: z.number().int().min(TABS_CYCLE_MIN).max(TABS_CYCLE_MAX).optional(),
  ...partBase,
});

const faqBlock = z.object({
  id: itemId,
  type: z.literal("faq"),
  items: panelItems,
  openFirst: z.boolean().optional(),
  single: z.boolean().optional(),
  look: accordionBlock.shape.look,
  structuredData: z.boolean().optional(),
  ...partBase,
});

const videoBlock = z
  .object({
    id: itemId,
    type: z.literal("video"),
    source: z.enum(Object.keys(VIDEO_SOURCES) as [VideoSource, ...VideoSource[]], "A video comes from an unknown place."),
    video: z.object({ url: z.url({ protocol: /^https?$/, error: "A video has an invalid address." }).max(1000) }).nullable(),
    link: z.string().trim().max(500).default(""),
    poster: z
      .object({
        url: z.url({ protocol: /^https?$/, error: "A video's picture has an invalid address." }).max(1000),
        width: pictureSide,
        height: pictureSide,
      })
      .nullable(),
    title: z.string().trim().max(VIDEO_TITLE_MAX, `Keep a video's title under ${VIDEO_TITLE_MAX} characters.`).default(""),
    ratio: z.enum(Object.keys(VIDEO_RATIOS) as [VideoRatio, ...VideoRatio[]]).optional(),
    controls: z.boolean().optional(),
    autoplay: z.boolean().optional(),
    loop: z.boolean().optional(),
    once: z.boolean().optional(),
    ...partBase,
  })
  .refine((block) => block.source === "upload" || block.link === "" || embedUrl(block.source, block.link) !== null, {
    message: "Use the address of a video on YouTube or Vimeo, as its Share button gives it.",
    path: ["link"],
  });

const htmlBlock = z.object({
  id: itemId,
  type: z.literal("html"),
  html: z.string().max(HTML_MAX, `Keep the HTML under ${HTML_MAX.toLocaleString("en")} characters.`),
  title: z.string().trim().max(200, "Keep the HTML's title under 200 characters.").default(""),
  height: z.number().int().min(20, "Make the HTML at least 20 pixels tall.").max(HTML_HEIGHT_MAX, `Make the HTML at most ${HTML_HEIGHT_MAX} pixels tall.`).optional(),
  waitForClick: z.boolean().optional(),
  ...partBase,
});

const testimonialsBlock = z.object({
  id: itemId,
  type: z.literal("testimonials"),
  source: z.literal("google", "Testimonials come from an unknown place.").optional(),
  minRating: z.number().int().min(1).max(5, "Show reviews with 1 to 5 stars.").optional(),
  limit: z.number().int().min(1, "Show 1 to 5 reviews.").max(5, "Show 1 to 5 reviews.").optional(),
  items: z
    .array(
      z.object({
        id: itemId,
        quote: z.string().trim().max(TESTIMONIAL_QUOTE_MAX, `Keep a testimonial under ${TESTIMONIAL_QUOTE_MAX} characters.`),
        name: z.string().trim().max(TESTIMONIAL_NAME_MAX, `Keep a name under ${TESTIMONIAL_NAME_MAX} characters.`),
        role: z.string().trim().max(TESTIMONIAL_NAME_MAX, `Keep a title or place under ${TESTIMONIAL_NAME_MAX} characters.`),
        rating: z.number().int().min(1, "Give from 1 to 5 stars.").max(5, "Give from 1 to 5 stars.").optional(),
        picture: z
          .object({
            url: z.url({ protocol: /^https?$/, error: "A testimonial's picture has an invalid address." }).max(1000),
            width: pictureSide,
            height: pictureSide,
          })
          .nullable(),
      }),
    )
    .max(ITEMS_MAX, `A component holds at most ${ITEMS_MAX} items.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again."),
  columns: z
    .number()
    .int()
    .refine((value) => (TESTIMONIAL_COLUMNS as readonly number[]).includes(value), "Show testimonials in 1 to 4 columns.")
    .transform((value) => value as TestimonialColumns)
    .optional(),
  look: z.enum(Object.keys(TESTIMONIAL_LOOKS) as [TestimonialLook, ...TestimonialLook[]]).optional(),
  showRating: z.boolean().optional(),
  display: z.literal("carousel", "Testimonials are shown in an unknown way.").optional(),
  carousel: carouselSettingsSchema.optional(),
  ...partBase,
});

const socialLinksBlock = z.object({
  id: itemId,
  type: z.literal("socialLinks"),
  links: z
    .array(
      z
        .object({
          id: itemId,
          network: z.enum(Object.keys(SOCIAL_NETWORKS) as [SocialNetwork, ...SocialNetwork[]], "Choose a network for each link."),
          href: z.string().trim().max(500, "Keep an address under 500 characters."),
        })
        .refine((link) => link.href === "" || socialHref(link.network, link.href) !== null, {
          message: "A link has an address that is not one. Use the profile's web address, or an email address or phone number for those.",
          path: ["href"],
        }),
    )
    .max(ITEMS_MAX, `A component holds at most ${ITEMS_MAX} items.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again."),
  look: z.enum(Object.keys(SOCIAL_LOOKS) as [SocialLook, ...SocialLook[]]).optional(),
  shape: z.enum(Object.keys(SOCIAL_SHAPES) as [SocialShape, ...SocialShape[]]).optional(),
  colors: z.enum(Object.keys(SOCIAL_COLORS) as [SocialColors, ...SocialColors[]]).optional(),
  color: color.optional(),
  size: z.enum(Object.keys(BUTTON_SIZES) as [ButtonSize, ...ButtonSize[]]).optional(),
  gap: z.number().int().min(0).max(SOCIAL_GAP_MAX).optional(),
  position: z.enum(Object.keys(SEPARATOR_POSITIONS) as [SeparatorPosition, ...SeparatorPosition[]]).optional(),
  showNames: z.boolean().optional(),
  ...partBase,
});

const iconListBlock = z.object({
  id: itemId,
  type: z.literal("iconList"),
  items: z
    .array(
      z.object({
        id: itemId,
        icon: z.enum(Object.keys(ICONS) as [IconName, ...IconName[]], "Choose an icon for each line."),
        text: z.string().trim().max(ICON_LIST_TEXT_MAX, `Keep a line under ${ICON_LIST_TEXT_MAX} characters.`),
        description: z
          .string()
          .trim()
          .max(ICON_LIST_DESCRIPTION_MAX, `Keep a line's description under ${ICON_LIST_DESCRIPTION_MAX} characters.`)
          .optional()
          .transform((value) => value || undefined),
        href: z
          .string()
          .trim()
          .refine((href) => href === "" || isLinkAddress(href), "A line's address must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
          .default(""),
      }),
    )
    .max(ITEMS_MAX, `A component holds at most ${ITEMS_MAX} items.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again."),
  layout: z.enum(Object.keys(ICON_LIST_LAYOUTS) as [IconListLayout, ...IconListLayout[]]).optional(),
  iconColor: color.optional(),
  iconGradient: textGradientSchema.optional(),
  iconSize: z.enum(Object.keys(BUTTON_SIZES) as [ButtonSize, ...ButtonSize[]]).optional(),
  gap: z.number().int().min(0).max(SOCIAL_GAP_MAX).optional(),
  position: z.enum(Object.keys(SEPARATOR_POSITIONS) as [SeparatorPosition, ...SeparatorPosition[]]).optional(),
  ...partBase,
});

const timelineBlock = z.object({
  id: itemId,
  type: z.literal("timeline"),
  items: z
    .array(
      z.object({
        id: itemId,
        date: z.string().trim().max(TIMELINE_DATE_MAX, `Keep an event's date under ${TIMELINE_DATE_MAX} characters.`).default(""),
        title: z.string().trim().max(TIMELINE_TITLE_MAX, `Keep an event's title under ${TIMELINE_TITLE_MAX} characters.`).default(""),
        text: z.string().trim().max(TIMELINE_TEXT_MAX, `Keep an event's text under ${TIMELINE_TEXT_MAX} characters.`).default(""),
        icon: z.enum(Object.keys(ICONS) as [IconName, ...IconName[]]).optional(),
      }),
    )
    .max(ITEMS_MAX, `A component holds at most ${ITEMS_MAX} items.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again."),
  layout: z.enum(Object.keys(TIMELINE_LAYOUTS) as [TimelineLayout, ...TimelineLayout[]]).optional(),
  markerColor: color.optional(),
  ...partBase,
});

const cardText = (max: number, what: string) => z.string().trim().max(max, `Keep a card's ${what} under ${max} characters.`).default("");
const cardsBlock = z.object({
  id: itemId,
  type: z.literal("cards"),
  items: z
    .array(
      z.object({
        id: itemId,
        icon: z.enum(Object.keys(ICONS) as [IconName, ...IconName[]]).optional(),
        letters: z.string().trim().max(CARD_LETTER_MAX, `A card's letters are at most ${CARD_LETTER_MAX}.`).optional(),
        color: color.optional(),
        picture: z
          .object({
            url: z.url({ protocol: /^https?$/, error: "A card's picture has an invalid address." }).max(1000),
            width: pictureSide,
            height: pictureSide,
            alt: z.string().trim().max(300).default(""),
          })
          .nullable()
          .optional(),
        eyebrow: cardText(CARD_EYEBROW_MAX, "small line"),
        title: cardText(CARD_TITLE_MAX, "title"),
        text: cardText(CARD_TEXT_MAX, "words"),
        points: z
          .array(z.object({ id: itemId, text: cardText(CARD_POINT_MAX, "point") }))
          .max(CARD_POINTS_MAX, `A card has at most ${CARD_POINTS_MAX} points.`)
          .refine((points) => new Set(points.map((point) => point.id)).size === points.length, "Two points have the same id. Reload the page and try again.")
          .default([]),
        badge: cardText(CARD_BADGE_MAX, "badge"),
        badgeTone: z.enum(Object.keys(CARD_BADGE_TONES) as [CardBadgeTone, ...CardBadgeTone[]]).optional(),
        group: cardText(CARD_BADGE_MAX, "group"),
        linkLabel: cardText(CARD_BADGE_MAX, "link words"),
        href: z
          .string()
          .trim()
          .refine((href) => href === "" || isLinkAddress(href), "A card's address must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
          .default(""),
      }),
    )
    .max(ITEMS_MAX, `A component holds at most ${ITEMS_MAX} items.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two items have the same id. Reload the page and try again."),
  marker: z.enum(Object.keys(CARD_MARKERS) as [CardMarker, ...CardMarker[]]),
  columns: z
    .number()
    .int()
    .refine((value) => (CARD_COLUMNS as readonly number[]).includes(value), "Show cards in 1 to 4 columns.")
    .transform((value) => value as (typeof CARD_COLUMNS)[number]),
  look: z.enum(Object.keys(CARD_LOOKS) as [CardLook, ...CardLook[]]).optional(),
  pointMark: z.enum(Object.keys(CARD_POINT_MARKS) as [CardPointMark, ...CardPointMark[]]).optional(),
  centred: z.boolean().optional(),
  pointColor: color.optional(),
  filters: z.boolean().optional(),
  allLabel: z.string().trim().max(CARD_BADGE_MAX).optional(),
  ...partBase,
});

const previewText = (max: number, what: string) => z.string().trim().max(max, `Keep an app preview's ${what} under ${max} characters.`).default("");
const previewFigure = z.number().min(0, "An app preview's figures are from 0 to 100.").max(100, "An app preview's figures are from 0 to 100.");
const uniqueIds = (list: readonly { id?: unknown }[]) => new Set(list.map((entry) => entry.id)).size === list.length;
const previewLines = <T extends z.ZodRawShape>(extra: T) =>
  z
    .array(z.object({ id: itemId, text: previewText(PREVIEW_TEXT_MAX, "line"), ...extra }))
    .max(PREVIEW_LINES_MAX, `A part of an app preview has at most ${PREVIEW_LINES_MAX} lines.`)
    .refine(uniqueIds, "Two lines have the same id. Reload the page and try again.")
    .default([]);
const previewIcon = z.enum(Object.keys(ICONS) as [IconName, ...IconName[]]).optional();
const previewTone = z.enum(Object.keys(PREVIEW_TONES) as [PreviewTone, ...PreviewTone[]]).optional();
const previewBase = { id: itemId, half: z.boolean().optional(), boxed: z.boolean().optional() };
const previewPart = z.discriminatedUnion("kind", [
  z.object({ ...previewBase, kind: z.literal("title"), title: previewText(PREVIEW_TEXT_MAX, "title"), aside: previewText(PREVIEW_SHORT_MAX, "note"), asideTone: previewTone, asidePill: z.boolean().optional() }),
  z.object({ ...previewBase, kind: z.literal("briefing"), icon: previewIcon, title: previewText(PREVIEW_TEXT_MAX, "title"), lines: z.number().int().min(0).max(3).default(2), dots: z.boolean().optional() }),
  z.object({
    ...previewBase,
    kind: z.literal("checklist"),
    title: previewText(PREVIEW_SHORT_MAX, "title"),
    items: previewLines({ done: z.boolean().default(false) }),
    mark: z.enum(Object.keys(PREVIEW_MARKS) as [PreviewMark, ...PreviewMark[]]).optional(),
    divided: z.boolean().optional(),
  }),
  z.object({ ...previewBase, kind: z.literal("progress"), value: previewFigure }),
  z.object({
    ...previewBase,
    kind: z.literal("bars"),
    icon: previewIcon,
    title: previewText(PREVIEW_SHORT_MAX, "title"),
    aside: previewText(PREVIEW_SHORT_MAX, "note"),
    asideTone: previewTone,
    values: z.array(previewFigure).min(1, "A bar chart has at least one bar.").max(PREVIEW_VALUES_MAX, `A bar chart has at most ${PREVIEW_VALUES_MAX} bars.`),
    soft: z.number().int().min(0).max(PREVIEW_VALUES_MAX).default(0),
    tall: z.boolean().optional(),
    captionStart: previewText(PREVIEW_SHORT_MAX, "caption"),
    captionEnd: previewText(PREVIEW_SHORT_MAX, "caption"),
  }),
  z.object({
    ...previewBase,
    kind: z.literal("pairs"),
    title: previewText(PREVIEW_SHORT_MAX, "title"),
    legendFirst: previewText(PREVIEW_SHORT_MAX, "legend"),
    legendSecond: previewText(PREVIEW_SHORT_MAX, "legend"),
    values: z.array(z.tuple([previewFigure, previewFigure])).min(1, "Paired bars have at least one pair.").max(PREVIEW_VALUES_MAX, `Paired bars have at most ${PREVIEW_VALUES_MAX} pairs.`),
    caption: previewText(PREVIEW_TEXT_MAX, "caption"),
  }),
  z.object({ ...previewBase, kind: z.literal("chat"), title: previewText(PREVIEW_SHORT_MAX, "title"), messages: previewLines({ mine: z.boolean().default(false) }) }),
  z.object({ ...previewBase, kind: z.literal("rings"), items: previewLines({ value: previewFigure.default(0) }) }),
  z.object({
    ...previewBase,
    kind: z.literal("heatmap"),
    weeks: z
      .number()
      .int()
      .refine((value) => (PREVIEW_WEEKS as readonly number[]).includes(value), "A calendar shows 4 or 5 weeks.")
      .transform((value) => value as (typeof PREVIEW_WEEKS)[number]),
    on: z.array(z.number().int().min(0).max(34)).max(35).default([]),
  }),
  z.object({
    ...previewBase,
    kind: z.literal("kanban"),
    columns: z
      .array(z.object({ id: itemId, cards: previewLines({}) }))
      .min(1, "A board has at least one column.")
      .max(4, "A board has at most 4 columns.")
      .refine(uniqueIds, "Two columns have the same id. Reload the page and try again."),
  }),
  z.object({ ...previewBase, kind: z.literal("rows"), icon: previewIcon, title: previewText(PREVIEW_SHORT_MAX, "title"), items: previewLines({ tone: previewTone.unwrap().default("neutral") }) }),
]);
const appPreviewBlock = z.object({
  id: itemId,
  type: z.literal("appPreview"),
  frame: z.enum(Object.keys(PREVIEW_FRAMES) as [PreviewFrame, ...PreviewFrame[]]),
  bar: previewText(PREVIEW_SHORT_MAX, "bar"),
  barTitle: z.boolean().optional(),
  sideTitle: previewText(PREVIEW_SHORT_MAX, "app name"),
  side: z
    .array(z.object({ id: itemId, text: previewText(PREVIEW_SHORT_MAX, "menu item") }))
    .max(PREVIEW_LINES_MAX, `An app preview's menu has at most ${PREVIEW_LINES_MAX} items.`)
    .refine(uniqueIds, "Two menu items have the same id. Reload the page and try again.")
    .default([]),
  parts: z
    .array(previewPart)
    .max(PREVIEW_PARTS_MAX, `An app preview has at most ${PREVIEW_PARTS_MAX} parts.`)
    .refine(uniqueIds, "Two parts have the same id. Reload the page and try again."),
  alt: previewText(300, "description"),
  ...partBase,
});

const tableColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A colour is written as # and six hex digits, like #1f2937.").transform((v) => v.toLowerCase()).optional();

const galleryPicture = z
  .object({
    url: z.url({ protocol: /^https?$/, error: "A picture in the gallery has an invalid address." }).max(1000),
    width: pictureSide,
    height: pictureSide,
  })
  .nullable();

const galleryBlock = z.object({
  id: itemId,
  type: z.literal("gallery"),
  items: z
    .array(
      z
        .object({
          id: itemId,
          kind: z.enum(Object.keys(GALLERY_KINDS) as [GalleryKind, ...GalleryKind[]]),
          picture: galleryPicture,
          alt: z.string().trim().max(GALLERY_TEXT_MAX, `Keep a description under ${GALLERY_TEXT_MAX} characters.`).default(""),
          caption: z.string().trim().max(GALLERY_TEXT_MAX, `Keep a caption under ${GALLERY_TEXT_MAX} characters.`).default(""),
          source: z.enum(Object.keys(VIDEO_SOURCES) as [VideoSource, ...VideoSource[]], "A video comes from an unknown place.").optional(),
          video: z.object({ url: z.url({ protocol: /^https?$/, error: "A video in the gallery has an invalid address." }).max(1000) }).nullable().optional(),
          link: z.string().trim().max(500).optional(),
        })
        .refine((item) => item.kind === "image" || (item.source ?? "upload") === "upload" || !item.link || embedUrl(item.source as "youtube" | "vimeo", item.link) !== null, {
          message: "Use the address of a video on YouTube or Vimeo, as its Share button gives it.",
          path: ["link"],
        }),
    )
    .max(GALLERY_ITEMS_MAX, `A gallery holds at most ${GALLERY_ITEMS_MAX} pictures and videos.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two pieces of the gallery have the same id. Reload the page and try again."),
  view: z.enum(Object.keys(GALLERY_VIEWS) as [GalleryView, ...GalleryView[]]).optional(),
  columns: gridColumnCount.optional(),
  gap: partGap,
  ratio: z.enum(Object.keys(GALLERY_RATIOS) as [GalleryRatio, ...GalleryRatio[]]).optional(),
  lightbox: z.boolean().optional(),
  showCaptions: z.boolean().optional(),
  carousel: carouselSettingsSchema.optional(),
  transition: z.enum(Object.keys(GALLERY_TRANSITIONS) as [GalleryTransition, ...GalleryTransition[]]).optional(),
  fadeMs: z.number().int().min(GALLERY_LIMITS.fadeMs.min, `A fade takes at least ${GALLERY_LIMITS.fadeMs.min} milliseconds.`).max(GALLERY_LIMITS.fadeMs.max, `A fade takes at most ${GALLERY_LIMITS.fadeMs.max} milliseconds.`).optional(),
  hoverZoom: z.number().int().min(GALLERY_LIMITS.hoverZoom.min).max(GALLERY_LIMITS.hoverZoom.max, `A picture grows at most ${GALLERY_LIMITS.hoverZoom.max} % on hover.`).optional(),
  hoverZoomMs: z.number().int().min(GALLERY_LIMITS.hoverZoomMs.min).max(GALLERY_LIMITS.hoverZoomMs.max, `Growing takes at most ${GALLERY_LIMITS.hoverZoomMs.max} milliseconds.`).optional(),
  ...partBase,
});

const brandsBlock = z.object({
  id: itemId,
  type: z.literal("brands"),
  items: z
    .array(
      z.object({
        id: itemId,
        name: z.string().trim().max(100, "Keep a brand's name under 100 characters."),
        href: z
          .string()
          .trim()
          .max(2000)
          .refine((href) => href === "" || isLinkAddress(href), "A brand's link must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
          .optional(),
        picture: z
          .object({
            url: z.url({ protocol: /^https?$/, error: "A logo has an invalid address." }).max(1000),
            width: pictureSide,
            height: pictureSide,
          })
          .nullable(),
      }),
    )
    .max(CUSTOM_ITEMS_MAX, `Brands holds at most ${CUSTOM_ITEMS_MAX} logos.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two brands have the same id. Reload the page and try again."),
  columns: gridColumnCount.optional(),
  gap: partGap,
  view: z.enum(Object.keys(BRANDS_VIEWS) as [BrandsView, ...BrandsView[]]).optional(),
  movement: z.enum(Object.keys(BRANDS_MOTIONS) as [BrandsMotion, ...BrandsMotion[]]).optional(),
  speed: z.number().int().min(BRANDS_LIMITS.speed.min, `A logo takes at least ${BRANDS_LIMITS.speed.min} second to pass.`).max(BRANDS_LIMITS.speed.max, `A logo takes at most ${BRANDS_LIMITS.speed.max} seconds to pass.`).optional(),
  interval: z.number().int().min(BRANDS_LIMITS.interval.min, `Move at least every ${BRANDS_LIMITS.interval.min} second.`).max(BRANDS_LIMITS.interval.max, `Move at most every ${BRANDS_LIMITS.interval.max} seconds.`).optional(),
  logoHeight: z.number().int().min(BRANDS_LIMITS.logoHeight.min, `A logo is at least ${BRANDS_LIMITS.logoHeight.min} pixels tall.`).max(BRANDS_LIMITS.logoHeight.max, `A logo is at most ${BRANDS_LIMITS.logoHeight.max} pixels tall.`).optional(),
  showNames: z.boolean().optional(),
  greyscale: z.boolean().optional(),
  colourOnHover: z.boolean().optional(),
  tint: z.enum(Object.keys(BRAND_TINTS) as [BrandTint, ...BrandTint[]]).optional(),
  tintColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "A colour is written as # and six hex digits, like #1f2937.").transform((v) => v.toLowerCase()).optional(),
  ...partBase,
});

const tableBlock = z.object({
  id: itemId,
  type: z.literal("table"),
  rows: z
    .array(z.array(z.string().max(TABLE_CELL_MAX, `Keep a cell under ${TABLE_CELL_MAX} characters.`)).min(1, "A table needs at least one column.").max(TABLE_COLUMNS_MAX, `A table has at most ${TABLE_COLUMNS_MAX} columns.`))
    .min(1, "A table needs at least one row.")
    .max(TABLE_ROWS_MAX, `A table has at most ${TABLE_ROWS_MAX} rows.`)
    .refine((rows) => rows.every((row) => row.length === rows[0].length), "Every row of a table needs the same number of cells."),
  header: z.boolean().optional(),
  rowHeaders: z.boolean().optional(),
  striped: z.boolean().optional(),
  caption: z.string().trim().max(200, "Keep a table's title under 200 characters.").optional(),
  mobile: z.enum(Object.keys(TABLE_MOBILE) as [TableMobile, ...TableMobile[]]).optional(),
  headerColor: tableColour,
  headerBackground: tableColour,
  stripeColor: tableColour,
  stripeBackground: tableColour,
  sectionColor: tableColour,
  sectionBackground: tableColour,
  iconColor: tableColour,
  fixedHeader: z.enum(Object.keys(TABLE_FIXED) as [TableFixed, ...TableFixed[]]).optional(),
  maxHeight: z.number().int().min(120).max(TABLE_MAX_HEIGHT_MAX).optional(),
  sections: z.array(z.string().trim().max(200, "Keep a section title under 200 characters.").nullable()).max(TABLE_ROWS_MAX).optional(),
  ...partBase,
});

const formText = (what: string, max = FORM_TEXT_MAX) => z.string().trim().max(max, `Keep ${what} under ${max} characters.`);

const recipients = z
  .array(z.email("A form sends to an address that is not an email address.").trim().toLowerCase().max(254))
  .max(FORM_RECIPIENTS_MAX, `A form sends to at most ${FORM_RECIPIENTS_MAX} addresses.`)
  .refine((list) => new Set(list).size === list.length, "A form sends to the same address twice.");

const formButton = z
  .object({
    variant: buttonBlock.shape.variant,
    size: buttonBlock.shape.size,
    shape: buttonBlock.shape.shape,
    fill: color.optional(),
    fullWidth: z.boolean().optional(),
  })
  .optional();

const emailFormBlock = z.object({
  id: itemId,
  type: z.literal("emailForm"),
  recipients,
  subject: formText("a form's subject", FORM_LABEL_MAX).default(""),
  fields: z
    .array(
      z
        .object({
          id: itemId,
          kind: z.enum(PAGE_FORM_KINDS as [FormFieldKind, ...FormFieldKind[]], "A question is of an unknown kind."),
          label: formText("a question", FORM_LABEL_MAX),
          required: z.boolean().optional(),
          placeholder: formText("a hint", FORM_LABEL_MAX).optional(),
          options: z
            .array(formText("a choice", FORM_LABEL_MAX).min(1, "A choice needs its words."))
            .max(FORM_OPTIONS_MAX, `A question offers at most ${FORM_OPTIONS_MAX} choices.`)
            .optional(),
        })
        .refine((field) => !OPTION_FIELD_KINDS.includes(field.kind) || (field.options?.length ?? 0) > 0, {
          message: "A choice from a list needs at least one choice.",
          path: ["options"],
        })
        .refine((field) => !LABELLED_KINDS.includes(field.kind) || field.label !== "", {
          message: "A question needs its words.",
          path: ["label"],
        }),
    )
    .max(FORM_FIELDS_MAX, `A form asks at most ${FORM_FIELDS_MAX} questions.`)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Two questions have the same id. Reload the page and try again."),
  submitLabel: formText("a button's text", BUTTON_LABEL_MAX).default(""),
  successMessage: formText("the thank-you message").default(""),
  consent: formText("the tick box's words").optional(),
  button: formButton,
  fieldStyle: fieldStyleSchema.optional(),
  ...partBase,
});

const formBlock = z.object({
  id: itemId,
  type: z.literal("form"),
  formId: z.uuid("Choose one of your forms.").nullable().default(null),
  button: formButton,
  fieldStyle: fieldStyleSchema.optional(),
  layout: z.enum(Object.keys(NEWSLETTER_LAYOUTS) as [NewsletterLayout, ...NewsletterLayout[]]).optional(),
  ...partBase,
});

const instagramBlock = z.object({
  id: itemId,
  type: z.literal("instagram"),
  hashtags: z
    .array(z.string().regex(/^[\p{L}\p{N}_]{1,60}$/u, "A hashtag holds letters, digits and underscores only."))
    .max(10, "An Instagram feed narrows by at most 10 hashtags.")
    .default([]),
  match: z.literal("all").optional(),
  limit: z.number().int().min(1, "An Instagram feed shows at least one post.").max(24, "An Instagram feed shows at most 24 posts."),
  columns: z.number().int().min(1, "An Instagram feed shows at least one post across.").max(6, "An Instagram feed shows at most six posts across."),
  phoneColumns: z.number().int().min(1).max(3, "On phones an Instagram feed shows at most three posts across.").optional(),
  display: z.literal("carousel", "An Instagram feed is shown in an unknown way.").optional(),
  peek: z.boolean().optional(),
  carousel: carouselSettingsSchema.optional(),
  videos: z.boolean().optional(),
  captions: z.boolean().optional(),
  follow: z.boolean().optional(),
  ...partBase,
});

const countdownBlock = z.object({
  id: itemId,
  type: z.literal("countdown"),
  endsAt: z.iso.datetime({ offset: true, error: "Choose when the countdown ends." }).nullable(),
  title: z.string().trim().max(HEADING_MAX, `Keep a countdown's words under ${HEADING_MAX} characters.`).default(""),
  look: z.literal("plain").optional(),
  ...partBase,
});

// The calendar's heading and words, one rule for both (D930: the site's chunks carry it once).
const adventWords = (what: string) => z.string().trim().max(ADVENT_TEXT_MAX, `Keep the calendar's ${what} under ${ADVENT_TEXT_MAX} characters.`).default("");

const adventBlock = z.object({
  id: itemId,
  type: z.literal("advent"),
  doors: z
    .array(
      z.object({
        productId: z.uuid("Choose a product for the door, or none.").nullable(),
        campaignId: z.uuid().optional(),
      }),
    )
    .length(24, "A Christmas calendar has 24 doors."),
  title: adventWords("heading"),
  text: adventWords("words"),
  start: z.iso.date("Choose the calendar's first day.").optional(),
  inOrder: z.literal(true).optional(),
  // The looks with their own typeface come from ADVENT_LOOK_FONTS, so a new one is named once (D929).
  look: z.enum([...(Object.keys(ADVENT_LOOK_FONTS) as NonNullable<AdventBlock["look"]>[]), "candy", "paper", "theme"]).optional(),
  snow: z.literal(false).optional(),
  sound: z.literal(false).optional(),
  layout: z.enum(["coverflow", "carousel"]).optional(),
  hide: z.enum(["words", "progress", "buttons", "note"]).array().optional(),
  from: z.literal(1).optional(),
  inView: z.number().int().min(3).max(9).optional(),
  ...partBase,
});

const statText = (what: string, max: number) => z.string().trim().max(max, `Keep a figure's ${what} under ${max} characters.`).default("");

const statsBlock = z.object({
  id: itemId,
  type: z.literal("stats"),
  items: z
    .array(
      z.object({
        id: itemId,
        value: z.number().finite().min(-1e12).max(1e12, "A figure is at most a trillion."),
        decimals: z.number().int().min(0).max(2).optional(),
        prefix: statText("words before it", 10),
        suffix: statText("words after it", 20),
        label: statText("label", 120),
      }),
    )
    .max(8, "Animated stats show at most eight figures."),
  columns: z.number().int().min(1).max(6),
  duration: z.number().min(0.5).max(6).optional(),
  ...partBase,
});

const tickerBlock = z.object({
  id: itemId,
  type: z.literal("ticker"),
  items: z
    .array(
      z.object({
        id: itemId,
        text: z.string().trim().max(TICKER_TEXT_MAX, `Keep a ticker's line under ${TICKER_TEXT_MAX} characters.`).default(""),
      }),
    )
    .max(TICKER_ITEMS_MAX, `A ticker band holds at most ${TICKER_ITEMS_MAX} lines.`),
  speed: z.enum(["slow", "fast"]).optional(),
  reverse: z.literal(true).optional(),
  mark: z.string().trim().max(TICKER_MARK_MAX, `A ticker's mark is at most ${TICKER_MARK_MAX} characters.`).optional(),
  ...partBase,
});

const storyText = (what: string, max: number) => z.string().trim().max(max, `Keep a story step's ${what} under ${max} characters.`).default("");

const storyBlock = z.object({
  id: itemId,
  type: z.literal("story"),
  steps: z
    .array(
      z.object({
        id: itemId,
        title: storyText("title", STORY_TITLE_MAX),
        text: storyText("words", STORY_TEXT_MAX),
        picture: z
          .object({
            url: z.url({ protocol: /^https?$/, error: "A story step's picture has an invalid address." }).max(1000),
            width: pictureSide,
            height: pictureSide,
            alt: z.string().trim().max(300).default(""),
          })
          .nullable()
          .default(null),
      }),
    )
    .max(STORY_STEPS_MAX, `A scroll story has at most ${STORY_STEPS_MAX} steps.`),
  side: z.literal("left").optional(),
  ...partBase,
});

const spinBlock = z.object({
  id: itemId,
  type: z.literal("spin"),
  frames: z
    .array(
      z.object({
        url: z.url({ protocol: /^https?$/, error: "A spin's photo has an invalid address." }).max(1000),
        width: pictureSide,
        height: pictureSide,
      }),
    )
    .max(SPIN_FRAMES_MAX, `A spin holds at most ${SPIN_FRAMES_MAX} photos.`),
  alt: z.string().trim().max(ALT_MAX, `Keep a spin's description under ${ALT_MAX} characters.`).default(""),
  reverse: z.literal(true).optional(),
  hint: z.literal(false).optional(),
  ...partBase,
});

const spotsBlock = z.object({
  id: itemId,
  type: z.literal("spots"),
  image: blockPicture.default(null),
  spots: z
    .array(
      z.object({
        id: itemId,
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        productId: z.uuid("Choose a product for the spot, or none.").nullable().default(null),
        title: z.string().trim().max(SPOT_TITLE_MAX, `Keep a spot's title under ${SPOT_TITLE_MAX} characters.`).default(""),
        text: z.string().trim().max(SPOT_TEXT_MAX, `Keep a spot's words under ${SPOT_TEXT_MAX} characters.`).default(""),
        href: z
          .string()
          .trim()
          .max(1000)
          .refine((href) => href === "" || isLinkAddress(href), "A spot's link must be https://…, a page like /about, an anchor like #contact, mailto: or tel:.")
          .optional(),
      }),
    )
    .max(SPOTS_MAX, `A shoppable picture has at most ${SPOTS_MAX} spots.`),
  ...partBase,
});

// A showroom's heading and words, one rule for both.
const showroomWords = (what: string) => z.string().trim().max(SHOWROOM_TEXT_MAX, `Keep the showroom's ${what} under ${SHOWROOM_TEXT_MAX} characters.`).default("");
// What a look may say, each left out for the room as it comes: one of the room's own names (`src/lib/showroom-choices.ts`), a shine, a
// grain or a lamp's dimmer from 0 to 1, a colour, and a switch that is only ever written when it is off.
const showroomName = <const Names extends readonly [string, ...string[]]>(names: Names) => z.enum(names).optional();
const showroomShare = z.number().min(0).max(1).optional();
const showroomColour = color.optional();
const showroomOff = z.literal(false).optional();
const showroomOn = z.literal(true).optional();

// A moment a showroom's works can be bought from or until (D1053), kept in the one form the database compares as text (`commerce.page_buy_windows()`).
const showroomMoment = (what: string) =>
  z.iso
    .datetime({ offset: true, error: `Choose ${what} as a day and a time.` })
    .optional()
    .transform((at) => {
      const moment = at ? new Date(at) : null;
      return moment && !Number.isNaN(moment.getTime()) ? moment.toISOString() : undefined;
    });

const showroomBlock = z
  .object({
    id: itemId,
    type: z.literal("showroom"),
    ...termIdsSchema.shape,
    sort: z.enum(SHOWROOM_SORTS).default("newest"),
    limit: z.number().int().min(1, "A showroom hangs at least one work.").max(SHOWROOM_WORKS_MAX, `A showroom hangs at most ${SHOWROOM_WORKS_MAX} works.`),
    title: showroomWords("heading"),
    text: showroomWords("words"),
    look: z
      .object({
        mood: showroomName(SHOWROOM_MOODS),
        walls: showroomName(SHOWROOM_WALLS),
        wallColour: showroomColour,
        wallShine: showroomShare,
        wallGrain: showroomShare,
        // What the walls have been through, which the photoreal look shows (D1080).
        worn: showroomShare,
        // The details of a real building, which the photoreal look has unless they are switched off (D1080).
        building: showroomOff,
        ceiling: showroomName(SHOWROOM_CEILINGS),
        ceilingColour: showroomColour,
        ceilingShine: showroomShare,
        ceilingGrain: showroomShare,
        ceilingTint: showroomName(SHOWROOM_TINTS),
        skylight: showroomName(SHOWROOM_SKYLIGHTS),
        roof: showroomName(SHOWROOM_ROOFS),
        floor: showroomName(SHOWROOM_FLOORS),
        floorColour: showroomColour,
        floorShine: showroomShare,
        floorGrain: showroomShare,
        floorTint: showroomName(SHOWROOM_TINTS),
        frames: showroomName(SHOWROOM_FRAMES),
        surface: showroomName(SHOWROOM_SURFACES),
        canvasEdge: showroomName(SHOWROOM_CANVAS_EDGES),
        plaques: showroomName(SHOWROOM_PLAQUES),
        hanging: showroomName(SHOWROOM_HANGINGS),
        passage: showroomName(SHOWROOM_PASSAGES),
        strips: showroomShare,
        stripsColour: showroomColour,
        halo: showroomShare,
        haloColour: showroomColour,
        spots: showroomShare,
        spotsColour: showroomColour,
        glow: showroomOff,
        lens: showroomOff,
        // The photoreal look (D1080), there only when set.
        photo: showroomOn,
        bench: showroomName(SHOWROOM_BENCHES),
        // The glass on a garden (D1069), each there only when set.
        garden: showroomOn,
        cornerWest: showroomOn,
        cornerEast: showroomOn,
        garden2: showroomOn,
        corner2West: showroomOn,
        corner2East: showroomOn,
        season: showroomName(SHOWROOM_SEASONS),
        outside: showroomName(SHOWROOM_OUTSIDES),
        blinds: showroomName(SHOWROOM_BLINDS),
        blindTurn: showroomShare,
        blindColour: showroomColour,
        blindSheer: showroomShare,
        // The corner windows' own blinds (D1072).
        cornerBlinds: showroomName(SHOWROOM_BLINDS),
        cornerBlindTurn: showroomShare,
      })
      .optional(),
    sideCm: z
      .number()
      .int()
      .min(SHOWROOM_SIDE_CM.min, `A work hangs at least ${SHOWROOM_SIDE_CM.min} cm wide or tall.`)
      .max(SHOWROOM_SIDE_CM.max, `A work without a size hangs at most ${SHOWROOM_SIDE_CM.max} cm wide or tall.`)
      .optional(),
    // The works as hung by hand (D1068): kept only while it names a work.
    hang: z
      .object({
        width: z.number().min(100).max(6000).optional(),
        side: z.number().min(SHOWROOM_SIDE_CM.min).max(SHOWROOM_SIDE_CM.max).optional(),
        works: z
          .record(
            z.uuid(),
            z.object({
              at: z
                .object({ room: z.literal([0, 1]), wall: z.enum(SHOWROOM_WALL_NAMES), x: z.number().min(-3000).max(3000), y: z.number().min(0).max(1000) })
                .optional(),
              scale: z.number().min(SHOWROOM_SCALE.min).max(SHOWROOM_SCALE.max).optional(),
            }),
          )
          // No words of its own: the tool that hangs them never keeps more (`hangingOf()`).
          .refine((works) => Object.keys(works).length <= SHOWROOM_HUNG_MAX),
      })
      .optional()
      .transform((hang) => (hang && Object.keys(hang.works).length > 0 ? hang : undefined)),
    sticker: showroomOff,
    list: showroomOff,
    stickerText: z.string().trim().max(SHOWROOM_STICKER_MAX, `Keep the sticker's words under ${SHOWROOM_STICKER_MAX} characters.`).optional().transform((v) => v || undefined),
    buyFrom: showroomMoment("when the works can first be bought"),
    buyUntil: showroomMoment("when the works can last be bought"),
    /** Sold by auction (D1055, D1062): the works are bid for until `buyUntil`, never put in a cart. */
    auction: z.literal(true).optional(),
    /** Open bidding (D1062): each bid is what the bidder offers and every bid is shown; left out, each bid is a hidden limit. */
    bidding: z.literal("open").optional(),
    from: z
      .object({ storeId: z.uuid("Choose the store whose works hang in the showroom."), market: z.string().regex(/^[A-Z]{2}$/, "Choose the market whose prices the showroom shows.") })
      .optional(),
    ...partBase,
  })
  .superRefine((block, ctx) => {
    if (block.buyFrom && block.buyUntil && block.buyUntil <= block.buyFrom) {
      ctx.addIssue({ code: "custom", message: "The last moment the works can be bought must come after the first.", path: ["buyUntil"] });
    }
    if (block.auction) {
      if (!block.buyUntil) ctx.addIssue({ code: "custom", message: "An auction needs a moment when bidding ends.", path: ["buyUntil"] });
      if (!block.categories?.length && !block.tags?.length) {
        ctx.addIssue({ code: "custom", message: "An auction sells the works of a category or tag: choose one.", path: ["auction"] });
      }
      if (block.from) ctx.addIssue({ code: "custom", message: "Only a store's own works can be sold by auction.", path: ["auction"] });
    }
  });

const newsletterBlock = z.object({
  id: itemId,
  type: z.literal("newsletter"),
  recipients,
  askName: z.boolean().optional(),
  placeholder: formText("a hint", FORM_LABEL_MAX).default(""),
  submitLabel: formText("a button's text", BUTTON_LABEL_MAX).default(""),
  successMessage: formText("the thank-you message").default(""),
  consent: formText("the consent's words").default(""),
  confirm: z.boolean().optional(),
  layout: z.enum(Object.keys(NEWSLETTER_LAYOUTS) as [NewsletterLayout, ...NewsletterLayout[]]).optional(),
  button: formButton,
  fieldStyle: fieldStyleSchema.optional(),
  incentive: z.string().uuid().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(SIGNUP_TAGS_MAX).optional(),
  topics: z.array(z.uuid()).max(20).optional(),
  ...partBase,
});

/** The kinds of block but the Columns component (D294), each as stored now: what a nested column holds. */
const BLOCK_KINDS = [
  richTextBlock,
  imageBlock,
  beforeAfterBlock,
  animationBlock,
  headingBlock,
  buttonBlock,
  contentGridBlock,
  productBlock,
  siteBlock,
  menuBlock,
  searchBlock,
  unlockBlock,
  plansBlock,
  extensionsBlock,
  themeStoreBlock,
  domainSearchBlock,
  customFieldBlock,
  fieldLoopBlock,
  storePartBlock,
  separatorBlock,
  dualButtonBlock,
  accordionBlock,
  tabsBlock,
  faqBlock,
  videoBlock,
  htmlBlock,
  testimonialsBlock,
  socialLinksBlock,
  iconListBlock,
  timelineBlock,
  cardsBlock,
  appPreviewBlock,
  tableBlock,
  brandsBlock,
  galleryBlock,
  emailFormBlock,
  newsletterBlock,
  formBlock,
  instagramBlock,
  countdownBlock,
  adventBlock,
  statsBlock,
  tickerBlock,
  storyBlock,
  spinBlock,
  spotsBlock,
  showroomBlock,
] as const;

/**
 * What a panel may hold (D208): a few kinds of component, never moving, global, bound to a field or shown only to some visitors
 * (what an FAQ's data says must be what everyone sees, and a tab is the same page for everyone), none when empty.
 */
const panelChildren = z
  .array(
    z.preprocess(
      (value) => foldTypography(upgradeBlock(value)),
      z
        .discriminatedUnion("type", [richTextBlock, headingBlock, imageBlock, buttonBlock, dualButtonBlock, separatorBlock, iconListBlock, tableBlock, videoBlock, socialLinksBlock, appPreviewBlock])
        .superRefine((child, ctx) => {
          if (child.global) ctx.addIssue({ code: "custom", message: "A component in a panel cannot be a global one." });
          if (child.motion) ctx.addIssue({ code: "custom", message: "A component in a panel does not move: take its motion away." });
          if (child.visibility?.show) ctx.addIssue({ code: "custom", message: "A component in a panel shows to everyone: take away who sees it." });
          if ("bind" in child && child.bind) ctx.addIssue({ code: "custom", message: "A component in a panel cannot take its words from a field." });
        }),
    ),
  )
  .max(PANEL_CHILDREN_MAX, `A panel holds at most ${PANEL_CHILDREN_MAX} components.`)
  .optional()
  .transform((blocks) => (blocks && blocks.length > 0 ? blocks : undefined));


/**
 * A grid that no longer shows custom items (the owner chose Pages, Articles or Products after writing some) keeps them in the
 * editor while the page is open, so choosing Custom items again brings them back; saving drops them, as nothing shows them
 * and the schema refuses items on any other source.
 */
export function withoutStrandedItems(block: unknown): unknown {
  if (typeof block !== "object" || block === null) return block;
  const grid = block as { type?: unknown; source?: { type?: unknown }; items?: unknown };
  if (grid.type !== "contentGrid" || grid.items === undefined || grid.source?.type === "custom") return block;
  const { items, ...rest } = grid;
  void items;
  return rest;
}

const dropStrandedItems = (blocks: unknown): unknown => (Array.isArray(blocks) ? blocks.map(withoutStrandedItems) : blocks);

/** A column as stored, holding blocks of `blocks`: a row's (any block) or a Columns component's (any but another Columns, D294). */
function columnSchemaOf<B extends z.ZodType>(blocks: B) {
  return z.preprocess(upgradeColumn, z.object({
  id: itemId,
  blocks: z.preprocess(dropStrandedItems, z.array(blocks)),
  background,
  backgroundMotion: backgroundMotionSchema,
  backgroundLayers: backgroundLayersSchema,
  backgroundHue: backgroundHueSchema,
  backdropBlur,
  link: z
    .object({
      href: z
        .string()
        .trim()
        .refine(isLinkAddress, "A column's link needs an address: https://…, a page like /about, an anchor like #contact, mailto: or tel:."),
      label: z.string().trim().max(200, "Keep a column link's description under 200 characters.").default(""),
    })
    .optional(),
  inline: z.boolean().optional(),
  justify: z.enum(Object.keys(COLUMN_JUSTIFY) as [ColumnJustify, ...ColumnJustify[]]).optional(),
  width: columnShare,
  order: columnOrder,
  sticky: z.boolean().optional(),
  stickyTop,
  minHeight: columnMinHeight,
  vertical: z.enum(COLUMN_VERTICAL).optional(),
  area: gridArea.optional(),
  layer: gridLayer,
  ...partBase,
}));
}

const readBlock = (value: unknown) => foldTypography(upgradeBlock(value));

/** A nested column (D294): any component but another Columns, and it and what it holds are the page's own. */
const nestedColumnSchema = columnSchemaOf(z.preprocess(readBlock, z.discriminatedUnion("type", [...BLOCK_KINDS]))).superRefine((column, ctx) => {
  if (column.global || column.blocks.some((block) => block.global)) {
    ctx.addIssue({ code: "custom", message: "What is in a Columns component is the page's own: it cannot be global." });
  }
});

/** The Columns component (D294): lines of columns of its own inside a column, as many as its layouts have. */
const columnsBlock = z
  .object({
    id: itemId,
    type: z.literal("columns"),
    layout: z.enum(ROW_LAYOUT_KEYS, "A Columns component has an unknown layout."),
    columns: z.array(nestedColumnSchema).min(1),
    moreLines: z.array(z.enum(ROW_LAYOUT_KEYS, "A Columns component has an unknown layout.")).min(1).max(ROW_LINES_MAX - 1, `A Columns component has at most ${ROW_LINES_MAX} lines.`).optional(),
    stack: z.boolean().optional(),
    reverse: z.boolean().optional(),
    gap: partGap,
    equalHeight: z.boolean().optional(),
    verticalAlign: z.enum(["top", "middle", "bottom"]).optional(),
    ...partBase,
  })
  .refine((block) => !block.global, { message: "A Columns component cannot be global: make the row or column that holds it global instead." })
  .refine((block) => block.columns.length === columnsOfLayouts(rowLayouts(block)), {
    message: "A Columns component has the wrong number of columns for its layout. Reload the page and try again.",
  });

/** The kinds of block, each as stored now (D179: `pageBlockSchema` reads older shapes into these). */
export const pageBlockUnion = z.discriminatedUnion("type", [...BLOCK_KINDS, columnsBlock]);

/** One block, as stored: rich text, a picture, a heading, a button, a content grid, a part of a product's page or of the site's header or footer; one saved before D179 is read into the per-size shape. */
export const pageBlockSchema = z.preprocess(readBlock, pageBlockUnion);

export const pageColumnSchema = columnSchemaOf(pageBlockSchema);

/** A row as stored; one saved before D179 is read into the per-size shape (`upgradeRow()`). */
export const pageRowSchema = z.preprocess(upgradeRow, z
  .object({
    id: itemId,
    type: z.literal("row"),
    layout: z.enum(ROW_LAYOUT_KEYS, "A row has an unknown layout."),
    columns: z.array(pageColumnSchema),
    moreLines: z.array(z.enum(ROW_LAYOUT_KEYS, "A row has an unknown layout.")).min(1).max(ROW_LINES_MAX - 1, `A row has at most ${ROW_LINES_MAX} lines of columns.`).optional(),
    sectionStyle: z.string().regex(SECTION_STYLE_NAME, "A section style's name is lowercase letters, digits and hyphens.").optional(),
    width: z.enum(["content", "full"]).optional(),
    contentWidth: z.enum(["content", "full"]).optional(),
    contentMax: contentMaxWidth.optional(),
    height: rowHeightVh.optional(),
    backgroundFixed: z.boolean().optional(),
    backgroundAlign: z.enum(BACKGROUND_ALIGNS).optional(),
    backgroundSteady: z.boolean().optional(),
    fullHeight: z.boolean().optional(),
    stack: z.boolean().optional(),
    reverse: z.boolean().optional(),
    gap: partGap,
    tracks: gridTracks,
    cellHeight: gridCellHeight,
    display: z.literal("carousel").optional(),
    inView: rowInView,
    peek: z.boolean().optional(),
    carousel: carouselSettingsSchema.optional(),
    equalHeight: z.boolean().optional(),
    align: z.enum(["top", "middle", "bottom"]).optional(),
    background: rowBackground,
    backgroundMotion: backgroundMotionSchema,
    backgroundLayers: backgroundLayersSchema,
    backgroundHue: backgroundHueSchema,
    backdropBlur,
    modal: rowModalSchema.optional(),
    // A members lock (D979) may name the plans whose members read on, and a paid one (D981) names its pass; any other lock names neither.
    gate: z
      .object({
        keys: z.array(z.enum(LOCK_KEYS, "A lock has an unknown key.")).max(10).transform((keys) => [...new Set(keys)]),
        plans: z.array(z.uuid()).max(LOCK_PLANS_MAX, `A lock names at most ${LOCK_PLANS_MAX} plans.`).optional(),
        pass: z.uuid().optional(),
        // Free pages a month (D990), with any key.
        free: z.number().int().min(1).max(LOCK_FREE_MAX, `A lock lets a reader open at most ${LOCK_FREE_MAX} pages a month free.`).optional(),
        // A whole company (D993), with the members or the pass key.
        company: z.literal(true).optional(),
      })
      .transform(
        ({ keys, plans, pass, free, company }): RowGate => ({
          keys,
          ...(keys.includes("members") && plans?.length ? { plans: [...new Set(plans)] } : {}),
          ...(keys.includes("pass") && pass ? { pass } : {}),
          ...(free ? { free } : {}),
          ...(company && (keys.includes("members") || keys.includes("pass")) ? { company } : {}),
        }),
      )
      .optional(),
    ...partBase,
  })
  .refine((r) => r.columns.length === columnsOfLayouts(rowLayouts(r)), {
    message: "A row has the wrong number of columns for its layout. Reload the page and try again.",
  })
  .refine((r) => !isGridRow(r) || !r.moreLines, { message: "A grid row holds one line of columns. Reload the page and try again." }));

/**
 * Pages saved before rows (a plain list of blocks) read as one row with
 * one column; they are stored as rows the next time they are saved.
 */
function upgradeLegacy(value: unknown): unknown {
  if (typeof value !== "object" || value === null || "rows" in value || !("blocks" in value)) return value;
  const { blocks, ...rest } = value as { blocks: unknown };
  return { ...rest, rows: [{ id: "legacy-row", type: "row", layout: "1", columns: [{ id: "legacy-column", blocks }] }] };
}

/** What the editor sends, with the checks shown to the admin. */
export const pageInput = z.preprocess(
  upgradeLegacy,
  z
    .object({
      title: z
        .string()
        .trim()
        .min(1, "Give the page a title.")
        .max(PAGE_TITLE_MAX, `Keep the title under ${PAGE_TITLE_MAX} characters.`),
      slug: z
        .string()
        .trim()
        // Only the form here: which addresses are taken depends on the owner (`savePage`).
        .superRefine((slug, ctx) => {
          const problem = slugFormatProblem(slug);
          if (problem) ctx.addIssue({ code: "custom", message: problem });
        }),
      thumbnail: z
        .object({
          url: z.url({ protocol: /^https?$/, error: "The picture has an invalid address." }).max(1000),
          width: pictureSide,
          height: pictureSide,
          alt: z.string().trim().max(ALT_MAX, `Keep the picture's description under ${ALT_MAX} characters.`),
        })
        .nullable(),
      excerpt: z.string().trim().max(EXCERPT_FIELD_MAX, `Keep the excerpt under ${EXCERPT_FIELD_MAX} characters.`).optional(),
      seo: z.object({
        title: z.string().trim().max(TITLE_MAX, `Keep the search title under ${TITLE_MAX} characters.`),
        description: z
          .string()
          .trim()
          .max(DESCRIPTION_MAX, `Keep the search description under ${DESCRIPTION_MAX} characters.`),
      }),
      searchEngines: z.boolean(),
      aiAssistants: z.boolean(),
      ...termIdsSchema.shape,
      author: z.string().trim().max(AUTHOR_MAX, `Keep the author's name under ${AUTHOR_MAX} characters.`).optional(),
      // Which countries are the store's is the owner's to check (`savePage`); here only the shape, and none means every country.
      markets: z
        .array(z.string().regex(/^[A-Z]{2}$/, "A country is two capital letters."))
        .max(60)
        .optional()
        .transform((codes) => (codes && codes.length > 0 ? [...new Set(codes)].sort() : undefined)),
      // Checked against the store's own blogs and authors when saved (`savePage`): one that is not the store's is left out.
      blogId: z.uuid("Choose one of the store's blogs.").optional(),
      authorId: z.uuid("Choose one of the store's authors.").optional(),
      readingBar: z.literal(false).optional(),
      layoutLocked: z.literal(true).optional(),
      rows: z.array(pageRowSchema).max(ROWS_MAX, `A page takes at most ${ROWS_MAX} rows.`),
      footerReveal: z.boolean().optional(),
      // Checked against the owner's own headers when saved (`savePage`): one that is not theirs is left out.
      header: z.uuid("Choose one of the site's headers.").optional(),
      box: z.object({ boxed: z.boolean(), width: contentMaxWidth.optional() }).optional(), // a row's bounds, `BOX_WIDTH` in part-css.ts
      overlay: z
        .object({
          where: z.enum(["everywhere", "front", "terms"]),
          ...termIdsSchema.shape,
          textColor: color.optional(),
          top: headerStageSchema,
          revealed: headerStageSchema,
        })
        .optional(),
      css: z
        .string()
        .trim()
        .superRefine((css, ctx) => {
          const problem = cssProblem(css);
          if (problem) ctx.addIssue({ code: "custom", message: `Custom CSS: ${problem}` });
        })
        .optional()
        .transform((css) => css || undefined),
      // Checked against the page and its owner's languages when saved (`cleanTranslations`).
      translations: z
        .record(
          z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/, "A translation has an unknown language."),
          z.record(
            z.string().max(TRANSLATION_KEY_MAX),
            z.custom<PageText>((v) => typeof v === "string" || (typeof v === "object" && v !== null && !Array.isArray(v))),
          ),
        )
        .optional(),
    })
    .superRefine((page, ctx) => {
      if (pageBlocks(page).length > BLOCKS_MAX) {
        ctx.addIssue({ code: "custom", message: `A page takes at most ${BLOCKS_MAX} blocks.` });
      }
      const ids = page.rows.flatMap((r) => [r.id, ...r.columns.flatMap((c) => [c.id, ...withParts(c.blocks).map((b) => b.id)])]);
      if (new Set(ids).size !== ids.length) {
        ctx.addIssue({ code: "custom", message: "Two parts of the page have the same id. Reload the page and try again." });
      }
      // A modal's headings are its own, not the page's main heading (D121).
      const mainHeadings = pageBlocks({ rows: page.rows.filter((row) => !row.modal) }).filter((b) => (b.type === "heading" && b.level === 1) || (b.type === "product" && b.part === "title")).length;
      if (mainHeadings > 1) {
        ctx.addIssue({ code: "custom", message: "A page has one main heading (H1). Make the others H2 or smaller." });
      }
      const sameModal = repeatedModalKey(page.rows);
      if (sameModal) ctx.addIssue({ code: "custom", message: `Two modals on the page have the address name "${sameModal}". Give each its own.` });
      const twice = repeatedHtmlId(page.rows);
      if (twice) ctx.addIssue({ code: "custom", message: `Two parts of the page have the id "${twice}". Give each its own.` });
      // Who sees a part (D179 phase 4): at most so many checked per request, never on what every buyer must see.
      const display = displaysProblem(page.rows);
      if (display) ctx.addIssue({ code: "custom", message: display });
      // The lock line (D974): one gate, in the flow, shown to everyone, with its email box, which stands nowhere else.
      const lock = lockProblem(page.rows);
      if (lock) ctx.addIssue({ code: "custom", message: lock });
    }),
);

/** A new page: nothing written yet, open to search engines and AI assistants. */
export function newPageContent(): PageContent {
  return {
    title: "",
    slug: "",
    thumbnail: null,
    seo: { title: "", description: "" },
    searchEngines: true,
    aiAssistants: true,
    categories: [],
    tags: [],
    rows: [],
  };
}

/** A stored page, or null if it cannot be read (then it is not shown). */
export function parsePageContent(value: unknown): PageContent | null {
  const parsed = pageInput.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The page's words, for the description when none is written. */
export function pageExcerpt(content: Pick<PageContent, "rows">, max?: number): string {
  // What a modal says is not what the page is about (D121); a part not every visitor sees is not either (D179 phase 4).
  return summarize(pageBlocks({ rows: publicRows(content.rows).filter((row) => !row.modal) }).map(blockText).join(" "), max);
}

/** Whether two versions of a page say the same (the draft and what is published). */
export function samePageContent(a: PageContent, b: PageContent): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
