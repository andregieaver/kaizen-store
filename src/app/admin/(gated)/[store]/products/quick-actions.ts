"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import type { FormState } from "@/components/admin/action-form";
import { PRODUCTS_WORDS } from "@/lib/admin-words/products";
import { formRefusal } from "@/lib/form-problems";
import { isPictureAddress } from "@/lib/picture-address";
import { QUICK_STOCK_MAX } from "@/lib/quick-product";
import { nextSetupStep } from "@/lib/setup-steps";
import type { Membership } from "@/server/auth";
import { catalogTag } from "@/server/catalog";
import { refreshStoreEmbeddings } from "@/server/embeddings";
import { addQuickProduct } from "@/server/quick-product";
import { archiveDemoProducts } from "@/server/setup";
import { storeAction } from "@/server/store-action";
import { storeTag } from "@/server/stores";

const said = (message: string): FormState => ({ status: "error", messages: [message] });

/** The Products list, the storefront's catalogue and the setup path's Products step all read what these change. */
function refresh(member: Membership) {
  updateTag(catalogTag(member.store.id));
  updateTag(storeTag(member.store.slug));
}

/**
 * A first product from the quick form (D941): a name, a picture the browser already uploaded, a price for each market typed, and how many
 * there are, saved by the editor's own save (`addQuickProduct()`). On sale, it leads on (the wizard's next step, or the Products list with
 * the product named); saved as a draft because something is missing, it leads to where the note says what (`AddedProductNote`). `from` is
 * where the form was: the setup wizard or Products.
 */
export async function quickProductAction(storeSlug: string, from: "setup" | "products", _state: FormState, formData: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "products:write", action: "products.quick_add", answer: said }, async (member, lang) => {
    const w = PRODUCTS_WORDS[lang].quick;
    const title = String(formData.get("title") ?? "").trim().slice(0, 200);
    if (!title) return formRefusal(w.needsName, "title");
    const url = String(formData.get("picture") ?? "").trim();
    const thumbnail = String(formData.get("thumbnail") ?? "").trim();
    const prices = Object.fromEntries(
      member.store.markets.map((market) => [market.code, String(formData.get(`price-${market.code}`) ?? "").trim().slice(0, 20)] as const).filter(([, typed]) => typed !== ""),
    );
    const stock = Number(String(formData.get("stock") ?? "").trim() || 0);
    if (!Number.isInteger(stock) || stock < 0 || stock > QUICK_STOCK_MAX) return formRefusal(w.needsStock, "stock");
    const result = await addQuickProduct(member, {
      title,
      picture: url && isPictureAddress(url) ? { url, thumbnailUrl: thumbnail && isPictureAddress(thumbnail) ? thumbnail : null } : null,
      prices,
      stock,
    });
    if (!result.ok) return { status: "error", messages: result.problems };
    // The demo products go when the new one is on sale and the tick is on: those labelled Demo, nothing anyone changed, and never for a
    // draft, which would leave the store with nothing to show.
    if (result.published && formData.get("removeDemo") === "on") await archiveDemoProducts(member, true);
    refresh(member);
    after(() => refreshStoreEmbeddings(member.store.id));
    const admin = `/admin/${storeSlug}`;
    if (from === "setup") redirect(result.published ? `${admin}/setup/${nextSetupStep("products", member.store)}` : `${admin}/setup/products?added=${result.productId}`);
    redirect(`${admin}/products?added=${result.productId}`);
  });
}

/**
 * Takes the demo products out from the Products page (D941): the ones it labels Demo, archived as any product is by whoever may change
 * products (the wizard's own step, the owner's, takes its own count); stays on the list. Asked first by `ConfirmButton`, which shows a
 * refusal under itself.
 */
export async function removeDemoAction(storeSlug: string): Promise<{ ok: false; problems: string[] }> {
  const refused = (message: string) => ({ ok: false as const, problems: [message] });
  return storeAction({ store: storeSlug, key: "products:write", action: "products.demo_removed", answer: refused }, async (member) => {
    await archiveDemoProducts(member, true);
    refresh(member);
    redirect(`/admin/${storeSlug}/products`);
  });
}
