import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { ADVENT_DAYS, ADVENT_PERCENT_MAX } from "@/lib/advent";
import { adventStart, doorDate } from "@/lib/advent-days";
import { fillWords } from "@/lib/admin-fill";
import type { AdventSettingsMessages } from "@/lib/admin-messages/advent-settings.en";
import { formatMoney } from "@/lib/money";
import { addCalendarDays, todayIn } from "@/lib/work-dates";

import type { Membership } from "./auth";
import { deleteCampaign, getCampaign, saveCampaign } from "./campaigns";
import { GRID_PRODUCTS_MAX, listGridProducts } from "./catalog";
import { owned } from "./owned";
import { col, typedRows } from "./typed-rows";

/** A product the builder can put behind a door: its title, small picture and price in the store's first country. */
export type AdventChoice = { id: string; title: string; picture: string | null; price: string };

/**
 * What the calendar's settings open with: the store's products, each door's day price (its campaign's percent), whether it may set them, and
 * the settings' words in the member's language (not handed down with the builder's, so the editor's first load stays light). A refusal or a
 * failure has no words, only its line (`problem`).
 */
export type AdventChoices = { products: AdventChoice[]; percents: Record<string, number>; canPrice: boolean; words?: AdventSettingsMessages; problem?: string };

const percentRow = z.object({ id: col.uuid, percent: col.int });

/**
 * The calendar's settings' lists (D928): the store's products for sale in its first country, by name, and the percent of each campaign
 * the calendar's doors name that is still one of the store's percentage campaigns.
 */
export async function adventChoices(
  member: Membership,
  campaignIds: readonly string[],
  canPrice: boolean,
  words: AdventSettingsMessages,
): Promise<AdventChoices> {
  const { store } = member;
  const market = store.markets[0];
  if (!market) return { products: [], percents: {}, canPrice, words };
  const ids = campaignIds.filter((id) => z.uuid().safeParse(id).success).slice(0, ADVENT_DAYS);
  const [cards, percents] = await Promise.all([
    listGridProducts(store.id, market, { categoryIds: [], tagIds: [], sort: "title", limit: GRID_PRODUCTS_MAX }),
    ids.length > 0
      ? typedRows(percentRow, sql`select id, percent from commerce.campaigns where ${owned(store.id)} and kind = 'percent' and id = any(${`{${ids.join(",")}}`}::uuid[])`)
      : Promise.resolve([]),
  ]);
  return {
    products: cards
      .filter((card) => !card.priceOnRequest)
      .map((card) => ({
        id: card.id,
        title: card.title,
        picture: card.image?.url ?? null,
        price: formatMoney(card.price.amountMinor, card.price.currency, market.locale, market.priceStyle),
      })),
    percents: Object.fromEntries(percents.map((row) => [row.id, row.percent])),
    canPrice,
    words,
  };
}

/** One door's day price as the builder asks for it: its product, the percent off (none takes the day price away) and its campaign so far. */
const adventPriceAsk = z.object({
  door: z.number().int().min(1).max(ADVENT_DAYS),
  productId: z.uuid().nullable(),
  percent: z.number().int().min(1).max(ADVENT_PERCENT_MAX).nullable(),
  campaignId: z.uuid().optional(),
});

export type AdventPricesAnswer =
  | { ok: true; message: string; doors: { door: number; campaignId: string | null }[] }
  | { ok: false; problems: string[] };

/**
 * Saves a calendar's day prices (D928) as the store's campaigns, one a door: a percentage off its product, for everyone, from midnight
 * on the door's day to midnight after it in the store's time zone, so the cart takes it off exactly while the door is today's. A door
 * whose day price was taken away, or that lost its product, has its campaign deleted. The answer is each door's campaign, which the
 * builder writes into the calendar (the page is saved as ever).
 */
export async function saveAdventPrices(
  member: Membership,
  start: string | null,
  input: unknown,
  words: AdventSettingsMessages,
): Promise<AdventPricesAnswer> {
  const parsed = z.array(adventPriceAsk).max(ADVENT_DAYS).safeParse(input);
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
  const first = adventStart(start ?? undefined, todayIn(member.store.timeZone));
  const doors: { door: number; campaignId: string | null }[] = [];
  const problems: string[] = [];
  let priced = 0;
  for (const ask of parsed.data) {
    // A campaign the owner deleted under Campaigns is made afresh.
    const kept = ask.campaignId && (await getCampaign(member.store.id, ask.campaignId)) ? ask.campaignId : null;
    if (!ask.productId || ask.percent === null) {
      if (kept) await deleteCampaign(member, kept);
      doors.push({ door: ask.door, campaignId: null });
      continue;
    }
    const day = doorDate(first, ask.door);
    const result = await saveCampaign(member, kept, {
      name: fillWords(words.campaignName, { door: ask.door }),
      kind: "percent",
      percent: ask.percent,
      scope: "some",
      productIds: [ask.productId],
      markets: [],
      stacks: false,
      combinesWithCodes: true,
      // Store-local times (`storeLocalTime()`): the door's day, midnight to midnight.
      startsAt: `${day}T00:00`,
      endsAt: `${addCalendarDays(day, 1)}T00:00`,
      active: true,
    });
    if (!result.ok) {
      problems.push(...result.problems);
      doors.push({ door: ask.door, campaignId: kept });
      continue;
    }
    priced++;
    doors.push({ door: ask.door, campaignId: result.id ?? kept });
  }
  if (problems.length > 0) return { ok: false, problems: [...new Set(problems)] };
  return { ok: true, message: priced > 0 ? fillWords(words.saved, { count: priced }) : words.savedNone, doors };
}
