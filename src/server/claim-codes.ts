import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import type { ClaimCodeMessages } from "@/lib/admin-messages/claim-code.en";
import { claimableCode } from "@/lib/claim-link";

import { ensureCart, readCartId, type Shop } from "./cart";
import { addCartCode } from "./discounts";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Claiming a discount from a page (D932): what only the claim route and the page editor read, apart from `discounts.ts`, which every
 * store and site page reaches through the cart, so their pages do not carry it.
 */

/**
 * A claim link's code put on the shopper's cart (`src/lib/claim-link.ts`): the cart is made if there is none, so a code claimed first
 * waits for what is added. Whether the code exists or applies is not asked here: the cart says so, as for a code typed in it, so the link
 * tells nobody which codes a store has. A text that cannot be a code is never written.
 */
export async function claimCartCode(shop: Shop, text: string): Promise<"saved" | "full" | "none"> {
  const code = claimableCode(text);
  if (!code) return "none";
  // A browser with no cart gets one only for a code the store has (a code or one of its generated codes), so a link asked for again and
  // again by something with no cookie makes no rows; every answer is the same, so this tells nobody either.
  if (!(await readCartId(shop)) && !(await storeHasCode(shop.storeId, code))) return "none";
  await ensureCart(shop);
  return addCartCode(shop, code);
}

const FOUND_ROW = z.object({ found: col.bool });

async function storeHasCode(storeId: string, code: string): Promise<boolean> {
  const row = await typedRow(
    FOUND_ROW,
    sql`
      select exists (select 1 from commerce.discount_codes where store_id = ${storeId}::uuid and code = ${code})
          or exists (select 1 from commerce.discount_code_items where store_id = ${storeId}::uuid and code = ${code}) as found
    `,
  );
  return row?.found === true;
}

const CLAIM_CODE_ROW = z.object({ code: col.text, active: col.bool });

/** What a button's *Discount* field is answered when it opens (`claimChoicesAction()`): the codes, the field's words, or a refusal. */
export type ClaimChoices = {
  codes: { code: string; active: boolean }[];
  words?: ClaimCodeMessages;
  problem?: string;
  /** Kaizena Flow's plan codes (D934), on its own site: the button opens sign-up with the code (`planClaimHref()`), not a cart. */
  plan?: boolean;
};

/**
 * The store's codes a page's button can claim (the builder's choice): shared codes, not one with single-use codes (each of those is one
 * shopper's) nor a loyalty reward's (D401, a customer's own); those switched on first.
 */
export async function claimCodeChoices(storeId: string): Promise<{ code: string; active: boolean }[]> {
  return typedRows(
    CLAIM_CODE_ROW,
    sql`select code, active from commerce.discount_codes where store_id = ${storeId}::uuid and not unique_codes and not reward order by active desc, code limit 500`,
  );
}
