import { QuickProductForm } from "@/components/admin/quick-product-form";
import { AdminLink } from "@/components/admin/ui/link";
import { adminLangOf } from "@/lib/admin-lang";
import { PRODUCTS_WORDS } from "@/lib/admin-words/products";
import { featureOn } from "@/lib/store-features";
import type { Membership } from "@/server/auth";
import { uploadsEnabled } from "@/server/media";

import { uploadImageAction } from "./actions";
import { quickProductAction } from "./quick-actions";

/**
 * The quick product form (D941) as the setup wizard's Products step and *Add product* both draw it, with the store's own facts: a price
 * for each country it sells in (typed with VAT unless it sells only to businesses), the tick that takes the demo products out and its
 * business as the maker once its details are in. `from` is where the save leads on from.
 */
export function QuickForm({ member, demoProducts, from }: { member: Membership; demoProducts: number; from: "setup" | "products" }) {
  const { store } = member;
  const w = PRODUCTS_WORDS[adminLangOf(member.account.adminLocale)].quick;
  const d = store.details;
  return (
    <QuickProductForm
      action={quickProductAction.bind(null, store.slug, from)}
      upload={uploadsEnabled() ? uploadImageAction.bind(null, store.slug) : null}
      markets={store.markets.map((market) => ({ code: market.code, name: market.name, currency: market.currency }))}
      withVat={store.audience !== "businesses"}
      demoProducts={demoProducts}
      maker={d.legalName && d.postalAddress && d.contactEmail && d.country ? d.legalName : null}
      countsStock={featureOn(store, "shipping")}
      submitLabel={from === "setup" ? w.saveAndContinue : w.save}
      full={
        <AdminLink href={`/admin/${store.slug}/products/new?full=1`} className="underline underline-offset-2">
          {w.full}
        </AdminLink>
      }
      w={w}
    />
  );
}
