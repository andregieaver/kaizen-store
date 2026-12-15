"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { marketPath } from "@/lib/paths";
import { siteUrl } from "@/lib/site";
import { choosePlan, readCartId } from "@/server/cart";
import { resolveSellingShop } from "@/server/shop";

const planInput = z.object({ store: z.string(), market: z.string(), variantId: z.uuid(), sellingPlanId: z.uuid(), back: z.uuid().optional() });

/**
 * *Choose plan* on a pricing table's card (D912): the plan at the billing period chosen goes in the cart as its one plan (`choosePlan()`), and
 * the shopper goes to the cart, where the subscription's terms are agreed to and checkout starts; or straight to payment where the plan skips the
 * cart (D915), its terms said beside the button that was pressed (`startDirect()`). A plain form, so it works before any script. Chosen on a
 * page's lock (`back`, the page's id, D994), payment returns the shopper to that page.
 * Kept apart from the cart's other actions so a page with a pricing table loads this file alone, and only where a store's plans are drawn.
 */
export async function choosePlanAction(formData: FormData): Promise<void> {
  const parsed = planInput.safeParse({
    store: formData.get("store"),
    market: formData.get("market"),
    variantId: formData.get("variantId"),
    sellingPlanId: formData.get("sellingPlanId"),
    back: formData.get("back") || undefined,
  });
  if (!parsed.success) redirect("/");
  const shop = await resolveSellingShop(parsed.data.store, parsed.data.market);
  if (!shop) redirect("/");
  const chosen = await choosePlan({ storeId: shop.store.id, market: shop.market }, parsed.data.variantId, parsed.data.sellingPlanId);
  if (chosen.outcome === "added") {
    // Sent here by the store's own app (D922): the cart carries the app's reference for its user into the order and the subscription.
    const handoff = await (await import("@/server/app-handoff")).rememberedHandoff(shop.store.id);
    const cartId = handoff && (await readCartId({ storeId: shop.store.id, market: shop.market }));
    if (handoff && cartId) await (await import("@/server/store-apps")).markCartForApp(shop.store.id, cartId, handoff);
    const header = (await headers()).get("origin");
    const direct = await import("@/server/direct-start");
    const to = await direct.startDirect(shop.store, shop.market, header ? new URL(header).origin : siteUrl(), direct.shownWith(formData), parsed.data.back ? { page: parsed.data.back } : undefined);
    if (to) redirect(to);
  }
  redirect(marketPath(shop.store.slug, shop.market.slug, "/cart"));
}
