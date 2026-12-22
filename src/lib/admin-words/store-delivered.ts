import type { AdminLang } from "../admin-lang";

/** What staff read on an order with digital goods the store delivers itself (D1073, D1075), in the admin's languages. */
const en = {
  title: "Digital goods",
  consent: "On {when} the customer agreed that the right of withdrawal ends once you deliver.",
  deliverYourself: "{products}: no file to download, so deliver it to the customer yourself.",
  mark: "Mark as delivered",
  markNamed: "Mark {product} as delivered",
  ends: "Press when you have delivered it. Until then the customer can withdraw, for up to 14 days after ordering.",
  delivered: "{product}: delivered {when}.",
  undo: "Undo",
  undoNamed: "Undo the delivery of {product}",
  marked: "Marked as delivered. The customer's right of withdrawal has ended.",
  undone: "No longer marked as delivered. The customer has the right of withdrawal again until you deliver.",
  gone: "This can no longer be changed. Reload the page to see the order as it is now.",
  withdrawing: "The customer is withdrawing from this purchase, so it cannot be marked as delivered now.",
  /** The order's history. */
  events: { "order.digital_delivered": "Digital goods marked as delivered", "order.digital_undelivered": "Digital goods no longer marked as delivered" } as Record<string, string>,
};
export type StoreDeliveredWords = typeof en;

const nb: StoreDeliveredWords = {
  title: "Digitale varer",
  consent: "{when} samtykket kunden i at angreretten faller bort når du leverer.",
  deliverYourself: "{products}: ingen fil å laste ned, så lever det til kunden selv.",
  mark: "Merk som levert",
  markNamed: "Merk {product} som levert",
  ends: "Trykk når du har levert. Frem til da kan kunden angre kjøpet, i inntil 14 dager etter bestillingen.",
  delivered: "{product}: levert {when}.",
  undo: "Angre",
  undoNamed: "Angre leveringen av {product}",
  marked: "Merket som levert. Kundens angrerett er falt bort.",
  undone: "Ikke lenger merket som levert. Kunden har angrerett igjen til du leverer.",
  gone: "Dette kan ikke endres lenger. Last siden på nytt for å se ordren slik den er nå.",
  withdrawing: "Kunden er i ferd med å angre dette kjøpet, så det kan ikke merkes som levert nå.",
  events: { "order.digital_delivered": "Digitale varer merket som levert", "order.digital_undelivered": "Digitale varer ikke lenger merket som levert" },
};

export const STORE_DELIVERED_WORDS: Record<AdminLang, StoreDeliveredWords> = { en, nb };
