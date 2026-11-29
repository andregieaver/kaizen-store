import type { PlatformStripeAccountMessages } from "./platform-stripe-account.en";

/** Kaizena Flows egen Stripe-konto slik Stripe ser den (Plattform → Stripe), på norsk. */
export const platformStripeAccountNb: PlatformStripeAccountMessages = {
  ready: "Kontoen {id} er aktivert: den tar imot betalinger og oppretter butikkenes kontoer.",
  notReady: "Kontoen {id} er ikke aktivert ennå, så butikkenes kontoer for ekte betalinger kan ikke opprettes.",
  flags: "Betalinger {charges} · Utbetalinger {payouts} · Opplysninger sendt {details}",
  yes: "ja",
  no: "nei",
  reason: "Stripes grunn: {reason}",
  due: "Stripe ber fortsatt om:",
  pastDue: "Forfalt:",
  pending: "Stripe sjekker:",
  failed: "Stripe svarte ikke: {message}",
};
