import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { ADVENT_DAYS, doorShows, dayPriceMinor, type AdventAnswer, type AdventDayPrice, type AdventDoorFact } from "@/lib/advent";
import { adventDay, adventStart, doorDate } from "@/lib/advent-days";
import { formatMoney } from "@/lib/money";
import { shown, type Market } from "@/lib/markets";
import { pageBlocks, type AdventBlock, type PageType } from "@/lib/page-content";
import { marketPath } from "@/lib/paths";
import { startOfDay, todayIn } from "@/lib/work-dates";

import { listGridProducts } from "./catalog";
import { owned } from "./owned";
import { publishedPageById } from "./page-reads";
import type { Store } from "./stores";
import { tileFacts } from "./shop-tiles";
import { col, typedRows } from "./typed-rows";

/** The kinds of page a calendar is read from: a page or an article of the store's. */
export const ADVENT_PAGE_TYPES = ["page", "article"] as const satisfies readonly PageType[];

/** A calendar on a store's published page, by the page's and the block's ids; null when the page or the block is not there. */
export async function publishedAdvent(storeId: string, pageId: string, blockId: string, type: (typeof ADVENT_PAGE_TYPES)[number]): Promise<AdventBlock | null> {
  const page = await publishedPageById(storeId, pageId, type);
  if (!page) return null;
  const block = pageBlocks(page.content).find((b) => b.id === blockId);
  return block?.type === "advent" ? block : null;
}

const campaignRow = z.object({
  id: col.uuid,
  percent: col.int,
  product_ids: z.array(z.string()),
  markets: z.array(z.string()),
  starts_at: col.timestampOrNull,
  ends_at: col.timestampOrNull,
});

const lowestRow = z.object({
  amount_minor: col.minor,
  lowest: col.minorOrNull,
});

/**
 * Today's door's day price: its campaign while it is active, a plain percentage for everyone (no customer group or segment), running now,
 * in this market and still for this product; else null, so a price the cart would not charge is never shown. The reduction is measured
 * against the lowest price of the 30 days before the door opened (`commerce.prior_price()`), as an advertised reduction must be.
 */
async function dayPriceOf(
  storeId: string,
  market: Market,
  door: { productId: string; campaignId: string },
  shownMinor: number,
  opensAt: Date,
  closesAt: Date,
  now: Date,
): Promise<AdventDayPrice | null> {
  const [campaign] = await typedRows(
    campaignRow,
    sql`
      select id, percent, product_ids, markets, starts_at, ends_at from commerce.campaigns
      where ${owned(storeId)} and id = ${door.campaignId}::uuid and active and kind = 'percent'
        and tier_ids = '[]'::jsonb and segment_id is null
        and (starts_at is null or starts_at <= ${now.toISOString()}::timestamptz)
        and (ends_at is null or ends_at > ${now.toISOString()}::timestamptz)
    `,
  );
  if (!campaign || !campaign.product_ids.includes(door.productId)) return null;
  if (campaign.markets.length > 0 && !campaign.markets.includes(market.code)) return null;
  const [cheapest] = await typedRows(
    lowestRow,
    sql`
      select cp.amount_minor, commerce.prior_price(v.id, ${market.code}, ${opensAt.toISOString()}::timestamptz) as lowest
      from commerce.current_prices cp
      join commerce.product_variants v on v.id = cp.variant_id and v.active
      where v.store_id = ${storeId}::uuid and v.product_id = ${door.productId}::uuid and cp.market_code = ${market.code}
      order by cp.amount_minor, v.sku limit 1
    `,
  );
  const style = market.priceStyle;
  const now$ = dayPriceMinor(shownMinor, campaign.percent);
  // The 30-day lowest in the shown currency; only a higher one is a reduction to tell, measured against it.
  const lowest = cheapest?.lowest != null ? shown(market, cheapest.lowest) : null;
  const reference = lowest !== null && lowest > now$ ? lowest : null;
  return {
    now: formatMoney(now$, market.currency, market.locale, style),
    lowest: reference === null ? null : formatMoney(reference, market.currency, market.locale, style),
    percent: reference === null ? null : Math.round((1 - now$ / reference) * 100) || null,
    // The campaign's own end; one the owner left open ends with the door's day as far as the calendar tells.
    ends: campaign.ends_at && Date.parse(campaign.ends_at) < closesAt.getTime() ? campaign.ends_at : closesAt.toISOString(),
  };
}

/**
 * What a calendar's open doors hold today (D928): today's door counted in the store's time zone from the calendar's first day, and for
 * each door from the first to today's its product (title, picture, price in the market, stock and what Add to cart needs) or, without one,
 * a greeting. Doors still to come are never read, so their products cannot be seen before their day. Today's door adds its day price.
 */
export async function adventAnswer(store: Pick<Store, "id" | "slug" | "timeZone" | "quantityPicker">, market: Market, block: AdventBlock, now = new Date()): Promise<AdventAnswer> {
  const today = todayIn(store.timeZone, now);
  const start = adventStart(block.start, today);
  const day = adventDay(start, today);
  const next = day < ADVENT_DAYS ? startOfDay(doorDate(start, Math.max(1, day + 1)), store.timeZone).toISOString() : null;
  const buttons = store.quantityPicker !== "box";
  const open = block.doors.flatMap((door, index) => (doorShows(index + 1, day) ? [{ day: index + 1, ...door }] : []));
  const ids = [...new Set(open.flatMap((door) => (door.productId ? [door.productId] : [])))];
  const [cards, facts] = await Promise.all([
    ids.length > 0 ? listGridProducts(store.id, market, { categoryIds: [], tagIds: [], ids, sort: "given", limit: ids.length }) : Promise.resolve([]),
    ids.length > 0 ? tileFacts(store.id, market, ids, buttons) : Promise.resolve(null),
  ]);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const doors: Record<string, AdventDoorFact> = {};
  for (const door of open) {
    const card = door.productId ? byId.get(door.productId) : undefined;
    // A door without a product, or whose product is no longer sold here, opens on a greeting.
    if (!card || card.priceOnRequest) {
      doors[door.day] = { kind: "greeting" };
      continue;
    }
    const fact = facts?.facts[card.id];
    const opensAt = startOfDay(doorDate(start, door.day), store.timeZone);
    const closesAt = startOfDay(doorDate(start, door.day + 1), store.timeZone);
    const dayPrice =
      door.day === day && door.campaignId && !card.priceVaries
        ? await dayPriceOf(store.id, market, { productId: card.id, campaignId: door.campaignId }, card.price.amountMinor, opensAt, closesAt, now)
        : null;
    doors[door.day] = {
      kind: "product",
      title: card.title,
      href: marketPath(store.slug, market.slug, `/p/${card.handle}`),
      // The 800 px copy where the library has one: the reveal draws the picture larger than a card.
      image: card.image ? { url: card.image.medium ?? card.image.url, alt: card.image.alt } : null,
      price: formatMoney(card.price.amountMinor, card.price.currency, market.locale, market.priceStyle),
      from: card.priceVaries,
      dayPrice,
      priced: Boolean(door.campaignId),
      stock: fact?.stock ?? null,
      buy: fact?.buy ?? null,
    };
  }
  return { start, day, next, doors, buttons };
}
