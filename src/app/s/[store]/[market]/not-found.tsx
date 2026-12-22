import Link from "next/link";
import { market as marketParam, store as storeParam } from "next/root-params";

import { CategoryChips } from "@/components/search-section";
import { StorePageArticle } from "@/components/store-page-article";
import { t } from "@/lib/i18n";
import { localizePage } from "@/lib/page-translation";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { pageForRole } from "@/server/page-reads";
import { resolveShop } from "@/server/shop";

/** How many of the store's top categories its 404 offers (code review FF7). */
const TOP_CATEGORIES = 8;

/**
 * An address that does not exist in a store: the store's own 404 page (D112),
 * built in the page builder, where one is chosen; else a short message with a
 * way on (code review FF7): the front page and, while the store sells online, a
 * search box (a plain form, no script) and its top categories. It is shown with
 * a 404 status either way.
 */
export default async function MarketNotFound() {
  const [storeSlug, marketSlug] = await Promise.all([storeParam(), marketParam()]);
  const shop = storeSlug && marketSlug ? await resolveShop(storeSlug, marketSlug) : null;
  const page = shop ? await pageForRole(shop.store, "not_found") : null;
  if (shop && page) {
    return <StorePageArticle shop={shop} content={localizePage(page.content, shop.market.locale)} place={{ pageId: page.id, owner: shop.store.id, market: shop.market.slug }} />;
  }
  const m = t(shop?.market.lang ?? "en");
  const base = shop ? marketPath(shop.store.slug, shop.market.slug) : "/";
  const shopOn = shop ? featureOn(shop.store, "shop") : false;
  const categories = shop && shopOn ? await topCategories(shop.store.id, shop.market.locale) : [];
  return (
    <div className="flex flex-col gap-4 py-16">
      <h1 className="text-2xl font-heading">{m.notFound}</h1>
      <Link href={base} className="underline">
        {m.toHome}
      </Link>
      {shopOn && (
        <form action={`${base === "/" ? "" : base}/search`} method="get" role="search" className="flex max-w-md gap-2">
          <label htmlFor="not-found-search" className="sr-only">
            {m.search.label}
          </label>
          <input
            id="not-found-search"
            type="search"
            name="q"
            placeholder={m.search.placeholder}
            className="min-h-10 flex-1 rounded-button border border-border bg-background px-3"
          />
          <button type="submit" className="min-h-10 rounded-button border border-border px-4 hover:bg-surface">
            {m.search.submit}
          </button>
        </form>
      )}
      {categories.length > 0 && <CategoryChips base={base} categories={categories} />}
    </div>
  );
}

/** The store's top categories in the page's language, loaded only when a 404 is drawn (`route-load.graph.scan.test.ts`: the routes beside it stay lean). */
async function topCategories(storeId: string, locale: string) {
  const [{ siteTerms }, { termsIn }] = await Promise.all([import("@/server/taxonomy"), import("@/lib/term-texts")]);
  const top = (await siteTerms(storeId, "product")).filter((term) => term.kind === "category" && !term.parentId);
  return termsIn(top, locale).slice(0, TOP_CATEGORIES);
}
