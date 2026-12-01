"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { keepInriverField } from "@/server/inriver-copy";
import { storeAction } from "@/server/store-action";

/**
 * *Keep my version* of one field of a product from inRiver, or *Take from inRiver* (D925 step 5b): for anyone who may change products, as
 * the field itself is theirs to change. The server checks the field is one the product takes from inRiver.
 */
export async function keepInriverFieldAction(storeSlug: string, productId: string, target: string, keep: boolean): Promise<void> {
  if (!z.uuid().safeParse(productId).success) return;
  await storeAction({ store: storeSlug, key: "products:write", action: "inriver.keep_field", answer: () => undefined }, async (member) => {
    if (await keepInriverField(member, productId, target, keep)) refresh();
  });
}
