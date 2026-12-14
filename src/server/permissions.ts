import { storeExtensionOn, type ExtensionId } from "@/lib/extensions";
import "server-only";

import { sql } from "drizzle-orm";
import { notFound } from "next/navigation";

import { db } from "@/db/client";

import { allowedInWorkspace, can, pageTypeKey, type Access, type PermissionKey } from "@/lib/permissions";
import { allowedWhenNotOpen } from "@/lib/store-closure";

import { getMembership, holderOf, requireMember, type Membership } from "./auth";
import { passMember } from "./edit-pass";
import { log } from "./log";

/**
 * Who may do what in a store's admin (wave 1, 1f, docs/wave-1-trust.md 2.7): the one place the rule lives. Every store admin
 * page, server action, route handler and helper asks one of these, with the key of its area (a page's is its place in the store
 * navigation, `permissionOfPath()`); `src/lib/permissions.scan.test.ts` fails when one does not. Nothing else compares a role
 * with `"owner"`: it asks for the `owner` key.
 *
 * - `requirePermission()` for a page or a route handler: signs in, sends a member held at their second step to set it up, and
 *   gives a 404 to anyone who is not a member or lacks the key (so a hidden page cannot be told from a missing one).
 * - `checkPermission()` for an action: the membership, or null, and the action answers with `NO_ACCESS`.
 * - `requireOwnerRole()` for what only the owner may do.
 * - `requireMemberAny()` for the pages that need membership only (Home, Your account, the activity log).
 */

/** An action's refusal when the member lacks the permission. */
export const NO_ACCESS = "You do not have access to this.";

/**
 * What a member may do, without a request: for the navigation, a page that shows a control only to those who can use it, and the checks below.
 * In a store that is not open (suspended or closed, D171) a member may only read and handle what already happened (`allowedWhenNotOpen()`), whatever
 * their role holds: this is the one place that rule is kept, so no page or action of a closed store can sell, publish or change the shop.
 * A workspace (D748 E7) serves only its own areas (`allowedInWorkspace()`): no page or action of orders, products, the website or bookings.
 */
export const memberCan = (member: Pick<Membership, "role" | "kind" | "permissions"> & { store?: { status?: string; workspace?: boolean } }, key: PermissionKey): boolean => {
  if (member.store?.status && member.store.status !== "active" && !allowedWhenNotOpen(key)) return false;
  if (member.store?.workspace && !allowedInWorkspace(key)) return false;
  return can(holderOf(member), key);
};

/**
 * Whether a member may find customers from a draft order (wave 3, D173 review): the draft needs `orders:write`, but the customer's name, email, phone, address and company are the customers' own area, so the picker
 * (and the action behind it) also needs `customers:read`. A role that writes orders but cannot read customers types the email on the draft instead.
 */
export const mayFindDraftCustomers = (member: Pick<Membership, "role" | "kind" | "permissions"> & { store?: { status?: string } }): boolean =>
  memberCan(member, "orders:write") && memberCan(member, "customers:read");

/**
 * A member refused a key (D389, SEC-11): one log line with the account, the store and the keys, never a name or an address, and an entry in
 * the store's activity log (PSI SEC-11, `staff.permission_refused`), at most one per member and keys every `REFUSAL_EVERY_MINUTES`, so a
 * page opened again and again is one entry. Writing it never stops the answer.
 */
async function logRefusal(member: Membership, keys: readonly PermissionKey[]): Promise<void> {
  const asked = keys.join(",");
  log("warn", "auth.permission_refused", { accountId: member.account.id, storeId: member.store.id, keys: asked });
  try {
    await db().execute(sql`
      insert into commerce.audit_log (account_id, store_id, action, details, area, target_type, target_id)
      select ${member.account.id}::uuid, ${member.store.id}::uuid, 'staff.permission_refused', ${JSON.stringify({ keys: asked })}::jsonb, 'staff', 'account', ${member.account.id}
      where not exists (
        select 1 from commerce.audit_log
        where store_id = ${member.store.id}::uuid and account_id = ${member.account.id}::uuid and action = 'staff.permission_refused'
          and details->>'keys' = ${asked} and created_at > now() - make_interval(mins => ${REFUSAL_EVERY_MINUTES})
      )
    `);
  } catch (error) {
    log("error", "auth.refusal_audit_failed", { storeId: member.store.id }, error);
  }
}

/** The least time between two activity-log entries for one member refused the same keys. */
export const REFUSAL_EVERY_MINUTES = 10;

async function refused(member: Membership, keys: readonly PermissionKey[]): Promise<never> {
  await logRefusal(member, keys);
  notFound();
}

/** For a page or a route handler: the membership when the member holds the key, else a redirect to sign in or the second step, or a 404. */
export async function requirePermission(storeSlug: string, key: PermissionKey, extension?: ExtensionId): Promise<Membership> {
  const member = await requireMember(storeSlug);
  if (!memberCan(member, key)) await refused(member, [key]);
  // A route or action of a paid extension (D748 E3) is not there while the store's account does not have it; its pages say so themselves.
  if (extension && !storeExtensionOn(member.store, extension)) notFound();
  return member;
}

/**
 * For an action: the membership when the member holds the key, else null (not a member, held at their second step, or lacking the key). With
 * `extension`, also null while the store's account does not have that paid extension (D748 E3): an extension's actions are refused as its
 * pages are hidden.
 */
export async function checkPermission(storeSlug: string, key: PermissionKey, extension?: ExtensionId): Promise<Membership | null> {
  const member = await getMembership(storeSlug);
  if (member && !memberCan(member, key)) await logRefusal(member, [key]);
  if (!member || !memberCan(member, key)) return null;
  return extension && !storeExtensionOn(member.store, extension) ? null : member;
}

/**
 * Whether the signed-in member holds a key, for a screen that only shows or hides a tool by it (the page builder's *Lock the layout*,
 * D986): nothing is refused, so no refusal is written down. The action behind the tool checks again.
 */
export async function memberHolds(storeSlug: string, key: PermissionKey): Promise<boolean> {
  const member = await getMembership(storeSlug);
  return member !== null && memberCan(member, key);
}

/** For a page or a route handler that any of several keys opens (the page builder's side actions): the first the member holds, else a 404. */
export async function requireAnyPermission(storeSlug: string, keys: readonly PermissionKey[]): Promise<Membership> {
  const member = await requireMember(storeSlug);
  if (!keys.some((key) => memberCan(member, key))) await refused(member, keys);
  return member;
}

/** For an action that any of several keys opens: the membership, or null. */
export async function checkAnyPermission(storeSlug: string, keys: readonly PermissionKey[]): Promise<Membership | null> {
  const member = await getMembership(storeSlug);
  if (member && !keys.some((key) => memberCan(member, key))) await logRefusal(member, keys);
  return member && keys.some((key) => memberCan(member, key)) ? member : null;
}

/** For the views of the page builder's lists and editors: the key of the kind of page (`pageTypeKey()`), a 404 for a kind that is none. */
export async function requirePageTypeAccess(storeSlug: string, type: unknown, access: Access): Promise<Membership> {
  const key = pageTypeKey(type, access);
  if (!key) notFound();
  return requirePermission(storeSlug, key);
}

/** For the actions that change a page, a term or a layout of a kind: the membership when the member holds that kind's key, else null. */
export async function checkPageTypeAccess(storeSlug: string, type: unknown, access: Access): Promise<Membership | null> {
  const key = pageTypeKey(type, access);
  return key ? checkPermission(storeSlug, key) : null;
}

/**
 * For the routes that change a page's words on a store's own domain, where the admin's session is out of reach (D193): the member behind the
 * request's editing pass when they hold the key, else null. The pass is the admin's word for a person a few minutes ago; they are looked
 * up again here, so a member whose access has ended holds no key.
 */
export async function checkPassPermission(storeSlug: string, key: PermissionKey): Promise<Membership | null> {
  const member = await passMember(storeSlug);
  return member && memberCan(member, key) ? member : null;
}

/** The same for the kind of page (`checkPageTypeAccess()`'s, by an editing pass). */
export async function checkPassPageTypeAccess(storeSlug: string, type: unknown, access: Access): Promise<Membership | null> {
  const key = pageTypeKey(type, access);
  return key ? checkPassPermission(storeSlug, key) : null;
}

/** For what only the owner may do: payments, plans, the team, the rules of returns. */
export const requireOwnerRole = (storeSlug: string): Promise<Membership> => requirePermission(storeSlug, "owner");

/** The same as an action's check, for the owner only. */
export const checkOwnerRole = (storeSlug: string): Promise<Membership | null> => checkPermission(storeSlug, "owner");

/** For a page that any member of the store may open (Home, Your account, the activity log): membership only. */
export const requireMemberAny = (storeSlug: string): Promise<Membership> => requireMember(storeSlug);

/** The same for an action. */
export const checkMemberAny = (storeSlug: string): Promise<Membership | null> => getMembership(storeSlug);

// The guards the scan test accepts, and the wrappers that call one, are pure data in `src/lib/permission-guards.ts`: read them there.
