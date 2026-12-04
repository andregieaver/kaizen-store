"use server";

import { CLAIM_CODE_WORDS } from "@/lib/admin-words/claim-code";
import type { ClaimChoices } from "@/server/claim-codes";
import { planCodeChoices } from "@/server/plan-claim";
import { platformAction } from "@/server/store-action";

/**
 * A button's *Discount* on Kaizena Flow's own pages (D934), as a store's builder has it (D932): the platform's plan codes, each claimed at
 * sign-up and saved for the new store's first plan.
 */
export async function platformClaimChoicesAction(): Promise<ClaimChoices> {
  return platformAction(
    { area: "website", access: "read", action: "claim.plan_choices", answer: (problem): ClaimChoices => ({ codes: [], problem }) },
    async (_account, lang) => {
      const words = CLAIM_CODE_WORDS[lang];
      return { codes: await planCodeChoices(), words: { ...words, none: words.planNone, hint: words.planHint }, plan: true };
    },
  );
}
