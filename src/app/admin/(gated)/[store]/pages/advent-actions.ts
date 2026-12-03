"use server";

import { updateTag } from "next/cache";

import { BLOCKS_WORDS } from "@/lib/admin-words/blocks";
import { campaignsTag } from "@/lib/cache-tags";
import { adventChoices, saveAdventPrices, type AdventChoices, type AdventPricesAnswer } from "@/server/advent-admin";
import { memberCan } from "@/server/permissions";
import { storeAction } from "@/server/store-action";

/**
 * The Christmas calendar's settings in the page builder (D___), bound to the store by its pages' context: the products to put behind its
 * doors, and saving its day prices, which are the store's campaigns and so need `marketing:write`.
 */
export async function adventChoicesAction(storeSlug: string, campaignIds: string[]): Promise<AdventChoices> {
  return storeAction(
    { store: storeSlug, key: "website:read", action: "advent.choices", answer: () => ({ products: [], percents: {}, canPrice: false }) },
    (member) => adventChoices(member, Array.isArray(campaignIds) ? campaignIds : [], memberCan(member, "marketing:write")),
  );
}

export async function adventPricesAction(storeSlug: string, start: string | null, asks: unknown): Promise<AdventPricesAnswer> {
  return storeAction(
    { store: storeSlug, key: "marketing:write", action: "advent.prices", answer: (message) => ({ ok: false, problems: [message] }) },
    async (member, lang) => {
      const answer = await saveAdventPrices(member, typeof start === "string" ? start : null, asks, BLOCKS_WORDS[lang].advent);
      updateTag(campaignsTag(member.store.id));
      return answer;
    },
  );
}
