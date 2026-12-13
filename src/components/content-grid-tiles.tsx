import type { CSSProperties, ReactNode } from "react";

import { audienceClass } from "@/lib/b2b";
import { snapAttribute } from "@/lib/carousel-settings";
import { noticesFor, type CampaignNotices, type CardWords } from "@/lib/campaign-notices";
import type { GridData, GridItem } from "@/lib/content-grid";
import { dateIn } from "@/lib/dates";
import { fontClass } from "@/lib/fonts";
import { familyClassOf, textRoles } from "@/lib/typography";
import type { Messages } from "@/lib/i18n";
import { inlinePlain } from "@/lib/inline-text";
import { sourceTraits } from "@/lib/grid-source";
import { contentSides, frameStyle, gridImageShape, TILE_MOVE_CSS } from "@/lib/grid-view";
import type { ContentGridBlock, Sides } from "@/lib/page-content";
import { gridListStyle } from "@/lib/grid-list-style";
import { gridSizes } from "@/lib/picture-sizes";
import { carouselAnywhere, valueAt } from "@/lib/responsive";
import type { Size } from "@/lib/breakpoints";
import { releaseDate } from "@/lib/stock-words";

import type { TileAsk } from "@/lib/shop-tiles";

import { Carousel } from "./carousel";
import { BlockLink } from "./block-link";
import { TileShop } from "./lazy/blocks";
import type { TileShopWords } from "./tile-shop";
import { Inline } from "./inline-text";
import { SHAPES, buttonLook } from "./button-look";
import { CampaignBadge } from "./campaign-notice";
import { Price } from "./price";
import { SizedPicture } from "./sized-picture";

/**
 * A content grid's tiles (D51), from items looked up on the server: on the
 * site (`ContentGridSection`, through `ContentGridView`) and in the page builder's canvas. Columns
 * follow the screen sizes (D179): the grid's own at Extra large, overrides below.
 */
/**
 * The words a grid's tiles say, at their paths in `Messages`, all held by the browser files (D212): the server hands `t()`, a recommending
 * grid in the browser `browserText()`.
 */
export type GridWords = Pick<
  Messages,
  | "readMore"
  | "viewProduct"
  | "addToCart"
  | "adding"
  | "added"
  | "capped"
  | "goToCart"
  | "planConflict"
  | "tryAgain"
  | "unavailable"
  | "quantity"
  | "quantityLess"
  | "quantityMore"
  | "fromPrice"
  | "yourPrice"
  | "priorPrice"
  | "vatIncluded"
  | "vatExcluded"
> & {
  /** A price of nothing (D913): a grid drawn on the server says Free; one the browser draws (a recommending grid) shows the amount. */
  freeGift?: string;
  quotes: Pick<Messages["quotes"], "priceOnRequest">;
  preorder: Pick<Messages["preorder"], "page">;
  group: Pick<Messages["group"], "choose">;
  unitPrice: Pick<Messages["unitPrice"], "spoken" | "bases">;
  campaigns: CardWords;
};

/** How many tiles of a grid that may be on the first screen load their pictures at once: a row of them on a computer. */
const EAGER_TILES = 4;

export function ContentGridTiles({
  block,
  data,
  m,
  notices,
  eager = false,
  tiles = null,
  redraw = false,
  plain: plainLinks = false,
}: {
  block: ContentGridBlock;
  data: GridData;
  /** The page holds a note about the shopper's basket: a tile's Add to cart redraws it (bloat review step 2.4). */
  redraw?: boolean;
  /** Draw the tiles' links as plain anchors, fetching nothing ahead (`BlockLink`, bloat review step 2.7). */
  plain?: boolean;
  /**
   * What a store's product tiles may show besides the price (D557): the stock left and a quantity chooser with Add to cart, as the grid's
   * own choices allow (`tileAsk()`); the store's settings come with the facts. Null, as in the builder's canvas, shows neither.
   */
  tiles?: TileAsk | null;
  /** The store's campaigns (D115), for a badge on the products they reach. */
  notices?: CampaignNotices;
  /** In a row that may be on the first screen: its first tiles' pictures load at once, the first before anything else. */
  eager?: boolean;
  /**
   * The grid's words, read by the caller: the server reads them with `t()`, a recommending grid in the browser with `browserText()` (bloat
   * review step 2.10), the page builder's canvas loads one language on demand (`useSiteWords()`), so this file never holds a language.
   */
  m: GridWords;
}) {
  if (data.items.length === 0) {
    return block.emptyText ? (
      <p className="text-muted">
        <Inline text={block.emptyText} links />
      </p>
    ) : null;
  }
  const shape = gridImageShape(block);
  // Product tiles drawn as the theme's cards (D60), unless the grid styles its tiles itself.
  const traits = sourceTraits(block.source);
  const themed = shape === "theme" && traits.products;
  const Heading = `h${block.headingLevel}` as const;
  // The titles' own family (D179), drawn as its class unless it differs by size (then the part stylesheet's rule).
  const titleRole = textRoles(block).find((def) => def.role === "title");
  const titleFamily = titleRole ? familyClassOf(block, titleRole) : undefined;
  // The item's own button text (custom items, D155), else the grid's, else the kind of content's.
  const label = block.buttonLabel || (traits.button === "viewProduct" ? m.viewProduct : m.readMore);
  // Words an owner typed into the grid or its custom items may hold inline markup (a span with a class, bold); a product's or a page's own title never does.
  const own = !traits.lookedUp;
  const words = (text: string) => (own ? <Inline text={text} /> : text);
  const plain = (text: string) => (own ? inlinePlain(text) : text);
  const button = buttonLook(block.button);
  const tile = block.tile;
  // The facts a store's product tiles ask for (D557): only on its own pages, never for custom items or pages.
  const shop = tiles && traits.products && data.shop ? { ask: tiles, where: { store: data.shop.store, market: data.shop.market }, cart: data.shop.cart } : null;
  const shopWords: TileShopWords | null = shop && {
    cart: { addToCart: m.addToCart, adding: m.adding, added: m.added, capped: m.capped, unavailable: m.unavailable, planConflict: m.planConflict, tryAgain: m.tryAgain, goToCart: m.goToCart },
    quantity: { quantity: m.quantity, less: m.quantityLess, more: m.quantityMore },
  };
  const tileStyle: CSSProperties = {
    ...frameStyle(tile ?? {}),
    ...(tile?.background && { backgroundColor: tile.background }),
    ...(tile?.padding && { padding: `${tile.padding}px` }),
    // The card's text colour also sets the muted colour its excerpts and dates use, inside it only.
    ...(tile?.color && ({ color: tile.color, "--color-muted": tile.color } as CSSProperties)),
  };
  // A carousel at some sizes is drawn as one, and laid out as a grid where it is not (D179, the part stylesheet).
  const carousel = carouselAnywhere(block);
  // Its columns and gap by screen size are custom properties its rules set (`gridListStyle()`, drawn with the row's or the listing's).
  const listStyle = gridListStyle(block);
  // How wide a tile is at each screen size, so its picture is fetched at that size (D336).
  // Its gaps are what its rules set (`gridListStyle()`), so a tile's claim leaves them out (bloat review step 0.33).
  const gapAt = (size: Size) => valueAt(block, "gap", size) ?? block.gap;
  const sizes = gridSizes(
    { xl: valueAt(block, "columns", "xl") ?? block.columns, lg: valueAt(block, "columns", "lg"), md: valueAt(block, "columns", "md"), sm: valueAt(block, "columns", "sm") },
    { gaps: { xl: gapAt("xl"), lg: gapAt("lg"), md: gapAt("md"), sm: gapAt("sm") } },
  );
  const list = (
    <ul
      data-carousel-track={carousel ? "" : undefined}
      data-snap={carousel ? snapAttribute(block.carousel) : undefined}
      className={[listStyle.className, carousel ? "" : "grid grid-cols-[repeat(var(--grid-cols),minmax(0,1fr))]"].filter(Boolean).join(" ") || undefined}
      style={
        {
          "--gap": "var(--grid-gap)",
          ...(carousel && block.peek && { "--peek": 0.25 }),
          gap: "var(--grid-gap)",
        } as CSSProperties
      }
    >
      {data.items.map((item, index) => (
        <li
          key={item.id}
          data-item-id={item.id}
          style={tileStyle}
          className={`flex min-w-0 flex-col gap-3 ${tile?.radius ? "overflow-hidden" : ""} ${themed && !tile ? "product-card relative" : ""} ${
            item.audience ? audienceClass(item.audience) : ""
          }`}
        >
          {block.show.image && item.image && (
            <TileImage
              item={item}
              image={item.image}
              shape={shape}
              isProduct={traits.products}
              notices={notices}
              m={m}
              // Without a heading or a button to link, the picture is the item's link for everyone (a logo strip, picture-only cards).
              only={item.href !== "" && !(block.show.heading && item.title) && !block.show.button}
              fallbackName={plain(item.title || item.buttonLabel || label)}
              load={eager && index < EAGER_TILES ? (index === 0 ? "first" : "eager") : "lazy"}
              sizes={sizes}
              plain={plainLinks}
            />
          )}
          <TileBody padding={tile?.contentPadding}>
          {item.badge && !(block.show.image && item.image) && <ItemBadge text={item.badge} />}
          {block.show.heading && item.title && (
            <Heading
              // Its size and font are the grid's `title` typography (D179), over these.
              data-kz-text="title"
              className={`leading-snug font-heading text-balance text-lg ${titleFamily ? fontClass(titleFamily) : ""}`}
            >
              {item.href !== "" ? (
                <BlockLink plain={plainLinks || item.external} href={item.href} className="relative z-[2] hover:underline focus-visible:outline-2" {...externalAttributes(item)}>
                  {words(item.title)}
                </BlockLink>
              ) : (
                words(item.title)
              )}
            </Heading>
          )}
          {item.note && (
            // A recommendation's reason (D139), a fixed sentence with a title of the store's.
            <p className="text-xs text-muted">{item.note}</p>
          )}
          {item.fields && item.fields.length > 0 && (
            // Custom fields chosen for the tiles (D120): one line each, plain words.
            <ul className="flex flex-col gap-0.5 text-sm text-muted" data-kz-text="meta">
              {item.fields.map((field, index) => (
                <li key={`${field.label}-${index}`}>
                  {field.label !== "" && <span className="font-medium">{`${field.label}:`}</span>} {field.text}
                </li>
              ))}
            </ul>
          )}
          {/* Articles show the day they appeared (D57) on the store's own clock (D796), a custom item its typed day as it is, in the grid's language. */}
          {item.date && (
            <time dateTime={item.date} className="text-sm text-muted">
              {dateIn(data.timeZone, item.date, "long", data.locale)}
            </time>
          )}
          {block.show.excerpt && item.excerpt && (
            <p
              data-kz-text="excerpt"
              className="text-sm text-muted"
              style={{
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: block.excerptLines,
                overflow: "hidden",
              }}
            >
              {item.excerpt}
            </p>
          )}
          {block.show.price && item.price && (
            <Price price={item.price.view} locale={data.locale} m={m} from={item.price.from} textRole="price" />
          )}
          {block.show.price && item.priceOnRequest && (
            <p className="font-medium" data-kz-text="price">
              {m.quotes.priceOnRequest}
            </p>
          )}
          {block.show.price && item.preorderUntil && <p className="text-sm text-muted" data-preorder>{m.preorder.page(releaseDate(item.preorderUntil, data.locale))}</p>}
          {item.group && (
            // Its combined listing (D566): the other products as links of their own, above the tile's link.
            <ul className="relative z-[2] flex flex-wrap items-center gap-1.5" aria-label={m.group.choose(item.group.option)} data-group-swatches>
              {item.group.items.slice(0, 6).map((g) => (
                <li key={g.href}>
                  <a
                    href={g.href}
                    aria-label={`${item.group!.option}: ${g.value}`}
                    title={g.value}
                    className={g.swatch ? "block size-5 rounded-full border border-border focus-visible:outline-2" : "block rounded-full border border-border px-2 text-xs leading-5 focus-visible:outline-2"}
                    style={g.swatch ? { backgroundColor: g.swatch } : undefined}
                  >
                    {g.swatch ? null : g.value}
                  </a>
                </li>
              ))}
              {item.group.items.length > 6 && <li className="text-xs text-muted">+{item.group.items.length - 6}</li>}
            </ul>
          )}
          {block.show.price && item.priceText && (
            // A custom item's price is the owner's own words (D155): plain text, no VAT label, no reference price, nothing to buy.
            <p className="font-medium" data-kz-text="price">
              {words(item.priceText)}
            </p>
          )}
          {shop && shopWords && <TileShop productId={item.id} where={shop.where} cart={shop.cart} ask={shop.ask} words={shopWords} redraw={redraw} />}
          {block.show.button && item.href !== "" && (
            <div className="mt-auto pt-1">
              {/* Named with the item, so "Read more" links are told apart; the visible text starts the name. */}
              <BlockLink
                plain={plainLinks || item.external}
                href={item.href}
                // Named with the item; with no title, with what its picture shows, so the buttons are still told apart.
                aria-label={itemName(block, item) ? `${inlinePlain(item.buttonLabel || label)}: ${plain(itemName(block, item))}` : undefined}
                className={button.className}
                style={button.style}
                data-kz-text="button"
                {...externalAttributes(item)}
              >
                <Inline text={item.buttonLabel || label} />
              </BlockLink>
            </div>
          )}
          </TileBody>
        </li>
      ))}
    </ul>
  );
  const drawn = carousel ? <Carousel settings={block.carousel}>{list}</Carousel> : list;
  // A card opening a page in place moves its picture and title into it (D973); plain links load the page anew, with nothing to move.
  if (plainLinks || !data.items.some((item) => item.href !== "" && !item.external)) return drawn;
  return (
    <>
      <style href="kz-tile-moves" precedence="parts">
        {TILE_MOVE_CSS}
      </style>
      {drawn}
    </>
  );
}

/**
 * What is under a card's picture: its words, button and price. With a space of its own (`contentPadding`, one number or the four sides) they
 * sit in one box that has it, so the picture can reach the card's edge; without, they are the card's own children, as they always were.
 */
function TileBody({ padding, children }: { padding: number | Sides | undefined; children: ReactNode }) {
  const sides = contentSides(padding);
  if (!sides) return <>{children}</>;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3" data-tile-body="" style={{ padding: `${sides.top}px ${sides.right}px ${sides.bottom}px ${sides.left}px` }}>
      {children}
    </div>
  );
}

/** What names an item for a screen reader: its title, else the description of the picture the tile shows. */
const itemName = (block: ContentGridBlock, item: GridData["items"][number]): string => item.title || (block.show.image ? (item.image?.alt ?? "") : "");

/** A link that leaves the site (a custom item's web address) opens as any other link, but without handing the other site the page's address. */
const externalAttributes = (item: { external?: boolean }) => (item.external ? { rel: "noopener noreferrer" } : {});

/**
 * A tile's picture: a link for pointing (the heading and button are the links for keyboards and screen readers), or, for
 * a custom item without a link, a picture that says what it shows (D155; empty alt text: decoration). When the tile has no
 * heading or button to link (`only`: a logo strip, picture-only cards), the picture is the link for everyone: it can be
 * tabbed to, and named by its description, else the title or the button's words. A badge sits over it.
 */
function TileImage({
  item,
  image,
  shape,
  isProduct,
  notices,
  m,
  only,
  fallbackName,
  load,
  sizes,
  plain = false,
}: {
  /** Plain anchors, as in the builder's canvas (`BlockLink`). */
  plain?: boolean;
  load: TileLoad;
  sizes: string;
  item: GridData["items"][number];
  image: NonNullable<GridItem["image"]>;
  shape: ReturnType<typeof gridImageShape>;
  isProduct: boolean;
  notices?: CampaignNotices;
  m: GridWords;
  only: boolean;
  fallbackName: string;
}) {
  const picture =
    item.href === "" ? (
      <TilePicture image={image} alt={image.alt} shape={shape} load={load} sizes={sizes} />
    ) : only ? (
      <BlockLink
        plain={plain || item.external}
        href={item.href}
        // The picture's own description names the link; without one, the item's title (or the button's words) does.
        aria-label={image.alt.trim() === "" ? fallbackName : undefined}
        className="relative z-[2] block focus-visible:outline-2"
        {...externalAttributes(item)}
      >
        <TilePicture image={image} alt={image.alt} shape={shape} load={load} sizes={sizes} />
      </BlockLink>
    ) : (
      <BlockLink plain={plain || item.external} href={item.href} tabIndex={-1} aria-hidden className="relative z-[2] block" {...externalAttributes(item)}>
        {isProduct && <CampaignBadge notices={noticesFor(notices, item.id)} m={m} />}
        <TilePicture image={image} alt="" shape={shape} load={load} sizes={sizes} />
      </BlockLink>
    );
  return item.badge ? (
    <div className="relative">
      {picture}
      <ItemBadge text={item.badge} over />
    </div>
  ) : (
    picture
  );
}

/** A tile's picture, at its own size when the item has one (custom items, D155), else the usual 800 by 600. */
/** When a tile's picture loads: as it comes near, at once, or at once and before anything else (the first tile on the first screen). */
type TileLoad = "lazy" | "eager" | "first";

function TilePicture({
  image,
  alt,
  shape,
  load,
  sizes,
}: {
  image: NonNullable<GridItem["image"]>;
  alt: string;
  shape: ReturnType<typeof gridImageShape>;
  load: TileLoad;
  sizes: string;
}) {
  return (
    <SizedPicture
      url={image.large ?? image.url}
      small={image.large ? image.url : null}
      medium={image.medium}
      sourceWidth={image.largeWidth}
      sizes={sizes}
      alt={alt}
      width={image.width ?? 800}
      height={image.height ?? 600}
      loading={load === "lazy" ? "lazy" : "eager"}
      fetchPriority={load === "first" ? "high" : undefined}
      className={`h-auto w-full bg-surface ${
        shape === "original" ? "rounded-lg" : shape === "theme" ? "product-card-image rounded-lg object-cover" : SHAPES[shape]
      }`}
    />
  );
}

/** A custom item's badge (D155): the owner's words, over the picture's corner, or above the title when there is no picture. */
function ItemBadge({ text, over = false }: { text: string; over?: boolean }) {
  return (
    <span
      data-kz-text="badge"
      className={`rounded-button bg-accent px-2 py-1 text-xs font-medium text-accent-foreground ${
        over ? "pointer-events-none absolute top-2 left-2 z-10" : "self-start"
      }`}
    >
      {text}
    </span>
  );
}
