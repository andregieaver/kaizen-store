import "server-only";

import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";

import type { RowGate } from "@/lib/content-lock";
import type { PaidOrder } from "@/lib/paid-reads";
import { normaliseEmail } from "@/lib/email-address";

import type { GridPlace } from "./content-grid";
import { getCustomer } from "./customers";
import { houseStoreIdCached } from "./house-customers";
import { perRequest } from "./request-memo";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Locked content (D974, D979, `docs/locked-content.md`): who holds a lock's key.
 *
 * - The email key is a confirmed address: on a store's page a signed-in customer of the store whose email is proven (`email_verified_at`); on
 *   Kaizena Flow's own pages a customer of Kaizena Flow's own store (D467) proven so and signed in on its site, or a person signed in to the admin.
 * - The members key is a plan: on a store's page a signed-in customer with an active subscription (a trial counts, a cancellation that waits
 *   for the period's end too, as `accessOf()` reads them) to one of the store's plan products, or one of the plans the lock names; on Kaizena
 *   Flow's own pages an account on a store or workspace whose Kaizena Flow plan is active or trialing (`store_plans`' rule), or one of the
 *   plans named, found by the admin's sign-in or by the proven email of the house store's customer; the platform's own team always.
 * - The pass key is the page bought (D981), a store's pages only: a signed-in customer of the store with a paid order of the page's pass
 *   (`storePass()`); a guest's order is theirs once they sign in with its email (`claimOrders()`).
 * - A whole company (D993), a store's pages only, with the members or the pass key: a signed-in customer of a company (D108) that is switched on
 *   holds the key its main account holds (`companyKey()`); an employee's own plan or purchase opens it for them alone.
 * - The browser that paid (D994), a store's pages only: an order in the store's paid cookie, kept by `/api/unlock` when Stripe brought the
 *   buyer back, holds the pass or started the plan, read as the signed-in keys are (`paidKey()`); no sign-in, as a guest's purchase needs none.
 *
 * Opening a lock is `content-unlock.ts`, loaded by its route alone: this module is read by every locked page.
 */

/**
 * Whether the visitor of this request holds one of a lock's keys. Read inside the locked rows' `<Suspense>` hole only (`LockedRows`): it
 * asks for the request's cookies, so the page around stays prerendered.
 */
export async function holdsKey(place: Pick<GridPlace, "owner">, gate: RowGate): Promise<boolean> {
  await connection();
  if (gate.keys.includes("email") && (await holdsEmail(place))) return true;
  if (gate.keys.includes("members") && (await holdsPlan(place, gate.plans))) return true;
  if (gate.keys.includes("pass") && gate.pass !== undefined && place.owner !== null && (await holdsPass(place.owner, gate.pass))) return true;
  if (gate.company === true && place.owner !== null && (await holdsThroughCompany(place.owner, gate))) return true;
  return place.owner !== null && (gate.keys.includes("members") || gate.keys.includes("pass")) && holdsPaid(place.owner, gate);
}

/** The orders this browser paid on a store's pages (D994), from its paid cookie: the database is asked only when the cookie holds one. */
async function holdsPaid(storeId: string, gate: RowGate): Promise<boolean> {
  const [{ cookies }, rules] = await Promise.all([import("next/headers"), import("@/lib/paid-reads")]);
  const paid = rules.paidOrdersOf((await cookies()).get(rules.paidCookieName(storeId))?.value);
  if (paid.length === 0 || storeId === (await houseStoreIdCached())) return false;
  return paidKey(storeId, paid, gate);
}

/**
 * Whether one of the orders a browser paid (D994: each order's id with its payment's reference, which only the buyer's browser was given)
 * holds a lock's key: the page's pass, as `storePass()` reads one (paid, within its days, not refunded in full), or a running plan the order
 * started, as `storeMember()` reads one (of the plans the lock names when it names some).
 */
export async function paidKey(storeId: string, paid: readonly PaidOrder[], gate: RowGate): Promise<boolean> {
  const pass = gate.keys.includes("pass") && gate.pass !== undefined ? gate.pass : null;
  const members = gate.keys.includes("members");
  if (paid.length === 0 || (!pass && !members)) return false;
  const orders = `{${paid.map((p) => p.order).join(",")}}`;
  const refs = `{${paid.map((p) => `"${p.ref}"`).join(",")}}`;
  const named = gate.plans?.length ? sql`and p.id = any(${`{${gate.plans.join(",")}}`}::uuid[])` : sql``;
  const row = await typedRow(
    z.object({ held: col.bool }),
    sql`
      with o as (
        select o.id, o.store_id, o.created_at, o.total_minor
        from unnest(${orders}::uuid[], ${refs}::text[]) as paid(order_id, ref)
        join commerce.orders o on o.store_id = ${storeId}::uuid and o.id = paid.order_id and o.status in ('paid', 'fulfilled', 'closed')
        where exists (
          select 1 from commerce.payments pm where pm.store_id = o.store_id and pm.order_id = o.id and pm.provider_reference = paid.ref
        )
      )
      select (
        ${pass ? sql`exists (
          select 1 from o
          join commerce.order_lines l on l.store_id = o.store_id and l.order_id = o.id
          join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
          join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
          where p.id = ${pass}::uuid and p.kind = 'pass'
            and (p.download_days is null or coalesce(
              (select min(pm.created_at) from commerce.payments pm where pm.store_id = o.store_id and pm.order_id = o.id and pm.status = 'captured'),
              o.created_at) > now() - make_interval(days => p.download_days))
            and ${NOT_REFUNDED}
        )` : sql`false`}
        or ${members ? sql`exists (
          select 1 from o
          join commerce.subscriptions s on s.store_id = o.store_id and s.first_order_id = o.id and s.status = 'active'
          join commerce.subscription_lines l on l.store_id = s.store_id and l.subscription_id = s.id
          join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
          join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
          where p.kind = 'plan' ${named}
        )` : sql`false`}
      ) as held`,
  );
  return row?.held ?? false;
}

async function holdsThroughCompany(storeId: string, gate: RowGate): Promise<boolean> {
  // Kaizena Flow's own store reads plans as the platform does, where a team's whole membership counts already.
  if (storeId === (await houseStoreIdCached())) return false;
  const customer = await getCustomer(storeId);
  return customer ? companyKey(storeId, customer.id, gate) : false;
}

/**
 * Whether a store's customer holds a lock's members or pass key through their company (D993, D108): the lock lets companies in, the
 * customer belongs to one that is switched on, and one of its main accounts (not the customer) holds a plan the lock takes or bought its page.
 */
export async function companyKey(storeId: string, customerId: string, gate: RowGate): Promise<boolean> {
  if (!gate.company) return false;
  for (const head of await companyHeads(storeId, customerId)) {
    if (gate.keys.includes("members") && (await storeMember(storeId, head, gate.plans))) return true;
    if (gate.keys.includes("pass") && gate.pass !== undefined && (await storePass(storeId, head, gate.pass))) return true;
  }
  return false;
}

/** The main accounts of a customer's company, when it is switched on (a company switched off gives its people nothing, D108); not the customer. */
function companyHeads(storeId: string, customerId: string): Promise<string[]> {
  return perRequest(`lock:company:${storeId}:${customerId}`, async () => {
    const rows = await typedRows(
      z.object({ id: col.uuid }),
      sql`
        select head.id from commerce.customers me
        join commerce.customer_companies c on c.store_id = me.store_id and c.id = me.company_id and c.active
        join commerce.customers head on head.store_id = c.store_id and head.company_id = c.id and head.company_role = 'owner'
        where me.store_id = ${storeId}::uuid and me.id = ${customerId}::uuid and head.id <> me.id
        order by head.created_at
        limit 5`,
    );
    return rows.map((row) => row.id);
  });
}

async function holdsPass(storeId: string, productId: string): Promise<boolean> {
  const customer = await getCustomer(storeId);
  return customer ? storePass(storeId, customer.id, productId) : false;
}

async function holdsEmail(place: Pick<GridPlace, "owner">): Promise<boolean> {
  if (place.owner) return (await provenCustomer(place.owner)) !== null;
  // Kaizena Flow's own pages: a person of the admin has given and proven their email already (its sign-in loaded only here).
  const { getAccount } = await import("./auth");
  if (await getAccount()) return true;
  const house = await houseStoreIdCached();
  return house ? (await provenCustomer(house)) !== null : false;
}

async function holdsPlan(place: Pick<GridPlace, "owner">, plans: readonly string[] | undefined): Promise<boolean> {
  const house = await houseStoreIdCached();
  if (place.owner && place.owner !== house) {
    const customer = await getCustomer(place.owner);
    return customer ? storeMember(place.owner, customer.id, plans) : false;
  }
  // Kaizena Flow's own pages, and its own store's (D484): a person of the admin, then the house store's customer by their proven email.
  const { getAccount } = await import("./auth");
  const account = await getAccount();
  if (account && (account.platformAdmin || account.platformRole)) return true;
  if (account && (await platformMember({ account: account.id }, plans))) return true;
  const proven = house ? await provenCustomer(house) : null;
  return proven ? platformMember({ email: proven.email }, plans) : false;
}

/**
 * Whether a store's customer holds one of its plans now: an active subscription (a trial is active; a cancellation that waits keeps it
 * until the period ends) with a line of a plan product, of one of `plans` when the lock names some.
 */
export async function storeMember(storeId: string, customerId: string, plans: readonly string[] | undefined): Promise<boolean> {
  const named = plans?.length ? sql`and p.id = any(${`{${plans.join(",")}}`}::uuid[])` : sql``;
  return perRequest(`lock:member:${storeId}:${customerId}:${plans?.join(",") ?? ""}`, async () => {
    const row = await typedRow(
      z.object({ member: col.bool }),
      sql`
        select exists (
          select 1 from commerce.subscriptions s
          join commerce.subscription_lines l on l.store_id = s.store_id and l.subscription_id = s.id
          join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
          join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
          where s.store_id = ${storeId}::uuid and s.customer_id = ${customerId}::uuid and s.status = 'active' and p.kind = 'plan' ${named}
        ) as member`,
    );
    return row?.member ?? false;
  });
}

/**
 * Whether an account (by its id, or by an email proven another way) is on a store or a workspace with a Kaizena Flow plan that is active or
 * trialing, one of `plans` when the lock names some. A store's plan is its account's when the account is billed as one, else its own
 * (`commerce.store_plans`); a closed store, a template, a starter, a sandbox and Kaizena Flow's own store count for nothing.
 */
export async function platformMember(who: { account: string } | { email: string }, plans: readonly string[] | undefined): Promise<boolean> {
  const person = "account" in who ? sql`a.id = ${who.account}::uuid` : sql`lower(a.email) = lower(${who.email})`;
  const ids = plans?.length ? `{${plans.join(",")}}` : null;
  const key = "account" in who ? `a:${who.account}` : `e:${normaliseEmail(who.email)}`;
  return perRequest(`lock:platform-member:${key}:${plans?.join(",") ?? ""}`, async () => {
    const row = await typedRow(
      z.object({ member: col.bool }),
      sql`
        with person as (select a.id from commerce.accounts a where ${person} and a.disabled_at is null)
        select exists (
          select 1 from person
          join commerce.store_members m on m.account_id = person.id and m.disabled_at is null and (m.expires_at is null or m.expires_at > now())
          join commerce.stores st on st.id = m.store_id and st.status <> 'closed' and not (st.is_template or st.starter or st.sandbox or st.house)
          join commerce.store_plans b on b.store_id = st.id
          where b.status in ('active', 'trialing') ${ids ? sql`and b.plan_id = any(${ids}::uuid[])` : sql``}
        ) or exists (
          select 1 from person
          join commerce.organisation_members om on om.account_id = person.id
          join commerce.organisation_billing ob on ob.organisation_id = om.organisation_id
          where ob.status in ('active', 'trialing') ${ids ? sql`and ob.plan_id = any(${ids}::uuid[])` : sql``}
        ) as member`,
    );
    return row?.member ?? false;
  });
}

/**
 * The order `o` is not refunded in full (D981): what the store paid back on it (money or store credit) is less than its total, so a refund of
 * the whole order ends a pass and a partial one does not. Shared with what a paid page sold (`lock-results.ts`, D988).
 */
export const NOT_REFUNDED = sql`coalesce((
  select sum(r.amount_minor) from commerce.refunds r
  join commerce.payments pm on pm.store_id = r.store_id and pm.id = r.payment_id
  where pm.store_id = o.store_id and pm.order_id = o.id and r.status = 'succeeded' and r.kind in ('money', 'store_credit')
), 0) < greatest(o.total_minor, 1)`;

/**
 * Whether a store's customer holds a page's pass (D981): a paid order of theirs (paid, fulfilled or closed; an order made as a guest is theirs
 * once they sign in with its email, `claimOrders()`) with a line of the pass, within its days of payment when it has some (`download_days`),
 * and not refunded in full: what the store paid back on the order (money or store credit) is less than its total, so a refund of the whole
 * order ends it and a partial one (a goodwill amount, another line) does not. An order that cost nothing holds it while it is paid.
 */
export async function storePass(storeId: string, customerId: string, productId: string): Promise<boolean> {
  return perRequest(`lock:pass:${storeId}:${customerId}:${productId}`, async () => {
    const row = await typedRow(
      z.object({ held: col.bool }),
      sql`
        select exists (
          select 1 from commerce.orders o
          join commerce.order_lines l on l.store_id = o.store_id and l.order_id = o.id
          join commerce.product_variants v on v.store_id = l.store_id and v.id = l.variant_id
          join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
          where o.store_id = ${storeId}::uuid and o.customer_id = ${customerId}::uuid and o.status in ('paid', 'fulfilled', 'closed')
            and p.id = ${productId}::uuid and p.kind = 'pass'
            and (p.download_days is null or coalesce(
              (select min(pm.created_at) from commerce.payments pm where pm.store_id = o.store_id and pm.order_id = o.id and pm.status = 'captured'),
              o.created_at) > now() - make_interval(days => p.download_days))
            and ${NOT_REFUNDED}
        ) as held`,
    );
    return row?.held ?? false;
  });
}

/** The request's customer of a store (its session cookie) if their email is proven, read once per request. */
async function provenCustomer(storeId: string): Promise<{ id: string; email: string } | null> {
  const customer = await getCustomer(storeId);
  if (!customer) return null;
  const proven = await perRequest(`lock:proven:${storeId}:${customer.id}`, async () => {
    const row = await typedRow(
      z.object({ proven: col.bool }),
      sql`select email_verified_at is not null as proven from commerce.customers where store_id = ${storeId}::uuid and id = ${customer.id}::uuid`,
    );
    return row?.proven ?? false;
  });
  return proven ? { id: customer.id, email: customer.email } : null;
}
