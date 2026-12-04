"use server";

import { CLAIM_CODE_WORDS } from "@/lib/admin-words/claim-code";
import { claimCodeChoices, type ClaimChoices } from "@/server/claim-codes";
import { storeAction } from "@/server/store-action";

/** A button's *Discount* in the page builder (D932), bound to the store by its pages' context: the codes it can claim, with the field's words. */
export async function claimChoicesAction(storeSlug: string): Promise<ClaimChoices> {
  return storeAction(
    { store: storeSlug, key: "website:read", action: "claim.choices", answer: (problem): ClaimChoices => ({ codes: [], problem }) },
    async (member, lang) => ({ codes: await claimCodeChoices(member.store.id), words: CLAIM_CODE_WORDS[lang] }),
  );
}
