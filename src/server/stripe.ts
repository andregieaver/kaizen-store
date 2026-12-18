import "server-only";

import Stripe from "stripe";

import { PAYOUT_EVENTS } from "@/lib/payouts";
import { stripeEndpoint } from "@/lib/stripe-endpoint";
import type { PaymentModeName } from "@/lib/stripe-account";

import { platformSecretKey } from "./stripe-keys";
import { envVar } from "@/lib/env";

export { platformModes, platformPublishableKey } from "./stripe-keys";

/**
 * The Stripe API version every call and every webhook endpoint Kaizena Flow makes is pinned to (PSI DATA-03): the one this SDK's types
 * describe, so an upgrade of the SDK is a change made on purpose here, never a silent one in what Stripe answers or sends.
 */
export const STRIPE_API_VERSION = "2026-08-26.dahlia" as const;

/** Stripe's own API, or the end-to-end build's stand-in on this machine (`stripeEndpoint()`: never on Vercel, never without the switch). */
const endpoint = stripeEndpoint({ testUrl: envVar("STRIPE_TEST_URL"), allowTest: envVar("STRIPE_ALLOW_TEST_URL"), vercel: envVar("VERCEL") });

const OPTIONS: Stripe.StripeConfig = {
  apiVersion: STRIPE_API_VERSION,
  maxNetworkRetries: 2,
  timeout: 15_000,
  appInfo: { name: "Kaizena Flow" },
  ...(endpoint ?? {}),
};

/** A Stripe client for a store's own secret key (payments before Connect). */
export function stripeFor(secretKey: string): Stripe {
  return new Stripe(secretKey, OPTIONS);
}

const clients = new Map<string, Stripe>();

/**
 * Kaizen's own Stripe account (the Connect platform) for a mode, from
 * STRIPE_SECRET_KEY_TEST / STRIPE_SECRET_KEY_LIVE. Null if not configured.
 * Calls for a store pass `{ stripeAccount }` so they run on its account.
 */
export function platformStripe(mode: PaymentModeName): Stripe | null {
  const key = platformSecretKey(mode);
  if (!key) return null;
  let client = clients.get(key);
  if (!client) {
    client = new Stripe(key, OPTIONS);
    clients.set(key, client);
  }
  return client;
}

/** Payment events from stores' accounts that Kaizen listens to. */
export const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  // Subscriptions (D25): renewals and changes made in Stripe.
  "invoice.paid",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  // Refunds (D159): a refund that was pending completes, or is made in Stripe's Dashboard; both change what a credit note stands for.
  "refund.created",
  "refund.updated",
  "refund.failed",
  // Disputes (D288): a chargeback or inquiry opens, changes, moves money or closes. Added to older endpoints by `ensureSubscriptionEvents()`.
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
  "charge.dispute.funds_withdrawn",
  "charge.dispute.funds_reinstated",
  // A held card's hold ended or was let go in Stripe's Dashboard (D289).
  "payment_intent.canceled",
  // The store's payouts to its bank (D290): what each settles is read once it is paid.
  ...PAYOUT_EVENTS,
];

/** Account (v2) events: a store's Stripe account needs something, or changed. */
export const ACCOUNT_EVENTS = [
  "v2.core.account[requirements].updated",
  "v2.core.account[configuration.merchant].capability_status_updated",
];

/**
 * Kaizen's own subscriptions to stores (Stripe Billing on Kaizen's account), and the invoices and credit notes of their
 * plans, which the referral program (D131) earns commission on and puts credit on.
 */
export const BILLING_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.created",
  "invoice.paid",
  "invoice.voided",
  "invoice.deleted",
  "credit_note.created",
];

export type WebhookKind = "snapshot" | "thin" | "billing";

export const WEBHOOK_KINDS: readonly WebhookKind[] = ["snapshot", "thin", "billing"];

/** Where Stripe sends the platform's events, per mode and kind. */
export function connectWebhookUrl(origin: string, mode: PaymentModeName, kind: WebhookKind): string {
  if (kind === "billing") return `${origin}/api/stripe/billing/${mode}`;
  return `${origin}/api/stripe/connect/${mode}${kind === "thin" ? "/accounts" : ""}`;
}

export type CreatedWebhook = { kind: WebhookKind; endpointId: string; url: string; secret: string };

/** The endpoints and event destinations at Kaizena Flow's addresses before a reconnect: retired once the new secrets are saved (D815). */
export type EarlierWebhooks = { endpoints: string[]; destinations: string[] };

const stripeProblem = (error: unknown) => (error instanceof Stripe.errors.StripeError ? error.message : "Stripe could not be reached.");

/**
 * Creates Kaizena Flow's three webhooks in its own Stripe account and returns their signing secrets: payment events from stores'
 * accounts (snapshot), account events (thin, Accounts v2), and Kaizena Flow's own subscription events (billing).
 *
 * New first (D815): the endpoints already at the same addresses are left working and only named in `earlier`, for
 * `retirePlatformWebhooks()` once the caller has saved the new secrets. While both stand, Stripe sends each event to both and
 * `claim_webhook_event()` handles it once (D529); a delivery signed with a secret not yet saved is refused and retried by Stripe.
 * If a creation fails, or Stripe gives no secret, what this call made is deleted again and the earlier ones keep working, so
 * Kaizena Flow is never left without its payment webhooks.
 */
export async function createPlatformWebhooks(
  mode: PaymentModeName,
  origin: string,
): Promise<{ ok: true; webhooks: CreatedWebhook[]; earlier: EarlierWebhooks } | { ok: false; problem: string }> {
  const stripe = platformStripe(mode);
  if (!stripe) return { ok: false, problem: `No ${mode} secret key is configured.` };
  const snapshotUrl = connectWebhookUrl(origin, mode, "snapshot");
  const thinUrl = connectWebhookUrl(origin, mode, "thin");
  const billingUrl = connectWebhookUrl(origin, mode, "billing");
  const earlier: EarlierWebhooks = { endpoints: [], destinations: [] };
  try {
    for await (const endpoint of stripe.webhookEndpoints.list({ limit: 100 })) {
      if (endpoint.url === snapshotUrl || endpoint.url === billingUrl) earlier.endpoints.push(endpoint.id);
    }
    for await (const destination of stripe.v2.core.eventDestinations.list({ include: ["webhook_endpoint.url"] })) {
      if (destination.webhook_endpoint?.url === thinUrl) earlier.destinations.push(destination.id);
    }
  } catch (error) {
    return { ok: false, problem: stripeProblem(error) };
  }

  const made: EarlierWebhooks = { endpoints: [], destinations: [] };
  try {
    const snapshot = await stripe.webhookEndpoints.create({
      url: snapshotUrl,
      connect: true,
      api_version: STRIPE_API_VERSION,
      enabled_events: WEBHOOK_EVENTS,
      description: "Kaizena Flow: payments in stores' accounts",
    });
    made.endpoints.push(snapshot.id);
    const billing = await stripe.webhookEndpoints.create({
      url: billingUrl,
      api_version: STRIPE_API_VERSION,
      enabled_events: BILLING_EVENTS,
      description: "Kaizena Flow: stores' plans",
    });
    made.endpoints.push(billing.id);
    const thin = await stripe.v2.core.eventDestinations.create({
      name: "Kaizena Flow: stores' Stripe accounts",
      type: "webhook_endpoint",
      event_payload: "thin",
      events_from: ["other_accounts"],
      enabled_events: ACCOUNT_EVENTS,
      webhook_endpoint: { url: thinUrl },
      include: ["webhook_endpoint.signing_secret"],
    });
    made.destinations.push(thin.id);
    const thinSecret = thin.webhook_endpoint?.signing_secret;
    if (!snapshot.secret || !billing.secret || !thinSecret) {
      await retirePlatformWebhooks(mode, made);
      return { ok: false, problem: "Stripe did not return a signing secret." };
    }
    return {
      ok: true,
      webhooks: [
        { kind: "snapshot", endpointId: snapshot.id, url: snapshotUrl, secret: snapshot.secret },
        { kind: "thin", endpointId: thin.id, url: thinUrl, secret: thinSecret },
        { kind: "billing", endpointId: billing.id, url: billingUrl, secret: billing.secret },
      ],
      earlier,
    };
  } catch (error) {
    await retirePlatformWebhooks(mode, made);
    return { ok: false, problem: stripeProblem(error) };
  }
}

/**
 * Deletes the named endpoints and event destinations from Kaizena Flow's Stripe account (D815): the earlier ones after a reconnect's
 * secrets are saved, or what a failed reconnect made. Each is tried on its own; the count of those Stripe would not delete is returned
 * (one left standing only receives events its saved secret no longer signs, which Stripe retries and then stops sending).
 */
export async function retirePlatformWebhooks(mode: PaymentModeName, which: EarlierWebhooks): Promise<number> {
  const stripe = platformStripe(mode);
  if (!stripe) return which.endpoints.length + which.destinations.length;
  let left = 0;
  for (const id of which.endpoints) await stripe.webhookEndpoints.del(id).catch(() => (left += 1));
  for (const id of which.destinations) await stripe.v2.core.eventDestinations.del(id).catch(() => (left += 1));
  return left;
}
