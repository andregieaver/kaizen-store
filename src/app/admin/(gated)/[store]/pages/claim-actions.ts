"use server";

import { CLAIM_CODE_WORDS } from "@/lib/admin-words/claim-code";
import { HOUSE_STORE_SLUG } from "@/lib/house-store";
import { claimCodeChoices, type ClaimChoices } from "@/server/claim-codes";
import { planCodeChoices } from "@/server/plan-claim";
import { storeAction } from "@/server/store-action";

/**
 * A button's *Discount* in the page builder (D932), bound to the store by its pages' context: the codes it can claim, with the field's words.
 * Kaizena Flow's own store, whose pages are kaizenaflow.com, sells plans and no goods: its button claims a plan's code at sign-up (D934).
 */
export async function claimChoicesAction(storeSlug: string): Promise<ClaimChoices> {
  return storeAction(
    { store: storeSlug, key: "website:read", action: "claim.choices", answer: (problem): ClaimChoices => ({ codes: [], problem }) },
    async (member, lang) => {
      const words = CLAIM_CODE_WORDS[lang];
      if (member.store.slug !== HOUSE_STORE_SLUG) return { codes: await claimCodeChoices(member.store.id), words };
      return { codes: await planCodeChoices(), words: { ...words, none: words.planNone, hint: words.planHint }, plan: true };
    },
  );
}
