import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { toMarket } from "@/lib/markets";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));

/** The platform's Stripe client, faked: every call is kept, and a detach fails when told to. */
const fake = vi.hoisted(() => {
  const customers: { params: Record<string, unknown>; options: Record<string, unknown> }[] = [];
  const sessions: { params: Record<string, unknown>; options: Record<string, unknown> }[] = [];
  const detached: { id: string; account: unknown }[] = [];
  const setup = new Map<string, Record<string, unknown>>();
  const down = { detach: false };
  let made = 0;
  const client = {
    customers: {
      create: async (params: Record<string, unknown>, options: Record<string, unknown>) => {
        customers.push({ params, options });
        return { id: `cus_bid_${customers.length}` };
      },
    },
    paymentMethods: {
      detach: async (id: string, _params: unknown, options: { stripeAccount?: string }) => {
        if (down.detach) throw new Error("Stripe is not answering");
        detached.push({ id, account: options.stripeAccount });
        return { id };
      },
    },
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>, options: Record<string, unknown>) => {
          sessions.push({ params, options });
          const id = `cs_bid_${++made}`;
          setup.set(id, { status: "open" });
          return { id, url: `https://checkout.stripe.test/${id}` };
        },
        retrieve: async (id: string) => ({ id, ...setup.get(id) }),
      },
    },
  };
  return { client, customers, sessions, detached, setup, down };
});

vi.mock("./stripe", () => ({ platformStripe: () => fake.client }));

const bidders = await import("./auction-bidders");

const run = Date.now().toString(36);
const slug = `bidders-${run}`;
const no = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
let storeId: string;
let kari: string;
let ola: string;

const address = { name: "Kari Nordmann", line1: "Storgata 1", line2: "", postalCode: "0155", city: "Oslo", phone: "" };
const shop = () => ({ storeId, storeSlug: slug, market: no });
const person = (id: string) => ({ id, email: `${id}@example.com`, name: "Kari Nordmann" });
const saved = (session: string, method: string, last4 = "4242") =>
  fake.setup.set(session, { status: "complete", setup_intent: { status: "succeeded", payment_method: { id: method, type: "card", card: { brand: "visa", last4 } } } });
const kept = async (customerId: string) =>
  (
    await db().execute<Row>(sql`
      select stripe_account, mode, stripe_customer, payment_method, card_label, setup_session, consent_at is not null as agreed, shipping_address
      from commerce.auction_bidders where store_id = ${storeId}::uuid and customer_id = ${customerId}::uuid
    `)
  )[0];

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Auksjonen', null) as id`);
  storeId = String(store.id);
  await db().execute(sql`
    insert into commerce.stripe_accounts (store_id, mode, account_id, card_payments, requirements_due)
    values (${storeId}::uuid, 'test', ${`acct_${run}`}, 'active', false)
  `);
  await db().execute(sql`update commerce.payment_providers set enabled = true, active_mode = 'test' where store_id = ${storeId}::uuid`);
  for (const name of ["kari", "ola"]) {
    const [made] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email, name) values (${storeId}::uuid, ${`${name}-${run}@example.com`}, 'Kari Nordmann') returning id
    `);
    if (name === "kari") kari = String(made.id);
    else ola = String(made.id);
  }
});

beforeEach(() => {
  fake.sessions.length = 0;
  fake.detached.length = 0;
  fake.down.detach = false;
});

afterAll(async () => {
  await closeDb();
});

describe("a bidder's card and address (D1059)", () => {
  it("is nobody's until asked for: nothing kept, not ready, and no Bidding in My account of a store with no auction", async () => {
    expect(await bidders.getBidder(storeId, kari, "NO")).toEqual({ holds: false, known: false, address: {}, cardLabel: "", hasCard: false, cardCurrent: false, ready: false, bidding: false });
    expect(await bidders.biddingShown(storeId, kari)).toBe(false);
  });

  it("needs the person's agreement, keeps the address, and saves the card on the store's account with Stripe's own page", async () => {
    expect(await bidders.startBidderCard(shop(), person(kari), { address, consent: false }, "https://shop.test")).toEqual({ ok: false, problem: "consent" });
    expect(await kept(kari)).toBeUndefined();

    expect(await bidders.startBidderCard(shop(), person(kari), { address, consent: true }, "https://shop.test")).toEqual({ ok: true, url: "https://checkout.stripe.test/cs_bid_1" });
    expect(fake.customers.at(-1)).toMatchObject({ params: { metadata: { customer_id: kari, bidder_id: kari } }, options: { stripeAccount: `acct_${run}` } });
    const { params, options } = fake.sessions[0];
    expect(options).toEqual({ stripeAccount: `acct_${run}` });
    expect(params).toMatchObject({ mode: "setup", currency: "nok", customer: "cus_bid_1", locale: "nb", metadata: { bidder_id: kari, store_id: storeId } });
    expect(String(params.success_url)).toContain("/account/bidding?setup={CHECKOUT_SESSION_ID}");
    // The address is kept at once, in the country bids are taken in; the card is not theirs until Stripe has it.
    expect(await kept(kari)).toMatchObject({ payment_method: null, agreed: false, setup_session: "cs_bid_1", shipping_address: { city: "Oslo", country: "NO" } });
    expect(await bidders.getBidder(storeId, kari, "NO")).toMatchObject({ known: true, hasCard: false, ready: false });
    expect(await bidders.finishBidderCard(storeId, kari, "cs_bid_1")).toBe(false);
    // Another person's session finishes nothing.
    saved("cs_bid_1", "pm_first");
    expect(await bidders.finishBidderCard(storeId, ola, "cs_bid_1")).toBe(false);

    expect(await bidders.finishBidderCard(storeId, kari, "cs_bid_1")).toBe(true);
    expect(await kept(kari)).toMatchObject({ stripe_account: `acct_${run}`, mode: "test", stripe_customer: "cus_bid_1", payment_method: "pm_first", card_label: "Visa •••• 4242", setup_session: null, agreed: true });
    expect(await bidders.getBidder(storeId, kari, "NO")).toMatchObject({ known: true, hasCard: true, cardCurrent: true, cardLabel: "Visa •••• 4242", ready: true, bidding: false });
    // Run again, as a reloaded page does: nothing changes and nothing is detached.
    expect(await bidders.finishBidderCard(storeId, kari, "cs_bid_1")).toBe(false);
    expect(fake.detached).toEqual([]);
    // A person who keeps details sees Bidding in My account, auction or not.
    expect(await bidders.biddingShown(storeId, kari)).toBe(true);
    expect(await bidders.biddingShown(storeId, ola)).toBe(false);
  });

  it("changes the card for the same person at Stripe and lets the old one go", async () => {
    const before = fake.customers.length;
    expect(await bidders.startBidderCard(shop(), person(kari), { address: { ...address, line1: "Storgata 2" }, consent: true }, "https://shop.test")).toMatchObject({ ok: true });
    expect(fake.customers.length).toBe(before);
    expect(fake.sessions[0].params).toMatchObject({ customer: "cus_bid_1" });
    // Until the new card is saved, the old one stands: a bid placed meanwhile can still be charged.
    expect(await bidders.getBidder(storeId, kari, "NO")).toMatchObject({ ready: true, cardLabel: "Visa •••• 4242", address: { line1: "Storgata 2" } });
    const session = String((await kept(kari)).setup_session);
    saved(session, "pm_second", "1881");
    expect(await bidders.finishBidderCard(storeId, kari, session)).toBe(true);
    expect(await kept(kari)).toMatchObject({ payment_method: "pm_second", card_label: "Visa •••• 1881" });
    expect(fake.detached).toEqual([{ id: "pm_first", account: `acct_${run}` }]);
  });

  it("changes the address of a person who keeps details, and of nobody else", async () => {
    expect(await bidders.setBidderAddress(storeId, kari, "NO", { ...address, line1: "Fjordgata 9", city: "Bergen" })).toBe(true);
    expect((await bidders.getBidder(storeId, kari, "NO")).address).toMatchObject({ line1: "Fjordgata 9", city: "Bergen", country: "NO" });
    expect(await bidders.setBidderAddress(storeId, ola, "NO", address)).toBe(false);
    expect(await kept(ola)).toBeUndefined();
    // An address in another country is not one a won work is sent to: not ready there.
    expect(await bidders.getBidder(storeId, kari, "SE")).toMatchObject({ hasCard: true, ready: false });
  });

  it("keeps the card while a bid of theirs stands, keeps it when Stripe cannot be asked, and lets it go otherwise", async () => {
    const [variant] = await db().execute<Row>(sql`select id, product_id from commerce.product_variants where store_id = ${storeId}::uuid limit 1`);
    const [lot] = await db().execute<Row>(sql`
      insert into commerce.auction_lots (store_id, product_id, variant_id, market_code, currency, start_minor, price_minor, soft_seconds, ends_at)
      values (${storeId}::uuid, ${String(variant.product_id)}::uuid, ${String(variant.id)}::uuid, 'NO', 'NOK', 100000, 100000, 180, now() + interval '1 day')
      returning id
    `);
    await db().execute(sql`
      insert into commerce.auction_bids (store_id, lot_id, customer_id, max_minor) values (${storeId}::uuid, ${String(lot.id)}::uuid, ${kari}::uuid, 120000)
    `);
    expect(await bidders.getBidder(storeId, kari, "NO")).toMatchObject({ bidding: true });
    expect(await bidders.removeBidderCard(storeId, kari)).toBe("bidding");
    expect(fake.detached).toEqual([]);

    // The auction is settled another way: the bid no longer holds the card.
    await db().execute(sql`update commerce.auction_lots set status = 'lapsed' where id = ${String(lot.id)}::uuid`);
    fake.down.detach = true;
    expect(await bidders.removeBidderCard(storeId, kari)).toBe("try_again");
    expect(await kept(kari)).toMatchObject({ payment_method: "pm_second", agreed: true });

    fake.down.detach = false;
    expect(await bidders.removeBidderCard(storeId, kari)).toBe("removed");
    expect(fake.detached).toEqual([{ id: "pm_second", account: `acct_${run}` }]);
    expect(await kept(kari)).toMatchObject({ payment_method: null, card_label: "", agreed: false, shipping_address: { city: "Bergen" } });
    expect(await bidders.getBidder(storeId, kari, "NO")).toMatchObject({ known: true, hasCard: false, ready: false });
    expect(await bidders.removeBidderCard(storeId, kari)).toBe("none");
    expect(await bidders.removeBidderCard(storeId, ola)).toBe("none");
  });

  it("lets a card go that was saved on an account the store no longer takes payment on, before saving one on the new", async () => {
    expect(await bidders.startBidderCard(shop(), person(ola), { address, consent: true }, "https://shop.test")).toMatchObject({ ok: true });
    const first = String((await kept(ola)).setup_session);
    saved(first, "pm_old");
    expect(await bidders.finishBidderCard(storeId, ola, first)).toBe(true);
    expect(await bidders.getBidder(storeId, ola, "NO")).toMatchObject({ ready: true });

    // The store moves to another account: the card cannot be charged there.
    await db().execute(sql`update commerce.stripe_accounts set account_id = ${`acct_2${run}`} where store_id = ${storeId}::uuid and mode = 'test'`);
    expect(await bidders.getBidder(storeId, ola, "NO")).toMatchObject({ hasCard: true, cardCurrent: false, ready: false });
    fake.detached.length = 0;
    const customersBefore = fake.customers.length;
    expect(await bidders.startBidderCard(shop(), person(ola), { address, consent: true }, "https://shop.test")).toMatchObject({ ok: true });
    expect(fake.detached).toEqual([{ id: "pm_old", account: `acct_${run}` }]);
    // A new person at Stripe, on the new account.
    expect(fake.customers.length).toBe(customersBefore + 1);
    expect(fake.sessions.at(-1)?.options).toEqual({ stripeAccount: `acct_2${run}` });
    expect(await kept(ola)).toMatchObject({ stripe_account: `acct_2${run}`, payment_method: null, agreed: false });
  });

  it("says a store holds an auction once a published page sells a showroom that way", async () => {
    const showroom = { id: "b1", type: "showroom", categories: ["00000000-0000-4000-8000-000000000001"], tags: [], auction: true, buyUntil: "2099-01-01T00:00:00.000Z" };
    const content = JSON.stringify({ title: "Show", rows: [{ id: "r1", columns: [{ id: "c1", blocks: [showroom] }] }] });
    await db().execute(sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at) values (${storeId}::uuid, 'page', ${`auction-${run}`}, ${content}::jsonb, ${content}::jsonb, now())
    `);
    const [stranger] = await db().execute<Row>(sql`
      insert into commerce.customers (store_id, email, name) values (${storeId}::uuid, ${`new-${run}@example.com`}, 'Ny') returning id
    `);
    expect(await bidders.getBidder(storeId, String(stranger.id), "NO")).toMatchObject({ holds: true, known: false });
    expect(await bidders.biddingShown(storeId, String(stranger.id))).toBe(true);
  });

  it("says payments are off in a store that takes none", async () => {
    await db().execute(sql`update commerce.payment_providers set enabled = false where store_id = ${storeId}::uuid`);
    expect(await bidders.startBidderCard(shop(), person(kari), { address, consent: true }, "https://shop.test")).toEqual({ ok: false, problem: "payments_off" });
    await db().execute(sql`update commerce.payment_providers set enabled = true where store_id = ${storeId}::uuid`);
  });
});
