import { connection } from "next/server";

import { storeExtensionOn } from "@/lib/extensions";
import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";
import { ADVENT_PAGE_TYPES, adventAnswer, publishedAdvent } from "@/server/advent";
import { lockedOut } from "@/server/private-mode";
import { resolveSellingShop } from "@/server/shop";

const isPageType = (value: string): value is (typeof ADVENT_PAGE_TYPES)[number] => (ADVENT_PAGE_TYPES as readonly string[]).includes(value);

/**
 * What a Christmas calendar's open doors hold (D928): `?store=&market=&page=&block=` (and `type=article` for an article) answers today's
 * door in the store's time zone and, for each door up to it, its product with its price in the market, stock and what Add to cart needs,
 * or a greeting. The calendar is read from the published page itself, so the browser cannot ask for a door before its day. Never cached:
 * stock and the day's price never are; no cookie is read or set. A website (the online shop off) and a private store's locked page answer
 * nothing, and so does a calendar of an account without the Christmas calendar extension (D1065).
 */
export async function GET(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "The calendar is for the site's own pages.");
  const url = new URL(request.url);
  const store = url.searchParams.get("store") ?? "";
  const market = url.searchParams.get("market") ?? "";
  const page = url.searchParams.get("page") ?? "";
  const block = url.searchParams.get("block") ?? "";
  const type = url.searchParams.get("type") ?? "page";
  if (!(store && market && page && block) || !isPageType(type)) return fail(400, "Name the store, the market, the page and the calendar.");
  const shop = await resolveSellingShop(store, market);
  if (!shop || (await lockedOut(shop.store))) return fail(404, "No such store.");
  // The doors answer only while the account has the Christmas calendar extension (D1065).
  if (!storeExtensionOn(shop.store, "advent")) return fail(404, "No such calendar.");
  const advent = await publishedAdvent(shop.store.id, page, block, type);
  if (!advent) return fail(404, "No such calendar.");
  const answer = await adventAnswer(shop.store, shop.market, advent);
  return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
}
