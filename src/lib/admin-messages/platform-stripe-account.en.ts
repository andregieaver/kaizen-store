/** Kaizena Flow's own Stripe account as Stripe sees it (Platform → Stripe): a store's live account can be made only once it is activated. */
export const platformStripeAccountEn = {
  ready: "Account {id} is activated: it takes payments and makes stores' accounts.",
  notReady: "Account {id} is not activated yet, so stores' live accounts cannot be made.",
  flags: "Payments {charges} · Payouts {payouts} · Details sent {details}",
  yes: "yes",
  no: "no",
  reason: "Stripe's reason: {reason}",
  due: "Stripe still asks for:",
  pastDue: "Overdue:",
  pending: "Stripe is checking:",
  failed: "Stripe did not answer: {message}",
};

export type PlatformStripeAccountMessages = typeof platformStripeAccountEn;
