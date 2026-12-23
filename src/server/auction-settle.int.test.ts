import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { toMarket } from "@/lib/markets";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));

/** Kaizena Flow's platform Stripe client, faked: a charge succeeds unless told to refuse, and every one is kept. */
const fake = vi.hoisted(() => {
  const charges: { params: Record<string, unknown>; options: Record<string, unknown> }[] = [];
  const refuse = { next: false };
  const client = {
    paymentIntents: {
      create: async (params: Record<string, unknown>, options: Record<string, unknown>) => {
        charges.push({ params, options });
        if (refuse.next) {
          refuse.next = false;
          throw Object.assign(new Error("Your card was declined."), { code: "card_declined" });
        }
        return { id: `pi_won_${charges.length}`, status: "succeeded" };
      },
    },
  };
  return { client, charges, refuse };
});
vi.mock("./stripe", () => ({ platformStripe: () => fake.client }));

const { myBids, placeBid } = await import("./auctions");
const { settleAuctions, settleLot } = await import("./auction-settle");

const run = Date.now().toString(36);
const slug = `settle-${run}`;
const no = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
let storeId: string;
let work: { id: string; variant: string; price: number };
let auctioned: string;
let kari: string;
let ola: string;

const shop = () => ({ storeId, market: no });
const end = (lotId: string) => db().execute(sql`update commerce.auction_lots set ends_at = now() - interval '1 minute' where id = ${lotId}::uuid`);
const lot = async (lotId: string) => (await db().execute<Row>(sql`select status, order_id, price_minor from commerce.auction_lots where id = ${lotId}::uuid`))[0];

async function bidder(name: string): Promise<string> {
  const [made] = await db().execute<Row>(sql`
    insert into commerce.customers (store_id, email, name) values (${storeId}::uuid, ${`${name}-${run}@example.com`}, ${name}) returning id
  `);
  await db().execute(sql`
    insert into commerce.auction_bidders (store_id, customer_id, shipping_address, stripe_account, mode, stripe_customer, payment_method, card_label, consent_at)
    values (${storeId}::uuid, ${String(made.id)}::uuid, ${JSON.stringify({ name, line1: "Storgata 1", postalCode: "0155", city: "Oslo", country: "NO" })}::jsonb,
      ${`acct_${run}`}, 'test', ${`cus_${name}`}, ${`pm_${name}`}, 'Visa •••• 4242', now())
  `);
  return String(made.id);
}

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Galleriet', null) as id`);
  storeId = String(store.id);
  await db().execute(sql`
    insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due) values (${storeId}::uuid, 'test', ${`acct_${run}`}, 'active', false)
  `);
  await db().execute(sql`update commerce.payment_providers set enabled = true, active_mode = 'test' where store_id = ${storeId}::uuid`);
  await db().execute(sql`update commerce.stores set country = 'NO' where id = ${storeId}::uuid`);
  const [found] = await db().execute<Row>(sql`
    select p.id, min(v.id::text) as variant, min(cp.amount_minor) as price
    from commerce.products p
    join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
    join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = 'NO'
    where p.store_id = ${storeId}::uuid and p.status = 'active' and p.kind = 'goods' and v.sku = 'DEMO-TOTE'
    group by p.id having count(*) = 1 order by p.id limit 1
  `);
  work = { id: String(found.id), variant: String(found.variant), price: Number(found.price) };
  const [term] = await db().execute<Row>(sql`
    insert into commerce.terms (store_id, content_type, kind, name, slug) values (${storeId}::uuid, 'product', 'category', 'Auksjon', ${`auksjon-${run}`}) returning id
  `);
  auctioned = String(term.id);
  await db().execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${storeId}::uuid, ${work.id}::uuid, ${auctioned}::uuid)`);
  const showroom = { id: "b1", type: "showroom", categories: [String(term.id)], tags: [], auction: true, buyUntil: "2099-01-01T00:00:00.000Z" };
  const content = JSON.stringify({ title: "Show", rows: [{ id: "r1", columns: [{ id: "c1", blocks: [showroom] }] }] });
  await db().execute(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at) values (${storeId}::uuid, 'page', ${`auction-${run}`}, ${content}::jsonb, ${content}::jsonb, now())
  `);
  kari = await bidder("kari");
  ola = await bidder("ola");
});

afterAll(async () => {
  await closeDb();
});

describe("an ended lot is settled (D1061)", () => {
  it("leaves a lot whose bidding has not ended alone", async () => {
    const first = await placeBid(shop(), kari, work.id, work.price + 100_000);
    expect(await settleLot(storeId, first.lotId!)).toBe("busy");
    expect((await lot(first.lotId!)).status).toBe("open");
  });

  it("makes the winner's order at the winning bid, never their limit, and charges their kept card: the lot is sold", async () => {
    const won = await placeBid(shop(), ola, work.id, work.price + 300_000);
    expect(won).toMatchObject({ said: "leading", outbid: kari });
    await end(won.lotId!);
    const ran = await settleAuctions();
    expect(ran.charged).toBe(1);
    const settled = await lot(won.lotId!);
    expect(settled.status).toBe("sold");
    const [order] = await db().execute<Row>(sql`
      select o.status, o.customer_id, o.total_minor, o.shipping_minor, o.shipping_address ->> 'city' as city, o.source, d.source as draft_source,
        l.unit_price_minor, l.quantity
      from commerce.orders o
      join commerce.draft_orders d on d.store_id = o.store_id and d.id = o.draft_id
      join commerce.order_lines l on l.store_id = o.store_id and l.order_id = o.id
      where o.id = ${String(settled.order_id)}::uuid
    `);
    expect(order).toMatchObject({ status: "paid", customer_id: ola, city: "Oslo", source: "draft", draft_source: "auction", quantity: 1 });
    // The orders list and the order's own page say Auction, not staff-made (D1064).
    const { listOrdersPage, loadOrderListContext } = await import("./order-list");
    const { parseOrderListParams } = await import("@/lib/order-list");
    const listed = (await listOrdersPage(storeId, parseOrderListParams({}), await loadOrderListContext(storeId))).rows.find((r) => r.id === String(settled.order_id));
    expect(listed).toMatchObject({ auction: true, source: "draft" });
    expect((await (await import("./order-admin")).getOrderAdmin(storeId, String(settled.order_id)))?.auction).toBe(true);
    // The price is the lot's (one step over the second limit), not Ola's limit.
    expect(Number(order.unit_price_minor)).toBe(Number(settled.price_minor));
    expect(Number(order.unit_price_minor)).toBeLessThan(work.price + 300_000);
    expect(Number(order.total_minor)).toBe(Number(order.unit_price_minor) + Number(order.shipping_minor));
    // Charged once, off session, on the store's account, the total and no more.
    expect(fake.charges).toHaveLength(1);
    expect(fake.charges[0].params).toMatchObject({ amount: Number(order.total_minor), customer: "cus_ola", payment_method: "pm_ola", off_session: true, confirm: true });
    expect(fake.charges[0].options).toMatchObject({ stripeAccount: `acct_${run}` });
    // The work's own price never moved.
    const [price] = await db().execute<Row>(sql`select amount_minor from commerce.current_prices where variant_id = ${work.variant}::uuid and market_code = 'NO'`);
    expect(Number(price.amount_minor)).toBe(work.price);
    // Settled once: another run finds nothing.
    expect(await settleAuctions()).toMatchObject({ charged: 0, payLink: 0, lapsed: 0 });
  });

  it("sends the winner a link to pay when the card is refused, and lets the work go when the link runs out", async () => {
    const won = await placeBid(shop(), kari, work.id, work.price + 10_000);
    expect(won.said).toBe("leading");
    await end(won.lotId!);
    fake.refuse.next = true;
    expect(await settleLot(storeId, won.lotId!)).toBe("pay_link");
    const waiting = await lot(won.lotId!);
    expect(waiting.status).toBe("unpaid");
    const [email] = await db().execute<Row>(sql`
      select to_address, subject, text from commerce.email_messages where store_id = ${storeId}::uuid and kind = 'auction.pay'
    `);
    expect(email.to_address).toBe(`kari-${run}@example.com`);
    expect(String(email.subject)).toMatch(/^Betal for /);
    expect(String(email.text)).toContain("/account/pay/");
    // The pay link runs out: the order is cancelled, and the next run lets the work go.
    await db().execute(sql`select commerce.cancel_unpaid_order(${String(waiting.order_id)}::uuid, 'draft expired')`);
    expect(await settleAuctions()).toMatchObject({ letGo: 1 });
    expect((await lot(won.lotId!)).status).toBe("lapsed");
  });

  it("lets a work go when no bid is left on it", async () => {
    const won = await placeBid(shop(), kari, work.id, work.price + 10_000);
    await db().execute(sql`update commerce.auction_lots set leader_bid_id = null where id = ${won.lotId!}::uuid`);
    await end(won.lotId!);
    expect(await settleLot(storeId, won.lotId!)).toBe("lapsed");
    expect((await lot(won.lotId!)).order_id).toBeNull();
  });

  it("tells each bidder, on their Bidding page, where their own bids stand and nobody else's", async () => {
    expect((await myBids(storeId, ola, "nb-NO")).map((b) => b.bid.standing)).toEqual(["won"]);
    // Kari's three lots, newest first: two let go, and the first, which Ola won.
    const kari_ = await myBids(storeId, kari, "nb-NO");
    expect(kari_.map((b) => b.bid.standing)).toEqual(["ended", "ended", "lost"]);
    expect(kari_[2].bid.priceMinor).toBeGreaterThan(work.price);
  });
});

describe("a set of works auctioned as one lot (D1079)", () => {
  /** The demo's bundle, priced from the works in it, and those works with their stock. */
  const setFacts = async () => {
    const [set] = await db().execute<Row>(sql`
      select p.id, v.id as variant, cp.amount_minor as price from commerce.products p
      join commerce.product_variants v on v.store_id = p.store_id and v.product_id = p.id and v.active
      join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = 'NO'
      where p.store_id = ${storeId}::uuid and p.kind = 'bundle' limit 1
    `);
    const parts = await db().execute<Row>(sql`
      select bc.component_variant_id as variant, v.product_id, v.sku, bc.quantity, coalesce(va.in_stock, 0)::int as in_stock
      from commerce.bundle_components bc
      join commerce.product_variants v on v.store_id = bc.store_id and v.id = bc.component_variant_id
      left join commerce.variant_availability va on va.store_id = v.store_id and va.variant_id = v.id
      where bc.store_id = ${storeId}::uuid and bc.bundle_variant_id = ${String(set.variant)}::uuid order by v.sku
    `);
    return { id: String(set.id), variant: String(set.variant), price: Number(set.price), parts: parts.map((r) => ({ variant: String(r.variant), product: String(r.product_id), sku: String(r.sku), quantity: Number(r.quantity), inStock: Number(r.in_stock) })) };
  };

  it("takes bids on the set, holds its works meanwhile and names it on them, and keeps what is in it", async () => {
    const set = await setFacts();
    expect(set.parts.length).toBeGreaterThan(1);
    // One of its works hangs in the auction by itself: while they may be sold alone they are auctioned one by one, and the set is not.
    expect(set.parts.map((p) => p.product)).toContain(work.id);
    await db().execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${storeId}::uuid, ${set.id}::uuid, ${auctioned}::uuid)`);
    expect((await placeBid(shop(), kari, set.id, set.price)).said).toBe("unavailable");
    await db().execute(sql`update commerce.products set bundle_together = true where id = ${set.id}::uuid`);
    expect(await placeBid(shop(), kari, set.id, set.price + 50_000)).toMatchObject({ said: "leading", priceMinor: set.price });
    const { tileFacts } = await import("./shop-tiles");
    const facts = (await tileFacts(storeId, no, [set.id, ...set.parts.map((p) => p.product)])).facts;
    expect(facts[set.id]).toMatchObject({ buy: null, buying: { open: false, bids: true } });
    for (const part of set.parts) {
      expect(facts[part.product].buy).toBeNull();
      expect(facts[part.product].buying?.text).toMatch(/^Selges bare som del av «.+»$/);
      expect((await placeBid(shop(), ola, part.product, 10_000_000)).said).toBe("unavailable");
    }
    // A save of the bundle that changes what is in it is refused while its lot is held.
    const { componentProblems } = await import("./bundles");
    type Given = Parameters<typeof componentProblems>[2];
    const given = (parts: typeof set.parts) => ({ kind: "bundle", vatCategory: "standard", bundle: { pricing: "fixed", percentOff: 0, together: false, components: parts.map((p) => ({ variantId: p.variant, quantity: p.quantity })) } }) as unknown as Given;
    expect(await componentProblems(db(), storeId, given([...set.parts].reverse()), "nb-NO", set.id)).toEqual([]);
    expect(await componentProblems(db(), storeId, given(set.parts.slice(1)), "nb-NO", set.id)).toEqual([expect.stringMatching(/^This bundle is being auctioned/)]);
  });

  it("makes the winner one order line at the winning bid, with the works it is made of, each drawn from its own stock", async () => {
    const before = await setFacts();
    const won = await placeBid(shop(), ola, before.id, before.price + 90_000);
    expect(won.said).toBe("leading");
    await end(won.lotId!);
    const charged = fake.charges.length;
    expect(await settleLot(storeId, won.lotId!)).toBe("charged");
    expect(fake.charges).toHaveLength(charged + 1);
    const settled = await lot(won.lotId!);
    expect(settled.status).toBe("sold");
    const lines = await db().execute<Row>(sql`
      select l.id, l.variant_id, l.quantity, l.unit_price_minor from commerce.order_lines l where l.store_id = ${storeId}::uuid and l.order_id = ${String(settled.order_id)}::uuid
    `);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ variant_id: before.variant, quantity: 1 });
    expect(Number(lines[0].unit_price_minor)).toBe(Number(settled.price_minor));
    const frozen = await db().execute<Row>(sql`
      select variant_id, sku, quantity from commerce.order_line_components where store_id = ${storeId}::uuid and order_line_id = ${String(lines[0].id)}::uuid order by sku
    `);
    expect(frozen.map((c) => ({ variant: c.variant_id, sku: c.sku, quantity: c.quantity }))).toEqual(before.parts.map(({ variant, sku, quantity }) => ({ variant, sku, quantity })));
    const after = await setFacts();
    expect(after.parts.map((p) => p.inStock)).toEqual(before.parts.map((p) => p.inStock - p.quantity));
  });
});
