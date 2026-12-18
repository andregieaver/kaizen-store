import type { CSSProperties, ReactNode } from "react";

import { snapAttribute } from "@/lib/carousel-settings";

import {
  blockText,
  hasPictureBox,
  type PageBlock,
  type PageColumn,
  type ColumnJustify,
  type ColumnVertical,
  type GradientBackground,
  type PageRow,
  type RowBackground,
  type VerticalAlign,
  focusCss,
  pictureMark,
  type Focus,
} from "@/lib/page-content";
import { surfaceClass } from "@/lib/background-surface";
import { fontClass } from "@/lib/fonts";
import { backgroundSources } from "@/lib/page-images";
import type { BackgroundMotion } from "@/lib/motion";
import { PICTURE_WIDTH_DEFAULT, huedBackground, layerDraw, type BackgroundLayer, type PictureLayer } from "@/lib/background-layers";
import { backgroundFx, layerFx } from "@/lib/motion-attrs";
import { blockStyle, clipsAnywhere, columnStyle, inlineNowrap, panelStyle, partClass, rowCarousel, rowGridStyle, rowStyle, rowWidthStyle, type PartsMode } from "@/lib/part-css";

import { Carousel } from "./carousel";
import { SIZES, SMALLER_SIZES } from "@/lib/breakpoints";
import { valueAt } from "@/lib/responsive";
import { summarize } from "@/lib/seo";
import { boxFamilies } from "@/lib/typography";

import { BlockLink } from "./block-link";
import { BackgroundVideo, MarbleInk } from "./lazy/blocks";

/**
 * How a page's rows, columns and blocks are drawn with their settings (D47,
 * D48), shared by the site (`PageArticle`) and the page builder's canvas so
 * both look the same. The canvas leaves out custom ids and column
 * links, and its "full width" is the canvas's. What can differ by screen size
 * (D179) is drawn by the part stylesheet (`src/lib/part-css.ts`, `PartStyles`):
 * these give each element its classes, and the stylesheet says the rest.
 */
export type { PartsMode };

type Box = { id?: string; className: string; style: CSSProperties };

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

// Written out whole so Tailwind finds every class.
const JUSTIFY: Record<VerticalAlign, string> = {
  top: "[justify-content:start]",
  middle: "[justify-content:center]",
  bottom: "[justify-content:end]",
};
/** Where a column's components sit from its top to its bottom (`PageColumn.vertical`). */
const VERTICAL: Record<ColumnVertical, string> = {
  top: "[justify-content:start]",
  middle: "[justify-content:center]",
  bottom: "[justify-content:end]",
  spread: "[justify-content:space-between]",
};
const INLINE_JUSTIFY: Record<ColumnJustify, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
};

/**
 * The row itself: its background, height, margin and padding. A modal's row
 * (D121) is drawn `inPanel`: its border, corners, shadow and margin are the
 * panel's (`modalPanelBox()`), which it fills.
 */
export function rowBox(row: PageRow, mode: PartsMode, inPanel = false): Box {
  return {
    id: mode === "site" ? row.htmlId : undefined,
    className: cx(
      partClass(row),
      rowStyle(row, inPanel, mode).className,
      // Its font (D179), which what it holds inherits.
      ...boxFamilies(row).map(fontClass),
      // Text in the theme's colours over its own background reads in the colour set made for it (D390).
      surfaceClass(row),
      "relative isolate flex flex-col",
      row.fullHeight && "min-h-svh",
      clipsAnywhere(row) && !inPanel && "overflow-clip",
      row.className,
    ),
    style: {},
  };
}

/** A modal's panel (D121): the row's border, rounded corners and shadow, which it clips its content to. */
export function modalPanelClass(row: PageRow): string {
  return panelStyle(row).className;
}

/**
 * Inside the row: in a full-width row, what it holds keeps to the content's width unless set to spread. On the canvas the
 * same, in the room the content width leaves (`rowInnerStyle()`), and the frame the resize handles sit in (D182).
 */
export function rowInnerClass(row: PageRow, mode: PartsMode): string {
  const keep = row.width === "full" && row.contentWidth !== "full";
  return cx(
    "flex flex-1 flex-col",
    keep && (mode === "site" ? `mx-auto w-full max-w-(--content-width) ${rowWidthStyle(row).className}` : `relative mx-auto w-full px-6 ${rowWidthStyle(row).className}`),
  );
}

/** What the canvas adds to a full-width row's inside (its content width, as the site's `max-w-(--content-width)`; the canvas's room is 3rem in from its edges). */
export function rowInnerStyle(row: PageRow, mode: PartsMode): CSSProperties | undefined {
  const keep = row.width === "full" && row.contentWidth !== "full";
  return mode === "canvas" && keep ? { maxWidth: "calc(var(--content-width, 64rem) + 3rem)" } : undefined;
}

/**
 * The canvas's band around a row, where it is pointed at (D44): a full-width row reaches the canvas's edges; any other
 * is as wide as its content may be (the theme's, or its own, D182), centred, with a margin of room for its tools.
 */
export function rowFrame(row: PageRow): { className: string; style: CSSProperties | undefined } {
  if (row.width === "full") return { className: "-mx-6 -my-4 py-4", style: undefined };
  return {
    className: cx("-my-4 px-4 py-4", rowWidthStyle(row).className),
    style: {
      width: "min(calc(100% + 2rem), calc(var(--content-width, 64rem) + 2rem))",
      marginInline: "max(-1rem, calc((100% - var(--content-width, 64rem) - 2rem) / 2))",
    },
  };
}

/**
 * The row's columns: side by side by its layout, or stacked where it stacks (Small unless set, D179; last first when reversed).
 * They fill the row's height when it is the screen's, or when they sit in the middle or at the bottom of a row taller than
 * them (a `height`, D184), so the alignment has room to place them; a row as tall as its content is unchanged.
 */
export function rowGrid(row: PageRow): Box {
  const placed = row.align === "middle" || row.align === "bottom";
  return { className: cx(rowGridStyle(row).className, (row.fullHeight || placed) && "flex-1"), style: {} };
}

/** A column: its background, margin and padding, and where its content sits when columns are equally tall. */
export function columnBox(column: PageColumn, row: PageRow, mode: PartsMode): Box {
  return {
    id: mode === "site" ? column.htmlId : undefined,
    className: cx(
      partClass(column),
      columnStyle(column, mode).className,
      ...boxFamilies(column).map(fontClass),
      surfaceClass(column),
      // Side by side (D80): its components in a line that wraps, centred on each other, placed by `justify`.
      // In a row that never stacks (a header's), they stay on one line, the widest (a logo) narrowing first.
      column.inline
        ? cx(
            "relative isolate flex min-w-0 flex-row items-center gap-x-2 gap-y-2 [&>*]:min-w-0",
            inlineNowrap(row) ? "flex-nowrap" : "flex-wrap",
            INLINE_JUSTIFY[column.justify ?? "start"],
          )
        : "relative isolate flex min-w-0 flex-col gap-6",
      // Its own place from top to bottom, else the row's where its columns are equally tall.
      !column.inline && (column.vertical ? VERTICAL[column.vertical] : row.equalHeight && JUSTIFY[row.align ?? "top"]),
      // In the canvas the column sits inside its pointing band, which it fills.
      mode === "canvas" && "flex-1",
      clipsAnywhere(column) && "overflow-clip",
      // Links in the text stay usable above the column's own link.
      mode === "site" && column.link && "[&_.rich-text_a]:relative [&_.rich-text_a]:z-[2]",
      column.className,
    ),
    style: {},
  };
}

/**
 * Around a block: its margin, padding, border and shadow, and the alignment
 * of rich text, a heading or a button, by screen size (the part stylesheet).
 * Rounded corners clip what it holds, such as a picture. A button takes its
 * frame itself.
 */
export function blockBox(block: PageBlock, mode: PartsMode): Box {
  // A picture's box is the picture's own width (D151), so its frame, effects, id and classes hug it, not the empty column beside
  // it; none without a picture, so the empty block keeps the whole column. The limit is a class and a custom property
  // (`--picture-width`, by size in the part stylesheet), never an inline width: owner CSS and the page replicator's `#id`
  // rules can still say otherwise.
  const picture = hasPictureBox(block);
  return {
    id: mode === "site" ? block.htmlId : undefined,
    className: cx(
      partClass(block),
      blockStyle(block, mode).className,
      // `box-content` makes the limit the picture's width however much padding and border the block has.
      picture && "box-content max-w-(--picture-width)",
      // Its own font (D59) for all its text, from its typography (D179); the stylesheet comes with `FontLinks`.
      ...boxFamilies(block).map(fontClass),
      block.type !== "button" && SIZES.some((size) => Boolean(valueAt(block, "radius", size))) && "overflow-clip",
      block.className,
    ),
    style: {},
  };
}

/**
 * A blurred picture or video reaches past the edges by twice its blur, cut off there, so its soft rim does not show. A steady fixed one
 * (D951) reaches past the screen at its tallest.
 */
const blurredMedia = (blur: number, steady = false): CSSProperties | undefined =>
  blur
    ? { inset: -2 * blur, width: `calc(100% + ${4 * blur}px)`, height: `calc(${steady ? "100lvh" : "100%"} + ${4 * blur}px)`, filter: `blur(${blur}px)` }
    : undefined;

const HEX = /^#[0-9a-f]{6}$/i;
/** A fixed background (D184): its frame clips the layer that stays on the screen, so only the row's window of it shows. */
const FIXED_FRAME = "[clip-path:inset(0)]";
const BACKGROUND_FRAME = "absolute inset-0 -z-10 overflow-hidden rounded-[inherit]";
/**
 * A steady fixed picture or video (D951): as tall as the screen at its tallest (`100lvh`, `100vh` where the browser has no `lvh`, which
 * phones also measure with the address bar away), from the screen's top, so a phone's address bar sliding away neither grows nor cuts it.
 */
const STEADY_SIZE = "inset-x-0 top-0 w-full h-screen supports-[height:100lvh]:h-lvh";
/**
 * The builder's canvas draws a fixed background's window (D951, `useCanvasMotion()` places it): a layer over what of the page is in view,
 * filling its row until it is placed. Never on the site.
 */
const CANVAS_WINDOW = { "data-canvas-window": "", className: "absolute inset-0" } as const;

/** A focal point's place, in whole percent held inside the part; the centre when it is not a number. */
const focusAt = (n: number | undefined) => (Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n as number))) : 50);

/** A gradient's colours as custom properties, from the colours the page holds (only `#rrggbb`, whatever else is dropped). */
function gradientVars(gradient: GradientBackground): CSSProperties | null {
  const colors = gradient.colors.filter((c) => HEX.test(c));
  if (colors.length < 2) return null;
  const angle = Number.isFinite(gradient.angle) ? Math.max(0, Math.min(360, gradient.angle as number)) : 135;
  return {
    "--fx-c1": colors[0],
    "--fx-c2": colors[1 % colors.length],
    "--fx-c3": colors[2 % colors.length],
    "--fx-c4": colors[3 % colors.length],
    // Round and back to the first, so a flowing or turning gradient has no seam.
    "--fx-stops": [...colors, colors[0]].join(", "),
    "--fx-angle": `${angle}deg`,
    // A radial blur (D531): its colours from the focal point outwards, with no return to the first.
    ...(gradient.style === "radial" && {
      "--fx-rstops": colors.join(", "),
      "--fx-fx": `${focusAt(gradient.focus?.x)}%`,
      "--fx-fy": `${focusAt(gradient.focus?.y)}%`,
    }),
  } as CSSProperties;
}

/** Colours that move, drawn with CSS alone (motion.css): no picture to load, behind the part's content like any background. */
export function GradientLayer({
  gradient,
  motion,
  firstRow,
  preview,
  fixed = false,
  windowed = false,
}: {
  gradient: GradientBackground;
  motion?: BackgroundMotion;
  firstRow?: boolean;
  preview?: boolean;
  fixed?: boolean;
  /** The builder canvas's window onto a fixed one (D951): a layer the canvas places over what of the page is in view. */
  windowed?: boolean;
}) {
  const vars = gradientVars(gradient);
  if (!vars) return null;
  // A fixed background (D184) stays still on the screen, so it does not move with the scroll; its colours still flow.
  const pinned = fixed || windowed;
  const fx = backgroundFx(pinned ? undefined : motion, { firstRow, preview });
  return (
    <>
      <div
        aria-hidden
        className={cx(BACKGROUND_FRAME, fixed && FIXED_FRAME)}
        data-fx-bgroot=""
        data-fx-gradient=""
        data-fx-flow={gradient.flow ?? "slow"}
        // How solid it is (D183): what is behind the part shows through the rest. A fixed one's frame is no container (that would hold the fixed layer in it): its layer is.
        style={{
          ...vars,
          ...(gradient.opacity !== undefined && gradient.opacity < 100 && { opacity: gradient.opacity / 100 }),
          ...(pinned && { containerType: "normal" }),
        }}
      >
        {/* A fixed layer's box is the screen, so the frame's clip does not hold its wider gradient in the page's width: it clips itself (PSI 2026-10-30, the page panned sideways on phones). */}
        <div
          data-fx-layer=""
          {...fx.attrs}
          {...(windowed && { "data-canvas-window": "" })}
          className={fixed ? "fixed inset-0 overflow-hidden" : windowed ? "absolute inset-0 overflow-hidden" : undefined}
          style={{ ...fx.style, ...(pinned && { containerType: "size" }) }}
        >
          <div data-fx-grad={gradient.style}>
            {gradient.style === "aurora" && (
              <>
                <span data-fx-blob="1" />
                <span data-fx-blob="2" />
                <span data-fx-blob="3" />
              </>
            )}
            {gradient.style === "marble" && <MarbleInk inks={gradient.colors.filter((c) => HEX.test(c)).length - 1} />}
          </div>
        </div>
        {gradient.grain && <div data-fx-grain="" />}
      </div>
      {gradient.overlay && (
        <div aria-hidden className="absolute inset-0 -z-10" style={{ backgroundColor: gradient.overlay.color, opacity: gradient.overlay.opacity / 100 }} />
      )}
    </>
  );
}

/**
 * The layers over a part's background (D534, `src/lib/background-layers.ts`): a frame of their own over the background and under what
 * the part holds, each layer a real element in it, so each travels by itself as the page scrolls (`layerFx()`), and the frame cuts off
 * whatever moves past the part. A layer is two elements: the one that travels, and inside it the one that draws. Their colours are turned by the part's `hue`. `still` draws them without motion (the builder's canvas
 * while its motion preview is off). Nothing is drawn where no layer shows.
 */
export function BackgroundLayers({
  layers,
  hue,
  still = false,
  eager = false,
}: {
  layers: readonly BackgroundLayer[] | undefined;
  hue?: number;
  still?: boolean;
  /** It may be on the first screen: a picture layer (D537) is loaded at once; any other only as it comes near. */
  eager?: boolean;
}) {
  const drawn = (layers ?? []).flatMap((layer) => {
    const draw = layerDraw(layer, hue);
    return draw ? [{ layer, draw }] : [];
  });
  if (drawn.length === 0) return null;
  return (
    <div aria-hidden className={BACKGROUND_FRAME} data-fx-bgroot="" data-fx-layers="">
      {drawn.map(({ layer, draw }) => {
        const fx = layerFx(still ? undefined : layer);
        return (
          // The layer travels; the element inside it draws, and is what a blur (D535) is on, so the blur is painted once and only moved.
          <div key={layer.id} {...draw.attrs} {...fx.attrs} style={{ ...draw.style, ...fx.style } as CSSProperties}>
            {layer.type === "picture" ? <LayerPicture layer={layer} inner={draw.inner} eager={eager} /> : <span {...draw.inner} />}
          </div>
        );
      })}
    </div>
  );
}

/**
 * A picture layer's picture (D537): the owner's own, decoration behind the content, so it has no alt text. A phone is offered the
 * library's small copy where there is one, and a blurred picture only that (`backgroundSources()`), as a background picture is.
 */
function LayerPicture({ layer, inner, eager }: { layer: PictureLayer; inner: Record<string, string>; eager: boolean }) {
  const sources = backgroundSources(layer.image, layer.blur ?? 0);
  // How wide it is drawn, for choosing between the copies: the whole part's width, or its own share of it.
  const sizes = layer.fit === "cover" ? "100vw" : `${Math.min(100, layer.width ?? PICTURE_WIDTH_DEFAULT)}vw`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the owner's picture with its small copy by width, behind the part
    <img
      {...inner}
      src={sources.src}
      srcSet={sources.srcSet}
      sizes={sources.srcSet ? sizes : undefined}
      alt=""
      width={layer.image.width}
      height={layer.image.height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}

type BackgroundProps = {
  background: RowBackground | undefined;
  motion?: BackgroundMotion;
  firstRow?: boolean;
  preview?: boolean;
  eager?: boolean;
  /** Which part of a picture or video shows where it is cut to fit: its top, middle or bottom (D184). */
  align?: "top" | "middle" | "bottom";
  /** The picture, video or gradient stays where it is on the screen while the page scrolls, and what is over it moves (D184). */
  fixed?: boolean;
  /** A fixed picture or video is as tall as the screen at its tallest, so a phone's address bar does not move it (D951). */
  steady?: boolean;
  /** The builder's canvas: a fixed background drawn as a window it places over what of the page is in view (D951), never fixed. */
  windowed?: boolean;
  /** The row's or column's id, which marks its pictures by size (D971); left out, the main picture alone is drawn (a field's preview). */
  part?: string;
};

/**
 * A row's or column's background: its picture, video or gradient (`BaseBackground`; a colour is the part's own, from the part
 * stylesheet), then the layers over it (D534, `BackgroundLayers`), every colour of both turned by the part's `hue`. `stillLayers`
 * draws the layers without motion.
 */
export function PartBackground({
  layers,
  hue,
  stillLayers,
  background,
  ...base
}: BackgroundProps & {
  /** The layers over the background (D534): the part's `backgroundLayers`. */
  layers?: readonly BackgroundLayer[];
  /** How far every colour of the background and its layers is turned (D534): the part's `backgroundHue`. */
  hue?: number;
  stillLayers?: boolean;
}) {
  return (
    <>
      <BaseBackground background={huedBackground(background, hue)} {...base} />
      <BackgroundLayers layers={layers} hue={hue} still={stillLayers} eager={base.eager} />
    </>
  );
}

/**
 * A background picture, video or gradient, softened if blurred, and the
 * colour over it, behind what the row or column holds. A video shows its
 * still until it plays, and instead of it for people who prefer less
 * motion. With `motion` (D128) the picture or video sits on a layer larger
 * than its frame that moves with the scroll or by itself; without it the
 * markup is the plain one. `firstRow` is the page's first row, and `preview`
 * the builder's canvas. `eager`: it may be on the first screen (a page's or a header's first row, never a footer's), so its
 * picture is loaded at once and before the others; any other is loaded only as it comes near.
 */
function BaseBackground({ background, motion, firstRow, preview, fixed = false, steady = false, windowed = false, align = "middle", eager = false, part }: BackgroundProps) {
  if (background?.type === "gradient") return <GradientLayer gradient={background} motion={motion} firstRow={firstRow} preview={preview} fixed={fixed} windowed={windowed} />;
  if (background?.type !== "image" && background?.type !== "video") return null;
  // A fixed one is not moved by the scroll or by effects: a layer that moves would hold it in the row. Nor is the canvas's window onto one.
  const fx = backgroundFx(fixed || windowed ? undefined : motion, { firstRow, preview });
  const layered = Object.keys(fx.attrs).length > 0;
  const blur = background.blur ?? 0;
  const steadily = fixed && steady;
  // Written out whole so Tailwind finds each class.
  const anchor = align === "top" ? "object-top" : align === "bottom" ? "object-bottom" : "";
  const media = cx(fixed ? "fixed object-cover" : "absolute object-cover", anchor, blur ? "max-w-none" : steadily ? STEADY_SIZE : "inset-0 size-full");
  const still = background.type === "image" ? background.image : background.poster;
  // Pictures of their own at smaller sizes (D971): each drawn, marked for its size, and the part's rules leave out all but the size's.
  // All are lazy then, so the ones left out are never loaded; a first row's is still asked for first.
  const atSize = background.type === "image" && part ? background.atSize : undefined;
  const sized = atSize ? SMALLER_SIZES.filter((size) => atSize[size]) : [];
  const draw = (image: { url: string; width: number; height: number; small?: string; medium?: string; focus?: Focus }, mark?: string) => {
    // A phone gets the library's small copy where there is one, a blurred picture only that (`backgroundSources()`).
    const sources = background.type === "image" ? backgroundSources(image, blur) : { src: image.url };
    // Its focal point stays in view where it is cut to fit (D971); else the row's top, middle or bottom (D184).
    const position = focusCss(image.focus);
    const style = blurredMedia(blur, steadily);
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the owner's picture with its small copy by width, behind the part
      <img
        key={mark}
        data-kz-pic={mark}
        src={sources.src}
        srcSet={sources.srcSet}
        sizes={sources.srcSet ? "100vw" : undefined}
        alt=""
        width={image.width}
        height={image.height}
        loading={eager && sized.length === 0 ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className={media}
        style={position ? { ...style, objectPosition: position } : style}
      />
    );
  };
  const picture =
    still &&
    (sized.length > 0 && atSize && part ? (
      <>
        {draw(still, pictureMark(part, "xl"))}
        {sized.map((size) => draw(atSize[size]!, pictureMark(part, size)))}
      </>
    ) : (
      draw(still)
    ));
  return (
    <>
      <div aria-hidden className={cx(BACKGROUND_FRAME, fixed && FIXED_FRAME)} {...(layered ? { "data-fx-bgroot": "" } : {})}>
        {layered ? (
          <div data-fx-layer="" {...fx.attrs} style={fx.style}>
            {picture}
          </div>
        ) : windowed ? (
          picture && <div {...CANVAS_WINDOW}>{picture}</div>
        ) : (
          picture
        )}
      </div>
      {background.type === "video" && (
        <BackgroundVideo
          src={background.video.url}
          poster={background.poster?.url}
          className={media}
          style={blurredMedia(blur, steadily)}
          layer={layered ? fx : undefined}
          clipped={fixed}
          canvasWindow={windowed ? CANVAS_WINDOW : undefined}
        />
      )}
      {background.overlay && (
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{ backgroundColor: background.overlay.color, opacity: background.overlay.opacity / 100 }}
        />
      )}
    </>
  );
}

/** The link over a whole column (D48), named by its description or else the column's words. */
export function ColumnLinkCover({ column }: { column: PageColumn }) {
  if (!column.link) return null;
  const name = column.link.label || summarize(column.blocks.map(blockText).join(" "), 100) || column.link.href;
  return (
    <BlockLink
      href={column.link.href}
      aria-label={name}
      className="absolute inset-0 z-[1] rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
    />
  );
}

/**
 * A row whose columns are a carousel at some size (D1049): its grid is the track (`data-carousel-track`, where a column rests
 * `data-snap`), in the content grid's own frame and controls (`Carousel`: arrows, dots, going round, autoplay). Where it lies still,
 * the row's stylesheet makes it the row it would be and hides the controls (`rowGridStyle()`). Any other row is drawn as it was.
 */
export function RowCarousel({ row, children }: { row: PageRow; children: ReactNode }) {
  return rowCarousel(row) ? <Carousel settings={row.carousel}>{children}</Carousel> : children;
}

/** The track's attributes on the row's grid, where its columns are a carousel. */
export const trackAttrs = (row: PageRow): Record<string, string> =>
  rowCarousel(row) ? { "data-carousel-track": "", ...(snapAttribute(row.carousel) && { "data-snap": snapAttribute(row.carousel)! }) } : {};

/** Part of the next column shows, so it is seen to scroll. */
export const trackStyle = (row: PageRow): CSSProperties | undefined => (rowCarousel(row) && row.peek ? ({ "--peek": 0.25 } as CSSProperties) : undefined);
