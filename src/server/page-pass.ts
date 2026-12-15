import "server-only";

import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { articlePath, blogOfArticle } from "@/lib/blogs";
import type { PagePass, PassInput } from "@/lib/content-lock";
import { catalogTag } from "@/lib/cache-tags";
import type { Market } from "@/lib/markets";
import type { PaidPlace } from "@/lib/paid-reads";
import { minorUnitDigits } from "@/lib/money";

import { storeBlogs } from "./blogs";
import { log } from "./log";
import { convertedSql } from "./product-conditions";
import { refreshTag } from "./refresh";
import type { Store } from "./stores";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A page's pass (D981, `docs/locked-content.md`): the hidden product a paid lock sells, one locked page or article bought once. Made and priced
 * here alone, from the price typed in the page's *Who may read it* (never in the product editor, an import or the bulk editor, which leave the
 * kind out): a product of the kind `pass` with one digital variant (one a cart), its price in each country the store keeps prices in through
 * `commerce.set_price`, so VAT by country, the invoice, refunds and the withdrawal consent are a sale's like any other. A country whose price
 * is not typed takes the store's price rule for it (D335), else the main country's price where the currency is the same, else none (the page
 * is not sold there). `download_days` is how long the page stays open after payment; null is for good.
 */

/** The most days a pass may last: ten years. */
export const PASS_DAYS_MAX = 3650;
/** The most a pass may cost: 100,000 of a currency's units. */
const PASS_MAX_UNITS = 100_000;
/** The longest title a pass takes from its page. */
const PASS_TITLE_MAX = 200;
/** Stripe's code for electronically supplied services, which a page read online is. */
const PASS_TAX_CODE = "txcd_10000000";

const PRICE_ROW = z.object({ market_code: col.text, amount_minor: col.minor, derived: col.bool });

/** A store's pass as its lock's field shows it, or null when the id is not one of the store's passes. */
export async function readPagePass(storeId: string, productId: string): Promise<PagePass | null> {
  const product = await typedRow(
    z.object({ days: col.int.nullable(), variant_id: col.uuid.nullable() }),
    sql`select p.download_days as days,
          (select v.id from commerce.product_variants v where v.store_id = p.store_id and v.product_id = p.id order by v.created_at limit 1) as variant_id
        from commerce.products p where p.store_id = ${storeId}::uuid and p.id = ${productId}::uuid and p.kind = 'pass'`,
  );
  if (!product) return null;
  const prices = product.variant_id ? await currentPrices(storeId, product.variant_id) : [];
  return {
    productId,
    days: product.days,
    prices: Object.fromEntries(prices.map((row) => [row.market_code, { minor: row.amount_minor, derived: row.derived }])),
  };
}

async function currentPrices(storeId: string, variantId: string, runner: Pick<ReturnType<typeof db>, "execute"> = db()) {
  return typedRows(
    PRICE_ROW,
    sql`select market_code, amount_minor, derived from commerce.prices
        where store_id = ${storeId}::uuid and variant_id = ${variantId}::uuid and valid_to is null`,
    runner,
  );
}

/** The countries whose prices the store's price rules work out (D335): a pass follows them there unless a price is typed. */
export async function ruledMarkets(storeId: string): Promise<string[]> {
  const { marketPriceRules } = await import("./market-prices");
  return (await marketPriceRules(storeId)).map((rule) => rule.market);
}

/** What is wrong with a pass as sent, in the owner's words, or null. */
export function passProblem(store: Pick<Store, "keptMarkets">, input: PassInput): string | null {
  const main = store.keptMarkets[0];
  if (!main) return "Choose a country to sell in first (Settings > Markets).";
  const first = input.prices[main.code];
  if (first === null || first === undefined || first <= 0) return `Give the page its price in ${main.name}.`;
  for (const market of store.keptMarkets) {
    const minor = input.prices[market.code];
    if (minor === null || minor === undefined) continue;
    if (!Number.isSafeInteger(minor) || minor <= 0) return `The price in ${market.name} is not a price.`;
    if (minor > PASS_MAX_UNITS * 10 ** minorUnitDigits(market.nativeCurrency)) return `A page costs at most ${PASS_MAX_UNITS.toLocaleString("en")} ${market.nativeCurrency}.`;
  }
  if (input.days !== null && (!Number.isInteger(input.days) || input.days < 1 || input.days > PASS_DAYS_MAX)) {
    return `A page stays open for 1 to ${PASS_DAYS_MAX} days, or for good.`;
  }
  return null;
}

/**
 * Makes or changes a store's pass, in one transaction: the product, its variant, its title in the page's language, its days and its price in
 * each country, then puts it on sale. The price is live at once, on the published page too (the lock's field says so). Returns the pass as the
 * field shows it.
 */
export async function savePagePass(
  store: Store,
  input: PassInput,
  actor: { id: string } | null,
): Promise<{ ok: true; pass: PagePass } | { ok: false; problem: string }> {
  const problem = passProblem(store, input);
  if (problem) return { ok: false, problem };
  const title = input.title.trim().slice(0, PASS_TITLE_MAX) || "Page";
  // The writer's modules are loaded by a save only: a page that sells its pass reads this module for its price.
  const [{ auditProductSave, productSnapshot }, { deriveForProducts, marketPriceRules }] = await Promise.all([import("./product-audit"), import("./market-prices")]);
  // The activity log's entries are the product editor's (`product.created`, `product.updated`, a `product.price_changed` for each price):
  // read around the save, as `saveProduct()` reads them.
  const before = actor && input.productId ? await productSnapshot(store.id, input.productId, input.locale) : null;
  const main = store.keptMarkets[0]!;
  const mainPrice = input.prices[main.code]!;
  const ruled = new Set((await marketPriceRules(store.id)).map((rule) => rule.market));
  const productId = await db().transaction(async (tx) => {
    let id = input.productId;
    let variantId: string | null = null;
    if (id) {
      const row = await typedRow(
        z.object({ variant_id: col.uuid.nullable() }),
        sql`select (select v.id from commerce.product_variants v where v.store_id = p.store_id and v.product_id = p.id order by v.created_at limit 1) as variant_id
            from commerce.products p where p.store_id = ${store.id}::uuid and p.id = ${id}::uuid and p.kind = 'pass'`,
        tx,
      );
      if (!row?.variant_id) return null;
      variantId = row.variant_id;
      await tx.execute(sql`update commerce.products set download_days = ${input.days}, updated_at = now() where store_id = ${store.id}::uuid and id = ${id}::uuid`);
    } else {
      const key = randomBytes(6).toString("hex");
      const made = await typedRow(
        z.object({ id: col.uuid }),
        sql`insert into commerce.products (store_id, handle, tax_code, kind, delivery, skip_cart, download_days)
            values (${store.id}::uuid, ${`pass-${key}`}, ${PASS_TAX_CODE}, 'pass', 'digital', true, ${input.days})
            returning id`,
        tx,
      );
      id = made!.id;
      const variant = await typedRow(
        z.object({ id: col.uuid }),
        sql`insert into commerce.product_variants (store_id, product_id, sku, delivery, max_quantity)
            values (${store.id}::uuid, ${id}::uuid, ${`PASS-${key.toUpperCase()}`}, 'digital', 1)
            returning id`,
        tx,
      );
      variantId = variant!.id;
    }
    await tx.execute(sql`
      insert into commerce.product_translations (store_id, product_id, locale, title)
      values (${store.id}::uuid, ${id}::uuid, ${input.locale}, ${title})
      on conflict (product_id, locale) do update set title = excluded.title
    `);
    const current = new Map((await currentPrices(store.id, variantId, tx)).map((row) => [row.market_code, row]));
    for (const market of store.keptMarkets) {
      const typed = input.prices[market.code] ?? null;
      const now = current.get(market.code);
      if (typed !== null || (!ruled.has(market.code) && market.nativeCurrency === main.nativeCurrency)) {
        // Typed here, or the main country's price where the currency is the same and no rule prices it: kept as typed.
        const minor = typed ?? mainPrice;
        if (now?.amount_minor !== minor) await tx.execute(sql`select commerce.set_price(${variantId}::uuid, ${market.code}, ${minor})`);
        await tx.execute(sql`
          update commerce.prices set derived = false
          where store_id = ${store.id}::uuid and variant_id = ${variantId}::uuid and market_code = ${market.code} and valid_to is null and derived
        `);
      } else if (ruled.has(market.code)) {
        // The rule's: marked so, and worked out again below.
        await tx.execute(sql`
          update commerce.prices set derived = true
          where store_id = ${store.id}::uuid and variant_id = ${variantId}::uuid and market_code = ${market.code} and valid_to is null and not derived
        `);
      } else if (now) {
        // No price: the page is not sold there.
        await tx.execute(sql`
          update commerce.prices set valid_to = now()
          where store_id = ${store.id}::uuid and variant_id = ${variantId}::uuid and market_code = ${market.code} and valid_to is null
        `);
      }
    }
    await deriveForProducts(tx, store.id, { productIds: [id] });
    await tx.execute(sql`update commerce.products set status = 'active' where store_id = ${store.id}::uuid and id = ${id}::uuid and status <> 'active'`);
    return id;
  });
  if (!productId) return { ok: false, problem: "That pass is not this store's. Reload the page and try again." };
  refreshTag(catalogTag(store.id));
  if (actor) await auditProductSave({ accountId: actor.id, storeId: store.id }, productId, before, await productSnapshot(store.id, productId, input.locale));
  log("info", "page.pass_saved", { store: store.id, product: productId, made: input.productId === null });
  const pass = await readPagePass(store.id, productId);
  return pass ? { ok: true, pass } : { ok: false, problem: "That did not work. Try again." };
}

/**
 * A pass's price in a market, as its gate shows it (in the currency shown, with VAT), and its days; null where it is not sold. Read in the
 * pay box's own `<Suspense>` hole, which arrives with the locked rows' (read for each request anyway: it reads the reader's session), and for
 * a purchase: not cached on its own, which would add a server reference to the manifest (`scripts/route-budget.json`).
 */
export async function passPriceIn(
  storeId: string,
  productId: string,
  market: Pick<Market, "code" | "currency" | "conversion">,
): Promise<{ minor: number; currency: string; days: number | null; variantId: string } | null> {
  const row = await typedRow(
    z.object({ minor: col.minor, days: col.int.nullable(), variant_id: col.uuid }),
    sql`select ${convertedSql(sql`cp.amount_minor`, market)} as minor, p.download_days as days, v.id as variant_id
        from commerce.products p
        join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
        join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = ${market.code}
        where p.store_id = ${storeId}::uuid and p.id = ${productId}::uuid and p.kind = 'pass' and p.status = 'active'
        order by v.created_at limit 1`,
  );
  return row ? { minor: row.minor, currency: market.currency, days: row.days, variantId: row.variant_id } : null;
}

const BUY_FORM = z.union([
  z.object({ store: z.string().max(100), market: z.string().max(40), page: z.uuid() }),
  z.object({ store: z.string().max(100), market: z.string().max(40), course: z.uuid() }),
]);

/**
 * *Pay* on a paid page's gate (D981), or *Buy the course* on a paid course's (D998), a plain form posted to `/api/unlock`, so it works before
 * any script and adds no server action: the pass the page's published lock (or the published course's gate) sells, never one the form names,
 * goes in the cart, one, and the reader goes straight to payment (`startDirect()`, D915), the consent said beside the button that was pressed;
 * or to the cart, where the basket asks anything more. Returns where to go next.
 */
export async function buyPass(form: FormData, origin: string): Promise<string> {
  const field = (key: string) => form.get(key) ?? undefined;
  const parsed = BUY_FORM.safeParse({ store: field("store"), market: field("market"), ...(form.has("course") ? { course: field("course") } : { page: field("page") }) });
  if (!parsed.success) return "/";
  const [{ resolveCoursePassShop, resolveSellingShop }, { courseLock, publishedLock }, { changeLine, keepOnlyLine }, direct, { marketPath, storeOrigin }] = await Promise.all([
    import("./shop"),
    import("./content-unlock"),
    import("./cart"),
    import("./direct-start"),
    import("@/lib/paths"),
  ]);
  const data = parsed.data;
  const place: PaidPlace = "course" in data ? { course: data.course } : { page: data.page };
  // A course's pass is bought from a workspace's course site too (D1008), which has no cart: what payment cannot start for goes back to the
  // course, and its buyer pays on Stripe's own page.
  const shop = "course" in place ? await resolveCoursePassShop(data.store, data.market) : await resolveSellingShop(data.store, data.market);
  if (!shop) return "/";
  const course = shop.store.workspace && "course" in place ? await coursePath(shop.store.id, place.course) : null;
  const cart = marketPath(shop.store.slug, shop.market.slug, course ?? "/cart");
  const leaveTo = course ? `${storeOrigin(shop.store.slug) ?? origin}${cart}` : undefined;
  const lock = "course" in place ? await courseLock(shop.store.id, place.course) : await publishedLock(shop.store.id, place.page);
  const passId = lock?.gate.keys.includes("pass") ? lock.gate.pass : undefined;
  const pass = passId ? await passPriceIn(shop.store.id, passId, shop.market) : null;
  if (!pass) return cart;
  if (course) await keepOnlyLine({ storeId: shop.store.id, market: shop.market }, pass.variantId);
  const chosen = await changeLine({ storeId: shop.store.id, market: shop.market }, pass.variantId, 1, "set");
  if (chosen.outcome !== "added") return cart;
  // Paid, Stripe sends the reader back to the page or the course, opened for their browser (D994).
  return (await direct.startDirect(shop.store, shop.market, origin, direct.shownWith(form), place, leaveTo)) ?? cart;
}

/** A published course's address after the market (`/courses/{slug}`), else its list's. */
async function coursePath(storeId: string, courseId: string): Promise<string> {
  const row = await typedRow(
    z.object({ slug: col.text }),
    sql`select slug from commerce.courses where store_id = ${storeId}::uuid and id = ${courseId}::uuid and status = 'published'`,
  );
  return row ? `/courses/${row.slug}` : "/courses";
}

/** A page or a course an order's pass opens, for its order page: the course's words are loaded only for an order that bought one. */
export type OrderPass = { id: string; title: string; path: string; course: boolean };

/**
 * An order's passes (D981), for its order page: the variants of its pass lines (no download, so its *Downloads* leaves them out), and the pages
 * they open, for its *Read the page*: each pass's page or article as published, at its address under the order's market; and the published
 * courses whose gate sells one (D998), for *Take the course*. A page or course whose lock no longer sells that pass is left out.
 */
export async function orderPasses(storeId: string, orderId: string): Promise<{ variantIds: string[]; pages: OrderPass[] }> {
  const lines = await typedRows(
    z.object({ variant_id: col.uuid, product_id: col.uuid }),
    sql`select distinct l.variant_id, p.id as product_id
        from commerce.order_lines l
        join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
        join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.kind = 'pass'
        where l.store_id = ${storeId}::uuid and l.order_id = ${orderId}::uuid`,
  );
  if (lines.length === 0) return { variantIds: [], pages: [] };
  const passes = `{${[...new Set(lines.map((line) => line.product_id))].join(",")}}`;
  const rows = await typedRows(
    z.object({ id: col.uuid, title: col.textOrNull, type: col.text, slug: col.text, blog_id: col.textOrNull }),
    sql`select pg.id, pg.published_title as title, pg.type, pg.slug, pg.published->>'blogId' as blog_id
        from commerce.pages pg
        where pg.store_id = ${storeId}::uuid and pg.type in ('page', 'article') and pg.published_at is not null
          and pg.lock_keys @> '["pass"]'
          and exists (
            select 1 from unnest(${passes}::uuid[]) as pass(id)
            where jsonb_path_exists(pg.published, '$.rows[*].gate ? (@.pass == $id)', jsonb_build_object('id', pass.id::text))
          )
        order by pg.published_title`,
  );
  const courses = await typedRows(
    z.object({ id: col.uuid, title: col.text, slug: col.text }),
    sql`select c.id, c.title, c.slug from commerce.courses c
        where c.store_id = ${storeId}::uuid and c.status = 'published' and c.gate ->> 'pass' = any(${passes}::text[])
        order by c.title`,
  );
  const blogs = rows.some((row) => row.type === "article") ? await storeBlogs(storeId) : [];
  const pages = rows.map((row): OrderPass => {
    const blog = row.type === "article" ? blogOfArticle(blogs, { blogId: row.blog_id ?? undefined }) : null;
    return { id: row.id, title: row.title ?? row.slug, path: row.type === "article" ? (blog ? articlePath(blog, row.slug) : `/blog/${row.slug}`) : `/${row.slug}`, course: false };
  });
  const taken = courses.map((row): OrderPass => ({ id: row.id, title: row.title, path: `/courses/${row.slug}`, course: true }));
  return { variantIds: lines.map((line) => line.variant_id), pages: [...pages, ...taken] };
}
