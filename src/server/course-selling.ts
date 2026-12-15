import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { featureOn } from "@/lib/store-features";

import type { Membership } from "./auth";
import { buyFacts, paymentsOnOf } from "./buy-facts";
import { log } from "./log";
import { memberCan } from "./permissions";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Selling courses (D998), from a store's shop or a workspace's course site (D1008, `docs/courses.md` C4.2): who may set a course's price,
 * and *Course sales*, each order that bought a course's pass with what was paid back, and a refund of the whole order from there (which ends
 * the pass, `NOT_REFUNDED`). A store's order that holds anything but passes is refunded on its own page, never from here.
 */

/** Why a course cannot be sold here: Kaizena Flow's own academy sells plans, a store needs its shop and a country, or the member's rights. */
export type CourseSaleOff = "house" | "shop" | "rights";

/**
 * Why this member cannot sell a course here, or null. A store's price is a product's (`products:write`); a workspace (D1008) has no products
 * of its own, so Courses' own key sets it.
 */
export function courseSaleOff(member: Membership): CourseSaleOff | null {
  const { store } = member;
  if (store.house) return "house";
  if (!store.keptMarkets[0] || (!store.workspace && !featureOn(store, "shop"))) return "shop";
  return memberCan(member, store.workspace ? "courses:write" : "products:write") ? null : "rights";
}

/**
 * Who may see and refund course sales: in a workspace, Courses' keys (it has no Orders); in a store, the orders' too, as the money is an
 * order's. `write` refunds.
 */
export function canSeeCourseSales(member: Membership, write = false): boolean {
  const access = write ? "write" : "read";
  return memberCan(member, `courses:${access}`) && (member.store.workspace || memberCan(member, `orders:${access}`));
}

/**
 * Where the store takes payments (D1008): live, in test mode, or null while a buyer cannot pay. The course's own page asks the same
 * (`paymentsOnOf()`), so the form never says test mode while the course says it cannot be bought yet.
 */
export async function salePaymentMode(storeId: string, marketCode: string): Promise<"live" | "test" | null> {
  const facts = await buyFacts(storeId, marketCode);
  if (!paymentsOnOf(facts)) return null;
  return facts.activeMode === "test" ? "test" : "live";
}

/** The most sales the page lists; the rest are counted. */
export const SALES_SHOWN = 200;

export type CourseSale = {
  orderId: string;
  number: string;
  at: string;
  course: { id: string; title: string };
  /** The buyer's name or email; null where the member may not see customers. */
  who: string | null;
  totalMinor: number;
  currency: string;
  refundedMinor: number;
  /** Paid in Stripe's test mode: no money moved. */
  test: boolean;
  /** Every line of the order is a pass, so it may be refunded from here (a store's mixed basket is refunded on its order's page). */
  passesOnly: boolean;
};

const SALE = z.object({
  order_id: col.uuid,
  number: col.text,
  at: col.timestamp,
  course_id: col.uuid,
  title: col.text,
  who: col.textOrNull,
  total_minor: col.minor,
  currency: col.currency,
  refunded_minor: col.minor,
  test: col.bool,
  passes_only: col.bool,
});

/** The orders that bought a course's pass (paid, fulfilled or closed; refunded ones too, said so), the latest first, and how many in all. */
export async function courseSales(storeId: string, seeCustomers: boolean): Promise<{ sales: CourseSale[]; total: number }> {
  const sold = sql`
    sold as (
      select distinct on (o.id) o.id, o.number, coalesce(o.sold_at, o.placed_at) as at, o.total_minor, o.currency, o.customer_id, o.email,
        c.id as course_id, c.title
      from commerce.orders o
      join commerce.order_lines ol on ol.store_id = o.store_id and ol.order_id = o.id
      join commerce.product_variants v on v.store_id = ol.store_id and v.id = ol.variant_id
      join commerce.courses c on c.store_id = o.store_id and c.gate ->> 'pass' = v.product_id::text
      where o.store_id = ${storeId}::uuid and o.status in ('paid', 'fulfilled', 'closed')
      order by o.id, c.title
    )`;
  const [rows, count] = await Promise.all([
    typedRows(
      SALE,
      sql`with ${sold}
          select s.id as order_id, s.number, s.at, s.course_id, s.title, s.total_minor, s.currency,
            ${seeCustomers ? sql`coalesce(nullif(btrim(cu.name), ''), cu.email, s.email)` : sql`null::text`} as who,
            coalesce((
              select sum(r.amount_minor) from commerce.refunds r
              join commerce.payments pm on pm.store_id = r.store_id and pm.id = r.payment_id
              where pm.store_id = ${storeId}::uuid and pm.order_id = s.id and r.status = 'succeeded' and r.kind in ('money', 'store_credit')
            ), 0)::bigint as refunded_minor,
            exists (
              select 1 from commerce.payments pm
              join commerce.connected_accounts a on a.store_id = pm.store_id and a.account_id = pm.provider_account and a.mode = 'test'
              where pm.store_id = ${storeId}::uuid and pm.order_id = s.id and pm.provider = 'stripe'
            ) as test,
            not exists (
              select 1 from commerce.order_lines ol
              left join commerce.product_variants v on v.store_id = ol.store_id and v.id = ol.variant_id
              left join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
              where ol.store_id = ${storeId}::uuid and ol.order_id = s.id and p.kind is distinct from 'pass'
            ) as passes_only
          from sold s
          left join commerce.customers cu on cu.store_id = ${storeId}::uuid and cu.id = s.customer_id
          order by s.at desc, s.id
          limit ${SALES_SHOWN}`,
    ),
    typedRow(z.object({ total: col.int }), sql`with ${sold} select count(*)::int as total from sold`),
  ]);
  return {
    sales: rows.map((row) => ({
      orderId: row.order_id,
      number: row.number,
      at: row.at,
      course: { id: row.course_id, title: row.title },
      who: row.who,
      totalMinor: row.total_minor,
      currency: row.currency,
      refundedMinor: row.refunded_minor,
      test: row.test,
      passesOnly: row.passes_only,
    })),
    total: count?.total ?? 0,
  };
}

export type CourseRefund = { ok: true; amountMinor: number; currency: string } | { ok: false; problem: "gone" | "mixed" | "nothing" | "failed"; detail?: string };

/**
 * A course sale refunded in full (D1008): what is left to pay back of the order, through Stripe, with its credit note, and the buyer told; the
 * pass ends with it. Only an order of this store's that bought a course and holds nothing but passes.
 */
export async function refundCourseSale(storeId: string, orderId: string, accountId: string): Promise<CourseRefund> {
  const found = await typedRow(
    z.object({ passes_only: col.bool }),
    sql`select not exists (
          select 1 from commerce.order_lines ol
          left join commerce.product_variants v on v.store_id = ol.store_id and v.id = ol.variant_id
          left join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
          where ol.store_id = o.store_id and ol.order_id = o.id and p.kind is distinct from 'pass'
        ) as passes_only
        from commerce.orders o
        where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid and o.status in ('paid', 'fulfilled', 'closed')
          and exists (
            select 1 from commerce.order_lines ol
            join commerce.product_variants v on v.store_id = ol.store_id and v.id = ol.variant_id
            join commerce.courses c on c.store_id = ol.store_id and c.gate ->> 'pass' = v.product_id::text
            where ol.store_id = o.store_id and ol.order_id = o.id
          )`,
  );
  if (!found) return { ok: false, problem: "gone" };
  if (!found.passes_only) return { ok: false, problem: "mixed" };
  const { getOrderAdmin, refundOrder } = await import("./order-admin");
  const order = await getOrderAdmin(storeId, orderId);
  // An order copied with its store was never paid there: nothing to give back (as the order's own page says).
  if (!order || order.copied) return { ok: false, problem: "gone" };
  if (order.refundableMinor <= 0) return { ok: false, problem: "nothing" };
  const amountMinor = order.refundableMinor;
  const refunded = await refundOrder(storeId, orderId, { amountMinor, reason: "Course refunded", restock: [] }, accountId);
  if (!refunded.ok) {
    log("warn", "course.sale_refund_failed", { store: storeId, order: orderId });
    return { ok: false, problem: "failed", detail: refunded.problem };
  }
  const { sendRefunded } = await import("./shopper-emails");
  await sendRefunded(storeId, orderId, refunded.refundId, amountMinor);
  log("info", "course.sale_refunded", { store: storeId, order: orderId });
  return { ok: true, amountMinor, currency: order.currency };
}
