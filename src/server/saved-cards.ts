import "server-only";

import type Stripe from "stripe";

import { stripeLocale } from "@/lib/checkout";
import type { PaymentModeName } from "@/lib/stripe-account";

import { ensureTestAccount } from "./connect";
import { getCheckoutAccount } from "./settings";
import { platformStripe } from "./stripe";

/**
 * A card a shopper keeps with a store, to be charged later without them there: a subscription box's (D102) and a bidder's (D1058). Stripe's
 * own page saves it on the store's connected account, so no card number reaches Kaizena Flow. These are the steps every such card takes;
 * what it is kept for, and the shopper's agreement to be charged, are its caller's.
 */

export type CardAccount = { stripe: Stripe; accountId: string; mode: PaymentModeName };

/** The account a store takes payment on now, with Stripe's client for its mode; null while the store takes no payment. */
export async function cardAccount(storeId: string): Promise<CardAccount | null> {
  const found = await getCheckoutAccount(storeId);
  const stripe = found && platformStripe(found.mode);
  if (!found || !stripe) return null;
  if (found.accountId) return { stripe, accountId: found.accountId, mode: found.mode };
  // Test mode with no account of the store's own: the one Kaizena Flow sets up for it (D20).
  const test = await ensureTestAccount(storeId);
  return test.ok && test.ready ? { stripe, accountId: test.accountId, mode: found.mode } : null;
}

export type CardSetup = {
  storeId: string;
  /** The shopper, as the store's Stripe account will know them. */
  person: { id: string; email: string; name: string };
  /** The person at Stripe already, where what the card is kept for holds one on this account; null makes one. */
  stripeCustomer: string | null;
  /** What the card is kept for, as Stripe's metadata names it: `standing_order_id` and the list's id. */
  about: { key: string; id: string };
  /** The key the person is made at Stripe with, so two presses make one person. */
  customerKey: string;
  /** What Stripe's own records call the saving. */
  description: string;
  currency: string;
  lang: string;
  /** Where Stripe sends the shopper back; `{CHECKOUT_SESSION_ID}` in it is the session `savedCard()` reads. */
  successUrl: string;
  cancelUrl: string;
};

/**
 * Opens Stripe's page that saves a card: the person at Stripe, made once an account, and the session the shopper is sent to. Throws what
 * Stripe throws; its caller says the payment problem.
 */
export async function openCardSetup({ stripe, accountId }: Pick<CardAccount, "stripe" | "accountId">, setup: CardSetup): Promise<{ stripeCustomer: string; sessionId: string; url: string | null }> {
  let stripeCustomer = setup.stripeCustomer;
  if (!stripeCustomer) {
    const made = await stripe.customers.create(
      { email: setup.person.email, name: setup.person.name || undefined, metadata: { customer_id: setup.person.id, [setup.about.key]: setup.about.id } },
      { stripeAccount: accountId, idempotencyKey: setup.customerKey },
    );
    stripeCustomer = made.id;
  }
  const session = await stripe.checkout.sessions.create(
    {
      mode: "setup",
      currency: setup.currency.toLowerCase(),
      customer: stripeCustomer,
      client_reference_id: setup.about.id,
      metadata: { [setup.about.key]: setup.about.id, store_id: setup.storeId },
      setup_intent_data: { metadata: { [setup.about.key]: setup.about.id }, description: setup.description },
      locale: stripeLocale(setup.lang) as Stripe.Checkout.SessionCreateParams.Locale,
      success_url: setup.successUrl,
      cancel_url: setup.cancelUrl,
    },
    { stripeAccount: accountId },
  );
  return { stripeCustomer, sessionId: session.id, url: session.url };
}

/** How a saved payment method reads: "Visa •••• 4242". */
export function cardLabel(method: Pick<Stripe.PaymentMethod, "type" | "card"> | null | undefined): string {
  if (!method) return "";
  if (method.type === "card" && method.card) {
    const brand = method.card.brand ? method.card.brand.charAt(0).toUpperCase() + method.card.brand.slice(1) : "Card";
    return `${brand} •••• ${method.card.last4}`;
  }
  return method.type.replaceAll("_", " ");
}

/**
 * The card a session saved, back from Stripe: its payment method and how it reads. Null while the session is not finished, its card is
 * not saved, or Stripe cannot be asked.
 */
export async function savedCard(stripe: Stripe, accountId: string, sessionId: string): Promise<{ methodId: string; label: string } | null> {
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["setup_intent.payment_method"] }, { stripeAccount: accountId });
  } catch {
    return null;
  }
  const intent = session.setup_intent as Stripe.SetupIntent | string | null;
  if (session.status !== "complete" || typeof intent !== "object" || !intent || intent.status !== "succeeded") return null;
  const method = intent.payment_method as Stripe.PaymentMethod | string | null;
  const methodId = typeof method === "string" ? method : method?.id;
  return methodId ? { methodId, label: typeof method === "object" ? cardLabel(method) : "" } : null;
}

const isGone = (error: unknown): boolean => {
  const e = error as { code?: string; raw?: { code?: string }; message?: string } | null;
  return e?.code === "resource_missing" || e?.raw?.code === "resource_missing" || /No such PaymentMethod|not attached/i.test(e?.message ?? "");
};

/**
 * Lets a kept card go at Stripe, on the account and in the mode it was saved: `detached`, `gone` when Stripe no longer had it, `failed` when
 * Stripe could not be asked (the card may still be there), `no_client` when the platform has no key for the mode or the card names no account.
 */
export async function detachCard(mode: unknown, accountId: unknown, methodId: unknown): Promise<"detached" | "gone" | "failed" | "no_client"> {
  const stripe = mode === "test" || mode === "live" ? platformStripe(mode) : null;
  if (!stripe || !accountId) return "no_client";
  try {
    await stripe.paymentMethods.detach(String(methodId), {}, { stripeAccount: String(accountId) });
    return "detached";
  } catch (error) {
    return isGone(error) ? "gone" : "failed";
  }
}
