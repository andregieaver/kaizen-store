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
  await db().execute(sql`insert into commerce.product_terms (store_id, product_id, term_id) values (${storeId}::uuid, ${work.id}::uuid, ${String(term.id)}::uuid)`);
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
