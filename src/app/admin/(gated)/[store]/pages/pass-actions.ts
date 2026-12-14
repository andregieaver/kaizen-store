"use server";

import { z } from "zod";

import { memberCan } from "@/server/permissions";
import { storeAction } from "@/server/store-action";

import type { PagePassAnswer } from "@/components/admin/page-context";

const passRequest = z.union([
  z.object({ read: z.uuid().nullable() }),
  z.object({
    save: z.object({
      productId: z.uuid().nullable(),
      title: z.string().max(400),
      locale: z.string().min(2).max(20),
      prices: z.record(z.string().regex(/^[A-Z]{2}$/), z.number().int().nullable()),
      days: z.number().int().nullable(),
    }),
  }),
]);

/**
 * A paid page's pass in the builder (D981, `src/server/page-pass.ts`), bound to the store by its pages' context: one action, read or save, so
 * the pages' routes carry one more server action, not two. It asks the builder's `website:write`; saving sets a product's prices, so it asks
 * `products:write` as well, and a read says whether the member may price.
 */
export async function pagePassAction(storeSlug: string, request: unknown): Promise<PagePassAnswer> {
  const parsed = passRequest.safeParse(request);
  const refused = (problem: string): PagePassAnswer => ({ ok: false, problem });
  return storeAction({ store: storeSlug, key: "website:write", action: "page.pass", answer: refused }, async (member) => {
    if (!parsed.success) return refused("That did not work. Try again.");
    const canPrice = memberCan(member, "products:write");
    const pass = await import("@/server/page-pass");
    const ruled = await pass.ruledMarkets(member.store.id);
    if ("save" in parsed.data) {
      if (!canPrice) return refused("Only someone who may change products sets the page's price.");
      const saved = await pass.savePagePass(member.store, parsed.data.save, member.account);
      return saved.ok ? { ok: true, pass: saved.pass, ruled, canPrice } : saved;
    }
    const productId = parsed.data.read;
    return { ok: true, pass: productId ? await pass.readPagePass(member.store.id, productId) : null, ruled, canPrice };
  });
}
