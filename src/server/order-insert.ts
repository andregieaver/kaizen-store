import "server-only";

import { sql } from "drizzle-orm";

import { z } from "zod";

import { db, type Db } from "@/db/client";
import type { GiftFields } from "@/lib/gift";
import type { GiftCardRecipient } from "@/lib/gift-card-line";
import { historyNumber, type HistoryAddress, type HistoryOrder } from "@/lib/order-history";
import { allocate, routingOrder, totalsOf } from "@/lib/stock-routing";

import { col, typedRow, typedRows } from "./typed-rows";

/** The rows this module reads (code review FV1). */
const NUMBER_ROW = z.object({ number: col.text });
const ID_ROW = z.object({ id: col.uuid });
const PLACE_ROW = z.object({ id: col.uuid, priority: col.int, created_at: col.timestamp, country: col.text, supplier: col.bool });
const ROUTING_ROW = z.object({ stock_routing: col.textOrNull });
const LEVEL_ROW = z.object({ variant_id: col.uuid, location_id: col.uuid, on_hand: col.int });
const HOLD_ROW = z.object({ variant_id: col.uuid, location_id: col.uuid, held: col.int });


/**
 * The one place an order is written and numbered (D141, wave 3 run 2, D173, `docs/wave-3-orders.md` 4.5). `insertOrder()` takes the next number from the
 * store's gap-free series (`commerce.next_document_number(store, 'order')`) in the SAME transaction that inserts the order, so a number is used only by an order
 * that exists; a transaction that rolls back gives the number back. Four callers use it: `placeOrder()` (a cart), the subscription renewal, `placeDraftOrder()`
 * (a draft order sent or paid outside Kaizen), `processExchange()` (an exchange's order, D239) and `sendReplacement()` (a lost parcel's replacement, D679); `insertHistoryOrder()` writes an order history from
 * another shop as copied orders (`C-…`, D384), outside the series. A unit test (`src/lib/order-numbers.scan.test.ts`) fails for any other file that inserts into `commerce.orders` or numbers an
 * order. Orders are never deleted or renumbered (a cancelled one keeps its number): the sequence has no gap.
 *
 * `insertOrderLine()` writes a line with every column an order line has, so the checkout and a draft write them one way; `reserveStock()` holds what was
 * allocated (`allocate()`, D172) against the order until it is paid or the hold ends.
 */

/** What an order row is made of. Anything not named takes the database's own default (the same one the column has). */
export type OrderInsert = {
  storeId: string;
  marketCode: string;
  /** The country whose VAT the order carries (D926), when it is not the market's own; null or left out is the market's. */
  vatCountry?: string | null;
  currency: string;
  locale: string;
  cartId?: string | null;
  email?: string;
  subtotalMinor: number;
  shippingMinor: number;
  /** Everything taken off: codes, groups, campaigns, the friend's discount, credits, the VAT not charged and a staff discount. */
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  billingAddress?: Record<string, unknown>;
  shippingAddress?: Record<string, unknown>;
  /** The moment the shopper consented to downloads starting at once (D24): `"now"` or a time. */
  digitalConsentAt?: "now" | string | null;
  /** The moment the shopper asked for a booked service to start inside the 14 days (D407): `"now"` or null. */
  serviceRequestAt?: "now" | null;
  customerId?: string | null;
  discountCodeId?: string | null;
  /** The generated single-use code used (D299 E1). */
  discountCodeItemId?: string | null;
  discountCode?: string | null;
  /** Every code the order used (D299 E2), in the order applied, with what each took off; the first is `discountCodeId`'s. */
  discountCodes?: { code: string; discountId: string | null; itemId: string | null; amountMinor: number }[];
  /** Every code the cart held, whether it applied or not. */
  enteredCodes?: string[] | null;
  companyName?: string | null;
  organisationNumber?: string | null;
  balanceMinor?: number;
  hostId?: string | null;
  memberDiscountMinor?: number;
  memberLabel?: string | null;
  memberPercent?: number | null;
  campaignDiscountMinor?: number;
  campaignLabel?: string | null;
  /** The campaign that made the shipping free (D299 E3) and what it took off: part of `campaignDiscountMinor`. */
  campaignShipping?: { id: string; name: string; minor: number } | null;
  creditMinor?: number;
  referralDiscountMinor?: number;
  delivery?: unknown | null;
  /** How the goods reach the buyer (D237): `ship` (a parcel), `pickup` at `pickupLocationId`, or `local` with the driver's note. */
  deliveryMethod?: "ship" | "pickup" | "local";
  pickupLocationId?: string | null;
  deliveryNote?: string | null;
  standardShippingMinor?: number | null;
  returnCostPayer?: string | null;
  vatKind?: string;
  vatReliefMinor?: number;
  shippingTaxRate?: number | null;
  /** The shipping's parts when it is split among the goods' rates (D935, `storedShippingParts()`); null or absent for one rate. */
  shippingVatParts?: readonly { rate: number; grossMinor: number; taxMinor: number }[] | null;
  vatTreatment?: unknown | null;
  vatCheckId?: string | null;
  subscriptionId?: string | null;
  /** The buyer's gift (D173): copied from the cart; `NO_GIFT` or absent for none. */
  gift?: GiftFields | null;
  /** A draft order's order (D173): all three or none (the database checks `orders_source_draft`). */
  draft?: { id: string; madeBy: string } | null;
  /**
   * An exchange's order (D239, `docs/wave-3-exchanges.md` 4.4): source `exchange`, the exchange it was made for and the staff member who processed it. Written
   * only by `processExchange()` under the exchange's context (`kaizen.exchange`; the database refuses it otherwise). Never together with `draft`.
   */
  exchange?: { id: string; madeBy: string } | null;
  /**
   * A replacement for a lost or returned parcel (B3, D679): source `replacement`, the order it replaces and the staff member (or the owner the autopilot acts
   * for) who sent it. Written only by `sendReplacement()`. Never together with `draft` or `exchange`.
   */
  replacement?: { of: string; madeBy: string } | null;
  staffDiscountMinor?: number;
  staffDiscountLabel?: string | null;
  /** A company's purchase (D321 C.2): the location, the PO number and whether it waits for approval; kept as placed by the database. */
  companyLocationId?: string | null;
  poNumber?: string | null;
  approval?: "waiting" | null;
  /** Duties and import VAT collected at checkout (DDP, D343), beside the total; and what the order says about customs (`OrderCustoms`), null for none. */
  dutiesMinor?: number;
  customs?: unknown | null;
  /** The answers to the store's checkout fields (D357), and the payment methods a checkout rule left out. */
  checkoutAnswers?: unknown[] | null;
  ruleHiddenMethods?: string[];
  checkoutRulesApplied?: string[];
  /** The store's own app the cart came from with a signed hand-off, and its reference for the buyer (D922, D923). */
  app?: { id: string; ref: string } | null;
};

/** The order's own number, as `{prefix}{n}`, from the store's series (D141). Called only by `insertOrder()`. */
async function nextOrderNumber(tx: Db, storeId: string): Promise<string> {
  const numbered = await typedRow(
    NUMBER_ROW,
    sql`
    select s.prefix || commerce.next_document_number(${storeId}::uuid, 'order')::text as number
    from commerce.document_series s
    where s.store_id = ${storeId}::uuid and s.series = 'order'
  `,
    tx,
  );
  if (!numbered) throw new Error("The store has no order series.");
  return numbered.number;
}

/** Numbers and inserts an order waiting for payment. The caller's transaction holds both, so a failure later gives the number back. */
export async function insertOrder(tx: Db, input: OrderInsert): Promise<{ orderId: string; number: string }> {
  const number = await nextOrderNumber(tx, input.storeId);
  const gift = input.gift?.isGift ? input.gift : null;
  const consent = input.digitalConsentAt === "now" ? sql`now()` : sql`${input.digitalConsentAt ?? null}::timestamptz`;
  const order = await typedRow(
    ID_ROW,
    sql`
    insert into commerce.orders (
      store_id, number, market_code, currency, locale, cart_id, email, status,
      subtotal_minor, shipping_minor, discount_minor, tax_minor, total_minor,
      billing_address, shipping_address, digital_consent_at, customer_id, discount_code_id, discount_code_item_id, discount_code,
      company_name, organisation_number, balance_minor, host_id,
      member_discount_minor, member_label, member_percent, campaign_discount_minor, campaign_label, credit_minor,
      referral_discount_minor, delivery, standard_shipping_minor, return_cost_payer,
      vat_kind, vat_relief_minor, shipping_tax_rate, shipping_vat_parts, vat_treatment, vat_check_id, subscription_id,
      is_gift, gift_to, gift_from, gift_message, source, draft_id, made_by, staff_discount_minor, staff_discount_label,
      delivery_method, pickup_location_id, delivery_note, exchange_id, entered_codes, campaign_shipping,
      company_location_id, po_number, approval, duties_minor, customs, checkout_answers, rule_hidden_methods, checkout_rules_applied,
      service_request_at, replaces_order_id, app_id, app_ref, vat_country
    ) values (
      ${input.storeId}::uuid, ${number}, ${input.marketCode}, ${input.currency}, ${input.locale},
      ${input.cartId ?? null}::uuid, ${input.email ?? ""}, 'pending_payment',
      ${input.subtotalMinor}, ${input.shippingMinor}, ${input.discountMinor}, ${input.taxMinor}, ${input.totalMinor},
      ${JSON.stringify(input.billingAddress ?? {})}::jsonb, ${JSON.stringify(input.shippingAddress ?? {})}::jsonb,
      ${consent}, ${input.customerId ?? null}::uuid, ${input.discountCodeId ?? null}::uuid, ${input.discountCodeItemId ?? null}::uuid, ${input.discountCode ?? null},
      ${input.companyName ?? null}, ${input.organisationNumber ?? null}, ${input.balanceMinor ?? 0}, ${input.hostId ?? null}::uuid,
      ${input.memberDiscountMinor ?? 0}, ${input.memberLabel ?? null}, ${input.memberPercent ?? null},
      ${input.campaignDiscountMinor ?? 0}, ${input.campaignLabel ?? null}, ${input.creditMinor ?? 0},
      ${input.referralDiscountMinor ?? 0}, ${input.delivery === null || input.delivery === undefined ? null : JSON.stringify(input.delivery)}::jsonb,
      ${input.standardShippingMinor ?? null}::bigint, ${input.returnCostPayer ?? null},
      ${input.vatKind ?? "standard"}, ${input.vatReliefMinor ?? 0}, ${input.shippingTaxRate ?? null},
      ${input.shippingVatParts && input.shippingVatParts.length > 1 ? JSON.stringify(input.shippingVatParts) : null}::jsonb,
      ${input.vatTreatment === null || input.vatTreatment === undefined ? null : JSON.stringify(input.vatTreatment)}::jsonb,
      ${input.vatCheckId ?? null}::uuid, ${input.subscriptionId ?? null}::uuid,
      ${gift !== null}, ${gift?.to ?? null}, ${gift?.from ?? null}, ${gift?.message ?? null},
      ${input.draft ? "draft" : input.exchange ? "exchange" : input.replacement ? "replacement" : "checkout"}, ${input.draft?.id ?? null}::uuid,
      ${input.draft?.madeBy ?? input.exchange?.madeBy ?? input.replacement?.madeBy ?? null}::uuid,
      ${input.staffDiscountMinor ?? 0}, ${input.staffDiscountLabel ?? null},
      ${input.deliveryMethod ?? "ship"}, ${input.deliveryMethod === "pickup" ? (input.pickupLocationId ?? null) : null}::uuid,
      ${input.deliveryMethod === "local" ? (input.deliveryNote ?? null) : null}, ${input.exchange?.id ?? null}::uuid,
      ${input.enteredCodes ? sql`(select coalesce(array_agg(c order by n), '{}') from jsonb_array_elements_text(${JSON.stringify(input.enteredCodes)}::jsonb) with ordinality as t(c, n))` : sql`null`},
      ${input.campaignShipping ? JSON.stringify(input.campaignShipping) : null}::jsonb,
      ${input.companyLocationId ?? null}::uuid, ${input.poNumber ?? null}, ${input.approval ?? null},
      ${input.dutiesMinor ?? 0}, ${input.customs === null || input.customs === undefined ? null : JSON.stringify(input.customs)}::jsonb,
      ${input.checkoutAnswers ? JSON.stringify(input.checkoutAnswers) : null}::jsonb, (select coalesce(array_agg(m), '{}') from jsonb_array_elements_text(${JSON.stringify(input.ruleHiddenMethods ?? [])}::jsonb) m),
      (select coalesce(array_agg(r::uuid), '{}') from jsonb_array_elements_text(${JSON.stringify(input.checkoutRulesApplied ?? [])}::jsonb) r),
      ${input.serviceRequestAt === "now" ? sql`now()` : sql`null`}, ${input.replacement?.of ?? null}::uuid,
      ${input.app?.id ?? null}::uuid, ${input.app?.ref ?? null}, ${input.vatCountry ?? null}
    )
    returning id
  `,
    tx,
  );
  if (!order) throw new Error("The order was not written.");
  const codes = (input.discountCodes ?? []).slice(0, 5);
  if (codes.length > 0) {
    await tx.execute(sql`
      insert into commerce.order_discount_codes (store_id, order_id, position, code, discount_id, item_id, amount_minor)
      select ${input.storeId}::uuid, ${String(order.id)}::uuid, n::int, c->>'code', (c->>'discountId')::uuid, (c->>'itemId')::uuid, (c->>'amountMinor')::bigint
      from jsonb_array_elements(${JSON.stringify(codes)}::jsonb) with ordinality as t(c, n)
    `);
  }
  return { orderId: order.id, number };
}

const addressJson = (a: HistoryAddress | null) => (a ? { name: a.name, line1: a.line1, ...(a.line2 ? { line2: a.line2 } : {}), postalCode: a.postalCode, city: a.city, country: a.country } : {});

/**
 * One order of another shop's history (D384) as a COPIED order (D129): `copied_from` is a key made from the store and the order's name, so the
 * same order imported again is `already`; its number is `C-{name}` (`historyNumber()`), outside the store's series; its status is what the file
 * says (paid, fulfilled or cancelled, never one that waits), so the triggers that pay, email, invoice, queue events or count revenue pass it by as
 * they pass every copied order. It is in the store's own country with the file's currency and amounts as they were: the total is the file's, the
 * subtotal worked out so the order adds up (`total = subtotal + shipping − discount`), lines at their own prices with no VAT of their own and no
 * variant. A customer is named only when the store already has one with the order's email; nobody is made. One transaction per order.
 */
export async function insertHistoryOrder(storeId: string, order: HistoryOrder): Promise<"created" | "already" | "failed"> {
  const subtotal = order.totalMinor - order.shippingMinor + order.discountMinor;
  if (subtotal < 0 || order.taxMinor > order.totalMinor || order.lines.length === 0) return "failed";
  return db().transaction(async (tx) => {
    const key = sql`md5(${storeId} || ':history:' || ${order.name})::uuid`;
    const seen = await typedRow(z.object({ id: col.uuid }), sql`select id from commerce.orders where store_id = ${storeId}::uuid and copied_from = ${key}`, tx);
    if (seen) return "already" as const;
    const home = await typedRow(
      z.object({ code: col.text, locale: col.text }),
      sql`select m.code, m.default_locale as locale from commerce.markets m where m.store_id = ${storeId}::uuid and m.code = commerce.home_market(${storeId}::uuid)`,
      tx,
    );
    if (!home) return "failed" as const;
    await tx.execute(sql`select set_config('commerce.copying', 'on', true)`);
    const made = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        insert into commerce.orders (
          store_id, number, market_code, currency, locale, customer_id, email, status,
          subtotal_minor, shipping_minor, discount_minor, tax_minor, total_minor,
          billing_address, shipping_address, placed_at, discount_code, copied_from
        ) values (
          ${storeId}::uuid, ${historyNumber(order.name)}, ${home.code}, ${order.currency}, ${home.locale},
          (select c.id from commerce.customers c where c.store_id = ${storeId}::uuid and lower(c.email) = lower(${order.email})),
          ${order.email}, ${order.status}::commerce.order_status,
          ${subtotal}, ${order.shippingMinor}, ${order.discountMinor}, ${order.taxMinor}, ${order.totalMinor},
          ${JSON.stringify(addressJson(order.billing))}::jsonb, ${JSON.stringify(addressJson(order.shipping))}::jsonb,
          ${order.placedAt}::timestamptz, ${order.discountCode}, ${key}
        )
        returning id
      `,
      tx,
    );
    if (!made) return "failed" as const;
    const rows = order.lines.map((l, position) => ({ sku: l.sku, title: l.title, quantity: l.quantity, unit: l.unitPriceMinor, total: l.totalMinor, position }));
    await tx.execute(sql`
      insert into commerce.order_lines (store_id, order_id, variant_id, sku, title, quantity, unit_price_minor, discount_minor, total_minor, tax_minor, tax_rate, tax_code, withdrawal_exclusion, delivery)
      select ${storeId}::uuid, ${made.id}::uuid, null, r.sku, r.title, r.quantity, r.unit, 0, r.total, 0, 0, 'txcd_99999999', 'none', 'physical'
      from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as r(sku text, title text, quantity integer, unit bigint, total bigint, position integer)
      order by r.position
    `);
    await tx.execute(sql`
      insert into commerce.order_events (store_id, order_id, type, data, actor)
      values (${storeId}::uuid, ${made.id}::uuid, 'copied', jsonb_build_object('from', 'import', 'original_number', ${order.name}::text, 'original_status', ${order.status}::text), 'system')
    `);
    await tx.execute(sql`select set_config('commerce.copying', 'off', true)`);
    return "created" as const;
  });
}

/** An order line as the checkout and a draft write it. Anything not named takes the column's default. */
export type OrderLineInsert = {
  variantId: string | null;
  sku: string;
  title: string;
  quantity: number;
  unitPriceMinor: number;
  discountMinor: number;
  memberDiscountMinor?: number;
  totalMinor: number;
  taxMinor: number;
  taxRate: number;
  taxCode: string;
  withdrawalExclusion: string;
  delivery: "physical" | "digital" | "service";
  sellingPlanId?: string | null;
  planInterval?: string | null;
  planIntervalCount?: number | null;
  venueMinor?: number;
  bookedCount?: number | null;
  campaignDiscountMinor?: number;
  campaignId?: string | null;
  campaignParts?: { id: string; name: string; minor: number }[];
  gift?: boolean;
  bonusDiscountMinor?: number;
  referralDiscountMinor?: number;
  unitCostMinor?: number | null;
  /** The price list that priced the line (D321), kept for the record. */
  priceListId?: string | null;
  vatReliefMinor?: number;
  measure?: { amount: number | string; unit: string; base: string } | null;
  backorderQuantity?: number;
  backorderDays?: number | null;
  /** Digital goods without a file (D1075): the store delivers them itself, and the right of withdrawal stands until it does. */
  storeDelivers?: boolean;
  /** A draft line (D173): the list price as shown when it was added, whether it is a custom item, and its share of the staff discount. */
  listPriceMinor?: number | null;
  custom?: boolean;
  staffDiscountMinor?: number;
  /** A line an order change added (D174): written only by `applyOrderEdit()`'s writer, inside the edit context, naming its change. */
  orderEditId?: string | null;
  /** Who a gift card line's cards are emailed to (D300), from its cart line; null for the buyer, and for anything that is not a gift card. */
  giftCard?: GiftCardRecipient | null;
  /** A bundle's components as sold (D322): written with the line and frozen; payment draws them, a restock puts them back. */
  components?: readonly { variantId: string; sku: string; title: string; quantity: number }[];
};

/** Writes one order line and returns its id. */
export async function insertOrderLine(tx: Db, storeId: string, orderId: string, line: OrderLineInsert): Promise<string> {
  const row = await typedRow(
    ID_ROW,
    sql`
    insert into commerce.order_lines (
      store_id, order_id, variant_id, sku, title, quantity, unit_price_minor, discount_minor, member_discount_minor,
      total_minor, tax_minor, tax_rate, tax_code, withdrawal_exclusion, delivery,
      selling_plan_id, plan_interval, plan_interval_count, venue_minor, booked_count,
      campaign_discount_minor, campaign_id, campaign_parts, gift, bonus_discount_minor, referral_discount_minor,
      unit_cost_minor, vat_relief_minor, measure_amount, measure_unit, measure_base, backorder_quantity, backorder_days,
      list_price_minor, custom, staff_discount_minor, order_edit_id,
      gift_card_to, gift_card_to_name, gift_card_from, gift_card_message, gift_card_send_on, price_list_id, store_delivers, preorder_until
    ) values (
      ${storeId}::uuid, ${orderId}::uuid, ${line.variantId}::uuid, ${line.sku},
      ${line.title}, ${line.quantity}, ${line.unitPriceMinor}, ${line.discountMinor}, ${line.memberDiscountMinor ?? 0},
      ${line.totalMinor}, ${line.taxMinor}, ${line.taxRate}, ${line.taxCode},
      ${line.withdrawalExclusion}, ${line.delivery},
      ${line.sellingPlanId ?? null}::uuid,
      ${line.planInterval ?? null}::commerce.plan_interval,
      ${line.planIntervalCount ?? null}, ${line.venueMinor ?? 0},
      ${line.bookedCount ?? null},
      ${line.campaignDiscountMinor ?? 0}, ${line.campaignId ?? null}::uuid, ${JSON.stringify(line.campaignParts ?? [])}::jsonb, ${line.gift ?? false},
      ${line.bonusDiscountMinor ?? 0}, ${line.referralDiscountMinor ?? 0},
      ${line.unitCostMinor ?? null}, ${line.vatReliefMinor ?? 0},
      ${line.measure?.amount ?? null}::numeric, ${line.measure?.unit ?? null}, ${line.measure?.base ?? null},
      ${line.backorderQuantity ?? 0}, ${line.backorderDays ?? null},
      ${line.listPriceMinor ?? null}, ${line.custom ?? false}, ${line.staffDiscountMinor ?? 0}, ${line.orderEditId ?? null}::uuid,
      ${line.giftCard?.to ?? null}, ${line.giftCard?.toName ?? null}, ${line.giftCard?.from ?? null}, ${line.giftCard?.message ?? null},
      ${line.giftCard?.sendOn ?? null}::date, ${line.priceListId ?? null}::uuid, ${line.storeDelivers ?? false},
      -- A pre-order's release date (D396), frozen from the variant while it is in the future, so the order says it whatever the variant does later.
      (select v.preorder_until from commerce.product_variants v
        where v.store_id = ${storeId}::uuid and v.id = ${line.variantId}::uuid and v.stock_policy = 'continue' and v.preorder_until > current_date)
    )
    returning id
  `,
    tx,
  );
  if (!row) throw new Error("The order line was not written.");
  const lineId = row.id;
  if (line.components && line.components.length > 0) {
    const rows = line.components.map((c, position) => ({ variant_id: c.variantId, sku: c.sku, title: c.title, quantity: c.quantity, position }));
    await tx.execute(sql`
      insert into commerce.order_line_components (store_id, order_line_id, variant_id, sku, title, quantity, position)
      select ${storeId}::uuid, ${lineId}::uuid, r.variant_id, r.sku, r.title, r.quantity, r.position
      from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as r(variant_id uuid, sku text, title text, quantity integer, position integer)
    `);
  }
  return lineId;
}

/** Units held against an order by `allocate()` (D172): where from, how many, and how many of them are beyond stock. */
export type StockHold = { variantId: string; locationId: string; quantity: number; backordered: number };

/**
 * Holds the allocated stock for the order: until `minutes` from now (a checkout's session), or until a given moment (a draft's expiry). A hold that has
 * lapsed stops counting in `variant_availability`, so a forgotten order never keeps stock for ever.
 */
export async function reserveStock(
  tx: Db,
  storeId: string,
  orderId: string,
  holds: readonly StockHold[],
  until: { minutes: number } | { at: Date },
): Promise<void> {
  for (const hold of holds) {
    await tx.execute(sql`
      insert into commerce.inventory_reservations (store_id, variant_id, location_id, quantity, backorder_quantity, order_id, expires_at)
      values (${storeId}::uuid, ${hold.variantId}::uuid, ${hold.locationId}::uuid, ${hold.quantity}, ${hold.backordered}, ${orderId}::uuid,
              ${"minutes" in until ? sql`now() + make_interval(mins => ${until.minutes})` : sql`${until.at.toISOString()}::timestamptz`})
    `);
  }
}

/** What is wanted of one variant: how many units, and whether the variant may be sold past its stock (`continue`, D172) or stops at zero (`deny`). */
export type StockWant = { variantId: string; quantity: number; policy: "continue" | "deny" };

export type StockPlan = { ok: false } | { ok: true; holds: StockHold[]; /** The units of each variant that are beyond what is in stock. */ behind: Map<string, number> };

/**
 * Where the units come from (D172, `docs/wave-3-inventory.md` 2.5), for a checkout and for a draft order sent to a buyer. The level rows of every variant being bought are locked first, in the
 * one order every writer uses (variant, location), so two checkouts cannot deadlock; then the free units are counted (on hand minus live holds) and `allocate()` applies the stated rule: keep an order
 * together, else by the locations' rank, the backordered remainder at the first location that stocks the variant. A variant that keeps selling on backorder takes the units beyond its stock too; one that
 * stops at zero fails (`ok: false`). `ensureLevelFor` names the variants that keep selling and may have no level at any active location: they get one (at 0) at the first, so there is a row to lock and draw.
 * It writes only those rows; nothing is held until `reserveStock()`.
 */
export async function allocateStock(
  tx: Db,
  storeId: string,
  wants: readonly StockWant[],
  ensureLevelFor: readonly string[],
  /** The delivery country: with the store's routing set to nearest first (D383), its locations are taken first. */
  options: { country?: string | null } = {},
): Promise<StockPlan> {
  const variantIds = [...new Set(wants.map((w) => w.variantId))].sort();
  if (variantIds.length === 0) return { ok: true, holds: [], behind: new Map() };
  const ids = sql.join(variantIds.map((id) => sql`${id}::uuid`), sql`, `);
  const places = await typedRows(
    PLACE_ROW,
    sql`
    select id, priority, created_at, country, supplier_id is not null as supplier from commerce.inventory_locations
    where store_id = ${storeId}::uuid and active and fulfils_online
    order by priority, created_at, id
  `,
    tx,
  );
  const routing = options.country ? await typedRow(ROUTING_ROW, sql`select stock_routing from commerce.order_settings where store_id = ${storeId}::uuid`, tx) : null;
  const nearCountry = routing?.stock_routing === "nearest" ? options.country : null;
  // A variant that keeps selling past zero and has no level at any active location gets one at the first, so there is a row to lock and draw.
  const firstPlace = routingOrder(
    places.map((l) => ({ id: String(l.id), priority: Number(l.priority), createdAt: new Date(String(l.created_at)).toISOString(), active: true, country: String(l.country), supplier: Boolean(l.supplier) })),
    nearCountry,
  )[0];
  const home = firstPlace ? firstPlace.id : null;
  if (home) {
    for (const variantId of ensureLevelFor) {
      await tx.execute(sql`
        insert into commerce.inventory_levels (store_id, variant_id, location_id, on_hand)
        select ${storeId}::uuid, ${variantId}::uuid, ${home}::uuid, 0
        where not exists (
          select 1 from commerce.inventory_levels l
          join commerce.inventory_locations loc on loc.store_id = l.store_id and loc.id = l.location_id and loc.active and loc.fulfils_online
          where l.store_id = ${storeId}::uuid and l.variant_id = ${variantId}::uuid
        )
        on conflict (variant_id, location_id) do nothing
      `);
    }
  }
  const levels = await typedRows(
    LEVEL_ROW,
    sql`
    select l.variant_id, l.location_id, l.on_hand
    from commerce.inventory_levels l
    where l.store_id = ${storeId}::uuid and l.variant_id in (${ids})
    order by l.variant_id, l.location_id
    for update of l
  `,
    tx,
  );
  const holds = await typedRows(
    HOLD_ROW,
    sql`
    select variant_id, location_id, sum(quantity)::int as held
    from commerce.inventory_reservations
    where store_id = ${storeId}::uuid and variant_id in (${ids})
      and released_at is null and expires_at > now()
    group by variant_id, location_id
  `,
    tx,
  );
  const heldAt = new Map(holds.map((h) => [`${h.variant_id}:${h.location_id}`, Number(h.held)]));
  const outcome = allocate({
    locations: places.map((l) => ({ id: String(l.id), priority: Number(l.priority), createdAt: new Date(String(l.created_at)).toISOString(), active: true, country: String(l.country), supplier: Boolean(l.supplier) })),
    nearCountry,
    cells: levels.map((l) => ({
      variantId: String(l.variant_id),
      locationId: String(l.location_id),
      onHand: Number(l.on_hand),
      reserved: heldAt.get(`${l.variant_id}:${l.location_id}`) ?? 0,
    })),
    lines: wants.map((w) => ({ variantId: w.variantId, quantity: w.quantity, policy: w.policy })),
  });
  if (!outcome.ok) return { ok: false };
  return {
    ok: true,
    holds: outcome.takes.map((take) => ({ variantId: take.variantId, locationId: take.locationId, quantity: take.quantity, backordered: take.backordered })),
    behind: new Map([...totalsOf(outcome.takes)].map(([id, t]) => [id, t.backordered])),
  };
}
