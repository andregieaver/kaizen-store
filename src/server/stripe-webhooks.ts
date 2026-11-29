import "server-only";

import { sql } from "drizzle-orm";
import { after } from "next/server";
import type Stripe from "stripe";
import { z } from "zod";

import { db } from "@/db/client";

import type { PaymentAnswer, PaymentState, ShopperAddress, ShopperDetails } from "@/lib/payment-providers";

import { log } from "./log";
import { col, typedRows } from "./typed-rows";
import { applyPaymentAnswer } from "./payment-outcome";
import { adoptDeliveryCard } from "./standing-orders";
import { sendOrderConfirmation } from "./shopper-emails";
import { applyIntentCanceled, authorizeFromSession } from "./payment-capture";
import { applyStripeDispute, isDisputeEvent } from "./payment-disputes";
import { applyPayout } from "./payouts";
import { awaitBankPayment } from "./payment-methods";
import { isPayoutEvent } from "@/lib/payouts";
import { readPaymentFacts } from "./payment-facts";
import { applyStripeRefund, isRefundEvent, paymentOfIntent, stripeForAccount } from "./stripe-refunds";
import { activateSubscription, renewSubscription, syncSubscription } from "./subscriptions";

const ID_ROW = z.object({ id: col.uuid });

/**
 * Records a Stripe event for a store and claims it (D529). False for an event that is done, or that another delivery
 * is working on now (Stripe retries and may send duplicates, also at the same moment): `commerce.claim_webhook_event()`.
 */
async function recordEvent(storeId: string, event: Stripe.Event): Promise<boolean> {
  const [row] = await typedRows(
    z.object({ mine: col.bool }),
    sql`select commerce.claim_webhook_event(${storeId}::uuid, 'stripe', ${event.id}, ${event.type}, ${JSON.stringify(event)}::jsonb) as mine`,
  );
  return row?.mine === true;
}

/** Done, or failed with its error kept and its claim given up, so Stripe's retry can take it at once. */
async function markProcessed(storeId: string, eventId: string, error?: string) {
  await db().execute(sql`
    update commerce.webhook_events
       set processed_at = ${error ? null : sql`now()`}, last_error = ${error ?? null}, claimed_at = ${error ? null : sql`claimed_at`}
     where store_id = ${storeId}::uuid and provider = 'stripe' and event_id = ${eventId}
  `);
}

/**
 * Stripe events of the last week that failed and are still not done, over every store, for the platform home (code review FV2):
 * Stripe retries for three days, so a count that stays is an event nobody will deliver again.
 */
export async function failedWebhookEvents(): Promise<number> {
  const [row] = await typedRows(
    z.object({ failed: col.int }),
    sql`select count(*)::int as failed from commerce.webhook_events
        where provider = 'stripe' and processed_at is null and last_error is not null and received_at > now() - interval '7 days'`,
  );
  return row?.failed ?? 0;
}

/** Applies a verified Stripe event to the store's orders and subscriptions. */
export async function handleStripeEvent(storeId: string, event: Stripe.Event): Promise<void> {
  const handled =
    event.type.startsWith("checkout.session.") ||
    event.type === "invoice.paid" ||
    event.type.startsWith("customer.subscription.") ||
    // Refunds (D159): a pending one completing, one made in Stripe's Dashboard.
    isRefundEvent(event.type) ||
    // Disputes (D288).
    isDisputeEvent(event.type) ||
    // A held card's hold ended (D289): its order is cancelled and its stock released.
    event.type === "payment_intent.canceled" ||
    // The store's payouts (D290).
    isPayoutEvent(event.type);
  if (!handled) return;
  if (!(await recordEvent(storeId, event))) return;
  try {
    if (event.type === "invoice.paid") {
      // A renewal, or a plan change's prorated charge (D921): each its own order and receipt.
      const invoice = event.data.object as Stripe.Invoice;
      const orderId =
        (await renewSubscription(storeId, invoice)) ??
        (invoice.billing_reason === "subscription_update" ? await (await import("./plan-changes")).recordPlanChange(storeId, invoice) : null);
      if (orderId) await sendOrderConfirmation(storeId, orderId);
    } else if (event.type.startsWith("customer.subscription.")) {
      await syncSubscription(storeId, event.data.object as Stripe.Subscription);
    } else if (isRefundEvent(event.type)) {
      const refund = event.data.object as Stripe.Refund;
      // The credit note is the database's (a trigger at commit); this brings the refund row up to date, or records the refund.
      await applyStripeRefund(storeId, refund, { account: event.account ?? null, stripe: await stripeForAccount(storeId, event.account) });
    } else if (event.type === "payment_intent.canceled") {
      const stripe = await stripeForAccount(storeId, event.account);
      await applyIntentCanceled(storeId, event.data.object as Stripe.PaymentIntent, (intent) => paymentOfIntent(storeId, intent, { stripe, account: event.account ?? null }));
    } else if (isPayoutEvent(event.type)) {
      await applyPayout(storeId, event.data.object as Stripe.Payout, event.account);
    } else if (isDisputeEvent(event.type)) {
      await applyStripeDispute(storeId, event.data.object as Stripe.Dispute, { account: event.account ?? null, stripe: await stripeForAccount(storeId, event.account) });
    } else {
      await applySession(storeId, event.data.object as Stripe.Checkout.Session, event.type);
    }
    await markProcessed(storeId, event.id);
  } catch (error) {
    // Said in the log as well as kept on the row (code review FV2): `last_error` alone was only ever seen as a daily count.
    log("error", "stripe.webhook_failed", { storeId, eventId: event.id, type: event.type, account: event.account ?? undefined }, error);
    await markProcessed(storeId, event.id, error instanceof Error ? error.message : String(error));
    throw error;
  }
}

/**
 * Brings the order behind a Checkout session up to date with it. Used for webhooks and when the shopper returns before the webhook has arrived. Stripe's
 * session is turned into a provider's answer (`stripeAnswer()`); what becomes of the order is decided by `applyPaymentAnswer()` for every provider (D292).
 */
export async function applySession(
  storeId: string,
  session: Stripe.Checkout.Session,
  eventType?: string,
): Promise<void> {
  await applyPaymentAnswer(storeId, stripeAnswer(session, eventType), {
    hold: async () => (await authorizeFromSession(storeId, session)) === "authorized",
    awaitBank: () => awaitBankPayment(storeId, session.id),
    afterPaid: async ({ orderId, delivery }) => {
      // What the payment was (D288): its method, wallet and Stripe's risk outcome, read once after the reply; the five-minute job reads any it missed.
      try {
        after(() => readPaymentFacts(storeId, session.id));
      } catch {
        // Not in a request (scripts, tests): the five-minute job reads it.
      }
      if (session.mode === "subscription") {
        await activateSubscription(storeId, orderId, session);
        // One plan runs at a time (D921): a paid plan starting ends the subscriber's free one.
        const [started] = await typedRows(ID_ROW, sql`
          select id from commerce.subscriptions where store_id = ${storeId}::uuid and first_order_id = ${orderId}::uuid
        `);
        // Loaded here only, as at checkout: every route reaching the webhook would carry plan changes (route budget).
        if (started) await (await import("./plan-changes")).endFreePlansOf(storeId, started.id);
      }
      if (delivery) await adoptDeliveryCard(storeId, orderId, session);
    },
  });
}

/**
 * A Checkout session as a provider's answer (D292): failed when Stripe says the bank payment failed, expired when the session is, paid once the money is in,
 * unsettled when the shopper finished but the money is not in yet (a held card, D289, or a bank payment on its way, D291), and who paid once it is complete.
 */
export function stripeAnswer(session: Stripe.Checkout.Session, eventType?: string): PaymentAnswer {
  const complete = session.status === "complete";
  const state: PaymentState =
    eventType === "checkout.session.async_payment_failed"
      ? "failed"
      : session.status === "expired" || eventType === "checkout.session.expired"
        ? "expired"
        : complete
          ? session.payment_status === "unpaid"
            ? "unsettled"
            : "paid"
          : "open";
  return { provider: "stripe", reference: session.id, state, shopper: complete ? stripeShopper(session) : null };
}

function stripeShopper(session: Stripe.Checkout.Session): ShopperDetails {
  const details = session.customer_details;
  const shipping = session.collected_information?.shipping_details;
  const address = (a: Stripe.Address | null | undefined): ShopperAddress | null =>
    a ? { line1: a.line1, line2: a.line2, postalCode: a.postal_code, city: a.city, country: a.country } : null;
  const billing = address(details?.address);
  const shipped = address(shipping?.address);
  return {
    email: details?.email ?? null,
    name: details?.name ?? null,
    phone: details?.phone ?? null,
    billing,
    shipping: shipped ? { name: shipping?.name ?? details?.name ?? null, address: shipped } : null,
  };
}
