import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AbMarker } from "@/components/lazy/blocks";
import { BrowseTracker } from "@/components/browse-tracker";
import { pageRoomClass } from "@/components/page-article";
import { ProductJsonLdSection, ProductLayoutView, type ProductPageContext } from "@/components/product-parts";
import { RecommendTracker } from "@/components/recommend-tracker";
import { HeaderOverlayMark } from "@/components/store-chrome";
import { t } from "@/lib/i18n";
import type { Market } from "@/lib/markets";
import { minorUnitDigits } from "@/lib/money";
import { localizePage } from "@/lib/page-translation";
import { marketMetaPath, marketPath } from "@/lib/paths";
import { DEFAULT_PRODUCT_LAYOUT } from "@/lib/product-layout";
import { headerOverlays } from "@/lib/site-layout";
import { boxMark, ownBoxCss } from "@/lib/part-css";
import { featureOn } from "@/lib/store-features";
import { schemaPrice, summarize } from "@/lib/seo";
import { getProduct, listProducts } from "@/server/catalog";
import { buyFacts } from "@/server/buy-facts";
import { campaignNotices } from "@/server/campaign-notices";
import { reviewFacts } from "@/server/review-facts";
import { productsPageOf } from "@/server/page-reads";
import { missOrRedirect } from "@/server/redirect-resolve";
import { productLayoutForVisitor, productTermIds } from "@/server/product-layouts";
import { getRecommendSettings } from "@/server/recommend-settings";
import { siteLayoutFor } from "@/server/site-layouts";
import { storeShareImage, storeShareTags } from "@/server/seo";
import { marketMoved, resolveShop } from "@/server/shop";

type Props = PageProps<"/s/[store]/[market]/p/[handle]">;

/**
 * Prerender every product known at build time, so its text, price and safety
 * details are plain HTML for shoppers and crawlers; only stock streams in.
 * Products added later are rendered on first visit and then cached.
 */
export async function generateStaticParams({
  params,
}: {
  params: { store: string; market: string };
}) {
  const shop = await resolveShop(params.store, params.market);
  const products = shop
    ? await listProducts(shop.store.id, shop.market)
    : [];
  // Cache Components needs at least one entry; "_" simply renders a 404.
  return products.length > 0
    ? products.map((product) => ({ handle: product.handle }))
    : [{ handle: "_" }];
}

async function load(params: Props["params"]) {
  const { store: storeSlug, market: marketSlug, handle } = await params;
  const shop = await resolveShop(storeSlug, marketSlug);
  if (!shop) return null;
  const { store, market, ab } = shop;
  // A website (D178 step 5: the online shop off) has no product pages: the store's 404, or a manual redirect.
  if (!featureOn(store, "shop")) return null;
  const product = await getProduct(store.id, market, handle);
  return product ? { store, market, product, ab } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await load(params);
  if (!loaded) return {};
  const { store, market, product } = loaded;
  const path = (m: Market) => marketMetaPath(store.slug, m.slug, `/p/${product.handle}`);
  const title = product.seoTitle || product.title;
  const description =
    product.seoDescription ||
    summarize(product.description) ||
    t(market.lang).storeSummary(store.name, market.name);
  // The product's page in the other markets it is sold in (read with the product, code review FF5).
  const markets = store.markets.filter((m) => product.markets.includes(m.code) || m.code === market.code);
  const cheapest = product.variants[0].price;
  const digits = minorUnitDigits(cheapest.currency);
  return {
    // The owner's own search title is used as written; otherwise "Product · Store".
    title: product.seoTitle ? { absolute: product.seoTitle } : product.title,
    description,
    alternates: {
      canonical: path(market),
      languages: Object.fromEntries(markets.map((m) => [m.locale, path(m)])),
    },
    ...storeShareTags(store, market, {
      title,
      description,
      url: path(market),
      images:
        product.images.length > 0
          ? product.images.slice(0, 4).map((image) => ({ url: image.url, alt: image.alt || product.title }))
          : [storeShareImage(store, market.locale)],
    }),
    other: {
      "product:price:amount": schemaPrice(cheapest.amountMinor, digits),
      "product:price:currency": cheapest.currency,
    },
  };
}

/**
 * A product's page, laid out by its product layout (D79): the store's own,
 * or the built-in one. The layout's product components draw the product's
 * parts (`ProductPartView`), which are part of the page's shell outside any
 * Suspense boundary: React moves a finished boundary out of line (to be
 * swapped in by script) once the page before it passes about 12 kB, so a
 * product with a long description or several pictures would show nothing
 * without JavaScript. Only stock and free times stream in.
 */
export default async function ProductPage({ params }: Props) {
  const loaded = await load(params);
  if (!loaded) {
    // An old handle of a product that was renamed goes to its current page for good; anything else is the store's 404 (wave 2, D168).
    const { store: storeSlug, market: marketSlug, handle } = await params;
    const shop = await resolveShop(storeSlug, marketSlug);
    // A country, language or currency the store no longer offers moves to one it does (D178).
    if (!shop) return marketMoved(storeSlug, marketSlug, `/p/${handle}`);
    // A plan (D912) has no page of its own: its address leads to the page with the store's pricing table, for now (307), while it has one.
    const { planPricingPath } = await import("@/server/store-plans");
    const pricing = await planPricingPath(shop.store.id, handle);
    if (pricing) redirect(marketPath(shop.store.slug, shop.market.slug, pricing));
    return missOrRedirect(shop, `/p/${handle}`);
  }
  const { store, market, product, ab } = loaded;
  // The back link returns to the store's All products page (D83), by its title in the market's language.
  const [productsPage, chosen, header, campaigns, recommendations, reviews, buy, terms] = await Promise.all([
    productsPageOf(store),
    productLayoutForVisitor(store.id, product.id, ab),
    siteLayoutFor(store.id, "header"),
    campaignNotices(store.id, market),
    getRecommendSettings(store.id),
    // The product's published reviews (D301), a cached read like the catalogue's, while the store has reviews on.
    featureOn(store, "reviews") ? reviewFacts(store.id, product.id) : Promise.resolve(null),
    // What only an owner sets about buying (bloat review step 2.13): one cached read, carried in the prerendered page.
    buyFacts(store.id, market.code),
    // Its categories (with those above them) and tags, which the site's box (D1051) may have exceptions for.
    productTermIds(store.id, product.id),
  ]);
  const back = productsPage
    ? { href: marketPath(store.slug, market.slug, "/products"), title: localizePage(productsPage.content, market.locale).title }
    : null;
  // The layout the product uses, or the built-in one; the visitor's version of it while it is under an A/B test (D148).
  const layout = chosen?.content ?? DEFAULT_PRODUCT_LAYOUT;
  const ctx: ProductPageContext = { store, market, product, m: t(market.lang), back, campaigns, reviews, buy };
  // A header over every page (D80) lies over a product page whose layout starts with a background.
  const over = headerOverlays(header?.content.overlay, { front: false, categories: [], tags: [], rows: layout.rows });

  return (
    <div className={`store-page kzq ${pageRoomClass(layout, "pt-8", "pb-8")}`} data-header-overlay={over ? "" : undefined} {...boxMark("product", terms, layout.box)}>
      {layout.box && <style>{ownBoxCss(layout.box)}</style>}
      {over && <HeaderOverlayMark />}
      {/* The tab remembers this product for the store's recommendations (D139). */}
      {recommendations.enabled && <RecommendTracker productId={product.id} />}
      {/* A signed-in subscriber's view, for the store's browse email (D691): sent only with marketing consent, kept only by the server's rules. */}
      <BrowseTracker storeId={store.id} store={store.slug} market={market.slug} productId={product.id} />
      <ProductLayoutView layout={layout} ctx={ctx} />
      {chosen?.test && (
        <AbMarker
          storeId={store.id}
          store={store.slug}
          market={market.slug}
          experiment={chosen.test.id}
          variant={chosen.version}
          goalBlock={chosen.test.goalBlock}
        />
      )}
      <Suspense fallback={null}>
        <ProductJsonLdSection store={store} market={market} product={product} reviews={reviews} />
      </Suspense>
    </div>
  );
}
