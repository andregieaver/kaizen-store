import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AbMarker } from "@/components/lazy/blocks";
import { PageGoal } from "@/components/ab/page-goal";
import { JsonLdScript } from "@/components/json-ld";
import { PageEditLink } from "@/components/page-edit-link";
import { ProductGrid, StandardListingMore, StandardListingTop } from "@/components/product-listing";
import { StorePageArticle } from "@/components/store-page-article";
import { t } from "@/lib/i18n";
import { localizePage } from "@/lib/page-translation";
import { adminOrigin, marketPath, marketUrl, storeSiteUrl } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { storeHomeJsonLd } from "@/lib/structured-data";
import { campaignNotices } from "@/server/campaign-notices";
import { listGridProducts } from "@/server/catalog";
import { LISTING_LIMIT } from "@/server/listing";
import { publishedPageById } from "@/server/page-reads";
import { placePageForVisitor } from "@/server/role-pages";
import { storeFacts, storeShareImage, storeShareTags } from "@/server/seo";
import { marketMoved, resolveCourseShop, resolveShop } from "@/server/shop";

type Props = PageProps<"/s/[store]/[market]">;

async function load(params: Props["params"]) {
  const { store: storeSlug, market: marketSlug } = await params;
  const shop = await resolveShop(storeSlug, marketSlug);
  if (!shop) return null;
  // The store's chosen front page (D54), while it is published; else the product list. While the page is in a test (D148, phase 10) and the
  // address carries the visitor's other version of it, that version.
  const chosen = shop.store.frontPageId ? await publishedPageById(shop.store.id, shop.store.frontPageId) : null;
  const { page: frontPage, test, version } = await placePageForVisitor(shop.store.id, "front", chosen, shop.ab);
  return { ...shop, frontPage, test, version };
}

/** A front page's own search and sharing texts, over the store's. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await load(params);
  if (!loaded?.frontPage) return {};
  const { store, market } = loaded;
  const c = localizePage(loaded.frontPage.content, market.locale);
  const title = c.seo.title || store.seo.title[market.locale] || store.name;
  // The page's own description, else the store's (the start of a front page's text rarely describes the store).
  const description =
    c.seo.description || store.seo.description[market.locale] || t(market.lang).storeSummary(store.name, market.name);
  return {
    ...(c.seo.title && { title: { absolute: c.seo.title } }),
    description,
    ...(!c.searchEngines && { robots: { index: false } }),
    ...storeShareTags(store, market, {
      title,
      description,
      url: marketPath(store.slug, market.slug),
      images: c.thumbnail
        ? [{ url: c.thumbnail.url, alt: c.thumbnail.alt || c.title, width: c.thumbnail.width, height: c.thumbnail.height }]
        : [storeShareImage(store, market.locale)],
    }),
  };
}

export default async function MarketHome({ params, searchParams }: Props) {
  const loaded = await load(params);
  if (!loaded) {
    const { store: storeSlug, market: marketSlug } = await params;
    // A workspace's course site (D1005) has no front page of its own: it opens on its courses, which ask at the request whether the
    // account still teaches (the time is not read in this shell).
    const teaching = await resolveCourseShop(storeSlug, marketSlug);
    if (teaching) redirect(marketPath(teaching.store.slug, teaching.market.slug, "/courses"));
    // A country, language or currency the store no longer offers moves to one it does (D178).
    return marketMoved(storeSlug, marketSlug);
  }
  const { store, market, frontPage, test, version } = loaded;
  const m = t(market.lang);
  // A website (D178 step 5: the online shop off) lists no products: its front page is the page chosen for it, else its name.
  const selling = featureOn(store, "shop");
  // The listing's first page, as *All products* reads it (code review FF2: never the whole catalogue); its structured data lists the same.
  const [products, notices] = selling
    ? await Promise.all([
        listGridProducts(store.id, market, { categoryIds: [], tagIds: [], sort: "oldest", limit: LISTING_LIMIT }),
        campaignNotices(store.id, market),
      ])
    : [[], null];
  const base = marketPath(store.slug, market.slug);
  const origin = storeSiteUrl(store.slug);
  const productUrl = (handle: string) => marketPath(store.slug, market.slug, `/p/${handle}`);
  const jsonLd = (
    <JsonLdScript
      data={storeHomeJsonLd({
        store: storeFacts(store),
        origin,
        homeUrl: marketUrl(store.slug, market.slug),
        market,
        description: store.seo.description[market.locale] || m.storeSummary(store.name, market.name),
        productUrls: products.map((product) => `${origin}${productUrl(product.handle)}`),
      })}
    />
  );

  if (frontPage) {
    return (
      <>
        {jsonLd}
        <StorePageArticle
          front
          shop={{ store, market }}
          content={localizePage(frontPage.content, market.locale)}
          place={{
            pageId: frontPage.id,
            owner: store.id,
            market: market.slug,
            listing: { query: searchParams, path: marketPath(store.slug, market.slug) },
          }}
          editable={market.locale === store.localization.locales[0]}
        />
        <PageEditLink pageId={frontPage.id} store={store.slug} adminOrigin={adminOrigin(store.slug)} textEditable={market.locale === store.localization.locales[0]} />
        {/* A test of the front page (D148, phase 10): which version this is, for the exposure. */}
        {test && <AbMarker storeId={store.id} store={store.slug} market={market.slug} experiment={test.id} variant={version} goalBlock={test.goalBlock} />}
        {/* A test whose goal is going on to the front page (D148 phase 20). */}
        <PageGoal storeId={store.id} store={store.slug} pageId={store.frontPageId} />
      </>
    );
  }

  if (!selling || !notices) {
    const description = store.seo.description[market.locale];
    return (
      <>
        {jsonLd}
        <h1 className="mb-6 text-3xl font-heading tracking-tight">{store.name}</h1>
        {description && <p className="max-w-prose text-muted">{description}</p>}
      </>
    );
  }

  return (
    <>
      {jsonLd}
      <h1 className="mb-6 text-3xl font-heading tracking-tight">{m.products}</h1>
      {/* The standard listing (code review FF1, FF2): its first page prerendered, the controls and Show more streaming beside it. */}
      <div className="listing flex flex-col gap-4">
        <Suspense fallback={null}>
          <StandardListingTop store={store} market={market} scope={{}} searchParams={searchParams} base={base} path={base} products={products} />
        </Suspense>
        <div data-grid-built>
          {products.length === 0 ? <p>{m.noProducts}</p> : <ProductGrid products={products} market={market} m={m} store={store.slug} storeId={store.id} base={base} notices={notices} />}
        </div>
        <Suspense fallback={null}>
          <StandardListingMore store={store} market={market} scope={{}} searchParams={searchParams} base={base} path={base} products={products} />
        </Suspense>
      </div>
    </>
  );
}
