import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { AdminTextScope } from "@/components/admin/admin-text";
import { requireFeature } from "@/components/admin/feature-off";
import { PageSignalsStrip } from "@/components/admin/page-signals-strip";
import { ProductEditor } from "@/components/admin/product-editor";
import { QuietActionForm } from "@/components/admin/quiet-action-form";
import { adminLangOf, type AdminLang } from "@/lib/admin-lang";
import { signalPlan } from "@/lib/page-signals";
import { editorOptions } from "@/lib/variant-grid";
import { areaTexts } from "@/lib/admin-area";
import { BUILDER_TEXT_WORDS } from "@/lib/admin-words/builder-text";
import { CANVA_FIELD_WORDS } from "@/lib/admin-words/canva-field";
import { FIELDS_EDITOR_WORDS } from "@/lib/admin-words/fields-editor";
import { PRODUCT_WORDS } from "@/lib/admin-words/product";
import { PRODUCT_BUNDLE_WORDS } from "@/lib/admin-words/product-bundle";
import { PRODUCT_EDITOR_WORDS } from "@/lib/admin-words/product-editor";
import { PRODUCTS_WORDS } from "@/lib/admin-words/products";
import { PRODUCTS_EDITOR_WORDS } from "@/lib/admin-words/products-editor";
import { WEBSITE_PICK_WORDS } from "@/lib/admin-words/website-pick";
import { memberCan, requirePermission } from "@/server/permissions";
import { fieldsForEditor } from "@/server/custom-fields";
import { getEditorContext, getProductForEdit } from "@/server/products";
import type { Store } from "@/server/stores";

import { archiveProductAction } from "../actions";
import { editorProps } from "../editor-props";

export const metadata: Metadata = { title: "Edit product" };

/** Loaded only on a product's page: what a product from inRiver takes from it, and *Keep my version* (D925 step 5b). */
async function FromInriver(props: { storeId: string; storeSlug: string; productId: string; lang: AdminLang; canChange: boolean }) {
  const { InriverProductNote } = await import("@/components/admin/inriver-product-note");
  return <InriverProductNote {...props} />;
}

/** Loaded only on a product's page for an owner: a plan's connects the store's own app (D922), any other's links one (D923). */
async function OwnApp(props: { store: Store; productId: string; lang: AdminLang; plan: boolean }) {
  const { OwnAppCard } = await import("@/components/admin/own-app-card");
  return <OwnAppCard {...props} />;
}

export default async function EditProductPage({ params }: PageProps<"/admin/[store]/products/[productId]">) {
  const { store: slug, productId } = await params;
  const gated = await requirePermission(slug, "products:read");
  // Part of the online shop (D178 step 5): hidden while it is off, the store being a website.
  const shopOff = requireFeature(gated, "shop");
  if (shopOff) return shopOff;
  const { store } = gated;
  if (!z.uuid().safeParse(productId).success) notFound();
  const context = await getEditorContext(store);
  const product = await getProductForEdit(store, context, productId);
  if (!product) notFound();
  const { archived, ...stored } = product;
  const initial = { ...stored, options: editorOptions(stored.options, stored.variants) };
  const fields = await fieldsForEditor(store.id, "product", productId);
  const lang = adminLangOf(gated.account.adminLocale);
  const w = PRODUCT_WORDS[lang].page;
  // How it performs (ecosystem plan E2.3, D713), for those who may read the analytics: streamed after the editor, never in its way.
  // Keyed: it reaches the editor's children as a streamed reference, and after a save that reference can be two deep, which the
  // browser's JSX check does not see through, so React took it for an unkeyed list item and warned.
  const insight = memberCan(gated, "analytics:read") ? (
    <Suspense key="insight" fallback={null}>
      <PageSignalsStrip
        store={store}
        target={{ ...signalPlan({ type: "product", handle: stored.handle }, store.allMarkets.map((m) => m.code)), productId }}
        what="product"
        name={stored.translations.find((t) => t.locale === context.primaryLocale)?.title || stored.handle}
        lang={lang}
        owner={memberCan(gated, "owner")}
        tests={memberCan(gated, "marketing:read")}
      />
    </Suspense>
  ) : null;

  return (
    <div className="flex flex-col gap-6">
      {archived && (
        <p role="status" className="rounded-md border border-line bg-card p-3 text-sm">
          {w.archived}
        </p>
      )}
      <Suspense fallback={null}>
        <FromInriver storeId={store.id} storeSlug={store.slug} productId={productId} lang={lang} canChange={memberCan(gated, "products:write")} />
      </Suspense>
      <AdminTextScope
        texts={{
          ...areaTexts(lang, { product: PRODUCT_EDITOR_WORDS, productsEditor: PRODUCTS_EDITOR_WORDS, fieldsEditor: FIELDS_EDITOR_WORDS, builderText: BUILDER_TEXT_WORDS, websitePick: WEBSITE_PICK_WORDS, canvaField: CANVA_FIELD_WORDS }),
          ...(stored.kind === "bundle" ? areaTexts(lang, { productBundle: PRODUCT_BUNDLE_WORDS }) : {}),
        }}
      >
        <ProductEditor {...(await editorProps(store, context, lang))} productId={productId} initial={initial} fields={fields} insight={insight} />
      </AdminTextScope>
      {/* The store's own app (D922, D923): owners only, read after the editor and never in its way. */}
      {memberCan(gated, "owner") && (
        <Suspense fallback={null}>
          <OwnApp store={store} productId={productId} lang={lang} plan={stored.kind === "plan"} />
        </Suspense>
      )}
      <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link href={`/admin/${store.slug}/products/${productId}/listing`} className="underline underline-offset-2">
          {PRODUCTS_WORDS[lang].listing.link}
        </Link>
        <Link href={`/admin/${store.slug}/products/${productId}/passport`} className="underline underline-offset-2">
          {PRODUCTS_WORDS[lang].passport.link}
        </Link>
      </p>
      <QuietActionForm
        action={archiveProductAction.bind(null, store.slug, productId, !archived)}
        className="border-t border-line pt-4"
      >
        <button type="submit" className="text-sm underline">
          {archived ? w.restore : w.archive}
        </button>
        {!archived && (
          <span className="ml-2 text-sm text-muted">{w.archiveHint}</span>
        )}
      </QuietActionForm>
    </div>
  );
}
