import { zoneOf } from "@/lib/admin-date";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { ORDER_WORDS } from "@/lib/admin-words/order";
import { formatMoney } from "@/lib/money";
import type { CustomerSummary } from "@/server/customer-admin";
import { liveShipments, type OrderAdmin } from "@/server/order-admin";
import type { OrderEvent } from "@/server/orders";
import { memberCan } from "@/server/permissions";
import type { Membership } from "@/server/auth";
import type { DeliveryOfOrder } from "@/server/standing-orders";

export const cardClass = "rounded-lg border border-line bg-card p-5";
/** Where a card will stand, while it reads. */
export const blockClass = "animate-pulse rounded-lg bg-card";

interface Read {
  member: Membership;
  order: OrderAdmin;
  customer: CustomerSummary | null;
  /** The weekly delivery it is (D102), if it is one. */
  weekly: DeliveryOfOrder | null;
  events: OrderEvent[];
}

/** What the page has read before its first card is drawn, and what follows from it: every card of the order page is given this, and reads the rest itself. */
export function orderCards({ member, order, customer, weekly, events }: Read) {
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const words = ORDER_WORDS[lang];
  const locale = store.markets[0]?.locale ?? order.locale;
  // Times in the store's own time zone, as its dispute and terms pages write them (D786).
  const zone = zoneOf(store);
  // The parcels that stand: an undone one (D174 follow-up) stays listed for the history and counts nowhere.
  const sentParcels = liveShipments(order.shipments).length;
  // A weekly delivery (D102) waits for payment until it is sent: sending charges its card.
  const toCharge = weekly !== null && order.status === "pending_payment";
  return {
    store,
    member,
    order,
    customer,
    weekly,
    events,
    lang,
    words,
    w: words.page,
    // The admin's own locale for the dates the page wrote in English (D312); money and times keep the store's.
    adminLocale: ADMIN_LANG_FACTS[lang].locale,
    locale,
    zone,
    money: (minor: number) => formatMoney(minor, order.currency, locale),
    when: (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: zone }),
    canWrite: memberCan(member, "orders:write"),
    paid: order.status === "paid" || order.status === "fulfilled" || order.status === "closed",
    toCharge,
    sentParcels,
    // Cancel is offered only before anything is sent; after, the row is only Refund (round 21).
    cancellable: (order.status === "paid" && sentParcels === 0) || toCharge,
    cancelledAfterPayment: order.status === "cancelled" && order.paidMinor > 0,
    /** Whether there is money to give back, or goods to put back. */
    refundable: order.refundableMinor > 0 || order.lines.some((l) => l.variantId && l.delivery === "physical" && l.restockable > 0),
    awaitingEdit: order.edits.find((e) => e.status === "awaiting_payment") ?? null,
    // Units sold on backorder on a paid order that is not sent: the order waits for stock (wave 3, D172).
    owedUnits: order.status === "paid" ? order.lines.reduce((sum, l) => sum + (l.backorder?.units ?? 0), 0) : 0,
    ids: { storeSlug: store.slug, orderId: order.id },
    address: order.shippingAddress,
    // Bonus credits on an order (D130) are in the order's own currency; null for an order with none and for copied history.
    bonus: order.copied ? null : order.bonus,
  };
}

export type OrderCards = ReturnType<typeof orderCards>;
