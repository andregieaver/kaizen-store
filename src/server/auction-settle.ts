import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { saleFee, type PaymentModeName } from "@/lib/stripe-account";

import { storeFeeBps } from "./billing";
import { jobReport } from "./cache-events";
import { completeOrderPayment } from "./checkout";
import { newPayToken, placeDraftOrder } from "./draft-orders";
import { log } from "./log";
import { sendAuctionPay, sendOrderConfirmation, storeById } from "./shopper-emails";
import { platformStripe } from "./stripe";
import { col, typedRow, typedRows } from "./typed-rows";

/** How long the winner has to pay by link when the kept card is not charged: the work is held for them until then (D1061). */
const AUCTION_PAY_DAYS = 3;
/** A lot left in `settling` this long (a run that stopped half way) is settled again. */
const STUCK_MINUTES = 10;

export type SettleOutcome = "charged" | "pay_link" | "lapsed" | "busy";
export type SettleRun = { charged: number; payLink: number; lapsed: number; sold: number; letGo: number };

const LOT = z.object({ store_id: col.uuid, id: col.uuid });

/**
 * Every five minutes (D1061, `docs/showroom.md` S7.4): each lot whose bidding has ended is settled (`settleLot()`), and each lot waiting for
 * its winner to pay follows its order: paid, the lot is sold; cancelled (the pay link ran out, `expireDrafts()`), the work is let go.
 */
export async function settleAuctions(limit = 20): Promise<SettleRun> {
  const report = jobReport();
  const run: SettleRun = { charged: 0, payLink: 0, lapsed: 0, sold: 0, letGo: 0 };
  const due = await typedRows(
    LOT,
    sql`
      select store_id, id from commerce.auction_lots
      where ends_at <= now() and (status = 'open' or (status = 'settling' and updated_at < now() - make_interval(mins => ${STUCK_MINUTES})))
      order by ends_at limit ${limit}
    `,
  );
  for (const lot of due) {
    try {
      const outcome = await settleLot(lot.store_id, lot.id);
      if (outcome === "charged") run.charged += 1;
      else if (outcome === "pay_link") run.payLink += 1;
      else if (outcome === "lapsed") run.lapsed += 1;
    } catch (error) {
      report(error, "settle");
    }
  }
  const ended = await typedRows(
    z.object({ store_id: col.uuid, id: col.uuid, paid: z.boolean() }),
    sql`
      select l.store_id, l.id, o.status in ('paid', 'fulfilled', 'closed') as paid
      from commerce.auction_lots l
      join commerce.orders o on o.store_id = l.store_id and o.id = l.order_id
      where l.status = 'unpaid' and o.status <> 'pending_payment'
      limit ${limit}
    `,
  );
  for (const lot of ended) {
    await db().execute(sql`
      update commerce.auction_lots set status = ${lot.paid ? "sold" : "lapsed"}, updated_at = now()
      where store_id = ${lot.store_id}::uuid and id = ${lot.id}::uuid and status = 'unpaid'
    `);
    if (lot.paid) run.sold += 1;
    else run.letGo += 1;
  }
  return run;
}

const WINNER = z.object({
  market_code: col.text,
  currency: col.currency,
  price_minor: col.minorOrNull,
  variant_id: col.uuid,
  customer_id: col.uuid.nullable(),
  email: col.textOrNull,
  shipping_address: z.unknown(),
  title: col.text,
  sku: col.text,
  list_minor: col.minorOrNull,
  owner: col.uuid.nullable(),
});

/**
 * One lot whose bidding has ended. Taken first (`settling`), so two runs never settle it twice. The leading bid's bidder wins at the lot's
 * price, never at their limit: an order is made for them through a draft (`source = 'auction'`) at that price, with the market's delivery to
 * the address they keep for auctions, and the stock held for `AUCTION_PAY_DAYS`. Their kept card is then charged off session; refused or
 * missing, they are emailed a link to pay. With no bidder left, no address, or no order to be made (the store is closed, the work is gone),
 * the lot lapses and the work is let go. The winning bid is the order line's price only: the work's own price never changes.
 */
export async function settleLot(storeId: string, lotId: string): Promise<SettleOutcome> {
  const taken = await typedRow(
    z.object({ id: col.uuid }),
    sql`
      update commerce.auction_lots set status = 'settling', updated_at = now()
      where store_id = ${storeId}::uuid and id = ${lotId}::uuid and ends_at <= now()
        and (status = 'open' or (status = 'settling' and updated_at < now() - make_interval(mins => ${STUCK_MINUTES})))
      returning id
    `,
  );
  if (!taken) return "busy";
  const lapse = async (why: string): Promise<"lapsed"> => {
    await db().execute(sql`update commerce.auction_lots set status = 'lapsed', updated_at = now() where store_id = ${storeId}::uuid and id = ${lotId}::uuid`);
    log("info", "auction.lapsed", { storeId, lotId, why });
    return "lapsed";
  };
  const winner = await typedRow(
    WINNER,
    sql`
      select l.market_code::text as market_code, l.currency, l.price_minor, l.variant_id, b.customer_id, c.email, ab.shipping_address,
        coalesce((select t.title from commerce.product_translations t where t.product_id = p.id order by (t.locale = m.default_locale) desc, t.locale limit 1), p.handle) as title,
        v.sku, cp.amount_minor as list_minor,
        (select sm.account_id from commerce.store_members sm where sm.store_id = l.store_id and sm.role = 'owner' and sm.disabled_at is null order by sm.created_at limit 1) as owner
      from commerce.auction_lots l
      join commerce.markets m on m.store_id = l.store_id and m.code = l.market_code
      join commerce.products p on p.store_id = l.store_id and p.id = l.product_id
      join commerce.product_variants v on v.store_id = l.store_id and v.product_id = l.product_id and v.id = l.variant_id
      left join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = l.market_code
      left join commerce.auction_bids b on b.store_id = l.store_id and b.id = l.leader_bid_id and b.removed_at is null
      left join commerce.customers c on c.store_id = l.store_id and c.id = b.customer_id
      left join commerce.auction_bidders ab on ab.store_id = l.store_id and ab.customer_id = b.customer_id
      where l.store_id = ${storeId}::uuid and l.id = ${lotId}::uuid
    `,
  );
  if (!winner?.customer_id || !winner.email || winner.price_minor === null) return lapse("no_winner");
  const address = winner.shipping_address && typeof winner.shipping_address === "object" ? (winner.shipping_address as Record<string, string>) : null;
  if (!address?.line1) return lapse("no_address");
  if (!winner.owner) return lapse("no_owner");
  const store = await storeById(storeId);
  const market = store?.markets.find((m) => m.code === winner.market_code && m.currency === winner.currency);
  if (!store || !market) return lapse("no_market");

  const draft = await db().transaction(async (tx) => {
    const made = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        insert into commerce.draft_orders (store_id, number, market_code, market_slug, currency, locale, source, customer_id, email, phone,
          shipping_address, billing_address, internal_note)
        values (${storeId}::uuid, commerce.next_draft_number(${storeId}::uuid), ${market.code}, ${market.slug}, ${market.currency}, ${market.locale}, 'auction',
          ${winner.customer_id}::uuid, ${winner.email}, ${address.phone || null}, ${JSON.stringify(address)}::jsonb,
          ${JSON.stringify({ name: address.name ?? "" })}::jsonb, ${`Auction ${lotId}`})
        returning id
      `,
      tx,
    );
    if (!made) throw new Error("The auction's draft was not written.");
    await tx.execute(sql`
      insert into commerce.draft_order_lines (store_id, draft_id, position, variant_id, title, sku, quantity, unit_price_minor, list_price_minor, delivery, price_requested)
      values (${storeId}::uuid, ${made.id}::uuid, 0, ${winner.variant_id}::uuid, ${[...winner.title].slice(0, 120).join("")}, ${winner.sku}, 1,
        ${winner.price_minor}, ${winner.list_minor ?? winner.price_minor}, 'physical', false)
    `);
    return made.id;
  });
  const { token, hash } = newPayToken();
  const placed = await db().transaction((tx) =>
    placeDraftOrder(tx, { storeId, draftId: draft, actor: { accountId: winner.owner, kind: "system" }, validDays: AUCTION_PAY_DAYS, tokenHash: hash }),
  );
  if (!placed.ok) {
    await db().execute(sql`delete from commerce.draft_orders where store_id = ${storeId}::uuid and id = ${draft}::uuid and status = 'open'`);
    return lapse(placed.problems.map((p) => p.code).join(",") || "not_placed");
  }
  await db().execute(sql`
    update commerce.auction_lots set status = 'unpaid', order_id = ${placed.orderId}::uuid, updated_at = now()
    where store_id = ${storeId}::uuid and id = ${lotId}::uuid
  `);
  if (await chargeWinner(storeId, placed.orderId, winner.customer_id)) {
    await db().execute(sql`update commerce.auction_lots set status = 'sold', updated_at = now() where store_id = ${storeId}::uuid and id = ${lotId}::uuid and status = 'unpaid'`);
    await sendOrderConfirmation(storeId, placed.orderId).catch((error) => log("error", "auction.confirmation_failed", { storeId, lotId }, error));
    log("info", "auction.settled", { storeId, lotId, outcome: "charged" });
    return "charged";
  }
  await sendAuctionPay(storeId, lotId, token).catch((error) => log("error", "auction.pay_email_failed", { storeId, lotId }, error));
  log("info", "auction.settled", { storeId, lotId, outcome: "pay_link" });
  return "pay_link";
}

const CARD = z.object({
  total_minor: col.minor,
  currency: col.currency,
  number: col.text,
  stripe_account: col.textOrNull,
  mode: col.textOrNull,
  stripe_customer: col.textOrNull,
  payment_method: col.textOrNull,
});

/**
 * The winner's kept card charged for the order, off session, on the store's account with Kaizena Flow's usual sale fee (never a fee per bid).
 * Only a card kept with the store's current Stripe account and mode is tried. False when nothing was taken: the order then waits for the link.
 */
async function chargeWinner(storeId: string, orderId: string, customerId: string): Promise<boolean> {
  const row = await typedRow(
    CARD,
    sql`
      select o.total_minor, o.currency, o.number, b.stripe_account, b.mode, b.stripe_customer, b.payment_method
      from commerce.orders o
      join commerce.auction_bidders b on b.store_id = o.store_id and b.customer_id = ${customerId}::uuid
      join commerce.payment_providers pp on pp.store_id = o.store_id and pp.provider = 'stripe' and pp.enabled and pp.active_mode::text = b.mode
      join commerce.stripe_accounts a on a.store_id = pp.store_id and a.mode = pp.active_mode and a.card_payments = 'active' and a.account_id = b.stripe_account
      where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid and o.status = 'pending_payment'
    `,
  );
  const stripe = row?.mode ? platformStripe(row.mode as PaymentModeName) : null;
  if (!row || !stripe || !row.stripe_account || !row.stripe_customer || !row.payment_method) return false;
  const fee = saleFee(row.total_minor, await storeFeeBps(storeId));
  const metadata = { order_id: orderId, order_number: row.number, store_id: storeId, kind: "auction" };
  try {
    const intent = await stripe.paymentIntents.create(
      {
        amount: row.total_minor,
        currency: row.currency.toLowerCase(),
        customer: row.stripe_customer,
        payment_method: row.payment_method,
        off_session: true,
        confirm: true,
        description: `Order ${row.number}`,
        metadata,
        ...(fee !== null && { application_fee_amount: fee }),
      },
      { stripeAccount: row.stripe_account, idempotencyKey: `auction-${orderId}` },
    );
    if (intent.status !== "succeeded") return false;
    await db().execute(sql`
      insert into commerce.payments (store_id, order_id, provider, provider_reference, provider_account, amount_minor, currency, status, kaizen_fee_minor)
      values (${storeId}::uuid, ${orderId}::uuid, 'stripe', ${intent.id}, ${row.stripe_account}, ${row.total_minor}, ${row.currency}, 'captured', ${fee ?? 0})
    `);
    await completeOrderPayment(storeId, orderId, intent.id);
    return true;
  } catch (error) {
    // A refusal is the winner's bank's business, not an error: they are sent the link.
    log("info", "auction.charge_refused", { storeId, orderId, code: (error as { code?: string }).code ?? "unknown" });
    return false;
  }
}
