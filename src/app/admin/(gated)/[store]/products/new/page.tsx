import type { Metadata } from "next";

import { AdminTextScope } from "@/components/admin/admin-text";
import { requireFeature } from "@/components/admin/feature-off";
import { ProductEditor } from "@/components/admin/product-editor";
import { adminLangOf } from "@/lib/admin-lang";
import { areaTexts } from "@/lib/admin-area";
import { BUILDER_TEXT_WORDS } from "@/lib/admin-words/builder-text";
import { CANVA_FIELD_WORDS } from "@/lib/admin-words/canva-field";
import { FIELDS_EDITOR_WORDS } from "@/lib/admin-words/fields-editor";
import { PRODUCT_BUNDLE_WORDS } from "@/lib/admin-words/product-bundle";
import { PRODUCT_EDITOR_WORDS } from "@/lib/admin-words/product-editor";
import { PRODUCTS_EDITOR_WORDS } from "@/lib/admin-words/products-editor";
import { WEBSITE_PICK_WORDS } from "@/lib/admin-words/website-pick";
import { memberCan, requirePermission } from "@/server/permissions";
import { fieldsForEditor } from "@/server/custom-fields";
import { emptyProduct, getEditorContext } from "@/server/products";
import { getSetupProgress } from "@/server/setup";
import { PageHeader } from "@/components/admin/ui";
import { PRODUCTS_WORDS } from "@/lib/admin-words/products";
import { featureOn } from "@/lib/store-features";

import { editorProps } from "../editor-props";
import { QuickForm } from "../quick-form";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage({ params, searchParams }: PageProps<"/admin/[store]/products/new">) {
  const gated = await requirePermission((await params).store, "products:read");
  // Part of the online shop (D178 step 5): hidden while it is off, the store being a website.
  const shopOff = requireFeature(gated, "shop");
  if (shopOff) return shopOff;
  const { store } = gated;
  // A first product (D941): four fields, where the store has none of its own yet; the editor as it is one step away (`?full`), and always
  // for the second product on.
  if ((await searchParams).full === undefined && memberCan(gated, "products:write")) {
    const { counts } = await getSetupProgress(store);
    if (counts.ownProducts === 0) {
      const w = PRODUCTS_WORDS[adminLangOf(gated.account.adminLocale)].quick;
      return (
        <div className="flex max-w-2xl flex-col gap-6">
          <PageHeader back={{ href: `/admin/${store.slug}/products`, label: PRODUCTS_WORDS[adminLangOf(gated.account.adminLocale)].list.title }} title={w.title} description={featureOn(store, "shipping") ? w.lead : w.leadNoStock} />
          <div className="rounded-panel bg-card p-6">
            <QuickForm member={gated} demoProducts={counts.untouchedDemo} from="products" />
          </div>
        </div>
      );
    }
  }
  const context = await getEditorContext(store);
  const fields = await fieldsForEditor(store.id, "product", null);
  const lang = adminLangOf(gated.account.adminLocale);
  return (
    <AdminTextScope texts={areaTexts(lang, { product: PRODUCT_EDITOR_WORDS, productBundle: PRODUCT_BUNDLE_WORDS, productsEditor: PRODUCTS_EDITOR_WORDS, fieldsEditor: FIELDS_EDITOR_WORDS, builderText: BUILDER_TEXT_WORDS, websitePick: WEBSITE_PICK_WORDS, canvaField: CANVA_FIELD_WORDS })}>
      <ProductEditor {...(await editorProps(store, context, lang))} productId={null} initial={emptyProduct(context)} fields={fields} />
    </AdminTextScope>
  );
}
