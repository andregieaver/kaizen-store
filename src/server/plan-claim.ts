import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { planCodeText } from "@/lib/claim-link";

import { audit } from "./auth";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A plan code claimed on Kaizena Flow's own site (D934): a button's *Discount* there writes `/sign-up?code={CODE}` (`planClaimHref()`); the
 * sign-up's form carries the code, its request keeps it (`usablePlanCode()`, any other dropped without a word, as a referral code is), and
 * the store made from the request saves it for its first plan (`keepRequestPlanCode()`), where `waitingDiscount()` puts it on the plan as an
 * owner's saved code (D31). Only typed codes (Plans → Discounts): a campaign's coupon reaches a plan by itself while it runs (D524).
 */

/** A code as the site may offer and the sign-up keep: typed, switched on and not expired (SQL, beside the code `d`). */
const offered = sql`d.campaign_name is null and d.active and (d.expires_at is null or d.expires_at > now())`;

const PLAN_CODE_ROW = z.object({ code: col.text, active: col.bool });

/** The plan codes a button on Kaizena Flow's own site can claim, for the builder: typed codes not expired, switched on first. */
export async function planCodeChoices(): Promise<{ code: string; active: boolean }[]> {
  return typedRows(
    PLAN_CODE_ROW,
    sql`
      select code, active from commerce.platform_discount_codes
      where campaign_name is null and (expires_at is null or expires_at > now())
      order by active desc, code limit 500
    `,
  );
}

/** The id of the plan code a sign-up came with, as SQL beside its insert: null for a code that is not offered, or text that is none. */
export function usablePlanCode(text: string | null | undefined) {
  const code = planCodeText(text);
  return code ? sql`(select d.id from commerce.platform_discount_codes d where d.code = ${code} and ${offered})` : sql`null::uuid`;
}

const KEPT_ROW = z.object({ code: col.text });

/**
 * Saves the plan code a request came with on the store just made from it, for its first plan (`store_billing`, as an owner's saved code):
 * only while the code is still offered, never over a code already saved, and not for a store billed through its account, whose plans take no
 * code yet. Audited in the name of whoever made the store (the platform admin, or the new owner who confirmed). Best effort for its caller.
 */
export async function keepRequestPlanCode(requestId: string, storeId: string, actorId: string | null): Promise<string | null> {
  const kept = await typedRow(
    KEPT_ROW,
    sql`
      with asked as (
        select r.plan_discount_id as id, d.code
        from commerce.access_requests r
        join commerce.platform_discount_codes d on d.id = r.plan_discount_id and ${offered}
        where r.id = ${requestId}::uuid
          and not coalesce((select p.by_account from commerce.store_plans p where p.store_id = ${storeId}::uuid), false)
      ), saved as (
        insert into commerce.store_billing as b (store_id, platform_discount_id, discount_applied_at, updated_by)
        select ${storeId}::uuid, asked.id, null, ${actorId}::uuid from asked
        on conflict (store_id) do update set
          platform_discount_id = excluded.platform_discount_id, discount_applied_at = null, updated_at = now(), updated_by = excluded.updated_by
          where b.platform_discount_id is null
        returning b.store_id
      )
      select asked.code from asked, saved
    `,
  );
  if (kept) await audit(actorId, storeId, "billing.discount_applied", { code: kept.code, running: false, from: "sign-up" });
  return kept?.code ?? null;
}
