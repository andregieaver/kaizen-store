import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { addDays, customPeriod, todayIn } from "@/lib/analytics-period";
import { lockKind, LOCK_KEYS } from "@/lib/content-lock";
import { conversionFactor } from "@/lib/currency";
import { lockLine, type LockLineWords, type LockResult } from "@/lib/lock-results";
import { mainCurrency } from "@/lib/markets";
import type { PageType } from "@/lib/page-content";

import { PAID, soldIn } from "./analytics-sql";
import { owned } from "./owned";
import type { Store } from "./stores";
import { col, typedRows } from "./typed-rows";

/** The days a lock's results are counted over: the last 30, today included, on the owner's clock. */
export const LOCK_RESULT_DAYS = 30;

/** Ids go into an array literal: only uuids. */
const UUIDS = z.array(z.uuid());

const pageRow = z.object({ id: col.uuid, lock_keys: z.array(z.enum(LOCK_KEYS)), opened: col.int, free: col.int, pass: col.textOrNull });
const saleRow = z.object({ product_id: col.uuid, currency: col.currency, sold: col.int, gross: col.minor });

/**
 * Each published locked page or article of an owner's (a store, or Kaizena Flow's own site with `store` null) with what it brought in over
 * the last 30 days, by page id: for the Pages and Articles lists, the page's *Who may read it* card and the AI manager's `list_pages`.
 * `ids` narrows it to those pages. Two statements, the second only where a page sells a pass (stores only, D981).
 */
export async function lockResults(store: Store | null, type: PageType, ids?: readonly string[]): Promise<Record<string, LockResult>> {
  const zone = store?.timeZone || PLATFORM_TIME_ZONE;
  const wanted = ids?.filter((id) => UUIDS.safeParse([id]).success);
  if (wanted?.length === 0) return {};
  const pages = await typedRows(
    pageRow,
    sql`
      select p.id, p.lock_keys,
        coalesce(u.opened, 0)::int as opened, coalesce(u.free, 0)::int as free,
        case when p.lock_keys @> '["pass"]'::jsonb then jsonb_path_query_first(p.published -> 'rows', '$[*].gate.pass') #>> '{}' end as pass
      from commerce.pages p
      left join lateral (
        select sum(u.unlocks) as opened, sum(u.free_reads) as free from commerce.page_unlocks u
        where u.page_id = p.id and u.day > (now() at time zone ${zone})::date - ${LOCK_RESULT_DAYS}::int
      ) u on true
      where ${owned(store?.id ?? null, sql`p.store_id`)} and p.type = ${type} and p.lock_keys is not null
        ${wanted ? sql`and p.id = any(${`{${wanted.join(",")}}`}::uuid[])` : sql``}
    `,
  );
  const passes = store ? pages.filter((p) => p.lock_keys.includes("pass") && p.pass && UUIDS.safeParse([p.pass]).success).map((p) => p.pass!) : [];
  const sales = store && passes.length > 0 ? await passSales(store, passes) : new Map<string, { sold: number; earned: LockResult["earned"] }>();
  const results: Record<string, LockResult> = {};
  for (const page of pages) {
    const kind = lockKind({ keys: page.lock_keys });
    const sale = kind === "pass" && page.pass ? sales.get(page.pass) : undefined;
    results[page.id] = { kind, opened: page.opened, sold: sale?.sold ?? 0, earned: sale?.earned ?? null, free: page.free };
  }
  return results;
}

/**
 * A published locked page's line for its *Who may read it* card in the builder (D988), in the admin's words: "Pay to read · 12 sold for 588 kr
 * in 30 days". Null for a page with no lock on the site; the line is the site's lock, whatever its draft now says. The words are the
 * caller's (`website.list.lock`): the AI manager reaches this module, and the admin's words stay out of its routes.
 */
export async function lockLineFor(store: Store | null, type: PageType, pageId: string, words: LockLineWords, locale: string): Promise<string | null> {
  const result = (await lockResults(store, type, [pageId]))[pageId];
  return result ? lockLine(result, words, locale) : null;
}

/** A locked page as the AI manager's `list_pages` gives it (D988): its key (`pay` as `edit_page` names it) and its last 30 days. */
export function lockForTool(result: LockResult, money: (minor: number, currency: string) => string) {
  return {
    key: result.kind === "pass" ? ("pay" as const) : result.kind,
    opened_30_days: result.opened,
    ...(result.free > 0 && { free_30_days: result.free }),
    ...(result.kind === "pass" && { sold_30_days: result.sold, ...(result.earned && { earned_30_days: money(result.earned.minor, result.earned.currency) }) }),
  };
}

/** The passes' paid orders in the last 30 days, not refunded in full, and their lines' total with VAT in the main currency, by product. */
async function passSales(store: Store, productIds: readonly string[]): Promise<Map<string, { sold: number; earned: LockResult["earned"] }>> {
  // Who holds a pass reads the same refund rule; loaded here, for a store with a paid page, so the AI manager's routes do not carry it.
  const { NOT_REFUNDED } = await import("./content-lock");
  const today = todayIn(new Date(), store.timeZone);
  const period = customPeriod(addDays(today, 1 - LOCK_RESULT_DAYS), today);
  const rows = await typedRows(
    saleRow,
    sql`
      select v.product_id, o.currency, count(distinct o.id)::int as sold, coalesce(sum(ol.total_minor), 0)::bigint as gross
      from commerce.orders o
      join commerce.order_lines ol on ol.store_id = o.store_id and ol.order_id = o.id
      join commerce.product_variants v on v.store_id = ol.store_id and v.id = ol.variant_id
      where o.store_id = ${store.id}::uuid and ${PAID} and ${soldIn(store, period)} and ${NOT_REFUNDED}
        and v.product_id = any(${`{${productIds.join(",")}}`}::uuid[])
      group by v.product_id, o.currency
    `,
  );
  const main = mainCurrency(store);
  const out = new Map<string, { sold: number; earned: LockResult["earned"]; missingRate: boolean }>();
  for (const row of rows) {
    const now = out.get(row.product_id) ?? { sold: 0, earned: { minor: 0, currency: main }, missingRate: false };
    const rate = conversionFactor(row.currency, main, store.localization.rates);
    now.sold += row.sold;
    if (rate && now.earned) now.earned = { minor: now.earned.minor + Math.round(row.gross * rate.factor), currency: main };
    else now.missingRate = true;
    out.set(row.product_id, now);
  }
  return new Map([...out].map(([id, { sold, earned, missingRate }]) => [id, { sold, earned: missingRate || !earned?.minor ? null : earned }]));
}
