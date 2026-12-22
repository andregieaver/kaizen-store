import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { z } from "zod";

import { db, readDb } from "@/db/client";
import { shownKey, taxonomyLang, type StandardShown } from "@/lib/product-taxonomy";
import { parseProductAudience, type ProductAudience } from "@/lib/b2b";
import { parseRentalPeriod, type RentalPeriod } from "@/lib/booking-ranges";
import { isNative, shown, type Market } from "@/lib/markets";
import { priceVat, priceView, styledPrice, type PriceView } from "@/lib/pricing";
import { parseProductPriceWords } from "@/lib/price-words";
import { parseDelivery, type Delivery } from "@/lib/product-input";
import type { ShownGroup } from "@/lib/custom-fields";
import { planPrice, type PlanInterval } from "@/lib/subscriptions";
import { ruleForKind, type QuantityRule } from "@/lib/quantity-rules";
import type { ShownMeasure } from "@/lib/unit-price";
import { shownMeasureFromColumns } from "@/lib/unit-price-rules";
import type { BuyingDates } from "@/lib/buying-dates";
import { stockOf, UNLIMITED, type VariantStock } from "@/lib/stock-availability";
import type { MediaItemKind, VideoSource } from "@/lib/product-media";
import { CATALOG_TAG, catalogTag } from "@/lib/cache-tags";

import { shownRegistrationNumbers, type ShownRegistration } from "./producer-registrations";
import { bundleItemsOf } from "./bundles";
import { fieldsTag, shownFieldsFor, shownFieldsForVariants } from "./custom-fields";
import { OFFERED, STORE_AUDIENCE, inTerms, manualPlace, plansOffered } from "./product-conditions";
import { perRequest } from "./request-memo";
import { STORE_DELIVERS } from "./store-delivers-sql";
import { col, typedRow, typedRows } from "./typed-rows";

export { CATALOG_TAG, catalogTag } from "@/lib/cache-tags";

/**
 * A combined listing (D566) a product is in, as a shopper sees it: the shared option's name and each offered product's value, colour and
 * address, in the owner's order; `current` marks the product itself on its own page. Null when it is in none, or alone among the offered.
 */
export type ProductGroupView = { option: string; items: { handle: string; value: string; swatch: string | null; current?: boolean }[] };

export type ProductSummary = {
  /** Its combined listing (D566), or null. */
  group?: ProductGroupView | null;
  id: string;
  handle: string;
  title: string;
  /**
   * `url` is the picture a card draws (the library's small copy when there is one); `large` the picture itself beside it and `width`
   * its own width where the library knows it, so a card offers both by width (D336); `medium` its 800 px copy between them, when the
   * library has one (bloat review step 0.33).
   */
  image: { url: string; alt: string; large?: string; medium?: string; width?: number } | null;
  price: PriceView;
  /** True when variants differ in price, so the price shown is a minimum. */
  priceVaries: boolean;
  /** Who it is for (B2B); always `all` unless the store sells to both. */
  audience: ProductAudience;
  /**
   * The earliest release date of its variants on pre-order (D396), null for none. Read with the cached card, so it may stay up to the
   * cache's day past the date; the card says the date with it, and the product page reads the stock per request.
   */
  preorderUntil: string | null;
  /** Price on request (D431): a card says so in place of the price, which no shopper sees. */
  priceOnRequest: boolean;
};

export type EconomicOperator = {
  name: string;
  postalAddress: string;
  electronicAddress: string;
};

export type ProductVariant = {
  id: string;
  sku: string;
  gtin: string | null;
  options: Record<string, string>;
  price: PriceView;
  /** What is in it and what it is compared per in this market (D160); the price's own `measure` is the same. Null for no content. */
  measure: ShownMeasure | null;
  /** Shipped, or downloaded after payment (D24). */
  delivery: Delivery;
  /** Digital goods without a file, which the store delivers itself (D1075). */
  storeDelivers?: boolean;
  /** How a rental's variant is booked (D69); "day" for everything else. */
  rentalPeriod: RentalPeriod;
  /**
   * Its own picture, shown where shoppers choose a variant; `thumbnailUrl` is the small copy, or the
   * picture itself; `alt` the media library's alt text for it (D89).
   */
  image: { url: string; thumbnailUrl: string; alt: string } | null;
  /** How many at a time (D323): its own minimum, maximum and step for goods and bundles, else the plain rule. */
  rule: QuantityRule;
};

/** A purchase option for subscribing (D25). */
export type SellingPlan = {
  id: string;
  /** The one variant it is for, null for every variant (D911). */
  variantId: string | null;
  interval: PlanInterval;
  intervalCount: number;
  discountPercent: number;
  /** Days free before the first charge (D29). */
  trialDays: number;
  /** One-time fee in the market's currency, in minor units; 0 for none (D29). */
  signupFeeMinor: number;
  /** Payments committed to, the first included; 0 for none (D29). */
  minCycles: number;
};

export type ProductDetail = {
  /** Its combined listing (D566), with this product `current`, or null. */
  group?: ProductGroupView | null;
  id: string;
  handle: string;
  title: string;
  description: string;
  /** The owner's title and description for search results; empty uses title and description. */
  seoTitle: string;
  seoDescription: string;
  safetyInformation: string;
  /** Its published Digital Product Passport's id (D554), or null. */
  passportId?: string | null;
  withdrawalExclusion: string;
  /** In the owner's order; `thumbnailUrl` is the 480 px copy, or the picture itself; `medium` its 800 px copy, when the library has one (bloat review step 0.33). */
  /** The gallery in the owner's order (D325): every item's picture, and a video's or 3D model's own file or address. */
  images: { url: string; thumbnailUrl: string; medium?: string; alt: string; kind: MediaItemKind; source: VideoSource | null; mediaUrl: string | null }[];
  manufacturer: EconomicOperator | null;
  responsiblePerson: EconomicOperator | null;
  variants: ProductVariant[];
  /** Purchase options for subscribing, in the owner's order. */
  plans: SellingPlan[];
  /** Sold only through its purchase options. */
  subscriptionOnly: boolean;
  /** Buying it goes straight to payment, past the cart page (D915), as it, its tags, categories or the store choose; the basket may still keep the cart. */
  skipsCart: boolean;
  /** Only sold as a subscription, and the currency shown is not the country's own, the only one subscriptions are in (D109). */
  needsNativeCurrency: boolean;
  /** Who it is for (B2B); always `all` unless the store sells to both. */
  audience: ProductAudience;
  /** Goods, an appointment booked for a time (D65), a stay or a rental (D67), or a gift card (D300). */
  kind: "goods" | "appointment" | "stay" | "rental" | "gift_card";
  /** The outside host who lists it, when the store is a marketplace (D71). */
  hostName: string | null;
  /** The store's public custom fields with a value for it, by group, in the shopper's language (D118). */
  fields: ShownGroup[];
  /** The public fields of its variants that have some, by variant id (D118, phase 2). */
  variantFields: Record<string, ShownGroup[]>;
  /** The store's own public fields (D120), for the components set to show them; read with the product so its page stays prerendered. */
  storeFields: ShownGroup[];
  /** What a bundle holds (D322): each component's title, how many, and its own product's address when that is offered; empty for any other product. */
  bundleItems: { title: string; quantity: number; handle: string | null }[];
  /**
   * The standard taxonomy's category (D327): its path in the page's language (the structured data's `category`), Google's id (the feeds'),
   * and the chosen values' English names by attribute handle (the feeds' colour, material and pattern); null for none.
   */
  standard: { id: string; path: string; google: number | null; english: Record<string, string[]> } | null;
  /** Producer responsibility (D342): the registration numbers the owner chose to show in this market for the product's schemes, valid today. */
  producerNumbers: ShownRegistration[];
  /**
   * Price on request (D431): its prices are never shown to a shopper (the price part says so, the buy part offers only Request a quote, the
   * structured data has no price) and it is never put in a cart. The variants' prices stay here for the server only.
   */
  priceOnRequest: boolean;
  /** The market codes (upper case) it has a price in, for its page's other languages (code review FF5: read with it, not from the store's whole index). */
  markets: string[];
  /**
   * Its first category in the owner's order, named in the page's language (code review FF7): the trail on its page and the breadcrumbs of its
   * structured data (Home, category, product); null for none, absent where the page is drawn without it (the admin's layout preview).
   */
  category?: { slug: string; name: string } | null;
};

type Row = Record<string, unknown>;

/** A product card's row (`listProducts()`, `listGridProducts()`): wide, read as `Row`; the id and the money described. */
const SUMMARY_ROW = z.looseObject({
  id: col.uuid,
  min_amount: col.minor,
  max_amount: col.minor,
  currency: col.currency,
  prior_30d: col.minorOrNull,
  // The picture's 800 px copy (bloat review step 0.33), read from the library by the picture's address.
  image_medium: col.textOrNull,
});

/**
 * The combined listings (D566) of `groupIds`, read inside a cached reader (so under its tags): each offered, active product's value in the
 * market's language (else its first), in the owner's order. A listing with fewer than two offered products is left out.
 */
async function groupsFor(storeId: string, locale: string, groupIds: readonly string[]): Promise<Map<string, ProductGroupView>> {
  const ids = [...new Set(groupIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length === 0) return new Map();
  const rows = await typedRows(
    z.object({ group_id: col.uuid, handle: col.text, value: col.textOrNull, swatch: col.textOrNull, option: col.textOrNull }),
    sql`
    select p.group_id, p.handle, p.group_swatch as swatch,
      coalesce(nullif(p.group_value ->> ${locale}, ''), (select v.value from jsonb_each_text(p.group_value) v order by v.key limit 1)) as value,
      coalesce(nullif(g.option ->> ${locale}, ''), (select v.value from jsonb_each_text(g.option) v order by v.key limit 1)) as option
    from commerce.products p
    join commerce.product_groups g on g.store_id = p.store_id and g.id = p.group_id
    where p.store_id = ${storeId}::uuid and p.group_id = any(${`{${ids.join(",")}}`}::uuid[]) and p.status = 'active' and ${OFFERED}
    order by p.group_id, p.group_position, p.handle
  `,
    readDb(),
  );
  const groups = new Map<string, ProductGroupView>();
  for (const r of rows) {
    const group = groups.get(r.group_id) ?? { option: r.option ?? "", items: [] };
    group.items.push({ handle: r.handle, value: r.value ?? r.handle, swatch: r.swatch });
    groups.set(r.group_id, group);
  }
  for (const [id, group] of groups) if (group.items.length < 2) groups.delete(id);
  return groups;
}

/** A product page's product (`getProduct()`): wide, read as `Row`; it carries no money. */
const PRODUCT_ROW = z.looseObject({
  id: col.uuid,
  // Its first category in the owner's order (code review FF7), for the page's trail and its structured data's breadcrumbs.
  category: z.object({ slug: z.string(), name: z.string() }).nullable(),
});

const MEDIA_ROW = z.object({
  url: col.text,
  thumbnail_url: col.textOrNull,
  kind: col.text,
  source: col.textOrNull,
  media_url: col.textOrNull,
  medium: col.textOrNull,
  alt: col.text,
});

/** A product page's variant: wide, read as `Row` (its measure and quantity rule); the id and the price described. */
const VARIANT_ROW = z.looseObject({
  id: col.uuid,
  amount_minor: col.minor,
  currency: col.currency,
  prior_30d_minor: col.minorOrNull,
  // The variant's quantity rule (D323), read by `ruleForKind()` by name.
  min_quantity: col.int.nullable(),
  max_quantity: col.int.nullable(),
  quantity_step: col.int.nullable(),
});

const SELLING_PLAN_ROW = z.object({
  id: col.uuid,
  variant_id: col.uuid.nullable(),
  interval: col.text,
  interval_count: col.int,
  discount_percent: col.int,
  trial_days: col.int,
  min_cycles: col.int,
  signup_fee: col.minor,
});

const AVAILABILITY_ROW = z.object({
  variant_id: col.uuid,
  delivery: col.text,
  in_stock: col.int,
  raw_available: col.int,
  stock_policy: col.text,
  backorder_days: col.int.nullable(),
  can_buy: col.bool,
  preorder_until: col.textOrNull,
  supplier_days: col.int.nullable(),
  // The dates its product can be bought between (D1053): all null for a product no showroom with dates lists.
  buy_open: col.bool.nullable(),
  buy_opens: col.textOrNull,
  buy_until: col.textOrNull,
});

// Postgres bigint arrives as a string; amounts in minor units fit a JS number.
const num = (value: unknown): number => Number(value);
const numOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);
const str = (value: unknown): string => (value === null ? "" : String(value));
const orNull = (value: number | null, map: (n: number) => number): number | null => (value === null ? null : map(value));

/**
 * The measure of the variant a card's price is the price of (D160): the cheapest active variant in the market, ties
 * broken by SKU, the same one `getProduct()` lists first. Read in the same lateral as the price so the two cannot be
 * of different variants.
 */
const CHEAPEST_MEASURE = sql`
        (array_agg(v.measure_amount order by cp.amount_minor, v.sku))[1] as measure_amount,
        (array_agg(v.measure_unit order by cp.amount_minor, v.sku))[1] as measure_unit,
        (array_agg(v.measure_base order by cp.amount_minor, v.sku))[1] as measure_base`;

/** The earliest release date of the variants priced in the market that are on pre-order (D396), read in the same lateral as the price. */
const EARLIEST_PREORDER = sql`min(v.preorder_until) filter (where v.stock_policy = 'continue' and v.preorder_until > current_date) as preorder_until`;

/** A row's measure as the market shows it: the base follows the market's country, never its language or currency (D109). */
const shownMeasure = (row: Row, market: Pick<Market, "code">): ShownMeasure | null =>
  shownMeasureFromColumns(row.measure_amount, row.measure_unit, row.measure_base, market.code);

/** A product's price as its market shows it (D429): the market's decimals, and the words around it in the market's language (`price_words`). */
const styled = (view: PriceView, row: Row, market: Market): PriceView => ({
  ...styledPrice(view, market.priceStyle, parseProductPriceWords(row.price_words), market.locale),
  // A price of nothing says Free unless the product, its tags or categories, or the store say the amount (D913).
  free: row.zero_free !== false,
});

/** Who a product is for (B2B): only in stores selling to both does it matter. */
const productAudience = (row: Row): ProductAudience =>
  row.store_audience === "both" ? parseProductAudience(row.audience) : "all";

/**
 * Each VAT rate the store's active products need in the market, asked once per statement (bloat review step 2.19, D1030): each card looks
 * its rate up in `rates` instead of calling `commerce.vat_rate()` per row, so a listing of 2,000 products asks once per category. The
 * rate is still `commerce.vat_rate(country, products.vat_category)`, in the same statement (one `now()`); a listing shows only active
 * products, so every card finds its category here. The categories are read in the store's (store_id, status) index order: unordered,
 * statistics that saw only this store's rows rated a walk of the vat_category index (every store's products) as cheap, and the shop
 * journey's run with 19 stores took it. (Comments sit here, not in the SQL, where they would be sent and shipped in every chunk.)
 */
const vatRates = (storeId: string, marketCode: string) => sql`
    with rates as materialized (
      select c.cat, commerce.vat_rate(${marketCode}, c.cat) as rate
      from unnest((
        select array_agg(distinct own.cat) from (
          select vat_category as cat from commerce.products where store_id = ${storeId}::uuid and status = 'active' order by store_id, status offset 0
        ) own
      )) c(cat)
    )`;

/**
 * A product card's columns, shared by `listProducts()` and `listGridProducts()` (bloat review step 3.16): it reads the translations as `tl`
 * and `tf`. Its VAT rate is looked up per card in `rates` (`vatRates()`): as a join, the planner could start from a rate and reach the
 * products through the vat_category index, every store's (D1030). The picture comes beside its small copy (D336), with its own width
 * where the library knows it, for a card's srcset, and its 800 px copy (bloat review step 0.33) from the same library row. Options for
 * every variant reach the cheapest, so their best discount is real; options each for one variant (D911) are counted at their smallest
 * discount, so the price shown is never below what a subscriber can pay.
 */
const cardColumns = (storeId: string, locale: string) => sql`
      p.id,
      p.handle,
      p.group_id::text as group_id,
      coalesce(tl.title, tf.title) as title,
      coalesce(m.thumbnail_url, m.url) as image_url,
      coalesce(nullif(m.alt ->> ${locale}, ''), lib.alt, '') as image_alt,
      case when m.thumbnail_url is not null and m.thumbnail_url <> m.url then m.url end as image_large,
      case when lib.own then lib.width end as image_width,
      case when lib.own then lib.medium_url end as image_medium,
      pr.min_amount,
      pr.max_amount,
      pr.currency,
      pr.prior_30d, pr.measure_amount, pr.measure_unit, pr.measure_base, pr.preorder_until::text as preorder_until,
      case when p.subscription_only then (
        select coalesce(max(sp.discount_percent) filter (where sp.variant_id is null), min(sp.discount_percent))
        from commerce.selling_plans sp where sp.store_id = p.store_id and sp.product_id = p.id and sp.active
      ) end as subscriber_discount,
      p.audience, p.price_words, p.price_on_request, coalesce(p.zero_free, zf.zero_free, (select zero_free from commerce.product_settings where store_id = ${storeId}::uuid), true) as zero_free,
      ${STORE_AUDIENCE} as store_audience,
      (select r.rate from rates r where r.cat = p.vat_category) as vat_rate`;

/**
 * A product card's first picture, its library row and its prices in the market (the lateral joins `m`, `lib` and `pr`), shared by the two
 * card reads (D1030). Each lateral names the product's store, so the (store_id, product_id) indexes serve it: by the product alone,
 * Postgres scanned the whole table once per card (the foreign keys are (store_id, product_id), so no row is lost). The library row is the
 * one commerce.media_alt() finds (its where, order and limit), read once for the alt text, and for the width and the 800 px copy when it
 * is the picture's own row (by its address, not as another's small copy): two lookups, one per index (url, thumbnail_url), since one
 * with "or" was read, in a plan without bitmap scans, as every store's media for each card. Whether a price of nothing says Free (D913)
 * is `commerce.zero_shows_free()`'s order, the product's own, then its tags' and categories' (`zf`, the store's answers read once, empty
 * where its terms say nothing), then the store's (asked once), then Free (D1036): the function per card took 17 µs each, 34 ms of 2,000 cards.
 */
const cardJoins = (storeId: string, locale: string, marketCode: string) => sql`
    left join commerce.zero_free_by_terms(${storeId}::uuid) zf on zf.product_id = p.id
    left join lateral (
      select url, thumbnail_url, alt from commerce.product_media
      where store_id = p.store_id and product_id = p.id order by position limit 1
    ) m on true
    left join lateral (
      select coalesce(nullif(f.alt_translations ->> ${locale}, ''), nullif(f.alt, '')) as alt, f.url = m.url as own, f.width, f.medium_url from (
        select alt_translations, alt, url, width, medium_url from commerce.media where url = m.url
        union all
        select alt_translations, alt, url, width, medium_url from commerce.media where thumbnail_url = m.url
      ) f
      order by f.url = m.url desc
      limit 1
    ) lib on true
    join lateral (
      select
        min(cp.amount_minor) as min_amount,
        max(cp.amount_minor) as max_amount,
        min(cp.currency) as currency,
        (array_agg(cp.prior_30d_minor order by cp.amount_minor, v.sku))[1] as prior_30d,
        ${CHEAPEST_MEASURE},
        ${EARLIEST_PREORDER}
      from commerce.current_prices cp
      join commerce.product_variants v on v.id = cp.variant_id
      where v.store_id = p.store_id and v.product_id = p.id and v.active and cp.market_code = ${marketCode}
    ) pr on pr.min_amount is not null`;

/** A card from its row: its group, picture and the price shown in the market (D109), kept in the country's own currency. */
function cardOf(row: z.output<typeof SUMMARY_ROW>, market: Market, groups: Map<string, ProductGroupView>): ProductSummary {
  // Sold only by subscription: the best subscriber's price, as "from".
  const discount = numOrNull(row.subscriber_discount);
  const vat = priceVat(row.store_audience, row.vat_rate);
  return {
    group: typeof row.group_id === "string" ? (groups.get(row.group_id) ?? null) : null,
    id: str(row.id),
    handle: str(row.handle),
    title: str(row.title),
    image: summaryImage(row),
    // Kept in the country's own currency; shown in the one chosen (D109).
    price: styled(
      discount === null
        ? priceView(shown(market, num(row.min_amount)), market.currency, orNull(numOrNull(row.prior_30d), (n) => shown(market, n)), vat, shownMeasure(row, market))
        : priceView(planPrice(shown(market, num(row.min_amount)), discount), market.currency, null, vat, shownMeasure(row, market)),
      row,
      market,
    ),
    priceVaries: discount !== null || num(row.min_amount) !== num(row.max_amount),
    audience: productAudience(row),
    preorderUntil: row.preorder_until ? str(row.preorder_until) : null,
    priceOnRequest: Boolean(row.price_on_request),
  };
}

/** Active products with a price in the market, cheapest variant first. */
export async function listProducts(storeId: string, market: Market): Promise<ProductSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG, catalogTag(storeId));
  const { code: marketCode, locale } = market;

  const rows = await typedRows(
    SUMMARY_ROW,
    sql`
    ${vatRates(storeId, marketCode)}
    select
      ${cardColumns(storeId, locale)}
    from commerce.products p
    join commerce.stores s on s.id = p.store_id
    left join commerce.product_translations tl
      on tl.product_id = p.id and tl.locale = ${locale}
    left join lateral (
      select title from commerce.product_translations
      where product_id = p.id order by locale limit 1
    ) tf on true
    ${cardJoins(storeId, locale, marketCode)}
    where p.store_id = ${storeId}::uuid and p.status = 'active' and ${OFFERED}
    order by p.created_at, p.handle
  `,
    readDb(),
  );

  const groups = await groupsFor(storeId, locale, rows.flatMap((row) => (typeof row.group_id === "string" ? [row.group_id] : [])));
  return rows.map((row) => cardOf(row, market, groups));
}

/**
 * One active product with its variants priced in the market, or null. Its description is the country's own over its language's
 * (D338), else the language's: a country whose language the product is not written in reads the description in the language it falls
 * back to, so the country's own is the one written in that language. Its search text is in the page's own language, or the fallback's.
 * It carries its published Digital Product Passport (D554), linked beside the safety details; the markets it has a price in (code
 * review FF5), as the sitemap's index has them, for its page's other languages; and its first category (code review FF7), for the
 * trail: the owner's order of categories, then the name, named in the page's language where it has its own name there, else in the
 * main language, as termTextFor() reads it. A picture's 800 px copy (bloat review step 0.33) is read from the library by its address,
 * as a card's width is. Purchase options are offered while Subscriptions is on (D178); the product is then sold once only.
 */
export async function getProduct(storeId: string, market: Market, handle: string): Promise<ProductDetail | null> {
  "use cache";
  cacheLife("hours");
  // Custom fields are read inside it (D118), so a change to a store's fields refreshes it too.
  cacheTag(CATALOG_TAG, catalogTag(storeId), fieldsTag(storeId));
  const { code: marketCode, locale } = market;

  const product = await typedRow(
    PRODUCT_ROW,
    sql`
    select
      p.id, p.handle, p.group_id::text as group_id, p.withdrawal_exclusion, p.subscription_only, p.kind, p.standard_category, p.standard_attributes, p.standard_shown, p.price_on_request,
      p.audience, p.price_words, ${STORE_AUDIENCE} as store_audience, commerce.vat_rate(${marketCode}, p.vat_category) as vat_rate,
      commerce.zero_shows_free(p.store_id, p.id) as zero_free, commerce.skips_cart(p.store_id, p.id) as skips_cart,
      coalesce(tl.title, tf.title) as title,
      coalesce(
        (select mt.description from commerce.product_market_texts mt
          where mt.product_id = p.id and mt.market_code = ${marketCode} and mt.locale = ${locale}),
        tl.description,
        (select mt.description from commerce.product_market_texts mt
          where mt.product_id = p.id and mt.market_code = ${marketCode} and mt.locale = tf.locale),
        tf.description, '') as description,
      coalesce(tl.safety_information, tf.safety_information, '') as safety_information,
      coalesce(case when tl.product_id is null then tf.seo_title else tl.seo_title end, '') as seo_title,
      coalesce(case when tl.product_id is null then tf.seo_description else tl.seo_description end, '') as seo_description,
      mf.name as mf_name, mf.postal_address as mf_postal, mf.electronic_address as mf_electronic,
      rp.name as rp_name, rp.postal_address as rp_postal, rp.electronic_address as rp_electronic,
      (select h.name from commerce.hosts h where h.store_id = p.store_id and h.id = p.host_id) as host_name,
      (select pp.id::text from commerce.product_passports pp where pp.store_id = p.store_id and pp.product_id = p.id and pp.published_at is not null) as passport_id,
      (select coalesce(json_agg(distinct cp.market_code), '[]')
        from commerce.current_prices cp join commerce.product_variants v on v.id = cp.variant_id
        where v.store_id = p.store_id and v.product_id = p.id and v.active) as markets,
      (select json_build_object('slug', t.slug, 'name', coalesce(nullif(t.texts -> ${locale} ->> 'name', ''), t.name))
        from commerce.product_terms pt join commerce.terms t on t.store_id = pt.store_id and t.id = pt.term_id
        where pt.store_id = p.store_id and pt.product_id = p.id and t.kind = 'category'
        order by t.position, t.name limit 1) as category
    from commerce.products p
    join commerce.stores s on s.id = p.store_id
    left join commerce.product_translations tl
      on tl.product_id = p.id and tl.locale = ${locale}
    left join lateral (
      select locale, title, description, safety_information, seo_title, seo_description
      from commerce.product_translations
      where product_id = p.id order by locale limit 1
    ) tf on true
    left join commerce.economic_operators mf
      on mf.store_id = p.store_id and mf.id = p.manufacturer_id
    left join commerce.economic_operators rp
      on rp.store_id = p.store_id and rp.id = p.responsible_person_id
    where p.store_id = ${storeId}::uuid and p.handle = ${handle} and p.status = 'active' and ${OFFERED}
  `,
    readDb(),
  );
  if (!product) return null;
  // A bundle's components (D322), in the page's language, each linked where its own product is offered to shoppers.
  const bundleItems = product.kind === "bundle" ? await bundleItemsOf(readDb(), storeId, String(product.id), locale) : [];

  const [media, variants, plans, fields, variantFields, storeFields, producerNumbers] = await Promise.all([
    typedRows(
      MEDIA_ROW,
      sql`
      select url, thumbnail_url, kind, source, media_url,
        (select md.medium_url from commerce.media md where md.url = product_media.url) as medium,
        coalesce(nullif(alt ->> ${locale}, ''), commerce.media_alt(url, ${locale}), '') as alt
      from commerce.product_media
      where store_id = ${storeId}::uuid and product_id = ${product.id}
      order by position
    `,
      readDb(),
    ),
    typedRows(
      VARIANT_ROW,
      sql`
      select v.id, v.sku, v.gtin, v.options, v.delivery, v.rental_period, v.image_url, v.image_thumbnail_url, ${STORE_DELIVERS} as store_delivers,
        v.measure_amount, v.measure_unit, v.measure_base, v.min_quantity, v.max_quantity, v.quantity_step,
        coalesce(commerce.media_alt(v.image_url, ${locale}), '') as image_alt,
        cp.amount_minor, cp.currency, cp.prior_30d_minor
      from commerce.product_variants v
      join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
      join commerce.current_prices cp
        on cp.variant_id = v.id and cp.market_code = ${marketCode}
      where v.store_id = ${storeId}::uuid and v.product_id = ${product.id} and v.active
      order by cp.amount_minor, v.sku
    `,
      readDb(),
    ),
    typedRows(
      SELLING_PLAN_ROW,
      sql`
      select id, variant_id, interval, interval_count, discount_percent, trial_days, min_cycles,
        coalesce((signup_fee ->> ${marketCode})::bigint, 0) as signup_fee
      from commerce.selling_plans sp
      where sp.store_id = ${storeId}::uuid and sp.product_id = ${product.id} and sp.active and ${plansOffered(sql`sp.store_id`)}
      order by sp.position, sp.created_at
    `,
      readDb(),
    ),
    shownFieldsFor(storeId, "product", str(product.id), locale, market.lang, market.slug),
    shownFieldsForVariants(storeId, str(product.id), locale, market.lang, market.slug),
    shownFieldsFor(storeId, "store", storeId, locale, market.lang, market.slug),
    shownRegistrationNumbers(readDb(), storeId, String(product.id), marketCode),
  ]);
  if (variants.length === 0) return null;
  const vat = priceVat(product.store_audience, product.vat_rate);

  const operator = (prefix: "mf" | "rp"): EconomicOperator | null =>
    product[`${prefix}_name`]
      ? {
          name: str(product[`${prefix}_name`]),
          postalAddress: str(product[`${prefix}_postal`]),
          electronicAddress: str(product[`${prefix}_electronic`]),
        }
      : null;

  const group = typeof product.group_id === "string" ? (await groupsFor(storeId, locale, [product.group_id])).get(product.group_id) ?? null : null;
  return {
    group: group ? { option: group.option, items: group.items.map((item) => ({ ...item, current: item.handle === str(product.handle) })) } : null,
    id: str(product.id),
    handle: str(product.handle),
    title: str(product.title),
    description: str(product.description),
    seoTitle: str(product.seo_title),
    seoDescription: str(product.seo_description),
    safetyInformation: str(product.safety_information),
    passportId: product.passport_id ? str(product.passport_id) : null,
    withdrawalExclusion: str(product.withdrawal_exclusion),
    images: media.map((m) => ({
      url: str(m.url),
      thumbnailUrl: str(m.thumbnail_url ?? m.url),
      ...(m.medium && m.thumbnail_url && m.thumbnail_url !== m.url ? { medium: m.medium } : {}),
      alt: str(m.alt),
      kind: m.kind === "video" || m.kind === "model" ? m.kind : "image",
      source: m.source === "upload" || m.source === "youtube" || m.source === "vimeo" ? m.source : null,
      mediaUrl: m.media_url ? str(m.media_url) : null,
    })),
    manufacturer: operator("mf"),
    responsiblePerson: operator("rp"),
    variants: variants.map((v) => ({
      id: str(v.id),
      sku: str(v.sku),
      gtin: v.gtin ? str(v.gtin) : null,
      options: (v.options ?? {}) as Record<string, string>,
      price: styled(
        priceView(shown(market, num(v.amount_minor)), market.currency, orNull(numOrNull(v.prior_30d_minor), (n) => shown(market, n)), vat, shownMeasure(v, market)),
        product,
        market,
      ),
      measure: shownMeasure(v, market),
      delivery: parseDelivery(v.delivery),
      storeDelivers: v.store_delivers,
      rentalPeriod: parseRentalPeriod(v.rental_period),
      image: v.image_url ? { url: str(v.image_url), thumbnailUrl: str(v.image_thumbnail_url ?? v.image_url), alt: str(v.image_alt) } : null,
      rule: ruleForKind(product.kind, v),
    })),
    // Subscriptions are in the country's own currency only (D109): they renew at a price kept in it.
    // An option for one variant (D911) is offered while that variant is on sale.
    plans: (isNative(market) ? plans : [])
      .filter((plan) => plan.variant_id === null || variants.some((v) => str(v.id) === plan.variant_id))
      .map((plan) => ({
      id: str(plan.id),
      variantId: plan.variant_id,
      interval: plan.interval as PlanInterval,
      intervalCount: num(plan.interval_count),
      discountPercent: num(plan.discount_percent),
      trialDays: num(plan.trial_days),
      signupFeeMinor: shown(market, num(plan.signup_fee)),
      minCycles: num(plan.min_cycles),
    })),
    // Without an option to subscribe to, it can only be bought once.
    subscriptionOnly: Boolean(product.subscription_only) && plans.length > 0,
    skipsCart: product.skips_cart === true,
    needsNativeCurrency: !isNative(market) && Boolean(product.subscription_only) && plans.length > 0,
    hostName: product.host_name ? String(product.host_name) : null,
    fields,
    variantFields,
    storeFields,
    audience: productAudience(product),
    kind:
      product.kind === "appointment" || product.kind === "stay" || product.kind === "rental" || product.kind === "gift_card" ? product.kind : "goods",
    bundleItems,
    category: product.category,
    standard: standardShown(product.standard_category, product.standard_attributes, product.standard_shown, locale),
    producerNumbers,
    priceOnRequest: Boolean(product.price_on_request),
    markets: marketCodes(product.markets),
  };
}

/** Market codes as the read gives them (a JSON list of `char(2)`, maybe padded), upper case. */
function marketCodes(value: unknown): string[] {
  return Array.isArray(value) ? value.map((code) => String(code).trim().toUpperCase()) : [];
}

/**
 * A product's standard category as its page and the feeds read it (D327): from the words kept on its row (`products.standard_shown`,
 * bloat review step 2.23), never the taxonomy's files; null for none, one the release no longer knows, or words derived from another
 * category, attributes or release, until the dispatcher derives them again.
 */
function standardShown(category: unknown, attributes: unknown, stored: unknown, locale: string): ProductDetail["standard"] {
  const kept = stored as StandardShown | null;
  if (typeof category !== "string" || !kept || !kept.paths || kept.for !== shownKey(category, attributes)) return null;
  return { id: category, path: kept.paths[taxonomyLang(locale)] ?? kept.paths.en, google: kept.google ?? null, english: kept.english ?? {} };
}

/**
 * What a shopper can buy of each variant, read through `commerce.variant_availability`, the one reader of stock (wave 3, D172): the
 * units in stock across active locations net of live checkout holds (never below zero), the variant's policy at zero and the days it
 * states for a backorder. Never cached: stock, policy and days are read on every request, so the prerendered shell never goes stale.
 * A download or a service has no stock and is `UNLIMITED`; a variant that is not the store's is absent from the map.
 */
export async function getVariantStock(storeId: string, variantIds: string[]): Promise<Map<string, VariantStock>> {
  await connection();
  return (await stockOnce(storeId, variantIds)).stock;
}

/**
 * The dates each variant's product can be bought between (D1053, `commerce.buying_dates()`), by variant: absent for a product no showroom
 * with dates lists, which is nearly every product. Read with the stock, in its one statement, so a page that asks both asks once; never
 * cached, as the stock is not: a work opens and closes on the minute.
 */
export async function getBuyingDates(storeId: string, variantIds: string[]): Promise<Map<string, BuyingDates>> {
  await connection();
  return (await stockOnce(storeId, variantIds)).dates;
}

/** Whether a product can be bought as its dates say: one with none always can. */
export const withinDates = (dates: BuyingDates | null | undefined): boolean => !dates || dates.open;

/**
 * Whether a product's dates are those of a work that may be on auction (D1055): `commerce.buying_dates()` holds such a work closed and
 * says no date, as it does a work whose every date has passed. Its asker reads `commerce.auction_state()` to know which.
 */
export const maybeOnAuction = (dates: BuyingDates | null | undefined): boolean => Boolean(dates) && !dates!.open && !dates!.opens;

/**
 * The writer of a product's dates sentence, in a language and on the store's clock (D1053). The showroom's words and `buyingSentence()`
 * are loaded here with import(), so a store without dates, which is nearly every store, loads neither (the route-load budget).
 */
export async function datesSentence(lang: string, locale: string, timeZone: string): Promise<(dates: BuyingDates) => string> {
  const [{ buyingSentence }, { showroomText }] = await Promise.all([import("@/lib/buying-dates"), import("@/lib/showroom-text")]);
  const words = showroomText(lang);
  return (dates) => buyingSentence(dates, words, locale, timeZone);
}

/** Both at once, for a caller outside a page's render (a route's handler, where nothing is shared between reads): one statement. */
export async function getStockAndDates(storeId: string, variantIds: string[]): Promise<{ stock: Map<string, VariantStock>; dates: Map<string, BuyingDates> }> {
  await connection();
  return stockOnce(storeId, variantIds);
}

const stockOnce = (storeId: string, variantIds: string[]) =>
  perRequest("variant-stock:" + storeId + ":" + [...variantIds].sort().join(","), () => stockAndDatesOf(db(), storeId, variantIds));

/**
 * The same read for a caller already in a request or a transaction (the cart, the chat agent, the WordPress routes). A drop-shipped
 * variant (D553) carries its supplier's days, when the store's own stock of it is gone.
 */
export async function variantStockOf(
  reader: Pick<ReturnType<typeof db>, "execute">,
  storeId: string,
  variantIds: readonly string[],
): Promise<Map<string, VariantStock>> {
  return (await stockAndDatesOf(reader, storeId, variantIds)).stock;
}

/** The stock of each variant and, beside it, the dates its product can be bought between: one statement, the one reader of both. */
export async function stockAndDatesOf(
  reader: Pick<ReturnType<typeof db>, "execute">,
  storeId: string,
  variantIds: readonly string[],
): Promise<{ stock: Map<string, VariantStock>; dates: Map<string, BuyingDates> }> {
  if (variantIds.length === 0) return { stock: new Map(), dates: new Map() };
  const rows = await typedRows(
    AVAILABILITY_ROW,
    sql`
    with stock as materialized (
    select va.variant_id, va.delivery, va.in_stock, va.raw_available, va.stock_policy, va.backorder_days, va.can_buy, va.preorder_until::text as preorder_until,
      (select s.dispatch_days from commerce.product_variants v
         join commerce.suppliers s on s.store_id = v.store_id and s.id = v.supplier_id and s.drop_ships
        where v.store_id = va.store_id and v.id = va.variant_id
          and not exists (select 1 from commerce.inventory_levels l
                            join commerce.inventory_locations loc on loc.store_id = l.store_id and loc.id = l.location_id and loc.active and loc.fulfils_online and loc.supplier_id is null
                           where l.store_id = va.store_id and l.variant_id = va.variant_id and l.on_hand > 0)) as supplier_days,
      (select v.product_id from commerce.product_variants v where v.store_id = va.store_id and v.id = va.variant_id) as product_id
    from commerce.variant_availability va
    where va.store_id = ${storeId}::uuid and va.variant_id in (${sql.join(
      variantIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    )
    -- The dates the products can be bought between (D1053), asked once for them all: no row for a product with none.
    select stock.variant_id, stock.delivery, stock.in_stock, stock.raw_available, stock.stock_policy, stock.backorder_days, stock.can_buy, stock.preorder_until,
      stock.supplier_days, bd.open as buy_open, bd.opens as buy_opens, bd.until as buy_until
    from stock
    left join commerce.buying_dates(${storeId}::uuid, array(select distinct product_id from stock)) bd on bd.product_id = stock.product_id
  `,
    reader,
  );
  const dates = new Map<string, BuyingDates>();
  for (const r of rows) {
    if (r.buy_open !== null && r.buy_open !== undefined) dates.set(str(r.variant_id), { open: Boolean(r.buy_open), opens: r.buy_opens ?? null, until: r.buy_until ?? null });
  }
  return { stock: stockMap(rows), dates };
}

function stockMap(rows: readonly z.infer<typeof AVAILABILITY_ROW>[]): Map<string, VariantStock> {
  return new Map(
    rows.map((r): [string, VariantStock] => {
      if (r.delivery !== "physical") return [str(r.variant_id), UNLIMITED];
      const stock = stockOf({
        in_stock: num(r.in_stock),
        raw_available: num(r.raw_available),
        stock_policy: str(r.stock_policy),
        backorder_days: r.backorder_days === null ? null : num(r.backorder_days),
        can_buy: Boolean(r.can_buy),
        preorder_until: r.preorder_until === null || r.preorder_until === undefined ? null : str(r.preorder_until),
      });
      const supplierDays = r.supplier_days === null || r.supplier_days === undefined ? null : num(r.supplier_days);
      return [str(r.variant_id), supplierDays && stock.inStock > 0 ? { ...stock, supplierDays } : stock];
    }),
  );
}

/** A summary's picture as a row has it (D336): the small copy as `url`, the large beside it when the two differ. */
function summaryImage(row: Row): ProductSummary["image"] {
  if (!row.image_url) return null;
  const image: NonNullable<ProductSummary["image"]> = { url: str(row.image_url), alt: str(row.image_alt) };
  if (row.image_large) {
    image.large = str(row.image_large);
    if (row.image_width !== null && row.image_width !== undefined) image.width = Number(row.image_width);
    if (row.image_medium) image.medium = str(row.image_medium);
  }
  return image;
}

export type GridProduct = ProductSummary & { description: string; /** Its own short text, when it has one (else a tile summarises the description). */ excerpt?: string };

/** The most product cards one read gives: a listing's pages together (`LISTING_LIMIT` times `LISTING_PAGES_MAX` in `listing.ts`). It was 48, which silently cut a longer list. */
export const GRID_PRODUCTS_MAX = 960;

/**
 * Active products with a price in the market for a content grid (D51):
 * only those in one of `categoryIds` (when given) and one of `tagIds`
 * (when given), sorted and at most `limit`. With `ids` (search results),
 * only those products, in that order. Sort `manual` is the owner's order of
 * the category or tag `orderTerm` (D319): placed products by their place,
 * then the others by when they were made.
 */
export async function listGridProducts(
  storeId: string,
  market: Market,
  filter: { categoryIds: string[]; tagIds: string[]; sort: string; limit: number; ids?: string[]; orderTerm?: string },
): Promise<GridProduct[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG, catalogTag(storeId));
  const { code: marketCode, locale } = market;

  const ids = (list: string[]) => `{${list.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).join(",")}}`;
  const given = filter.ids ? ids(filter.ids) : null;
  const orderTerm = filter.sort === "manual" && filter.orderTerm && /^[0-9a-f-]{36}$/i.test(filter.orderTerm) ? filter.orderTerm : null;
  const order = given && filter.sort === "given"
    ? sql`array_position(${given}::uuid[], p.id)`
    : orderTerm
      ? sql`${manualPlace(orderTerm)}, p.created_at, p.handle`
      : filter.sort === "oldest"
      ? sql`p.created_at, p.handle`
      : filter.sort === "title"
        ? sql`lower(coalesce(tl.title, tf.title)), p.handle`
        : filter.sort === "priceLow"
          ? sql`pr.min_amount, p.handle`
          : filter.sort === "priceHigh"
            ? sql`pr.min_amount desc, p.handle`
            : sql`p.created_at desc, p.handle`;

  const rows = await typedRows(
    SUMMARY_ROW,
    sql`
    ${vatRates(storeId, marketCode)}
    select
      ${cardColumns(storeId, locale)},
      coalesce(nullif(tl.description, ''), tf.description, '') as description,
      coalesce(nullif(tl.excerpt, ''), tf.excerpt, '') as excerpt
    from commerce.products p
    join commerce.stores s on s.id = p.store_id
    left join commerce.product_translations tl
      on tl.product_id = p.id and tl.locale = ${locale}
    left join lateral (
      select title, description, excerpt from commerce.product_translations
      where product_id = p.id order by locale limit 1
    ) tf on true
    ${cardJoins(storeId, locale, marketCode)}
    where p.store_id = ${storeId}::uuid and p.status = 'active' and ${OFFERED}
      and ${inTerms(filter.categoryIds)}
      and ${inTerms(filter.tagIds)}
      and ${given ? sql`p.id = any(${given}::uuid[])` : sql`true`}
    order by ${order}
    limit ${Math.max(1, Math.min(GRID_PRODUCTS_MAX, filter.limit))}
  `,
    readDb(),
  );

  const groups = await groupsFor(storeId, locale, rows.flatMap((row) => (typeof row.group_id === "string" ? [row.group_id] : [])));
  return rows.map((row) => ({ ...cardOf(row, market, groups), description: str(row.description), excerpt: str(row.excerpt) }));
}
