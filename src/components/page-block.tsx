import type { CSSProperties, ReactNode } from "react";

import { Inline } from "@/components/inline-text";
import { inlinePlain } from "@/lib/inline-text";
import {
  faqShows,
  richTextPlain,
  type AccordionBlock,
  type FaqBlock,
  type FaqItem,
  type PanelItem,
  richTextIsEmpty,
  blockHasContent,
  buttonShows,
  imageDisplaySize,
  focusCss,
  pictureMark,
  type Focus,
  animationDisplaySize,
  beforeAfterDisplaySize,
  BEFORE_AFTER_START,
  type ButtonBlock,
  type DualButtonBlock,
  type DualButtonSide,
  type HeadingBlock,
  type PageBlock,
  type SeparatorBlock,
  type TabsBlock,
  tabsCycle,
  type VideoBlock,
  type TestimonialsBlock,
  testimonialShows,
  isDualHeading,
  isLinkAddress,
  headingTurns,
} from "@/lib/page-content";

import { faqJsonLd } from "@/lib/seo";
import { SMALLER_SIZES } from "@/lib/breakpoints";
import { fixedSizes } from "@/lib/picture-sizes";
import { embedUrl } from "@/lib/video-embed";

import { BlockLink } from "./block-link";
import { SHAPES, buttonLook } from "./button-look";
import { AnimationPlayer, BeforeAfterSlider, EmbeddedVideo, HtmlFrame, TabsView, UploadedVideo, CountdownView, StatsView, MovingPart } from "./lazy/blocks";
import { blockBox } from "./page-parts";
import { IconListView } from "./icon-list-view";
import { TimelineView } from "./timeline-view";
import { CardsView } from "./cards-view";
import { AppPreviewView } from "./app-preview-view";
import { TableView } from "./table-view";
import { BrandsView } from "./brands-view";
import { GalleryView } from "./gallery-view";
import { JsonLdScript } from "./json-ld";
import { RichText } from "./rich-text";
import { SizedPicture } from "./sized-picture";
import { SocialLinksView } from "./social-links-view";
import { TestimonialCards } from "./testimonials-view";

// Written out whole so Tailwind finds every class.

// How buttons and pictures look, kept apart so the browser's parts (a form, a grid) can use them without the whole page model.
export { SHAPES, WEIGHTS, buttonLook, type ButtonLook } from "./button-look";

/**
 * One block as the site shows it (D42, D47, D49): rich text, a picture with
 * its caption (in its own shape or cropped to one, D48), a heading or a
 * button. The page builder's canvas shows blocks with this too.
 */
export function PageBlockView({
  block,
  renderChildren,
  eager = false,
  preview = false,
  share,
}: {
  block: PageBlock;
  renderChildren?: ChildRenderer;
  /** In the page builder's canvas: a countdown that has ended shows zeros there instead of nothing (D561). */
  preview?: boolean;
  /** In a row that may be on the first screen: its picture loads at once and before the others, never lazily. */
  eager?: boolean;
  /** The part of the screen its column takes on a phone (`phoneShare()`), for a picture's `sizes`; the whole screen unless given. */
  share?: number;
}) {
  switch (block.type) {
    case "richText":
      return <RichText doc={block.doc} />;
    case "heading":
      return <Heading block={block} />;
    case "button":
      return <Button block={block} plain={preview} />;
    case "contentGrid":
      // Its items are looked up where it is shown: `ContentGridSection` on the site, a preview in the editor.
      return null;
    case "product":
      // The product's page draws it with the product (`ProductPartView`); the editor shows a stand-in.
      return null;
    case "site":
      // The site's header or footer draws it with the site (`SitePartView`, D80); the editor shows a stand-in.
      return null;
    case "menu":
      // Its links are looked up where it is shown (`MenuSection`, D85); the editor shows a stand-in.
      return null;
    case "instagram":
      // The owner's posts are read where the page is shown (`InstagramSection`, D560); the editor shows squares where they go.
      return <InstagramStandIn block={block} />;
    case "countdown":
      // Drawn in the browser, ticking, gone at zero (D561); the editor (`preview`) shows zeros for one that has ended.
      return <CountdownView endsAt={block.endsAt} title={block.title} boxes={block.look !== "plain"} preview={preview} />;
    case "stats":
      return (
        <StatsView
          items={block.items.map((item) => ({ ...item, decimals: item.decimals ?? 0 }))}
          columns={block.columns}
          duration={block.duration}
        />
      );
    case "ticker":
      return <MovingPart kind="ticker" block={block} />;
    case "story":
      return <MovingPart kind="story" block={block} />;
    case "spin":
      return <MovingPart kind="spin" block={block} />;
    case "spots":
      // A product spot's card is read where the page is shown (`SpotsSection`, D964); here only the notes show.
      return <MovingPart kind="spots" block={block} />;
    case "search":
      // The store's search is looked up where it is shown (`SearchSection`, D112); the editor shows a stand-in.
      return null;
    case "advent":
      // A Christmas calendar is drawn where the page is shown (`AdventSection`, D928), its doors' contents asked in the browser; the editor shows a stand-in.
      return null;
    case "showroom":
      // A showroom's works are read where the page is shown (`ShowroomSection`, D1047), and its room opens there; the editor shows a still picture.
      return null;
    case "plans":
      // Kaizen's plans are looked up where the page is shown (`PlansSection`, D142); the editor shows a stand-in.
      return null;
    case "extensions":
      // Kaizena Flow's extensions are looked up where the page is shown (`ExtensionsSection`, D748 E8); the editor shows a stand-in.
      return null;
    case "domainSearch":
      // Names and prices are asked as the visitor searches (`DomainSearchSection`, D315); the editor shows a stand-in.
      return null;
    case "themeStore":
      // The themes are looked up where the page is shown (`ThemeStoreSection`, D285); the editor shows a stand-in.
      return null;
    case "customField":
      // The page's own values are looked up where it is shown (`CustomFieldSection`, D118); the editor shows a stand-in.
      return null;
    case "fieldLoop":
      // The page's own repeater rows are looked up where it is shown (`FieldLoopSection`, D120); the editor shows a stand-in.
      return null;
    case "storePart":
      // A working page's component draws where it is shown (the route's parts module (`storePartDrawer()`), D113); the editor shows a stand-in.
      return null;
    case "separator":
      return <Separator block={block} />;
    case "dualButton":
      return <DualButton block={block} plain={preview} />;
    case "accordion":
      return <Accordion block={block} renderChildren={renderChildren ?? siteChildren} />;
    case "tabs":
      return <Tabs block={block} renderChildren={renderChildren ?? siteChildren} />;
    case "faq":
      return <Faq block={block} renderChildren={renderChildren ?? siteChildren} />;
    case "video":
      return <Video block={block} />;
    case "socialLinks":
      return <SocialLinksView block={block} />;
    case "iconList":
      return <IconListView block={block} />;
    case "timeline":
      return <TimelineView block={block} />;
    case "cards":
      return <CardsView block={block} />;
    case "appPreview":
      return <AppPreviewView block={block} />;
    case "table":
      return <TableView block={block} />;
    case "brands":
      return <BrandsView block={block} />;
    case "gallery":
      return <GalleryView block={block} />;
    case "emailForm":
    case "newsletter":
    case "form":
      // Sent from the site (`SiteForm`, drawn by the page's rows with the site's owner, D93); the editor shows it itself.
      return null;
    case "testimonials":
      // Google's reviews are fetched where they are shown (`GoogleReviewsSection`); the editor shows a stand-in.
      return block.source === "google" ? null : <Testimonials block={block} />;
    case "html":
      return block.html.trim() ? <HtmlFrame html={block.html} title={block.title} height={block.height} waitForClick={Boolean(block.waitForClick)} /> : null;
    case "animation": {
      // Sized and placed as a picture is (D151), by its still; the box `blockBox()` draws hugs it.
      const size = animationDisplaySize(block);
      if (!size || (!block.animation && !block.vector)) return null;
      // A Lottie, Rive or Spline (D972) has its own player, loaded with the moving parts.
      const player = block.vector ? (
        <MovingPart kind="vector" vector={block.vector} alt={block.alt} width={size.width} height={size.height} play={block.play} loop={Boolean(block.loop)} />
      ) : block.animation ? (
        <AnimationPlayer
          video={block.animation.video.url}
          still={block.animation.still.url}
          alt={block.alt}
          width={size.width}
          height={size.height}
          pictureWidth={block.animation.width}
          pictureHeight={block.animation.height}
          loop={Boolean(block.loop)}
        />
      ) : null;
      const href = block.href?.trim() ?? "";
      return href !== "" && isLinkAddress(href) ? (
        <BlockLink plain={preview} href={href} className="inline-block max-w-full focus-visible:outline-2" {...(block.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {player}
          {block.newTab && <span className="sr-only"> (opens in a new tab)</span>}
        </BlockLink>
      ) : (
        player
      );
    }
    case "beforeAfter": {
      // At the before picture's size or its crop, never enlarged (as a picture, D151); the after picture is cut to the same box.
      const size = beforeAfterDisplaySize(block);
      if (!block.before || !block.after || !size) return null;
      const shape = block.shape ? SHAPES[block.shape] : "rounded-lg";
      const draw = (picture: NonNullable<typeof block.before>) => (
        <SizedPicture
          url={picture.url}
          small={picture.small}
          medium={picture.medium}
          sourceWidth={picture.width}
          sizes={fixedSizes(size.width, share)}
          alt={picture.alt}
          width={size.width}
          height={size.height}
          draggable={false}
          {...(eager ? { loading: "eager" as const, fetchPriority: "high" as const } : {})}
          className="absolute inset-0 h-full w-full object-cover"
        />
      );
      const before = draw(block.before);
      return (
        <div className={`relative w-full overflow-clip ${shape}`} style={{ aspectRatio: `${size.width} / ${size.height}` }}>
          <BeforeAfterSlider
            before={before}
            after={draw(block.after)}
            start={block.start ?? BEFORE_AFTER_START}
            beforeLabel={block.beforeLabel}
            afterLabel={block.afterLabel}
            hideLabels={block.hideLabels}
          >
            {before}
          </BeforeAfterSlider>
        </div>
      );
    }
    case "image": {
      // Its own size, never stretched to the column (D151): the box `blockBox()` draws is as wide as the picture and no wider than
      // the column, so the picture shrinks to a narrower column or a phone, keeping its shape, and the caption stays under it.
      const size = imageDisplaySize(block);
      if (!block.image || !size) return null;
      const main = block.image;
      // Pictures of their own at smaller sizes (D971): each drawn, marked for its size, the part's rules leaving out all but the
      // size's; all lazy then, so those left out are never loaded. They are described by the main picture's words.
      const atSize = block.atSize;
      const sized = atSize ? SMALLER_SIZES.filter((s) => atSize[s]) : [];
      const draw = (image: { url: string; width: number; height: number; small?: string; medium?: string; focus?: Focus }, mark?: string) => {
        const shown = imageDisplaySize({ ...block, image: { ...image, alt: main.alt } }) ?? size;
        const position = focusCss(image.focus);
        return (
          // The library's small copy beside it by width (D336), for a phone or a narrow column; cut around its focal point (D971).
          <SizedPicture
            key={mark}
            mark={mark}
            url={image.url}
            small={image.small}
            medium={image.medium}
            sourceWidth={image.width}
            sizes={fixedSizes(shown.width, share)}
            alt={main.alt}
            width={shown.width}
            height={shown.height}
            {...(eager ? { loading: sized.length > 0 ? ("lazy" as const) : ("eager" as const), fetchPriority: "high" as const } : {})}
            className={`h-auto max-w-full ${block.shape ? SHAPES[block.shape] : "rounded-lg"}`}
            style={position ? { objectPosition: position } : undefined}
          />
        );
      };
      const picture =
        sized.length > 0 && atSize ? (
          <>
            {draw(main, pictureMark(block.id, "xl"))}
            {sized.map((s) => draw(atSize[s]!, pictureMark(block.id, s)))}
          </>
        ) : (
          draw(main)
        );
      const href = block.href?.trim() ?? "";
      return (
        <figure>
          {href !== "" && isLinkAddress(href) ? (
            <BlockLink
              plain={preview}
              href={href}
              className="inline-block max-w-full focus-visible:outline-2"
              {...(block.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {picture}
              {block.newTab && <span className="sr-only"> (opens in a new tab)</span>}
            </BlockLink>
          ) : (
            picture
          )}
          {block.caption && (
            <figcaption className="mt-2 text-sm text-muted wrap-anywhere">
              <Inline text={block.caption} links />
            </figcaption>
          )}
        </figure>
      );
    }
  }
}

/**
 * A heading (D49): its size (by its level unless set), weight (the theme's unless set), alignment, font and colour are its
 * typography (D179, D180), drawn by the part stylesheet by the store's screen sizes.
 */
function Heading({ block }: { block: HeadingBlock }) {
  const Tag = `h${block.level}` as const;
  // The words that take turns in its second part (D963), if any.
  const turns = headingTurns(block);
  // A dual heading (D425): one heading of two parts, each marked for its own look; one under the other where it stacks.
  return (
    <Tag className="leading-tight text-balance font-heading">
      {isDualHeading(block) ? (
        <>
          <span data-kz-text="first">
            <Inline text={block.text} links />
          </span>{" "}
          <span data-kz-text="second">
            {turns.length > 0 ? <MovingPart kind="turns" words={turns} seconds={block.turnSeconds} /> : <Inline text={block.second!} links />}
          </span>
        </>
      ) : (
        <Inline text={block.text} links />
      )}
    </Tag>
  );
}

/**
 * A link that looks like a button. Its colour fills it, or draws an
 * outline's line and text, or colours a text link; its text colour is for
 * a filled button. It stays usable above a column's own link.
 */
function Button({ block, plain = false }: { block: ButtonBlock; plain?: boolean }) {
  // Its weight, medium unless its typography sets one (D179).
  const look = buttonLook(block, block.fullWidth);
  return (
    <BlockLink
      plain={plain}
      href={block.href}
      // An A/B test counts clicks on a button by its block (D148).
      data-block-id={block.id}
      {...(block.newTab && { target: "_blank", rel: "noopener noreferrer" })}
      // A border, corners and shadow chosen for the button win over its style's own (by size, the block's rules, D179).
      data-button-frame=""
      data-hover={look.hover}
      style={look.style}
      className={look.className}
    >
      <Inline text={block.label} />
      {block.newTab && <span className="sr-only"> (opens in a new tab)</span>}
    </BlockLink>
  );
}

/** A separator line (D91): a thematic break, in the site's border colour unless one is chosen. */
function Separator({ block }: { block: SeparatorBlock }) {
  const thickness = block.thickness ?? 1;
  const line = block.line ?? "solid";
  const width = block.width ?? 100;
  const position = block.position ?? "center";
  return (
    <hr
      className="my-0 border-0 border-border"
      style={{
        borderTopStyle: line,
        // A double line needs room for two lines and the gap between.
        borderTopWidth: `${line === "double" ? Math.max(3, thickness) : thickness}px`,
        borderTopColor: block.color,
        width: `${width}%`,
        marginLeft: width < 100 && position !== "left" ? "auto" : 0,
        marginRight: width < 100 && position !== "right" ? "auto" : 0,
      }}
    />
  );
}

/**
 * Two buttons side by side (D91), each shown once it has its text and
 * address, sharing size, corners and weight; one under another, each the
 * column's width, on phones if set.
 */
function DualButton({ block, plain = false }: { block: DualButtonBlock; plain?: boolean }) {
  return (
    <div
      // One under another where it stacks (D179: the block's rules, `blockStyle()`).
      data-dual-buttons=""
      className="inline-flex flex-wrap items-center"
      style={{ gap: `${block.gap ?? 12}px` }}
    >
      {(["first", "second"] as const)
        .filter((which) => buttonShows(block[which]))
        .map((which) => (
          <SideButton key={which} which={which} side={block[which]} block={block} plain={plain} />
        ))}
    </div>
  );
}

function SideButton({ which, side, block, plain = false }: { which: "first" | "second"; side: DualButtonSide; block: DualButtonBlock; plain?: boolean }) {
  const look = buttonLook({ ...side, size: block.size, shape: block.shape, hover: block.hover });
  return (
    <BlockLink
      plain={plain}
      href={side.href}
      data-hover={look.hover}
      {...(side.newTab && { target: "_blank", rel: "noopener noreferrer" })}
      style={look.style}
      className={look.className}
      // Each button's own typography (its colour, D180).
      data-kz-text={which}
    >
      <Inline text={side.label} />
      {side.newTab && <span className="sr-only"> (opens in a new tab)</span>}
    </BlockLink>
  );
}

/**
 * An accordion (D91): each section the browser's own `details`, so it
 * opens without script and the browser's find opens the one holding what
 * was searched for; sections sharing a `name` close each other.
 */
function Accordion({ block, renderChildren }: { block: AccordionBlock; renderChildren: ChildRenderer }) {
  return <DetailsList block={block} items={block.items.filter((item) => item.title.trim() !== "")} renderChildren={renderChildren} />;
}

/**
 * Frequently asked questions (D91): drawn as the accordion is, with
 * schema.org's FAQPage beside them for search engines and AI assistants
 * unless switched off. Only questions with an answer show.
 */
function Faq({ block, renderChildren }: { block: FaqBlock; renderChildren: ChildRenderer }) {
  const items = block.items.filter(faqShows);
  return (
    <>
      <DetailsList block={block} items={items} renderChildren={renderChildren} />
      {block.structuredData !== false && items.some((item) => answerText(item) !== "") && (
        // The answer's words: its text and its components' (D208).
        // An answer of components with no words (a button alone) says nothing to search engines, so it is left out of the data.
        <JsonLdScript data={faqJsonLd(items.map((item) => ({ question: inlinePlain(item.title), answer: answerText(item) })).filter((item) => item.answer !== ""))} />
      )}
    </>
  );
}

/** How the components in a panel are drawn (an answer's, a section's, a tab's, D208): the site's own drawing, or the canvas's, which can choose them. */
export type ChildRenderer = (blocks: PageBlock[]) => ReactNode;

/** A panel's components as the site draws a column's, each in its box (its id, classes and part styles), one under another. */
const siteChildren: ChildRenderer = (blocks) =>
  blocks.filter(blockHasContent).map((child) => {
    const b = blockBox(child, "site");
    return (
      <div key={child.id} id={b.id} className={b.className || undefined} style={b.style}>
        <PageBlockView block={child} />
      </div>
    );
  });

/** An answer's words for the FAQPage data: its text, then its components' words. */
const answerText = (item: FaqItem) =>
  [richTextPlain(item.body), ...(item.blocks ?? []).map((child) => (child.type === "richText" ? richTextPlain(child.doc) : child.type === "heading" ? inlinePlain(child.text) : ""))]
    .filter((text) => text.trim() !== "")
    .join("\n\n");

/** Titled items that open under their titles: an accordion's sections, or questions and answers. */
function DetailsList({ block, items, renderChildren }: { block: AccordionBlock | FaqBlock; items: (PanelItem | FaqItem)[]; renderChildren?: ChildRenderer }) {
  const boxed = block.look === "boxed";
  return (
    <div className={boxed ? "flex flex-col gap-3" : "divide-y divide-border border-y border-border"}>
      {items.map((item, index) => (
        <details
          key={item.id}
          name={block.single ? `details-${block.id}` : undefined}
          open={Boolean(block.openFirst) && index === 0}
          className={`group ${boxed ? "rounded-lg border border-border px-4" : ""}`}
        >
          <summary
            className={`flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden text-lg`}
          >
            <span>
              <Inline text={item.title} />
            </span>
            <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </summary>
          <div className="pb-4">
            {!richTextIsEmpty(item.body) && <RichText doc={item.body} />}
            {/* A panel's components (D208), under its text. */}
            {renderChildren && item.blocks && item.blocks.length > 0 && <PanelParts kind={block.type} blocks={item.blocks} renderChildren={renderChildren} />}
          </div>
        </details>
      ))}
    </div>
  );
}

/** A panel's components under its text (D208); an answer's keep their own class too. */
function PanelParts({ kind, blocks, renderChildren }: { kind: "faq" | "accordion" | "tabs"; blocks: PageBlock[]; renderChildren: ChildRenderer }) {
  return <div className={`kz-panel-parts${kind === "faq" ? " kz-answer-parts" : ""} ${kind === "tabs" ? "" : "mt-3 "}flex flex-col gap-3`}>{renderChildren(blocks)}</div>;
}

/**
 * Tabs (D91): the tab list chooses the panel (`TabsView`), and moves on by itself when `cycle` is set; the panels are drawn here,
 * all in the page, each its text and the components under it (D208).
 */
function Tabs({ block, renderChildren }: { block: TabsBlock; renderChildren: ChildRenderer }) {
  const items = block.items.filter((item) => item.title.trim() !== "");
  return (
    <TabsView
      titles={items.map((item) => <Inline key={item.id} text={item.title} />)}
      look={block.look ?? "underline"}
      align={block.tabsAlign ?? "start"}
      cycle={block.cycle === undefined ? undefined : tabsCycle(block.cycle)}
      panels={items.map((item) => (
        <div key={item.id} className="flex flex-col gap-4">
          {!richTextIsEmpty(item.body) && <RichText doc={item.body} />}
          {item.blocks && item.blocks.length > 0 && <PanelParts kind="tabs" blocks={item.blocks} renderChildren={renderChildren} />}
        </div>
      ))}
    />
  );
}

/** A video (D91): uploaded, or from YouTube or Vimeo, in its shape (16:9 unless set). */
function Video({ block }: { block: VideoBlock }) {
  const style = { aspectRatio: (block.ratio ?? "16:9").replace(":", " / ") };
  if (block.source === "upload") {
    if (!block.video) return null;
    return (
      <UploadedVideo
        src={block.video.url}
        poster={block.poster?.url}
        title={block.title}
        controls={block.controls !== false}
        autoplay={Boolean(block.autoplay)}
        loop={Boolean(block.loop)}
        once={Boolean(block.once)}
        style={style}
      />
    );
  }
  const player = embedUrl(block.source, block.link);
  if (!player) return null;
  return <EmbeddedVideo source={block.source} player={player} poster={block.poster?.url} title={block.title} style={style} />;
}

/** Testimonials written in by the owner (D91): those with words. */
function Testimonials({ block }: { block: TestimonialsBlock }) {
  return (
    <TestimonialCards
      entries={block.items.filter(testimonialShows).map((item) => ({
        key: item.id,
        quote: item.quote,
        name: item.name,
        role: item.role,
        rating: item.rating,
        picture: item.picture?.url,
      }))}
      columns={block.columns}
      look={block.look}
      showRating={block.showRating !== false}
      carousel={block.display === "carousel"}
      carouselSettings={block.carousel}
    />
  );
}

/** Where an Instagram feed's posts go (D560), in the builder: as many squares as it shows, in its columns, with the hashtags it keeps to. */
function InstagramStandIn({ block }: { block: Extract<PageBlock, { type: "instagram" }> }) {
  return (
    <div className="flex flex-col gap-2" data-instagram-stand-in="">
      <div
        className="grid grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-2 [--cols:var(--ig-phone)] md:[--cols:var(--ig-cols)]"
        style={{ "--ig-cols": block.columns, "--ig-phone": Math.min(block.phoneColumns ?? 2, block.columns) } as CSSProperties}
      >
        {/* A carousel shows a screen's worth of its posts, the rest further along the row. */}
        {Array.from({ length: block.display === "carousel" ? Math.min(block.columns, block.limit) : block.limit }, (_, i) => (
          <span key={i} className="aspect-square rounded-md bg-gradient-to-br from-surface to-border" />
        ))}
      </div>
      {block.hashtags.length > 0 && <p className="text-sm text-muted">{block.hashtags.map((tag) => `#${tag}`).join(" ")}</p>}
    </div>
  );
}

