import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every reader of `payments.provider` (wave 3, run 2, D173, `docs/wave-3-orders.md` 3.1 and 6.5(d), review fix). Money taken outside Kaizen is a payment with provider `manual`: a reader that
 * names `'stripe'` or `'venue'` and was written before it silently leaves such an order out (the order page's key, the withdrawal link, the terms record). This test reads the source and fails for a
 * reader that is not in the list below, with the reason it is right to name the providers it names, and for any reader of the order page's key that leaves `'manual'` out.
 *
 * To add a reader: decide which providers it must see, and add the file (or its new count) here with the reason. A count that changed is a reader that was added or removed.
 */
const READERS: Record<string, { count: number; reason: string }> = {
  "src/server/invoice-settings.ts": { count: 1, reason: "reads `payment_providers` (the store's Stripe settings), not payments" },
  "src/server/settings.ts": { count: 6, reason: "reads `payment_providers` (the store's Stripe switches and keys), not payments" },
  "src/server/control-center.ts": { count: 1, reason: "reads `payment_providers` (is Stripe on), not payments" },
  "src/server/connect.ts": { count: 2, reason: "reads `platform_webhooks`, Kaizena Flow's own endpoints at Stripe" },
  "src/server/referral-billing.ts": { count: 1, reason: "reads `platform_webhooks`" },
  "src/server/stripe-refunds.ts": { count: 1, reason: "a refund Stripe reports belongs to the Stripe payment it names; a manual refund is never reported by Stripe" },
  "src/server/stripe-webhooks.ts": { count: 2, reason: "Stripe's events are recorded once under the provider `stripe` (`webhook_events`), and the platform home counts those that failed (`failedWebhookEvents()`), which are events, not payments; a session's payment is found by `applyPaymentAnswer()` under the answer's own provider (D292)" },
  "src/server/plan-changes.ts": { count: 4, reason: "a plan change's prorated invoice is Stripe's, recorded once by its invoice id (D921); the subscriptions it reads are Stripe's or Kaizena Flow's own free ones (`provider`), never a draft order" },
  "src/server/subscriptions.ts": { count: 3, reason: "a subscription's payments and Kaizena Flow's webhook endpoint are Stripe's; a draft order is never a subscription" },
  "src/server/subscription-reminders.ts": { count: 1, reason: "reads `subscriptions.provider`, not payments: a free subscription (D913, provider `none`) is never charged, so it gets no reminder" },
  "src/server/standing-orders.ts": { count: 2, reason: "a weekly delivery's saved card and pay link are Stripe's; a draft order is never a delivery" },
  "src/server/status.ts": {
    count: 5,
    reason:
      "the status page asks Stripe about its own pending checkouts, counts its unprocessed events (D408), reads Kaizena Flow's own endpoints, and counts Stripe's payments beside Stripe's events to hear silence (PSI REL-02); manual payments send no events",
  },
  "src/server/no-show.ts": { count: 1, reason: "a no-show fee is charged to the card Stripe saved with a deposit; a booking is never a draft order" },
  "src/server/dac7.ts": { count: 2, reason: "a host's orders are paid through Stripe on the host's account (D71); a draft order has no host" },
  "src/server/host-payments.ts": { count: 3, reason: "a host's payments and commissions are Stripe's (D71); a draft order has no host" },
  "src/server/checkout.ts": { count: 3, reason: "closes the Stripe sessions or Mollie payments of an order waiting for payment (D292); a manual payment has no session" },
  "src/server/live-drills.ts": { count: 5, reason: "a drill touches only an order paid through Stripe, on a test account, and reads Kaizena Flow's own endpoints and events (D406)" },
  "src/server/stripe-endpoints.ts": { count: 2, reason: "reads `platform_webhooks`, Kaizena Flow's own endpoints at Stripe" },
  "src/server/store-closure.ts": { count: 1, reason: "counts pending Stripe sessions that closing a store must wait for" },
  "src/server/privacy-erasure.ts": { count: 1, reason: "closes pending Stripe sessions before an unpaid order is cancelled" },
  "src/server/draft-pay.ts": { count: 3, reason: "the draft's pay link opens, counts and closes Stripe sessions" },
  "src/server/company-approvals.ts": { count: 1, reason: "an approved company order's pay press counts its earlier Stripe sessions for the idempotency key (D321 C.2)" },
  "src/server/draft-sessions.ts": { count: 1, reason: "closes the pending Stripe sessions of a draft's order" },
  "src/server/draft-orders.ts": { count: 2, reason: "counts a draft order's pending Stripe sessions in the transaction that records money paid outside (and a comment naming the manual provider)" },
  "src/server/order-admin.ts": {
    count: 9,
    reason:
      "the refund code: refundable is Stripe's, manual's and an exchange order's credit (D239); a refund is split over the order's captured Stripe payments on a connected account and manual ones (recorded, no Stripe call), each within what it has left (D174 review), and an exchange payment is refunded at the original order's payment it came from, Stripe's or manual (D239 4.6); the venue's pending balance is marked paid there",
  },
  "src/server/exchanges.ts": {
    count: 6,
    reason:
      "exchanges (D239): which of the original order's captured payments the transfer comes from (Stripe's first, then manual) and whether Kaizena Flow can refund it (Stripe on a connected account, or manual); the Stripe session of a difference; the manual payment of a difference recorded outside Kaizena Flow; a returned order's Stripe mode for the test-mode block",
  },
  "src/server/exchange-pay.ts": { count: 1, reason: "the exchange's pay link counts its Stripe sessions for a new idempotency key per press (D239)" },
  "src/server/order-edits.ts": {
    count: 7,
    reason:
      "an order change (D174): whether the order was paid through Stripe (a lower total is refunded there) or only outside Kaizena Flow (refunded by being recorded), its test mode, what is left to refund (Stripe's and manual's captured money), the manual payment that records a change paid outside Kaizena Flow, and the order's cash recorded outside Kaizena Flow for the country's cash ceiling (review fix)",
  },
  "src/server/order-edit-emails.ts": { count: 1, reason: "the change email says the store pays a refund back itself when the refunded payment was taken outside Kaizena Flow (manual)" },
  "src/server/order-export.ts": { count: 1, reason: "flags a venue payment made in Stripe's test mode in the order file; a manual payment is never a test payment (`payments_manual_real`)" },
  "src/server/orders.ts": { count: 4, reason: "the order page's key reads stripe, mollie, venue, manual, exchange and terms (D293) payments; the other three read `payment_providers` (whether payments are on, Stripe's or Mollie's, D292)" },
  "src/server/auction-bidders.ts": { count: 1, reason: "reads `payment_providers` (whether the store takes payment by Stripe, and in which mode), to say whether a bidder's kept card is on that account (D1059); no payment is read" },
  "src/server/auction-settle.ts": { count: 1, reason: "reads `payment_providers` (whether the winner's kept card is on the store's current Stripe account and mode, D1061) before charging it; no payment is read" },
  "src/server/course-selling.ts": { count: 1, reason: "marks a course sale paid on a Stripe test account (D1008); a manual payment is never a test payment" },
  "src/server/buy-facts.ts": { count: 5, reason: "reads `payment_providers` (whether payments are on, the active mode, Mollie, the Stripe account and Klarna's state: the product page's cached buy facts, step 2.13), not payments" },
  "src/server/booking-changes.ts": { count: 1, reason: "the order page's key: stripe, venue and manual" },
  "src/server/withdrawals.ts": { count: 3, reason: "the order page's key as the withdrawal function's proof: stripe, venue and manual" },
  "src/server/withdraw-link.ts": { count: 1, reason: "the order page's key in the confirmation email's withdrawal link: stripe, venue and manual" },
  "src/server/shopper-emails.ts": {
    count: 2,
    reason: "the order page's key in the confirmation email's order link: stripe, venue, manual and an exchange order's exchange payment (D239); what an exchange order's customer paid on top of the credit (stripe and manual)",
  },
  "src/server/bank-payments.ts": {
    count: 1,
    reason: "finds the manual bank transfer `recordTermsPaidOutside()` just wrote for a balance on terms paid from the bank's statement (D487), to post it and match its line",
  },
  "src/server/checkout-terms.ts": { count: 1, reason: "the order page's key for the terms the order was placed under: stripe, venue and manual" },
  "src/db/schema.ts": { count: 1, reason: "a comment on the column naming the manual provider" },
  "src/server/payment-terms.ts": {
    count: 4,
    reason:
      "payment terms (D293): the terms payment (never money) that is the order page's key and is ended or voided, the Stripe or Mollie session of a balance (counted per press; settled when paid, part or whole, and ended when it lapses, by the provider the answer came from, D387), the order's cash recorded outside Kaizena Flow for the cash ceiling, and its pending sessions before money paid outside is recorded",
  },
  "src/server/payment-facts.ts": { count: 3, reason: "what a payment was, and its real fee (D290), is read from its Stripe charge (D288); a manual, venue or exchange payment keeps its own method and has no charge" },
  "src/server/payment-methods.ts": { count: 1, reason: "a bank payment on its way is a Stripe session waiting for the bank (D291); no other provider's payment waits so" },
  "src/server/payouts.ts": { count: 1, reason: "a Stripe payout's charge is tied to the Stripe payment it settles (D290); no other provider's payment is in a Stripe payout" },
  "src/server/analytics-totals.ts": { count: 3, reason: "Stripe's real fee replaces the estimate only for an order whose every captured Stripe payment has one (D290); other providers have no fee" },
  "src/server/payment-capture.ts": { count: 3, reason: "only a Stripe payment is held and captured later (D289); a manual, venue or exchange payment is never authorised" },
  "src/server/payment-disputes.ts": { count: 1, reason: "a Stripe dispute names a Stripe charge (D288); a payment taken outside Kaizena Flow is never disputed through Stripe" },
  "src/server/order-rules.ts": { count: 1, reason: "the rule condition `risk` reads Stripe's risk outcome (D288); other payments have none and the condition says so" },
  "src/server/analytics-payments-data.ts": { count: 4, reason: "Stripe's fee, real where read (D290) and otherwise estimated, is for Stripe payments only (D288); every captured payment, of any provider, is a row of the report" },
  "src/server/report-query.ts": { count: 2, reason: "a report cut by payment method groups an order's largest captured payment, and a refund's own payment, into methodGroup()'s groups (D345)" },
};

/** A condition on a payment's provider that names one of the three providers a payment can have. */
const READER = /provider\s*(?:=\s*|in\s*\([^)]*)'(?:stripe|venue|manual)'/g;
/** The order page's key: a list of providers with both stripe and venue in it. It must hold manual too. */
const KEY_LIST = /provider\s*in\s*\(([^)]*)\)/g;

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) sources(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

const root = path.resolve(__dirname, "../..");
const files = sources(path.join(root, "src"));

describe("every reader of payments.provider is known and says why (D173 review)", () => {
  it("is the list above: a new reader, or a removed one, is a decision to make", () => {
    const found: Record<string, number> = {};
    for (const file of files) {
      const count = (readFileSync(file, "utf8").match(READER) ?? []).length;
      if (count > 0) found[path.relative(root, file)] = count;
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(READERS).map(([file, { count }]) => [file, count])));
  });

  it("gives every entry a reason", () => {
    for (const [file, entry] of Object.entries(READERS)) expect(entry.reason.length, file).toBeGreaterThan(20);
  });

  it("leaves 'manual' out of no list that holds both 'stripe' and 'venue': the order page's key must see a payment taken outside Kaizena Flow", () => {
    const missing: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(KEY_LIST)) {
        const list = match[1];
        if (list.includes("'stripe'") && list.includes("'venue'") && !list.includes("'manual'")) missing.push(`${path.relative(root, file)}: ${match[0]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
