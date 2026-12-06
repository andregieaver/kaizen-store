import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { encryptSecret, parseKey } from "@/lib/secret-box";

import type { Membership } from "./auth";
import { depsWith, fakeStorage, membersOf, runToEnd, seedProducts } from "./data-test-support";
import { makeStore, paidOrder, type Fixture } from "./invoice-test-fixture";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
process.env.SETTINGS_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.SHOPIFY_CLIENT_ID = "kaizentestclient0001";
process.env.SHOPIFY_CLIENT_SECRET = "shpss_test_secret_for_kaizen";

const copy = await import("./shopify-copy");
const makers = await import("./shopify-makers");
const move = await import("./shopify-move");
const undo = await import("./shopify-undo");
const { copyDone, copyReady } = await import("@/lib/shopify-copy");

type Row = Record<string, unknown>;

/**
 * *Copy my shop* (D445 step 4) end to end against a stand-in Shopify and the real imports: the shop is read one bulk operation at a time,
 * each read becomes Shopify's own file and the import's dry run, nothing is saved until *Bring it over*, then the imports save products,
 * customers, past orders (tied to the customer by email) and redirects in that order, through their own writers. A feed Shopify refuses
 * says so and the rest goes on; a second tick while one holds the lease does nothing.
 */

let fx: Fixture;
let owner: Membership;
const SHOP = "kaizen-copy.myshopify.com";
const storage = fakeStorage();
const data = depsWith(storage);
let email = "";

const lines = (...objects: object[]) => objects.map((o) => JSON.stringify(o)).join("\n");

const files = (): Record<string, string> => ({
  products: lines(
    { id: "gid://shopify/Product/1", handle: "copied-wool-hat", title: "Wool hat", vendor: "Nordic Wool", descriptionHtml: "<p>Warm</p>", tags: ["wool"], status: "ACTIVE", isGiftCard: false, seo: {}, options: [{ name: "Size", position: 1 }] },
    { id: "gid://shopify/ProductVariant/11", sku: "COPY-HAT-S", price: "299.00", compareAtPrice: null, inventoryQuantity: 5, position: 1, selectedOptions: [{ name: "Size", value: "S" }], image: null, inventoryItem: { requiresShipping: true, unitCost: null, measurement: { weight: { value: 200, unit: "GRAMS" } } }, __parentId: "gid://shopify/Product/1" },
  ),
  customers: lines({ id: "gid://shopify/Customer/5", firstName: "Kari", lastName: "Nordmann", tags: [], defaultEmailAddress: { emailAddress: email, marketingState: "SUBSCRIBED", marketingOptInLevel: "CONFIRMED_OPT_IN", marketingUpdatedAt: "2025-03-02T10:00:00Z" }, defaultPhoneNumber: null, defaultAddress: { address1: "Gata 1", city: "Oslo", zip: "0150", countryCodeV2: "NO" } }),
  orders: lines(
    { id: "gid://shopify/Order/9", name: "#1001", email, createdAt: "2026-10-01T10:00:00Z", cancelledAt: null, currencyCode: "NOK", displayFinancialStatus: "PAID", displayFulfillmentStatus: "FULFILLED", discountCodes: [], subtotalPriceSet: { shopMoney: { amount: "299.0" } }, totalShippingPriceSet: { shopMoney: { amount: "0.0" } }, totalTaxSet: { shopMoney: { amount: "59.8" } }, totalDiscountsSet: { shopMoney: { amount: "0.0" } }, totalPriceSet: { shopMoney: { amount: "299.0" } }, billingAddress: null, shippingAddress: null },
    { name: "Wool hat - S", sku: "COPY-HAT-S", quantity: 1, originalUnitPriceSet: { shopMoney: { amount: "299.0" } }, __parentId: "gid://shopify/Order/9" },
  ),
  redirects: lines({ id: "gid://shopify/UrlRedirect/3", path: "/pages/old-about", target: "/pages/about" }),
  collections: lines({ id: "gid://shopify/Collection/1", handle: "hats", title: "Hats" }, { handle: "copied-wool-hat", __parentId: "gid://shopify/Collection/1" }),
  pages: lines({ id: "gid://shopify/Page/1", handle: "our-story", title: "Our story", body: "<h1>Since 1990</h1><p>We knit <strong>by hand</strong>.</p><img src='x.jpg'>", isPublished: true }),
  // Made in Shopify after the copy began: one new order, nothing else new.
  "orders-new": lines(
    { id: `gid://shopify/Order/${newOrder.id}`, name: newOrder.name, email, createdAt: "2026-11-04T07:00:00Z", cancelledAt: null, currencyCode: "NOK", displayFinancialStatus: "PAID", displayFulfillmentStatus: "UNFULFILLED", discountCodes: [], subtotalPriceSet: { shopMoney: { amount: "299.0" } }, totalShippingPriceSet: { shopMoney: { amount: "0.0" } }, totalTaxSet: { shopMoney: { amount: "59.8" } }, totalDiscountsSet: { shopMoney: { amount: "0.0" } }, totalPriceSet: { shopMoney: { amount: "299.0" } }, billingAddress: null, shippingAddress: null },
    { name: "Wool hat - S", sku: "COPY-HAT-S", quantity: 1, originalUnitPriceSet: { shopMoney: { amount: "299.0" } }, __parentId: `gid://shopify/Order/${newOrder.id}` },
  ),
  articles: lines({ id: "gid://shopify/Article/1", handle: "winter-is-here", title: "Winter is here", body: "<p>Time for hats.</p>", isPublished: true, author: { name: "Kari" }, blog: { handle: "news", title: "News" } }),
});

let refuse = new Set<string>();
/** Whether Shopify has a new order when the daily look asks (the 14 days after, D445 step 7c). */
let newOrders = true;
/** The first gift card's balance on Shopify: lowered when its old code is spent there after the move. */
let giftOneOnShopify = "400.00";
/** The order Shopify made since the last read: #1002 on move day, #1003 on the first daily look. */
let newOrder = { name: "#1002", id: 10 };
const started: string[] = [];

/** Shopify: a bulk read per query (its feed told by the query's first connection), finished at the first poll; the shop's currency and VAT. */
const shopify = (async (_input: string | URL | Request, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body)) as { query: string; variables?: Record<string, string> };
  const reply = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200, headers: { "content-type": "application/json" } });
  if (body.query.includes("KaizenCopyShop")) return reply({ shop: { currencyCode: "NOK", taxesIncluded: true } });
  if (body.query.includes("KaizenBulkRun")) {
    const q = body.variables?.query ?? "";
    const base = /urlRedirects/.test(q) ? "redirects" : /\{ orders/.test(q) ? "orders" : /\{ customers/.test(q) ? "customers" : /\{ collections/.test(q) ? "collections" : /\{ pages/.test(q) ? "pages" : /\{ articles/.test(q) ? "articles" : "products";
    // Move day's catch-up asks only for what was made since the copy began.
    const feed = /created_at:>=/.test(q) ? `${base}-new` : base;
    if (refuse.has(base)) return reply({ bulkOperationRunQuery: { bulkOperation: null, userErrors: [{ field: null, message: "Access denied for customers field." }] } });
    started.push(feed);
    return reply({ bulkOperationRunQuery: { bulkOperation: { id: `gid://shopify/BulkOperation/${started.length}`, status: "CREATED" }, userErrors: [] } });
  }
  if (body.query.includes("KaizenMenus"))
    return reply({ menus: { nodes: [{ handle: "main-menu", title: "Copied main menu", items: [{ title: "Hats", type: "COLLECTION", url: "/collections/hats", items: [] }, { title: "Our story", type: "PAGE", url: "/pages/our-story", items: [] }, { title: "News", type: "BLOG", url: "/blogs/news", items: [] }] }] } });
  if (body.query.includes("KaizenCopyMarkets"))
    return reply({ markets: { nodes: [{ name: "Norway", regions: { nodes: [{ code: "NO" }] }, currencySettings: { baseCurrency: { currencyCode: "NOK" } } }, { name: "Sweden", regions: { nodes: [{ code: "SE" }] }, currencySettings: { baseCurrency: { currencyCode: "SEK" } } }] } });
  if (body.query.includes("KaizenCopyShipping")) {
    const rate = (amount: string, currencyCode: string, conditions: unknown[] = []) => ({ active: true, rateProvider: { price: { amount, currencyCode } }, methodConditions: conditions });
    const zone = (code: string, ...methods: unknown[]) => ({ zone: { countries: [{ code: { countryCode: code, restOfWorld: false } }] }, methodDefinitions: { nodes: methods } });
    const free = { field: "TOTAL_PRICE", operator: "GREATER_THAN_OR_EQUAL_TO", conditionCriteria: { amount: "1000.0", currencyCode: "NOK" } };
    return reply({ deliveryProfiles: { nodes: [{ default: true, profileLocationGroups: [{ locationGroupZones: { nodes: [zone("NO", rate("79.0", "NOK"), rate("0.0", "NOK", [free])), zone("SE", rate("59.0", "SEK"))] } }] }] } });
  }
  if (body.query.includes("KaizenCopyDiscounts")) {
    const code = (c: string, gets: unknown, extra: Record<string, unknown> = {}) => ({
      codeDiscount: { __typename: "DiscountCodeBasic", title: c, status: "ACTIVE", startsAt: "2026-01-01T00:00:00Z", endsAt: null, usageLimit: null, appliesOncePerCustomer: false, codes: { nodes: [{ code: c }] }, combinesWith: {}, context: { __typename: "DiscountBuyerSelectionAll" }, minimumRequirement: null, customerGets: gets, ...extra },
    });
    // Two pages: the copy follows Shopify's cursor.
    if (!body.variables?.after)
      return reply({ codeDiscountNodes: { pageInfo: { hasNextPage: true, endCursor: "c1" }, nodes: [code("COPY10", { value: { __typename: "DiscountPercentage", percentage: 0.1 }, items: { __typename: "AllDiscountItems" } })] } });
    return reply({
      codeDiscountNodes: {
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [
          code("COPYHATS", { value: { __typename: "DiscountAmount", amount: { amount: "50.0", currencyCode: "NOK" }, appliesOnEachItem: false }, items: { __typename: "DiscountCollections", collections: { nodes: [{ title: "Hats" }] } } }, { minimumRequirement: { __typename: "DiscountMinimumSubtotal", greaterThanOrEqualToSubtotal: { amount: "300.0", currencyCode: "NOK" } } }),
          { codeDiscount: { __typename: "DiscountCodeBxgy", codes: { nodes: [{ code: "COPYBXGY" }] } } },
        ],
      },
    });
  }
  // Two gift cards with money left: one with its holder's email, one without (D445 step 8).
  const card = (n: number, amount: string, holder: string | null) => ({ id: `gid://shopify/GiftCard/${n}`, lastCharacters: n === 1 ? "ab12" : "cd34", enabled: true, expiresOn: "2030-01-31", balance: { amount, currencyCode: "NOK" }, customer: holder ? { defaultEmailAddress: { emailAddress: holder } } : null });
  if (body.query.includes("KaizenCopyGiftCards")) return reply({ giftCards: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [card(1, "400.00", email), card(2, "150.00", null)] } });
  if (body.query.includes("KaizenCopyGiftCard(")) return reply({ node: card(2, "150.00", null) });
  if (body.query.includes("KaizenCopyGiftBalances")) return reply({ giftCards: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: "gid://shopify/GiftCard/1", balance: { amount: giftOneOnShopify, currencyCode: "NOK" } }] } });
  if (body.query.includes("KaizenCopyLook")) {
    const settings = `/* made by Shopify */ ${JSON.stringify({ current: { type_header_font: "helvetica_n7", color_schemes: { "scheme-1": { settings: { background: "#FFFFFF", text: "#121212", button: "#1F6F5C" } } } } })}`;
    return reply({ themes: { nodes: [{ name: "Dawn", files: { nodes: [{ body: { content: settings } }] } }] } });
  }
  if (body.query.includes("KaizenBulkPoll")) {
    const n = Number(String(body.variables?.id).split("/").pop());
    return reply({ node: { status: "COMPLETED", errorCode: null, url: `https://bulk.example/${started[n - 1]}` } });
  }
  return new Response("not found", { status: 404 });
}) as typeof fetch;

const deps = { fetch: shopify, data, download: async (url: string) => ({ ok: true as const, text: (url.endsWith("/orders-new") && !newOrders ? "" : files()[url.split("/").pop()!]) ?? "" }) };

/** Ticks until nothing moves on its own, running every import job the ticks started (as the five-minute job would). */
async function settle(member: Membership, max = 20): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    const state = await copy.advanceCopy(member, deps);
    for (const f of Object.values(state?.feeds ?? {})) if (f.job && (f.stage === "checking" || f.stage === "applying")) await runToEnd(f.job, data);
    const after = await copy.advanceCopy(member, deps);
    if (after && Object.values(after.feeds).every((f) => !["waiting", "reading", "checking", "applying"].includes(f.stage)) && (!after.apply || copyDone(after))) return;
  }
}

const stateRow = async () => (await db().execute<Row>(sql`select copy from commerce.shop_moves where store_id = ${fx.storeId}::uuid`))[0]?.copy as Row;

beforeAll(async () => {
  fx = await makeStore("shopify-copy");
  ({ owner } = await membersOf(fx));
  email = `kari-${fx.slug}@example.com`;
  const key = parseKey(process.env.SETTINGS_ENCRYPTION_KEY)!;
  await db().execute(sql`
    insert into commerce.shop_moves (store_id, source, shop_domain, shop_name, status, scopes, access_token, connected_by, connected_at)
    values (${fx.storeId}::uuid, 'shopify', ${SHOP}, 'Kaizen Copy', 'connected', 'read_products', ${encryptSecret("shpca_copy", key)}, ${owner.account.id}::uuid, now())
  `);
  // Shipping as Shopify has it: the store starts with no rate of its own, and sells to Norway only.
  await db().execute(sql`delete from commerce.shipping_rates where store_id = ${fx.storeId}::uuid`);
  await db().execute(sql`update commerce.markets set active = (code = 'NO') where store_id = ${fx.storeId}::uuid`);
  ({ owner } = await membersOf(fx));
});

afterAll(async () => {
  await closeDb();
});

describe("copying a Shopify shop", () => {
  it("reads one feed at a time into the imports' dry runs, and saves nothing before Bring it over", async () => {
    expect(await copy.startCopy(owner)).toEqual({ ok: true });
    await settle(owner);
    expect(started).toEqual(["products", "collections", "customers", "orders", "pages", "articles", "redirects"]);
    const view = (await copy.copyView(owner))!;
    expect(Object.fromEntries(Object.entries(view.state.feeds).map(([k, v]) => [k, [v.stage, v.count]]))).toEqual({
      countries: ["checked", 2],
      shipping: ["checked", 2],
      discounts: ["checked", 3],
      // Shopify keeps no reviews of its own (WooCommerce's come in D446 step 1b).
      reviews: ["empty", 0],
      seo: ["empty", 0],
      look: ["checked", 1],
      subscribers: ["checked", 1],
      gift_cards: ["checked", 2],
      products: ["checked", 1],
      collections: ["checked", 1],
      customers: ["checked", 1],
      orders: ["checked", 1],
      pages: ["checked", 1],
      articles: ["checked", 1],
      menus: ["checked", 1],
      redirects: ["checked", 1],
    });
    expect(copyReady(view.state)).toBe(true);
    expect(view.jobs.products?.inputName).toBe("shopify-products.csv");
    expect(view.jobs.products?.options).toMatchObject({ pricesIncludeVat: true, priceMarket: "NO", redirects: true });
    const [{ n }] = await db().execute<Row>(sql`select count(*)::int as n from commerce.products where store_id = ${fx.storeId}::uuid and handle = 'copied-wool-hat'`);
    expect(n).toBe(0);
    const [{ codes }] = await db().execute<Row>(sql`select count(*)::int as codes from commerce.discount_codes where store_id = ${fx.storeId}::uuid`);
    expect(codes).toBe(0);
  });

  it("brings everything over in order, through the imports, the order tied to its customer by email", async () => {
    expect(await copy.bringItOver(owner)).toEqual({ ok: true });
    await settle(owner);
    const view = (await copy.copyView(owner))!;
    expect(Object.entries(view.state.feeds).map(([feed, f]) => [feed, f.stage])).toEqual(Object.keys(view.state.feeds).map((feed) => [feed, feed === "reviews" || feed === "seo" ? "empty" : "done"]));
    // Kari's consent as Shopify recorded it: subscribed, confirmed, with Shopify's record as the words and in the history (Decision 1).
    const [sub] = await db().execute<Row>(sql`select source, status, confirmed_at, consented_at, consent_text from commerce.marketing_subscribers where store_id = ${fx.storeId}::uuid and email = ${email}`);
    expect([sub?.source, sub?.status, sub?.confirmed_at !== null, new Date(String(sub?.consented_at)).toISOString()]).toEqual(["shopify", "subscribed", true, "2025-03-02T10:00:00.000Z"]);
    expect(String(sub?.consent_text)).toMatch(/as Shopify recorded it: SUBSCRIBED, CONFIRMED_OPT_IN/);
    const [event] = await db().execute<Row>(sql`select e.kind, e.source from commerce.marketing_consent_events e join commerce.marketing_subscribers s on s.id = e.subscriber_id where s.store_id = ${fx.storeId}::uuid and s.email = ${email}`);
    expect([event?.kind, event?.source]).toEqual(["subscribed", "shopify"]);
    // No gift card before move day.
    const [{ cards }] = await db().execute<Row>(sql`select count(*)::int as cards from commerce.gift_cards where store_id = ${fx.storeId}::uuid`);
    expect(cards).toBe(0);
    expect(copyDone(view.state)).toBe(true);
    const [product] = await db().execute<Row>(sql`select handle from commerce.products where store_id = ${fx.storeId}::uuid and handle = 'copied-wool-hat'`);
    expect(product?.handle).toBe("copied-wool-hat");
    const [customer] = await db().execute<Row>(sql`select id from commerce.customers where store_id = ${fx.storeId}::uuid and lower(email) = ${email}`);
    expect(customer).toBeDefined();
    const [order] = await db().execute<Row>(sql`select number, customer_id, copied_from from commerce.orders where store_id = ${fx.storeId}::uuid and number = 'C-1001'`);
    expect([order?.number, order?.customer_id, order?.copied_from === null]).toEqual(["C-1001", customer.id, false]);
    const [redirect] = await db().execute<Row>(sql`select target from commerce.redirects where store_id = ${fx.storeId}::uuid and source = '/pages/old-about'`);
    expect(redirect?.target).toBe("/pages/about");
    const [productRedirect] = await db().execute<Row>(sql`select 1 as x from commerce.redirects where store_id = ${fx.storeId}::uuid and source = '/products/copied-wool-hat'`);
    expect(productRedirect).toBeDefined();
    // The collection is a category with its product in it, through the product import.
    const [category] = await db().execute<Row>(sql`
      select t.slug, (select count(*)::int from commerce.product_terms pt join commerce.products p on p.id = pt.product_id where pt.term_id = t.id and p.handle = 'copied-wool-hat') as n
      from commerce.terms t where t.store_id = ${fx.storeId}::uuid and t.kind = 'category' and t.name = 'Hats'
    `);
    expect([category?.slug, category?.n]).toEqual(["hats", 1]);
    // The page and the post through the page editor's writer, their HTML as its rich text; the post in the main blog with its author.
    const [page] = await db().execute<Row>(sql`select published -> 'rows' as rows, published_at from commerce.pages where store_id = ${fx.storeId}::uuid and type = 'page' and slug = 'our-story'`);
    expect(page?.published_at).not.toBeNull();
    const blockDoc = (page!.rows as Row[])[0] as { columns: { blocks: { doc: unknown }[] }[] };
    expect(blockDoc.columns[0].blocks[0].doc).toEqual({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Since 1990" }] },
        { type: "paragraph", content: [{ type: "text", text: "We knit " }, { type: "text", text: "by hand", marks: [{ type: "bold" }] }, { type: "text", text: "." }] },
      ],
    });
    const [post] = await db().execute<Row>(sql`select published ->> 'author' as author, published ->> 'blogId' as blog from commerce.pages where store_id = ${fx.storeId}::uuid and type = 'article' and slug = 'winter-is-here'`);
    expect([post?.author, post?.blog ?? null]).toEqual(["Kari", null]);
    // The menu through the menu editor's writer, linked to the category, the page and the blog.
    const [menu] = await db().execute<Row>(sql`select items from commerce.menus where store_id = ${fx.storeId}::uuid and name = 'Copied main menu'`);
    expect((menu!.items as Row[]).map((i) => i.link)).toEqual([{ kind: "category", slug: "hats" }, { kind: "page", slug: "our-story" }, { kind: "blog" }]);
    // Sweden added beside Norway, by the countries' own writer.
    const markets = await db().execute<Row>(sql`select code from commerce.markets where store_id = ${fx.storeId}::uuid and active order by code`);
    expect(markets.map((m) => m.code)).toEqual(["NO", "SE"]);
    expect([view.state.feeds.countries.made, view.state.feeds.countries.refused]).toEqual([2, 0]);
    // A flat rate per country, free above Shopify's threshold, each in its own currency.
    const rates = await db().execute<Row>(sql`select market_code, currency, amount_minor, free_over_minor from commerce.shipping_rates where store_id = ${fx.storeId}::uuid order by market_code`);
    expect(rates.map((r) => [r.market_code, r.currency, Number(r.amount_minor), r.free_over_minor === null ? null : Number(r.free_over_minor)])).toEqual([
      ["NO", "NOK", 7900, 100000],
      ["SE", "SEK", 5900, null],
    ]);
    // The codes switched off until the move; the one on a collection on its category; buy X get Y stays behind, counted.
    const codes = await db().execute<Row>(sql`select code, kind, percent, amounts, min_subtotals, term_ids, active from commerce.discount_codes where store_id = ${fx.storeId}::uuid order by code`);
    expect(codes.map((c) => [c.code, c.kind, c.active])).toEqual([
      ["COPY10", "percent", false],
      ["COPYHATS", "fixed", false],
    ]);
    expect([codes[0].percent, codes[1].amounts, codes[1].min_subtotals, (codes[1].term_ids as string[]).length]).toEqual([10, { NO: 5000 }, { NO: 30000 }, 1]);
    expect([view.state.feeds.discounts.made, view.state.feeds.discounts.refused]).toEqual([2, 1]);
    // The look as a theme in the library, not live; Shopify's own font stays the store's.
    const looks = await db().execute<Row>(sql`select title, live from commerce.store_theme_installs where store_id = ${fx.storeId}::uuid and title = 'Dawn · Shopify'`);
    expect(looks.map((l) => l.live)).toEqual([false]);
  });

  it("asks who makes the copied products once per vendor, and names the maker on them through the bulk editor", async () => {
    // The store as it is now: the copy added Sweden beside Norway, so an EU responsible person is asked for (D452).
    ({ owner } = await membersOf(fx));
    const view = (await makers.makersView(owner, deps))!;
    expect(view.groups).toEqual([{ vendor: "Nordic Wool", count: 1, toPublish: 1 }]);
    // Only the store's own companies are offered (D942): the ones that came with the store are its demo products', never the old shop's.
    const came = await db().execute<Row>(sql`
      select o.id from commerce.economic_operators o join commerce.stores s on s.id = o.store_id
      where o.store_id = ${fx.storeId}::uuid and o.created_at = s.created_at
    `);
    expect(came.length).toBeGreaterThan(0);
    expect(view.operators.filter((o) => came.some((row) => row.id === o.id))).toEqual([]);
    const nordic = { new: { name: "Nordic Wool", postalAddress: "Gata 1, 0150 Oslo", electronicAddress: "hei@nordicwool.example", country: "NO" } };
    // Outside the EU: a responsible person in it is asked for, and nothing is saved without one.
    expect(await makers.saveVendorMaker(owner, { vendor: "Nordic Wool", manufacturer: nordic, responsible: null }, deps)).toEqual({ ok: false, problem: "responsible" });
    expect(await makers.saveVendorMaker(owner, { vendor: "Someone", manufacturer: nordic }, deps)).toEqual({ ok: false, problem: "gone" });
    const saved = await makers.saveVendorMaker(owner, { vendor: "Nordic Wool", manufacturer: nordic, responsible: { new: { name: "EU Rep AB", postalAddress: "Gatan 1, Stockholm", electronicAddress: "rep@example.com", country: "SE" } } }, deps);
    // The product names its maker; it stays a draft because it still has no picture, and says so.
    expect(saved).toEqual({ ok: true, named: 1, published: 0, notPublished: 1 });
    const [product] = await db().execute<Row>(sql`
      select m.name as maker, r.name as responsible from commerce.products p
        join commerce.economic_operators m on m.id = p.manufacturer_id join commerce.economic_operators r on r.id = p.responsible_person_id
       where p.store_id = ${fx.storeId}::uuid and p.handle = 'copied-wool-hat'
    `);
    expect([product?.maker, product?.responsible]).toEqual(["Nordic Wool", "EU Rep AB"]);
    const [batch] = await db().execute<Row>(sql`select action from commerce.bulk_edit_batches where store_id = ${fx.storeId}::uuid order by created_at desc limit 1`);
    expect(batch?.action).toBe("status");
    expect((await makers.makersView(owner, deps))!.groups).toEqual([]);
    const { admin } = await membersOf(fx);
    expect(await makers.makersView(admin, deps)).toBeNull();
  });

  it("moves the shop: what is new on Shopify comes over, the old links are tried, and the shop opens; a time can be chosen and taken back", async () => {
    ({ owner } = await membersOf(fx));
    await db().execute(sql`update commerce.stores set private_mode = true, setup_completed_at = now() where id = ${fx.storeId}::uuid`);
    ({ owner } = await membersOf(fx));
    const moveDeps = { ...deps, readOld: async () => ({ ok: false }) };
    const view = (await move.moveView(owner, moveDeps))!;
    expect(view.checks.map((c) => [c.key, c.ok])).toEqual([
      ["payments", true],
      ["copy", true],
      ["links", false],
      ["waiting", true],
    ]);
    expect(view.canMove).toBe(true);
    // A time: too soon is refused; an hour ahead in the store's own time zone is kept, and can be taken back.
    const local = (ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: owner.store.timeZone, dateStyle: "short", timeStyle: "short" }).format(new Date(Date.now() + ms)).replace(" ", "T");
    expect(await move.scheduleMove(owner, local(60_000))).toEqual({ ok: false, problem: "past" });
    const scheduled = await move.scheduleMove(owner, local(3_600_000));
    expect(scheduled.ok).toBe(true);
    expect((await move.moveStatus(owner))?.status).toBe("scheduled");
    expect(await move.cancelMove(owner)).toEqual({ ok: true });
    expect((await move.moveStatus(owner))?.status).toBe("none");

    started.length = 0;
    expect(await move.startMove(owner, moveDeps)).toEqual({ ok: true });
    for (let i = 0; i < 20; i += 1) {
      const state = (await db().execute<Row>(sql`select copy from commerce.shop_moves where store_id = ${fx.storeId}::uuid`))[0].copy as { feeds: Record<string, { job?: string; stage: string }> };
      for (const f of Object.values(state.feeds)) if (f.job && (f.stage === "checking" || f.stage === "applying")) await runToEnd(f.job, data);
      const after = await move.advanceMove(owner, moveDeps);
      if (after?.status === "moved") break;
    }
    const after = (await move.moveStatus(owner))!;
    expect(after.status).toBe("moved");
    // Only the new things were asked for.
    expect(started).toEqual(["products-new", "customers-new", "orders-new"]);
    expect(after.steps.catch_up).toEqual({ stage: "done", done: 1, failed: 0 });
    const [order] = await db().execute<Row>(sql`select number from commerce.orders where store_id = ${fx.storeId}::uuid and number = 'C-1002'`);
    expect(order?.number).toBe("C-1002");
    // The old shop's links could not be read here: said, and the move went on.
    expect(after.steps.links).toEqual({ stage: "failed", problem: "links_unread" });
    expect(after.steps.open).toEqual({ stage: "done" });
    // Gift cards (Decision 2): Kari's made here with the same balance and expiry and emailed its new code; the one with no email waits.
    expect(after.steps.gift_cards).toMatchObject({ stage: "done", done: 1, failed: 1, left: [{ id: "gid://shopify/GiftCard/2", last4: "CD34", amount: "150", currency: "NOK" }] });
    const [kari] = await db().execute<Row>(sql`select id, moved_from, currency, commerce.gift_card_balance(id) as balance, expires_at, customer_id, sent_at from commerce.gift_cards where store_id = ${fx.storeId}::uuid and moved_from = 'gid://shopify/GiftCard/1'`);
    expect([kari?.currency, Number(kari?.balance), new Date(String(kari?.expires_at)).toISOString().slice(0, 10), kari?.customer_id !== null, kari?.sent_at !== null]).toEqual(["NOK", 40000, "2030-01-31", true, true]);
    const [mail] = await db().execute<Row>(sql`select to_address, text from commerce.email_messages where store_id = ${fx.storeId}::uuid and idempotency_key = ${`gift-card:${kari!.id}:moved`}`);
    expect([mail?.to_address, /AB12/.test(String(mail?.text))]).toEqual([email, true]);
    // The owner issues the one without an email when its holder comes: its code shown once, the list then empty.
    const issued = await move.issueLeftCard(owner, "gid://shopify/GiftCard/2", moveDeps);
    expect(issued).toMatchObject({ ok: true, amountMinor: 15000, currency: "NOK" });
    expect(await move.issueLeftCard(owner, "gid://shopify/GiftCard/2", moveDeps)).toMatchObject({ ok: false, problem: "made" });
    expect((await move.moveStatus(owner))!.steps.gift_cards).toMatchObject({ done: 2, failed: 0, left: [] });
    const [store] = await db().execute<Row>(sql`select private_mode from commerce.stores where id = ${fx.storeId}::uuid`);
    expect(store?.private_mode).toBe(false);
    // The vendors are still known after the catch-up found no new product.
    expect((await copy.copiedVendors(owner, deps)).map((v) => v.handle)).toEqual(["copied-wool-hat"]);
    expect(await move.startMove(owner, moveDeps)).toEqual({ ok: false, problem: "busy" });
  });

  it("looks at Shopify once a day for 14 days after, copies what still arrives there, and says when Shopify can close", async () => {
    const watchDeps = { ...deps, readOld: async () => ({ ok: false }) };
    const card = (await move.watchView(owner, watchDeps))!;
    expect(card).toMatchObject({ day: 1, days: 14, addressDone: null, linksMissing: 0, found: null, canClose: false });
    // A day later, the five-minute job looks: one order came in on Shopify after the move.
    const moveRow = async () => (await db().execute<Row>(sql`select move from commerce.shop_moves where store_id = ${fx.storeId}::uuid`))[0].move as Record<string, unknown>;
    const back = async (patch: Record<string, unknown>) => {
      const m = await moveRow();
      await db().execute(sql`update commerce.shop_moves set move = ${JSON.stringify({ ...m, ...patch, watch: { ...(m.watch as object), ...((patch.watch as object) ?? {}) } })}::jsonb where store_id = ${fx.storeId}::uuid`);
    };
    const look = async () => {
      for (let i = 0; i < 20; i += 1) {
        await move.runDueMoves(watchDeps);
        const state = (await db().execute<Row>(sql`select copy from commerce.shop_moves where store_id = ${fx.storeId}::uuid`))[0].copy as { feeds: Record<string, { job?: string; stage: string }> };
        for (const f of Object.values(state.feeds)) if (f.job && (f.stage === "checking" || f.stage === "applying")) await runToEnd(f.job, data);
        if (!((await moveRow()).watch as { running: boolean }).running) return;
      }
    };
    await back({ finishedAt: new Date(Date.now() - 25 * 3_600_000).toISOString() });
    newOrder = { name: "#1003", id: 11 };
    giftOneOnShopify = "300.00";
    started.length = 0;
    await look();
    // Only customers and orders, only since the move.
    expect(started).toEqual(["customers-new", "orders-new"]);
    expect(await move.watchView(owner, watchDeps)).toMatchObject({ day: 2, found: 1, canClose: false, cardsLowered: 1, cardsMoved: true });
    // Kari's old gift card code was used on Shopify for 100 kr after the move: taken off her card here, with the reason in its ledger.
    const [lowered] = await db().execute<Row>(sql`select commerce.gift_card_balance(id) as balance, moved_balance_minor from commerce.gift_cards where store_id = ${fx.storeId}::uuid and moved_from = 'gid://shopify/GiftCard/1'`);
    expect([Number(lowered?.balance), Number(lowered?.moved_balance_minor)]).toEqual([30000, 30000]);
    const [late] = await db().execute<Row>(sql`select number from commerce.orders where store_id = ${fx.storeId}::uuid and number = 'C-1003'`);
    expect(late?.number).toBe("C-1003");
    // A day later nothing new: everything is green, so Shopify can close before day 14.
    newOrders = false;
    await back({ watch: { checkedAt: new Date(Date.now() - 25 * 3_600_000).toISOString() } });
    await look();
    expect(await move.watchView(owner, watchDeps)).toMatchObject({ found: 1, canClose: true });
    expect(await move.shopifyClosed(owner)).toEqual({ ok: true });
    expect(await move.watchView(owner, watchDeps)).toBeNull();
    newOrders = true;
  });

  it("starts a move at its time from the five-minute job, as the owner who chose it, and never for someone else", async () => {
    const at = new Date(Date.now() - 60_000).toISOString();
    const { admin } = await membersOf(fx);
    await db().execute(sql`update commerce.shop_moves set move = ${JSON.stringify({ status: "scheduled", at, by: admin.account.id })}::jsonb where store_id = ${fx.storeId}::uuid`);
    expect(await move.runDueMoves({ ...deps, readOld: async () => ({ ok: false }) })).toEqual({ started: 0, moved: 0 });
    expect((await move.moveStatus(owner))?.status).toBe("none");
    await db().execute(sql`update commerce.shop_moves set move = ${JSON.stringify({ status: "scheduled", at, by: owner.account.id })}::jsonb where store_id = ${fx.storeId}::uuid`);
    const ran = await move.runDueMoves({ ...deps, readOld: async () => ({ ok: false }) });
    expect(ran.started).toBe(1);
    expect(["moving", "moved"]).toContain((await move.moveStatus(owner))?.status);
    expect(await move.moveView(admin, deps)).toBeNull();
  });

  it("undoes the copy: exactly what it made is taken back, nothing the owner made, and nobody is emailed; never after a real order", async () => {
    ({ owner } = await membersOf(fx));
    // Something the owner made himself, which stays.
    const [own] = await db().execute<Row>(sql`insert into commerce.menus (store_id, name, items) values (${fx.storeId}::uuid, 'The owner''s own menu', '[]'::jsonb) returning id`);
    const view = (await undo.undoView(owner))!;
    expect(view.allowed).toBe(true);
    expect(view.counts).toMatchObject({ products: 1, orders: 3, customers: 1, subscriber: 1, gift_card: 2, theme: 1, market: 1, discount: 2, menu: 1 });
    const mailsBefore = (await db().execute<Row>(sql`select count(*)::int as n from commerce.email_messages where store_id = ${fx.storeId}::uuid`))[0].n;
    const result = await undo.undoCopy(owner);
    expect(result).toMatchObject({ ok: true, kept: 0 });
    const one = async (q: ReturnType<typeof sql>) => (await db().execute<Row>(q))[0] as Row;
    expect((await one(sql`select status from commerce.products where store_id = ${fx.storeId}::uuid and handle = 'copied-wool-hat'`)).status).toBe("archived");
    expect((await one(sql`select count(*)::int as n from commerce.orders where store_id = ${fx.storeId}::uuid and copied_from is not null`)).n).toBe(0);
    expect((await one(sql`select count(*)::int as n from commerce.customers where store_id = ${fx.storeId}::uuid and lower(email) = ${email}`)).n).toBe(0);
    expect((await one(sql`select count(*)::int as n from commerce.marketing_subscribers where store_id = ${fx.storeId}::uuid and source = 'shopify'`)).n).toBe(0);
    expect((await one(sql`select count(*)::int as n from commerce.gift_cards where store_id = ${fx.storeId}::uuid and moved_from is not null and status = 'active'`)).n).toBe(0);
    expect((await one(sql`select count(*)::int as n from commerce.discount_codes where store_id = ${fx.storeId}::uuid and code like 'COPY%'`)).n).toBe(0);
    expect((await one(sql`select count(*)::int as n from commerce.pages where store_id = ${fx.storeId}::uuid and slug in ('our-story', 'winter-is-here')`)).n).toBe(0);
    expect((await db().execute<Row>(sql`select code from commerce.markets where store_id = ${fx.storeId}::uuid and active order by code`)).map((m) => m.code)).toEqual(["NO"]);
    // What the owner made stays; the copy and the move start over; nobody was emailed.
    expect((await one(sql`select count(*)::int as n from commerce.menus where id = ${String(own.id)}::uuid`)).n).toBe(1);
    expect((await one(sql`select copy->>'startedAt' as started, move->>'status' as status from commerce.shop_moves where store_id = ${fx.storeId}::uuid`))).toMatchObject({ started: null, status: "none" });
    expect((await one(sql`select count(*)::int as n from commerce.email_messages where store_id = ${fx.storeId}::uuid`)).n).toBe(mailsBefore);
    expect(await undo.undoView(owner)).toMatchObject({ allowed: false, reason: "nothing" });
    // After a real order, never.
    await undo.recordMoveItems(fx.storeId, "menu", [String(own.id)]);
    const [sku] = (await seedProducts(fx, 1, { prefix: "REAL" }))[0].skus;
    await paidOrder(fx, [[sku, 1]]);
    expect(await undo.undoView(owner)).toMatchObject({ allowed: false, reason: "real_orders" });
    expect(await undo.undoCopy(owner)).toEqual({ ok: false, problem: "real_orders" });
    expect((await one(sql`select count(*)::int as n from commerce.menus where id = ${String(own.id)}::uuid`)).n).toBe(1);
    const { admin } = await membersOf(fx);
    expect(await undo.undoView(admin)).toBeNull();
  });

  it("says when Shopify refuses a feed and goes on with the rest; a tick while another holds the lease changes nothing", async () => {
    refuse = new Set(["customers"]);
    started.length = 0;
    expect(await copy.startCopy(owner)).toEqual({ ok: true });
    await db().execute(sql`update commerce.shop_moves set copy = jsonb_set(copy, '{lease}', to_jsonb((now() + interval '1 minute')::text)) where store_id = ${fx.storeId}::uuid`);
    const held = await copy.advanceCopy(owner, deps);
    expect(held?.feeds.products.stage).toBe("waiting");
    expect(started).toEqual([]);
    await db().execute(sql`update commerce.shop_moves set copy = copy - 'lease' where store_id = ${fx.storeId}::uuid`);
    await settle(owner);
    const view = (await copy.copyView(owner))!;
    expect([view.state.feeds.customers.stage, view.state.feeds.customers.problem]).toEqual(["failed", "shopify_refused"]);
    expect(view.state.feeds.orders.stage).toBe("checked");
    // A second copy finds the page, the post and the menu already here and does not make them again.
    expect((await stateRow()).lease).toBeUndefined();
    // Start again: the unapplied products import of this copy is cancelled, so a new one can be opened.
    const before = (await copy.copyView(owner))!.state.feeds.products.job!;
    refuse = new Set();
    expect(await copy.startCopy(owner)).toEqual({ ok: true });
    const [{ status }] = await db().execute<Row>(sql`select status from commerce.data_jobs where id = ${before}::uuid`);
    expect(status).toBe("cancelled");
    await settle(owner);
    expect((await copy.copyView(owner))!.state.feeds.products.stage).toBe("checked");
  });

  it("brings only what the owner chose: parts left out are nothing to copy, and past orders only from a date (step 9)", async () => {
    started.length = 0;
    expect(await copy.startCopy(owner, { skip: ["pages", "articles", "customers"], ordersSince: "2024-11-04T00:00:00.000Z" })).toEqual({ ok: true });
    await settle(owner);
    const state = (await copy.copyView(owner))!.state;
    expect(started).not.toContain("pages");
    expect(started).not.toContain("customers");
    // Past orders asked for from the date only.
    expect(started).toContain("orders-new");
    expect([state.feeds.pages.stage, state.feeds.articles.stage, state.feeds.customers.stage, state.feeds.subscribers.stage]).toEqual(["empty", "empty", "empty", "empty"]);
    expect(state.options).toEqual({ skip: ["pages", "articles", "customers"], ordersSince: "2024-11-04T00:00:00.000Z" });
  });

  it("is the owner's alone", async () => {
    const { admin } = await membersOf(fx);
    expect(await copy.startCopy(admin)).toEqual({ ok: false });
    expect(await copy.advanceCopy(admin, deps)).toBeNull();
    expect(await copy.copyView(admin)).toBeNull();
  });
});
