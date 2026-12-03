"use server";

import { updateTag } from "next/cache";

import { ADVENT_SETTINGS_WORDS } from "@/lib/admin-words/advent-settings";
import { campaignsTag } from "@/lib/cache-tags";
import { adventChoices, saveAdventPrices, type AdventChoices, type AdventPricesAnswer } from "@/server/advent-admin";
import { memberCan } from "@/server/permissions";
import { storeAction } from "@/server/store-action";

/**
 * The Christmas calendar's settings in the page builder (D928), bound to the store by its pages' context: the products to put behind its
 * doors (with the settings' words), and saving its day prices, which are the store's campaigns and so need `marketing:write`.
 */
export async function adventChoicesAction(storeSlug: string, campaignIds: string[]): Promise<AdventChoices> {
  return storeAction<AdventChoices>(
    { store: storeSlug, key: "website:read", action: "advent.choices", answer: (problem) => ({ products: [], percents: {}, canPrice: false, problem }) },
    (member, lang) => adventChoices(member, Array.isArray(campaignIds) ? campaignIds : [], memberCan(member, "marketing:write"), ADVENT_SETTINGS_WORDS[lang]),
  );
}

export async function adventPricesAction(storeSlug: string, start: string | null, asks: unknown): Promise<AdventPricesAnswer> {
  return storeAction(
    { store: storeSlug, key: "marketing:write", action: "advent.prices", answer: (message) => ({ ok: false, problems: [message] }) },
    async (member, lang) => {
      const answer = await saveAdventPrices(member, typeof start === "string" ? start : null, asks, ADVENT_SETTINGS_WORDS[lang]);
      updateTag(campaignsTag(member.store.id));
      return answer;
    },
  );
}
