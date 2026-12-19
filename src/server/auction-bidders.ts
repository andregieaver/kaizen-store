import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import type { DeliveryAddressInput } from "@/lib/delivery-address";
import type { Market } from "@/lib/markets";
import { marketPath, storeOrigin } from "@/lib/paths";

import { cardAccount, detachCard, openCardSetup, savedCard } from "./saved-cards";
import { platformStripe } from "./stripe";
import { col, typedRow } from "./typed-rows";

/**
 * What a bidder keeps with a store (D1058, D1059, `docs/showroom.md` step S7): the address a won work is sent to and the card the winning
 * bid is charged to, saved on the store's Stripe account by Stripe's own page with the person's agreement. A bid is taken only from a person
 * who has both (`ready`), so an auction never ends on a winner nobody can charge or send to.
 */

export type Bidder = {
  /** Whether a page of the store sells by auction now: the bidding page is there for no other store. */
  holds: boolean;
  /** Whether the person has kept anything here. */
  known: boolean;
  address: Partial<DeliveryAddressInput> & { country?: string };
  /** How the kept card reads ("Visa •••• 4242"); empty with none. */
  cardLabel: string;
  hasCard: boolean;
  /** The card is on the account the store takes payment on now: one that is not cannot be charged and is saved again. */
  cardCurrent: boolean;
  /** An address in the country bids are taken in, and a card on the account the store takes payment on now. */
  ready: boolean;
  /** A bid of theirs stands on a work that is not settled: the card stays until it is. */
  bidding: boolean;
};

const bidderRow = z.object({
  holds: col.bool,
  known: col.bool,
  shipping_address: z.unknown(),
  card_label: col.textOrNull,
  has_card: col.bool,
  card_current: col.bool,
  bidding: col.bool,
});

/** The person's bidding details in this store, in one read; `marketCode` is the country bids are taken in (the store's own). */
export async function getBidder(storeId: string, customerId: string, marketCode: string): Promise<Bidder> {
  const row = await typedRow(
    bidderRow,
    sql`
      select exists (select 1 from commerce.pages pg
                      where pg.store_id = ${storeId}::uuid and pg.buy_windows is not null and pg.type <> 'variant'
                        and pg.buy_windows @> '[{"auction": true}]'::jsonb) as holds,
             b.customer_id is not null as known, b.shipping_address, b.card_label, b.payment_method is not null as has_card,
             b.payment_method is not null and exists (
               select 1 from commerce.payment_providers p
               join commerce.stripe_accounts a on a.store_id = p.store_id and a.mode = p.active_mode and a.card_payments = 'active'
               where p.store_id = ${storeId}::uuid and p.provider = 'stripe' and p.enabled and p.active_mode::text = b.mode and a.account_id = b.stripe_account
             ) as card_current,
             exists (select 1 from commerce.auction_bids bid
                     join commerce.auction_lots l on l.store_id = bid.store_id and l.id = bid.lot_id and l.status in ('open', 'settling', 'unpaid')
                     where bid.store_id = ${storeId}::uuid and bid.customer_id = ${customerId}::uuid and bid.removed_at is null) as bidding
      from (values (1)) one (n)
      left join commerce.auction_bidders b on b.store_id = ${storeId}::uuid and b.customer_id = ${customerId}::uuid
    `,
  );
  const address = (row?.shipping_address && typeof row.shipping_address === "object" ? row.shipping_address : {}) as Bidder["address"];
  return {
    holds: Boolean(row?.holds),
    known: Boolean(row?.known),
    address,
    cardLabel: row?.card_label ?? "",
    hasCard: Boolean(row?.has_card),
    cardCurrent: Boolean(row?.card_current),
    ready: Boolean(row?.card_current) && address.country === marketCode && Boolean(address.line1),
    bidding: Boolean(row?.bidding),
  };
}

/** Whether My account shows Bidding: a page of the store sells by auction, or the person keeps details here. One small read. */
export async function biddingShown(storeId: string, customerId: string): Promise<boolean> {
  const row = await typedRow(
    z.object({ yes: col.bool }),
    sql`
      select exists (select 1 from commerce.pages pg
                      where pg.store_id = ${storeId}::uuid and pg.buy_windows is not null and pg.type <> 'variant'
                        and pg.buy_windows @> '[{"auction": true}]'::jsonb)
          or exists (select 1 from commerce.auction_bidders b where b.store_id = ${storeId}::uuid and b.customer_id = ${customerId}::uuid) as yes
    `,
  );
  return row?.yes ?? false;
}

export type BidderCardProblem = "consent" | "payments_off" | "payment_error";
export type BidderCardResult = { ok: true; url: string } | { ok: false; problem: BidderCardProblem };

const kept = z.object({ stripe_account: col.textOrNull, mode: col.textOrNull, stripe_customer: col.textOrNull, payment_method: col.textOrNull });

/**
 * Keeps the address and opens Stripe's page that saves the card: the person agrees that the card is charged when a bid of theirs wins. The
 * card is theirs here once Stripe sends them back (`finishBidderCard()`). A card kept on an account the store no longer takes payment on
 * cannot be charged, so it is let go first.
 */
export async function startBidderCard(
  shop: { storeId: string; storeSlug: string; market: Market },
  customer: { id: string; email: string; name: string },
  input: { address: DeliveryAddressInput; consent: boolean },
  origin: string,
): Promise<BidderCardResult> {
  if (!input.consent) return { ok: false, problem: "consent" };
  const account = await cardAccount(shop.storeId);
  if (!account) return { ok: false, problem: "payments_off" };
  const address = JSON.stringify({ ...input.address, country: shop.market.code });
  const row = await typedRow(
    kept,
    sql`
      insert into commerce.auction_bidders (store_id, customer_id, shipping_address)
      values (${shop.storeId}::uuid, ${customer.id}::uuid, ${address}::jsonb)
      on conflict (store_id, customer_id) do update set shipping_address = excluded.shipping_address, updated_at = now()
      returning stripe_account, mode, stripe_customer, payment_method
    `,
  );
  const sameAccount = row?.stripe_account === account.accountId && row.mode === account.mode;
  if (row?.payment_method && !sameAccount) {
    await detachCard(row.mode, row.stripe_account, row.payment_method);
    await db().execute(sql`
      update commerce.auction_bidders set payment_method = null, card_label = '', consent_at = null, updated_at = now()
      where store_id = ${shop.storeId}::uuid and customer_id = ${customer.id}::uuid
    `);
  }
  const base = `${storeOrigin(shop.storeSlug) ?? origin}${marketPath(shop.storeSlug, shop.market.slug)}`;
  try {
    const session = await openCardSetup(account, {
      storeId: shop.storeId,
      person: customer,
      stripeCustomer: sameAccount && row?.stripe_customer ? row.stripe_customer : null,
      about: { key: "bidder_id", id: customer.id },
      customerKey: `bidder-customer-${customer.id}-${account.accountId}`,
      description: "Card kept for bidding",
      currency: shop.market.currency,
      lang: shop.market.lang,
      successUrl: `${base}/account/bidding?setup={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${base}/account/bidding`,
    });
    await db().execute(sql`
      update commerce.auction_bidders set stripe_account = ${account.accountId}, mode = ${account.mode}, stripe_customer = ${session.stripeCustomer},
        setup_session = ${session.sessionId}, updated_at = now()
      where store_id = ${shop.storeId}::uuid and customer_id = ${customer.id}::uuid
    `);
    return session.url ? { ok: true, url: session.url } : { ok: false, problem: "payment_error" };
  } catch {
    return { ok: false, problem: "payment_error" };
  }
}

/** Back from Stripe with the card saved: the bidder keeps it, with their agreement's time as evidence. Safe to run more than once. */
export async function finishBidderCard(storeId: string, customerId: string, sessionId: string): Promise<boolean> {
  const row = await typedRow(
    kept,
    sql`
      select stripe_account, mode, stripe_customer, payment_method from commerce.auction_bidders
      where store_id = ${storeId}::uuid and customer_id = ${customerId}::uuid and setup_session = ${sessionId}
    `,
  );
  if (!row?.stripe_account || (row.mode !== "test" && row.mode !== "live")) return false;
  const stripe = platformStripe(row.mode);
  const card = stripe && (await savedCard(stripe, row.stripe_account, sessionId));
  if (!card) return false;
  await db().execute(sql`
    update commerce.auction_bidders set payment_method = ${card.methodId}, card_label = ${card.label}, consent_at = now(), setup_session = null, updated_at = now()
    where store_id = ${storeId}::uuid and customer_id = ${customerId}::uuid and setup_session = ${sessionId}
  `);
  // The card it replaces is no longer kept.
  if (row.payment_method && row.payment_method !== card.methodId) await detachCard(row.mode, row.stripe_account, row.payment_method);
  return true;
}

/** Changes where a won work is sent, for a person who keeps details here; false for one who does not. */
export async function setBidderAddress(storeId: string, customerId: string, marketCode: string, address: DeliveryAddressInput): Promise<boolean> {
  const changed = await db().execute(sql`
    update commerce.auction_bidders set shipping_address = ${JSON.stringify({ ...address, country: marketCode })}::jsonb, updated_at = now()
    where store_id = ${storeId}::uuid and customer_id = ${customerId}::uuid
    returning customer_id
  `);
  return changed.length > 0;
}

export type RemoveCardResult = "removed" | "none" | "bidding" | "try_again";

/**
 * Lets the kept card go, at Stripe first: `bidding` while a bid of theirs stands on a work that is not settled (the card is what the bid
 * promised), `try_again` when Stripe could not be asked, so a card is never forgotten here while it is still saved there.
 */
export async function removeBidderCard(storeId: string, customerId: string): Promise<RemoveCardResult> {
  const row = await typedRow(
    kept.extend({ bidding: col.bool }),
    sql`
      select b.stripe_account, b.mode, b.stripe_customer, b.payment_method,
             exists (select 1 from commerce.auction_bids bid
                     join commerce.auction_lots l on l.store_id = bid.store_id and l.id = bid.lot_id and l.status in ('open', 'settling', 'unpaid')
                     where bid.store_id = b.store_id and bid.customer_id = b.customer_id and bid.removed_at is null) as bidding
      from commerce.auction_bidders b
      where b.store_id = ${storeId}::uuid and b.customer_id = ${customerId}::uuid
    `,
  );
  if (!row?.payment_method) return "none";
  if (row.bidding) return "bidding";
  const done = await detachCard(row.mode, row.stripe_account, row.payment_method);
  if (done === "failed" || done === "no_client") return "try_again";
  await db().execute(sql`
    update commerce.auction_bidders set payment_method = null, card_label = '', consent_at = null, setup_session = null, updated_at = now()
    where store_id = ${storeId}::uuid and customer_id = ${customerId}::uuid and payment_method = ${row.payment_method}
  `);
  return "removed";
}
