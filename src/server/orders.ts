import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";

import type { OrderBonus } from "@/lib/bonus-shopper";
import { readAnswers, type CheckoutAnswer } from "@/lib/checkout-rules";
import type { ShippingVatPart } from "@/lib/checkout";
import { giftOfRow, type GiftFields } from "@/lib/gift";
import { parseOrderCustoms, type OrderCustoms } from "@/lib/duties";
import { giftCardRecipientOfRow, type GiftCardRecipient } from "@/lib/gift-card-line";
import { readDelivery, readOrderDelivery, type AnyOrderDelivery, type OrderDelivery } from "@/lib/delivery-options";
import { shown, type Market } from "@/lib/markets";
import { parseOrderTreatment, shopperTreatment, type OrderVatTreatment, type VatKind, type VatReason } from "@/lib/vat-treatment";
import { parseDelivery, type Delivery } from "@/lib/product-input";
import { isPaymentTerms, termsState, type PaymentTerms, type TermsState } from "@/lib/payment-terms";
import type { PaymentModeName } from "@/lib/stripe-account";
import type { ShownMeasure } from "@/lib/unit-price";
import { snapshotMeasureFromColumns } from "@/lib/unit-price-rules";

import { perRequest } from "./request-memo";
import { mollieAppOn } from "./mollie";
import { platformModes } from "./stripe-keys";
import { col, typedRows } from "./typed-rows";

type Row = Record<string, unknown>;

export type OrderStatus = "pending_payment" | "authorized" | "paid" | "fulfilled" | "cancelled" | "closed";

export type Address = {
  name?: string | null;
  line1?: string | null;
  line2?: string | null;
  postalCode?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
};

export type OrderView = {
  id: string;
  number: string;
  status: OrderStatus;
  marketCode: string;
  currency: string;
  locale: string;
  email: string;
  placedAt: string;
  subtotalMinor: number;
  shippingMinor: number;
  /** The carrier's service the shopper chose (D135), with its pickup point; null for the market's flat rate. */
  delivery: OrderDelivery | null;
  /** How the goods reach the buyer (D237): a parcel, collected at a place, or the store's own local delivery. */
  deliveryMethod: "ship" | "pickup" | "local";
  /** What the order keeps of its delivery, of any kind (D237, `readDelivery()`): a method, the flat rate, a pickup place's snapshot, a local area. */
  deliveryKept: AnyOrderDelivery | null;
  /** When staff marked a pickup order ready (D237), and the driver's note of a local delivery. */
  readyForPickupAt: string | null;
  /** When the goods reached the buyer (`orders.delivered_at`, D153): for a pickup order, the day it was collected (D237). */
  deliveredAt: string | null;
  deliveryNote: string | null;
  /** The postal code the delivery was priced for differs from the address Stripe collected (D237 2.7): staff check before sending. */
  deliveryMismatchAt: string | null;
  /**
   * What discount codes, groups and campaigns took off, and the code (D31): not the bonus credits used, which are
   * `creditMinor`, nor the friend's welcome discount (D131), which is `referralDiscountMinor` (the database keeps all in the
   * order's discount, so subtotal + shipping − discount − referral − credits = total).
   */
  discountMinor: number;
  discountCode: string | null;
  /**
   * The discount staff gave on a draft order (wave 3, D173), with the name the buyer sees: part of the database's discount, left out of `discountMinor` and shown as its own
   * row. 0 and null for every other order.
   */
  staffDiscountMinor: number;
  staffDiscountLabel: string | null;
  /** The buyer's gift (D173): null when the order is not a gift. Their own words, shown to them, to staff and on the packing slip, never to anyone else. */
  gift: GiftFields | null;
  /** The part of the discount that is the buyer's group or company discount (D108), its name and the percent given. */
  memberDiscountMinor: number;
  memberLabel: string | null;
  memberPercent: number | null;
  /** The part campaigns gave (D114), by name. */
  campaignDiscountMinor: number;
  campaignLabel: string | null;
  /** The friend's welcome discount (D131), in the order's currency, taken off goods before codes and credits. */
  referralDiscountMinor: number;
  /** The bonus credits used on the order (D130), in the order's currency, taken off goods last. */
  creditMinor: number;
  /**
   * Its bonus credits (D130), all in the ORDER's currency: what was used, what it earned once paid (before any
   * conversion into the credits' currency) and when those can be used. Null when it used and earned none.
   */
  bonus: OrderBonus | null;
  taxMinor: number;
  /**
   * Which VAT the order carries (D157): `standard`, `reverse_charge` or `ioss`. With reverse charge the VAT not charged
   * (`vatReliefMinor`, its shipping's part `shippingReliefMinor`) is inside the database's discount, left out of
   * `discountMinor` as credits are, and the lines and the total are net. `vat` is what a shopper may see of the treatment
   * (both VAT numbers, the IOSS number and the VIES verdict, never VIES's registered name or address); null for a host's
   * order, a copied one or one placed before it existed. Staff read the whole of it with `getOrderTreatment()`.
   */
  vatKind: VatKind;
  vatReliefMinor: number;
  shippingReliefMinor: number;
  vat: {
    reason: VatReason;
    sellerVatNumber: string | null;
    buyerVatNumber: string | null;
    buyerCountry: string | null;
    iossNumber: string | null;
    viesStatus: "valid" | "invalid" | "unavailable" | "not_checked";
    viesCheckedAt: string | null;
  } | null;
  totalMinor: number;
  /**
   * Customs and duties (D343): what was collected at checkout for duties and import VAT (DDP), beside the total (the payment is the total plus
   * this), and what the order says about who pays them; null when the goods crossed no customs border.
   */
  dutiesMinor: number;
  customs: OrderCustoms | null;
  /** Still to be paid at the venue (D66); 0 once staff mark it paid. */
  balanceMinor: number;
  /** It was paid (or confirmed to be paid at the venue) at some point, even if cancelled since. */
  wasPaid: boolean;
  /** A bank payment is on its way (D291, SEPA Direct Debit): the shopper paid, the money arrives in a few days. */
  awaitingBank: boolean;
  /**
   * Bought on payment terms for the buyer's company (D293): the terms, the day the money is due (the store's day), when it was paid, and where it stands
   * today; null for every other order. Until it is paid the order's `balanceMinor` is what is owed.
   */
  paymentTerms: OrderPaymentTerms | null;
  shippingAddress: Address;
  billingAddress: Address;
  lines: {
    id: string;
    variantId: string | null;
    title: string;
    sku: string;
    quantity: number;
    unitPriceMinor: number;
    totalMinor: number;
    delivery: Delivery;
    /** A gift card (D300): emailed as a code, never a download; who it goes to and when, when the buyer sent it to someone. */
    giftCard: { recipient: GiftCardRecipient | null } | null;
    /** The product's first picture, small, as it is now: a path on the store's host or a full address; null for fees. */
    image: string | null;
    /** The VAT rate it was sold at (D65); with reverse charge the rate that would have applied. */
    taxRate: number;
    /** The VAT in it as charged (0 with reverse charge), for the order page's VAT per rate. */
    taxMinor: number;
    /** The VAT a reverse-charge order did not charge on it (D157): inside its discount, its total is net. */
    vatReliefMinor: number;
    /** A free product a campaign gave (D114): its price is all taken off. */
    gift: boolean;
    /** A custom item staff typed on a draft order (D173): no product, a service. */
    custom: boolean;
    /**
     * What was in it when it was sold, with the comparison base then in effect (D160, `order_lines.measure_*`, frozen):
     * its unit price is `unitPrice(unitPriceMinor, ...)` of the price shown for the line. Null for no content.
     */
    measure: ShownMeasure | null;
    /**
     * The units sold beyond what was in stock and the days stated for them (wave 3, D172, `order_lines.backorder_*`): provisional while the
     * order waits for payment, settled once it is paid (only ever down for a live hold: an earlier checkout's claim is kept whatever the order of payment). Null for a line with none. The words are
     * `m.backorder.order()`; it never says "in stock" and never promises a date.
     */
    backorder: { units: number; days: number; until?: string } | null;
    /** The part of its total paid at the venue (D66). */
    venueMinor: number;
    /** An appointment's time (D65), who with, and where it stands, shown in the store's time zone. */
    booking: OrderBooking | null;
    /** A bundle's components as sold (D322), each with how many go in ONE bundle; empty for any other line. */
    components: { sku: string; title: string; quantity: number }[];
  }[];
  /** Something to ship (false when the order is downloads only). */
  ships: boolean;
  /** When the shopper agreed that downloads start at once (D24). */
  digitalConsentAt: string | null;
  /** The subscription this order started or renewed (D25). */
  subscriptionId: string | null;
  /** The company it was bought for (B2B), shown with the order and on its invoice. */
  company: { name: string; number: string } | null;
  /** A company's purchase (D321 C.2): the location it was for (its name now, null once deleted), the buyer's PO number and its approval. */
  companyPurchase: { location: string | null; poNumber: string | null; approval: "waiting" | "approved" | "declined" | null };
  /** The answers to the store's checkout fields (D357), as placed: the question in the store's main words and the answer. */
  checkoutAnswers: CheckoutAnswer[];
  /** The VAT rate the shipping was charged at, as it was then (`orders.shipping_tax_rate`; the country's rate for an order that has none), for showing businesses amounts without VAT. */
  shippingVatRate: number;
  /** The shipping in parts at their rates when it was split among the goods' rates (D935, `orders.shipping_vat_parts`); null for one rate. */
  shippingVatParts: ShippingVatPart[] | null;
  /**
   * History copied from another store (D129): numbered `C-{original number}`, read-only. Nothing can be paid, sent, refunded,
   * cancelled or changed on it, and it counts in no sales figure.
   */
  copied: boolean;
};

export type OrderBooking = {
  id: string;
  /** An appointment (D65), or a stay or a rental (D67): then from check-in to check-out, in a room or with an item. */
  kind: "appointment" | "stay" | "rental";
  startsAt: string;
  endsAt: string;
  staff: string;
  status: "held" | "confirmed" | "cancelled";
  timeZone: string;
  /** Where it is, as the appointment says: the place's name and address, or null. */
  place: string | null;
  productId: string;
  resourceId: string;
  /** Until how many hours before the shopper may cancel or move it (D66). */
  cancelHours: number;
  /** Raised by each move, for calendar files that replace the earlier event. */
  sequence: number;
};

/** A file the shopper can download from a paid order (D24). */
export type OrderDownload = {
  token: string;
  name: string;
  sizeBytes: number;
  /** Times downloaded so far. */
  used: number;
  /** Downloads left, or null for no limit. */
  left: number | null;
  expiresAt: string | null;
  /** The limit is reached or the link has expired. */
  gone: boolean;
};

/** An order's credits from its row: null when it used none and earned none. */
export function orderBonus(row: Row): OrderBonus | null {
  const used = Number(row.credit_minor ?? 0);
  const earned = Number(row.bonus_earned_minor ?? 0);
  if (used <= 0 && earned <= 0) return null;
  return {
    usedMinor: used,
    earnedMinor: earned,
    availableAt: row.bonus_available_at ? new Date(String(row.bonus_available_at)).toISOString() : null,
  };
}

/** What a shopper may see of an order's frozen treatment: never VIES's registered name or address. */
function shopperVat(value: unknown): OrderView["vat"] {
  const t = parseOrderTreatment(value);
  if (!t) return null;
  const s = shopperTreatment(t);
  return {
    reason: s.reason,
    sellerVatNumber: s.sellerVatNumber,
    buyerVatNumber: s.buyerVatNumber,
    buyerCountry: s.buyerCountry,
    iossNumber: s.iossNumber,
    viesStatus: s.vies.status,
    viesCheckedAt: s.vies.checkedAt,
  };
}

export type OrderPaymentTerms = { terms: PaymentTerms; dueOn: string; paidAt: string | null; state: TermsState };

/** An order's payment terms as `getOrder()` reads them (`payment_terms`: the row with the store's day). */
function paymentTermsOf(row: Row): OrderPaymentTerms | null {
  const t = row.payment_terms as { terms?: unknown; dueOn?: unknown; paidAt?: unknown; today?: unknown } | null | undefined;
  if (!t || !isPaymentTerms(t.terms)) return null;
  const paidAt = t.paidAt ? new Date(String(t.paidAt)).toISOString() : null;
  const dueOn = String(t.dueOn);
  return { terms: t.terms, dueOn, paidAt, state: termsState({ dueOn, today: String(t.today), paid: paidAt !== null, cancelled: row.status === "cancelled" }) };
}

const toOrder = (row: Row, lines: Row[]): OrderView => ({
  id: String(row.id),
  number: String(row.number),
  status: row.status as OrderStatus,
  marketCode: String(row.market_code),
  currency: String(row.currency),
  locale: String(row.locale),
  email: String(row.email ?? ""),
  placedAt: new Date(String(row.placed_at)).toISOString(),
  subtotalMinor: Number(row.subtotal_minor),
  shippingMinor: Number(row.shipping_minor),
  delivery: readOrderDelivery(row.delivery),
  deliveryMethod: row.delivery_method === "pickup" ? "pickup" : row.delivery_method === "local" ? "local" : "ship",
  deliveryKept: readDelivery(row.delivery),
  readyForPickupAt: row.ready_for_pickup_at ? new Date(String(row.ready_for_pickup_at)).toISOString() : null,
  deliveredAt: row.delivered_at ? new Date(String(row.delivered_at)).toISOString() : null,
  deliveryNote: row.delivery_note ? String(row.delivery_note) : null,
  deliveryMismatchAt: row.delivery_mismatch_at ? new Date(String(row.delivery_mismatch_at)).toISOString() : null,
  discountMinor:
    Number(row.discount_minor ?? 0) -
    Number(row.credit_minor ?? 0) -
    Number(row.referral_discount_minor ?? 0) -
    Number(row.vat_relief_minor ?? 0) -
    Number(row.staff_discount_minor ?? 0),
  discountCode: row.discount_code ? String(row.discount_code) : null,
  staffDiscountMinor: Number(row.staff_discount_minor ?? 0),
  staffDiscountLabel: row.staff_discount_label ? String(row.staff_discount_label) : null,
  gift: row.is_gift === true ? giftOfRow(row) : null,
  memberDiscountMinor: Number(row.member_discount_minor ?? 0),
  memberLabel: row.member_label ? String(row.member_label) : null,
  memberPercent: row.member_percent === null || row.member_percent === undefined ? null : Number(row.member_percent),
  campaignDiscountMinor: Number(row.campaign_discount_minor ?? 0),
  campaignLabel: row.campaign_label ? String(row.campaign_label) : null,
  referralDiscountMinor: Number(row.referral_discount_minor ?? 0),
  creditMinor: Number(row.credit_minor ?? 0),
  bonus: orderBonus(row),
  taxMinor: Number(row.tax_minor),
  vatKind: row.vat_kind === "reverse_charge" ? "reverse_charge" : row.vat_kind === "ioss" ? "ioss" : "standard",
  vatReliefMinor: Number(row.vat_relief_minor ?? 0),
  shippingReliefMinor: Number(row.vat_relief_minor ?? 0) - lines.reduce((sum, line) => sum + Number(line.vat_relief_minor ?? 0), 0),
  vat: shopperVat(row.vat_treatment),
  totalMinor: Number(row.total_minor),
  balanceMinor: Number(row.balance_minor ?? 0),
  dutiesMinor: Number(row.duties_minor ?? 0),
  customs: parseOrderCustoms(row.customs),
  wasPaid: Boolean(row.was_paid),
  awaitingBank: row.status === "pending_payment" && row.awaiting_bank_since != null,
  paymentTerms: paymentTermsOf(row),
  shippingAddress: (row.shipping_address ?? {}) as Address,
  billingAddress: (row.billing_address ?? {}) as Address,
  lines: lines.map((line) => ({
    id: String(line.id),
    variantId: line.variant_id ? String(line.variant_id) : null,
    title: String(line.title),
    sku: String(line.sku),
    quantity: Number(line.quantity),
    unitPriceMinor: Number(line.unit_price_minor),
    totalMinor: Number(line.total_minor),
    delivery: parseDelivery(line.delivery),
    giftCard: line.gift_card ? { recipient: giftCardRecipientOfRow(line) } : null,
    image: line.image ? String(line.image) : null,
    taxRate: Number(line.tax_rate ?? 0),
    taxMinor: Number(line.tax_minor ?? 0),
    vatReliefMinor: Number(line.vat_relief_minor ?? 0),
    gift: Boolean(line.gift),
    custom: Boolean(line.custom),
    measure: snapshotMeasureFromColumns(line.measure_amount, line.measure_unit, line.measure_base),
    venueMinor: Number(line.venue_minor ?? 0),
    backorder: line.preorder_until
      ? // A pre-order (D396): every unit of the line waits for the release date kept on it.
        { units: Number(line.quantity), days: Number(line.backorder_days ?? 0), until: String(line.preorder_until).slice(0, 10) }
      : Number(line.backorder_quantity ?? 0) > 0 && line.backorder_days !== null && line.backorder_days !== undefined
        ? { units: Number(line.backorder_quantity), days: Number(line.backorder_days) }
        : null,
    booking: line.starts_at
      ? {
          id: String(line.booking_id),
          kind: line.resource_kind === "unit" ? ("stay" as const) : line.resource_kind === "item" ? ("rental" as const) : ("appointment" as const),
          startsAt: new Date(String(line.starts_at)).toISOString(),
          endsAt: new Date(String(line.ends_at)).toISOString(),
          staff: String(line.staff ?? ""),
          status: line.booking_status as OrderBooking["status"],
          timeZone: String(line.time_zone),
          place: line.place ? String(line.place) : null,
          productId: String(line.booking_product_id),
          resourceId: String(line.booking_resource_id),
          cancelHours: Number(line.cancel_hours ?? 24),
          sequence: Number(line.sequence ?? 0),
        }
      : null,
    components: Array.isArray(line.components)
      ? (line.components as Record<string, unknown>[]).map((c) => ({ sku: String(c.sku), title: String(c.title), quantity: Number(c.quantity) }))
      : [],
  })),
  ships: lines.some((line) => line.delivery === "physical"),
  digitalConsentAt: row.digital_consent_at ? new Date(String(row.digital_consent_at)).toISOString() : null,
  subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
  company: row.company_name
    ? { name: String(row.company_name), number: String(row.organisation_number ?? "") }
    : null,
  companyPurchase: {
    location: row.company_location ? String(row.company_location) : null,
    poNumber: row.po_number ? String(row.po_number) : null,
    approval: row.approval === "waiting" || row.approval === "approved" || row.approval === "declined" ? row.approval : null,
  },
  checkoutAnswers: readAnswers(row.checkout_answers),
  shippingVatRate: Number(row.shipping_vat_rate ?? 0),
  // The column's check holds its shape (two or more parts); what reads it checks the parts add up (`orderVatByRate`). Parsed here it cost every page bytes.
  shippingVatParts: (row.shipping_vat_parts as ShippingVatPart[] | null | undefined) ?? null,
  copied: row.copied_from !== null && row.copied_from !== undefined,
});

export async function getOrder(storeId: string, orderId: string): Promise<OrderView | null> {
  const [[order], lines] = await Promise.all([
    db().execute<Row>(sql`
      select o.*, coalesce(o.shipping_tax_rate, commerce.vat_rate(coalesce(o.vat_country, o.market_code), 'standard', o.placed_at)) as shipping_vat_rate,
        exists (select 1 from commerce.order_events e where e.store_id = o.store_id and e.order_id = o.id and e.type = 'order.paid') as was_paid,
        (select jsonb_build_object('terms', t.terms, 'dueOn', t.due_on::text, 'paidAt', t.paid_at, 'today', commerce.store_day(o.store_id, now())::text)
           from commerce.order_payment_terms t where t.store_id = o.store_id and t.order_id = o.id) as payment_terms,
        (select l.name from commerce.company_locations l where l.store_id = o.store_id and l.id = o.company_location_id) as company_location
      from commerce.orders o where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid
    `),
    db().execute<Row>(sql`
      select ol.id, ol.variant_id, ol.title, ol.sku, ol.quantity, ol.unit_price_minor, ol.total_minor, ol.delivery, ol.tax_rate, ol.tax_minor, ol.gift, ol.custom, ol.vat_relief_minor,
        ol.measure_amount, ol.measure_unit, ol.measure_base, ol.backorder_quantity, ol.backorder_days, ol.preorder_until::text as preorder_until,
        (select coalesce(m.thumbnail_url, m.url)
          from commerce.product_variants v
          join commerce.product_media m on m.store_id = v.store_id and m.product_id = v.product_id
          where v.store_id = ol.store_id and v.id = ol.variant_id
          order by m.position limit 1) as image,
        b.id as booking_id, b.starts_at, b.ends_at, b.status as booking_status, b.staff, b.place, s.time_zone,
        b.product_id as booking_product_id, b.resource_id as booking_resource_id, b.cancel_hours, b.sequence,
        b.resource_kind, ol.venue_minor,
        ol.gift_card_to, ol.gift_card_to_name, ol.gift_card_from, ol.gift_card_message, ol.gift_card_send_on,
        exists (select 1 from commerce.product_variants v join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
                where v.store_id = ol.store_id and v.id = ol.variant_id and p.kind = 'gift_card') as gift_card,
        (select coalesce(jsonb_agg(jsonb_build_object('sku', c.sku, 'title', c.title, 'quantity', c.quantity) order by c.position, c.sku), '[]'::jsonb)
           from commerce.order_line_components c where c.store_id = ol.store_id and c.order_line_id = ol.id) as components
      from commerce.order_lines ol
      join commerce.stores s on s.id = ol.store_id
      left join lateral (
        select b.id, b.starts_at, b.ends_at, b.status, r.name as staff, r.kind as resource_kind, b.product_id, b.resource_id,
          a.cancel_hours, b.sequence,
          nullif(concat_ws(', ', nullif(l.name, ''), l.street, nullif(trim(concat_ws(' ', l.postal_code, l.city)), '')), '') as place
        from commerce.bookings b
        join commerce.booking_resources r on r.store_id = b.store_id and r.id = b.resource_id
        left join commerce.appointment_settings a on a.store_id = b.store_id and a.product_id = b.product_id
        left join commerce.store_locations l on l.store_id = a.store_id and l.id = a.location_id
        where b.store_id = ol.store_id and b.order_line_id = ol.id
        order by b.created_at desc limit 1
      ) b on true
      where ol.store_id = ${storeId}::uuid and ol.order_id = ${orderId}::uuid order by ol.title, b.starts_at
    `),
  ]);
  return order ? toOrder(order, lines) : null;
}

export type DigitalDelivery = {
  /** Something bought is a file to download (or will be, once the order is paid). */
  files: boolean;
  /** The titles of what has no file and waits: the store delivers it itself. */
  direct: string[];
  /** The lines staff mark as delivered (D1075); none on an order from before, whose buyers agreed to other words. */
  lines: { lineId: string; title: string; deliveredAt: string | null; canMark: boolean }[];
};

/**
 * How an order's digital goods reach the buyer (D1073): a product needs no file, so what has none is delivered by the store its own way, and
 * the order's page, its email and the admin say so, with the day once staff marked it (D1075). A file added after the order is not the
 * buyer's, so it does not count. Gift cards and passes are delivered by their own code and are left out.
 */
export async function digitalDelivery(storeId: string, orderId: string): Promise<DigitalDelivery> {
  const rows = await typedRows(
    z.object({
      id: col.uuid,
      title: col.text,
      paid: col.bool,
      linked: col.bool,
      has_file: col.bool,
      store_delivers: col.bool,
      store_delivered_at: col.timestampOrNull,
      left: col.int,
    }),
    sql`
    select l.id, l.title, o.status in ('paid', 'fulfilled', 'closed') as paid, l.store_delivers, l.store_delivered_at,
      l.quantity - commerce.returned_quantity(l.id) - commerce.closed_quantity(l.id) as left,
      exists (
        select 1 from commerce.order_downloads d join commerce.product_files f on f.store_id = d.store_id and f.id = d.file_id
        where d.store_id = o.store_id and d.order_id = o.id and f.product_id = p.id and (f.variant_id is null or f.variant_id = v.id)
      ) as linked,
      exists (
        select 1 from commerce.product_files f
        where f.store_id = p.store_id and f.product_id = p.id and (f.variant_id is null or f.variant_id = v.id) and f.removed_at is null
          and (o.status in ('pending_payment', 'authorized') or f.created_at <= o.placed_at)
      ) as has_file
    from commerce.order_lines l
    join commerce.orders o on o.store_id = l.store_id and o.id = l.order_id and o.copied_from is null
    join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
    join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.kind = 'goods'
    where l.store_id = ${storeId}::uuid and l.order_id = ${orderId}::uuid and l.delivery = 'digital'
    order by l.title, l.id
  `,
  );
  const direct = rows.filter((row) => (row.store_delivers ? !row.store_delivered_at && row.left > 0 : !row.linked && !row.has_file));
  return {
    files: rows.some((row) => !row.store_delivers && (row.linked || (!row.paid && row.has_file))),
    direct: [...new Set(direct.map((row) => row.title))],
    lines: rows
      .filter((row) => row.store_delivers)
      .map((row) => ({
        lineId: row.id,
        title: row.title,
        deliveredAt: row.store_delivered_at ? new Date(row.store_delivered_at).toISOString() : null,
        canMark: row.paid && !row.store_delivered_at && row.left > 0,
      })),
  };
}

/** The paid order's download links, in the files' order. */
export async function getOrderDownloads(storeId: string, orderId: string): Promise<OrderDownload[]> {
  const rows = await db().execute<Row>(sql`
    select d.token, d.downloads, d.max_downloads, d.expires_at, f.name, f.size_bytes,
      (d.max_downloads is not null and d.downloads >= d.max_downloads)
        or (d.expires_at is not null and d.expires_at <= now()) as gone
    from commerce.order_downloads d
    join commerce.product_files f on f.store_id = d.store_id and f.id = d.file_id
    where d.store_id = ${storeId}::uuid and d.order_id = ${orderId}::uuid
    order by f.product_id, f.position, f.name
  `);
  return rows.map((row) => ({
    token: String(row.token),
    name: String(row.name),
    sizeBytes: Number(row.size_bytes),
    used: Number(row.downloads),
    left: row.max_downloads === null ? null : Math.max(0, Number(row.max_downloads) - Number(row.downloads)),
    expiresAt: row.expires_at ? new Date(String(row.expires_at)).toISOString() : null,
    gone: Boolean(row.gone),
  }));
}

/**
 * Counts one download and returns the file to send, if the link still works:
 * the order is paid, the limit is not reached and the link has not expired.
 * One statement, so two clicks at once cannot both use the last download.
 */
export async function takeDownload(
  storeId: string,
  token: string,
): Promise<{ path: string; name: string } | null> {
  const [row] = await db().execute<Row>(sql`
    update commerce.order_downloads d
       set downloads = d.downloads + 1, last_downloaded_at = now()
      from commerce.product_files f, commerce.orders o
     where d.store_id = ${storeId}::uuid and d.token = ${token}
       and f.store_id = d.store_id and f.id = d.file_id
       and o.store_id = d.store_id and o.id = d.order_id
       and o.status in ('paid', 'fulfilled', 'closed')
       and (d.max_downloads is null or d.downloads < d.max_downloads)
       and (d.expires_at is null or d.expires_at > now())
    returning f.path, f.name
  `);
  return row ? { path: String(row.path), name: String(row.name) } : null;
}

/** Gives back a download that could not be sent (storage was unreachable). */
export async function returnDownload(storeId: string, token: string): Promise<void> {
  await db().execute(sql`
    update commerce.order_downloads set downloads = greatest(downloads - 1, 0)
    where store_id = ${storeId}::uuid and token = ${token}
  `);
}

/**
 * The order a shopper returns to from Stripe. The order id alone is not
 * enough: the Checkout session id Stripe adds to the return address must
 * match. If the webhook has not arrived yet, the payment's provider is asked directly.
 */
export async function getShopperOrder(
  storeId: string,
  orderId: string,
  sessionId: string,
): Promise<OrderView | null> {
  const [payment] = await db().execute<Row>(sql`
    select pay.id, pay.provider, pay.provider_account, pay.status, a.mode
    from commerce.payments pay
    left join commerce.connected_accounts a on a.store_id = pay.store_id and a.account_id = pay.provider_account
    where pay.store_id = ${storeId}::uuid and pay.order_id = ${orderId}::uuid
      -- An exchange order (D239) paid wholly by its return's credit opens by its exchange payment's reference; an order on payment terms (D293) by its terms one.
      and pay.provider in ('stripe', 'mollie', 'venue', 'manual', 'exchange', 'terms', 'gift_card', 'free') and pay.provider_reference = ${sessionId}
  `);
  if (!payment) return null;

  const order = await getOrder(storeId, orderId);
  // The balance of an order on terms (D293), paid on Stripe's page after the order: asked for as an order waiting for payment is, until the webhook arrives.
  const termsBalance = Boolean(order?.paymentTerms && !order.paymentTerms.paidAt && payment.provider === "stripe" && payment.status === "pending");
  if (order?.status !== "pending_payment" && !termsBalance) return order;

  // The payment's own provider is asked (D292); unreachable or slow, the webhook will follow.
  const { providerOf } = await import("./payment-providers");
  const provider = providerOf(payment.provider);
  if (!provider) return order;
  const asked = await provider.refresh(storeId, {
    id: String(payment.id),
    orderId,
    provider: provider.id,
    reference: sessionId,
    account: payment.provider_account ? String(payment.provider_account) : null,
    mode: payment.mode ? (payment.mode as PaymentModeName) : null,
  });
  return asked ? getOrder(storeId, orderId) : order;
}

/**
 * Whether checkout can start in a market, its shipping rate (in the currency
 * shown when `view` is given, D109) and VAT rate.
 */
export async function getCheckoutInfo(storeId: string, marketCode: string, view?: Pick<Market, "conversion">) {
  // One read per render (the product page's parts, the cart's summary and its shipping note each ask, step 2.19, D1030); a view only
  // changes the currency the shipping rate is shown in, so it is applied to the row read once.
  const row = await perRequest("checkout-info:" + storeId + ":" + marketCode, () => readCheckoutRow(storeId, marketCode));
  return checkoutInfoOf(row, view);
}

async function readCheckoutRow(storeId: string, marketCode: string): Promise<Row | undefined> {
  const [row] = await db().execute<Row>(sql`
    select
      exists (
        select 1 from commerce.payment_providers p
        where p.store_id = ${storeId}::uuid and p.provider = 'stripe' and p.enabled
          and (p.active_mode = 'test' or exists (
            select 1 from commerce.stripe_accounts a
            where a.store_id = p.store_id and a.mode = p.active_mode and a.card_payments = 'active'
          ))
      ) as payments_on,
      (select active_mode from commerce.payment_providers
        where store_id = ${storeId}::uuid and provider = 'stripe') as active_mode,
      -- The store's checkout is Mollie's in the mode it is in (D292): chosen, connected, and payments switched on.
      exists (
        select 1 from commerce.payment_providers p
        join commerce.checkout_providers c on c.store_id = p.store_id and c.mode = p.active_mode and c.provider = 'mollie'
        join commerce.mollie_connections m on m.store_id = p.store_id and m.revoked_at is null
        where p.store_id = ${storeId}::uuid and p.provider = 'stripe' and p.enabled
      ) as on_mollie,
      (select amount_minor from commerce.shipping_rates
        where store_id = ${storeId}::uuid and market_code = ${marketCode}) as amount_minor,
      (select free_over_minor from commerce.shipping_rates
        where store_id = ${storeId}::uuid and market_code = ${marketCode}) as free_over_minor,
      commerce.vat_rate(${marketCode}, 'standard') as vat_rate,
      exists (select 1 from commerce.stores s where s.id = ${storeId}::uuid and s.starter) as starter
  `);
  return row;
}

function checkoutInfoOf(row: Row | undefined, view?: Pick<Market, "conversion">) {
  return {
    /** The market's VAT rate, for showing businesses amounts without it (B2B). */
    vatRate: Number(row?.vat_rate ?? 0),
    /** A store template (D175): a preview that takes no orders, so payments are off and the cart says why. */
    starter: Boolean(row?.starter),
    // Test payments also need Kaizen's own test keys to be set; a Mollie checkout needs Kaizena Flow's Mollie app (D292).
    paymentsOn:
      !row?.starter &&
      ((Boolean(row?.payments_on) && (row?.active_mode !== "test" || platformModes().includes("test"))) || (Boolean(row?.on_mollie) && mollieAppOn())),
    /** Whose page the shopper pays on (D292): Mollie's asks for no address, so the cart asks for who pays first. */
    provider: row?.on_mollie && mollieAppOn() ? ("mollie" as const) : ("stripe" as const),
    shipping:
      row?.amount_minor == null
        ? null
        : {
            amountMinor: view ? shown(view, Number(row.amount_minor)) : Number(row.amount_minor),
            freeOverMinor: row.free_over_minor == null ? null : view ? shown(view, Number(row.free_over_minor)) : Number(row.free_over_minor),
          },
  };
}

/**
 * The whole of an order's VAT treatment for staff with access to the order (D157): the kind and why, both VAT numbers, the
 * VIES verdict with its registered name and address and its consultation number, and the IOSS number. Null for a host's
 * order, a copied one or one placed before the treatment was kept. Never for a shopper's page (`OrderView.vat`).
 */
export async function getOrderTreatment(storeId: string, orderId: string): Promise<OrderVatTreatment | null> {
  const [row] = await db().execute<Row>(sql`
    select vat_treatment from commerce.orders where store_id = ${storeId}::uuid and id = ${orderId}::uuid
  `);
  return parseOrderTreatment(row?.vat_treatment);
}

export type OrderListRow = {
  id: string;
  number: string;
  status: OrderStatus;
  /** History copied from another store (D129). */
  copied: boolean;
  /** The person's data was restricted or made anonymous (D162): the order is kept for the accounts only. */
  erased: boolean;
  email: string;
  name: string | null;
  placedAt: string;
  totalMinor: number;
  currency: string;
  items: number;
  /** Units sold on backorder on it that the store has not received yet (wave 3, D172, `order_lines.backorder_quantity`); 0 for an order that is sent or has none. */
  owed: number;
  /** Its bonus credits (D130), in the order's currency. */
  bonus: OrderBonus | null;
};

/**
 * The store's orders, newest first. Unpaid checkouts are left out unless asked for. `waiting` is the orders that are paid and not sent and hold
 * units sold on backorder (wave 3, D172): they wait for stock, and are a part of the orders to send.
 */
export async function listOrders(
  storeId: string,
  { unpaid = false, toSend = false, waiting = false }: { unpaid?: boolean; toSend?: boolean; waiting?: boolean } = {},
): Promise<OrderListRow[]> {
  // An order cancelled after payment (and refunded) is still an order.
  const wasPaid = sql`exists (select 1 from commerce.payments p where p.order_id = o.id and p.status = 'captured')`;
  const rows = await db().execute<Row>(sql`
    select o.id, o.number, o.status, o.email, o.shipping_address ->> 'name' as name,
           o.placed_at, o.total_minor, o.currency, o.copied_from is not null as copied,
           (o.restricted_at is not null or o.anonymised_at is not null) as erased, o.credit_minor, o.bonus_earned_minor, o.bonus_available_at,
           (select coalesce(sum(quantity), 0)::int from commerce.order_lines l where l.order_id = o.id) as items,
           (case when o.status = 'paid' and o.copied_from is null then (select coalesce(sum(least(l.backorder_quantity, commerce.line_to_send(l.id))), 0)::int from commerce.order_lines l where l.store_id = o.store_id and l.order_id = o.id and l.backorder_quantity > 0) else 0 end) as owed
    from commerce.orders o
    where o.store_id = ${storeId}::uuid
      and ${
        // History copied from another store (D129) is listed with the orders, whatever its status, and is never to send or unpaid.
        waiting
          ? sql`o.copied_from is null and o.status = 'paid' and exists (select 1 from commerce.order_lines l where l.store_id = o.store_id and l.order_id = o.id and l.backorder_quantity > 0 and commerce.line_to_send(l.id) > 0)`
          : toSend
          ? sql`o.copied_from is null and o.status = 'paid' and o.delivery_method = 'ship' and exists (select 1 from commerce.order_lines l where l.order_id = o.id and l.delivery = 'physical')`
          : unpaid
            ? sql`o.copied_from is null and (o.status = 'pending_payment' or (o.status = 'cancelled' and not ${wasPaid}))`
            : sql`(o.copied_from is not null or o.status not in ('pending_payment', 'cancelled') or (o.status = 'cancelled' and ${wasPaid}))`
      }
    order by o.placed_at desc
    limit 200
  `);
  return rows.map((row) => ({
    id: String(row.id),
    number: String(row.number),
    status: row.status as OrderStatus,
    copied: Boolean(row.copied),
    erased: Boolean(row.erased),
    email: String(row.email ?? ""),
    name: row.name ? String(row.name) : null,
    placedAt: new Date(String(row.placed_at)).toISOString(),
    totalMinor: Number(row.total_minor),
    currency: String(row.currency),
    items: Number(row.items),
    owed: Number(row.owed ?? 0),
    bonus: orderBonus(row),
  }));
}

export type OrderEvent = { type: string; actor: string; data: Record<string, unknown>; createdAt: string };

export async function getOrderEvents(storeId: string, orderId: string): Promise<OrderEvent[]> {
  const rows = await db().execute<Row>(sql`
    select type, actor, data, created_at from commerce.order_events
    where store_id = ${storeId}::uuid and order_id = ${orderId}::uuid order by id
  `);
  return rows.map((row) => ({
    type: String(row.type),
    actor: String(row.actor),
    data: (row.data ?? {}) as Record<string, unknown>,
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));
}
