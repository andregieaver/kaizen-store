import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";

import { PolicyLink } from "@/components/policy-link";
import { ProductListing } from "@/components/product-listing";
import { RecommendTracker } from "@/components/recommend-tracker";
import { SearchBox } from "@/components/lazy/blocks";
import { t, type Messages } from "@/lib/i18n";
import { parseListingParams } from "@/lib/listing-filters";
import { formatMoney } from "@/lib/money";
import type { Market } from "@/lib/markets";
import type { SiteHit } from "@/lib/site-search";
import { marketPath } from "@/lib/paths";
import { encodeAddress } from "@/lib/redirect-path";
import type { SearchFilters } from "@/lib/query-understanding";
import { normalizeQuery } from "@/lib/search";
import { searchRedirect } from "@/lib/search-rules";
import { coursesOn } from "@/lib/extensions";
import { featureOn } from "@/lib/store-features";
import { byName, type Term } from "@/lib/taxonomy";
import { visitKeyOf } from "@/server/analytics-visits";
import type { FoundCourse } from "@/server/course-index";
import { storeAndMarket, type GridPlace } from "@/server/content-grid";
import type { Store } from "@/server/stores";
import { understandQuery } from "@/server/query-understanding";
import { queryVector } from "@/server/query-vector";
import { getRecommendSettings } from "@/server/recommend-settings";
import { budgetVisitor } from "@/server/request-budget";
import { drawArm, runningExperiment } from "@/server/search-experiment";
import { logRedirectedSearch, logSearch, searchProducts } from "@/server/search";
import { LISTING_LIMIT, listingPageOf } from "@/server/listing";
import { rulesOf } from "@/server/search-rules";
import { siteTerms } from "@/server/taxonomy";
import { TrackOnView } from "@/components/track-on-view";
import { toolCategories } from "@/lib/cookie-consent";

/**
 * The store's search on the site (Phase 2, S1, S2; a page component since
 * D112): its search box and the store's products in the market that match
 * what was typed, by its words and, with the store's AI, by its meaning, as
 * its product cards show them. Nothing found, it offers the store's
 * categories instead; every search is logged for the store's zero-result
 * rate. The standard search page and any page of the store's with a Search
 * component draw it; without `results`, or where the address has no query to
 * read, it is only the box.
 */
export function SearchSection({ place, results = true }: { place: GridPlace; results?: boolean }) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
      <Search place={place} results={results} />
    </Suspense>
  );
}

async function Search({ place, results }: { place: GridPlace; results: boolean }) {
  const shop = place.owner ? await storeAndMarket(place.owner, place.market ?? null) : null;
  if (!shop) return null;
  const { store, market } = shop;
  // Search finds products (D72) while the online shop is on; a website (D178 step 5) finds its pages and articles alone (D1027 part 3).
  const selling = featureOn(store, "shop");
  const m = t(market.lang);
  const base = marketPath(store.slug, market.slug);
  const labels = {
    label: selling ? m.search.label : m.search.siteLabel,
    placeholder: m.search.placeholder,
    submit: m.search.submit,
    suggestions: m.search.suggestions,
    showAll: m.search.showAll("#"),
  };
  // Without results, or a page whose address cannot carry a search, the box leads to the search page.
  if (!results || !place.listing) {
    return <SearchBox store={store.slug} market={market.slug} base={base} defaultValue="" autoFocus={false} labels={labels} suggest={selling} />;
  }
  const asked = await place.listing.query;
  const path = place.listing.path;
  const raw = asked.q;
  const query = normalizeQuery(typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? "") : "");
  const typed = typeof raw === "string" ? raw.trim().slice(0, 100) : query;
  if (!selling) {
    const hits = query ? await pagesFound(shop, typed || query, false) : [];
    return (
      <div className="flex flex-col gap-6" data-kz-private="">
        <SearchBox store={store.slug} market={market.slug} base={base} defaultValue={typed} autoFocus={!query} labels={labels} suggest={false} />
        {!query ? (
          <p className="text-muted">{m.search.start}</p>
        ) : hits.length === 0 ? (
          <p role="status">{m.search.none(typed)}</p>
        ) : (
          <FoundPages hits={hits} base={base} m={m} count={m.search.results(hits.length, typed)} />
        )}
      </div>
    );
  }
  // `exact`: the shopper asked for the words as typed, not as understood.
  const exact = asked.exact === "1";
  const where = { storeId: store.id, market };
  // A search the store sends to a page of its own (D324) goes there, before anything is searched or drawn for a test.
  const sentTo = query ? searchRedirect(await rulesOf(store.id), query) : null;
  if (sentTo) {
    await logRedirectedSearch(where, query);
    redirect(encodeAddress(marketPath(store.slug, market.slug, sentTo)));
  }
  // A search test (D77): this search gets hybrid or keyword search alone, drawn now.
  const experiment = query ? await runningExperiment() : null;
  const arm = experiment ? drawArm(experiment) : null;
  const keywordOnly = arm === "keyword";
  // How far *Show more* has been followed (code review FF1): the search is asked for that many pages of results.
  const page = listingPageOf(asked.page);
  const limit = LISTING_LIMIT * page;
  const found = query
    ? await searchProducts(
        where,
        query,
        keywordOnly ? null : (storeId, space, text, visitor) => queryVector(storeId, space, text, "search", visitor),
        exact || keywordOnly ? null : understandQuery,
        limit,
        // The visitor, for the search's ceiling on the AI (bloat review step 0.21); the chat's search tool counts the same way.
        budgetVisitor(await headers()),
      )
    : null;
  const products = found?.products ?? [];
  // The store's courses (D1000) the words find, above its products: by their words alone, on the first page of results only.
  const courses = query && page === 1 && coursesOn(store) ? await (await import("@/server/course-index")).searchCourses(store.id, typed || query) : [];
  // Their words load only when one is found, as a course's own pages load them (`courseText()`).
  const coursesShown = courses.length > 0 ? await foundCourses(courses, market.lang) : null;
  // The store's own pages and articles the words find (D1027 part 3), below its products: a few, on the first page of results only.
  const pages = query && page === 1 ? await pagesFound(shop, typed || query, true) : [];
  // The search's id goes into its result links, so opening one is recorded against it.
  const searchId = crypto.randomUUID();
  // The day's visit (D347), keyed while the request's headers can still be read: `after()` cannot read them.
  const visit = found ? visitKeyOf(store, await headers()) : null;
  // A course or page found is a result: a search that finds one is not counted among those that found nothing.
  const shown = products.length + courses.length + pages.length;
  if (found) after(() => logSearch(where, query, shown, found, { id: searchId, experimentId: experiment?.id ?? null, arm }, visit));
  const terms = query && (shown === 0 || found?.filters) ? await siteTerms(store.id, "product") : [];
  const categories = shown === 0 ? terms.filter((term) => term.kind === "category" && !term.parentId).sort(byName) : [];
  const understood = found?.filters ? describeFilters(found.filters, terms, m, market) : [];
  // The tab remembers the search for the store's recommendations (D139).
  const remember = query ? (await getRecommendSettings(store.id)).enabled : false;

  return (
    <div className="flex flex-col gap-6" data-kz-private="">
      {remember && <RecommendTracker query={typed} />}
      {query && toolCategories(store.tracking).length > 0 && <TrackOnView event={{ kind: "search", words: typed }} />}
      <SearchBox store={store.slug} market={market.slug} base={base} defaultValue={typed} autoFocus={!query} labels={labels} />
      {coursesShown && <FoundCourses found={coursesShown} base={base} />}
      {!query ? (
        <p className="text-muted">{m.search.start}</p>
      ) : products.length === 0 && courses.length + pages.length > 0 ? null : products.length === 0 ? (
        <div className="flex flex-col gap-3" role="status">
          <p>{m.search.none(typed)}</p>
          {understood.length > 0 && <Understood parts={understood} exactHref={exactHref(path, typed)} m={m} typed={typed} />}
          {categories.length > 0 && (
            <>
              <p className="text-muted">{m.search.browse}</p>
              <CategoryChips base={base} categories={categories} />
            </>
          )}
        </div>
      ) : (
        <>
          {understood.length > 0 && <Understood parts={understood} exactHref={exactHref(path, typed)} m={m} typed={typed} />}
          <ProductListing
            store={store}
            market={market}
            scope={{ ids: products.map((product) => product.id) }}
            filters={parseListingParams(asked)}
            products={products}
            base={base}
            path={path}
            keep={{ q: typed, exact: exact ? "1" : "" }}
            countText={(n) => m.search.results(n, typed)}
            page={page}
            givenMore={products.length >= limit}
            hrefFor={(product, index) => `${base}/search/go?s=${searchId}&p=${encodeURIComponent(product.handle)}&r=${index + 1}`}
            tracked
          />
        </>
      )}
      {pages.length > 0 && <FoundPages hits={pages} base={base} m={m} heading={m.search.pages} />}
    </div>
  );
}

/**
 * The store's pages and articles the words find (D1027 part 3), in the market's language and for its country: up to twenty on a
 * website, where they are all there is to find, and five below a shop's products. The documents are read once an hour per language.
 */
async function pagesFound(shop: { store: Store; market: Market }, words: string, selling: boolean): Promise<SiteHit[]> {
  const [{ siteSearchDocs }, { docsForMarket, searchSiteDocs, SITE_HITS }] = await Promise.all([import("@/server/site-search"), import("@/lib/site-search")]);
  const docs = docsForMarket(await siteSearchDocs(shop.store.id, shop.market.locale), shop.store, shop.market.code, selling);
  return searchSiteDocs(docs, words, selling ? 5 : SITE_HITS);
}

/** The pages and articles found: each a link with its title and its words around the first one typed, those words marked. */
function FoundPages({ hits, base, m, heading, count }: { hits: SiteHit[]; base: string; m: Messages; heading?: string; count?: string }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby={heading ? "kz-found-pages" : undefined} aria-label={heading ? undefined : m.search.pages}>
      {heading ? (
        <h2 id="kz-found-pages" className="text-xl font-heading tracking-tight">
          {heading}
        </h2>
      ) : (
        <p role="status" className="text-sm text-muted">
          {count}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {hits.map((hit) => (
          <li key={hit.id}>
            <PolicyLink policy="intent" href={`${base}${hit.path}`} className="flex flex-col gap-1 rounded-lg border border-border p-4 hover:bg-surface">
              <span className="font-medium">{hit.title}</span>
              {hit.snippet.length > 0 && (
                <span className="line-clamp-3 text-sm text-muted">
                  {hit.snippet.map((part, i) => (part.hit ? <mark key={i} className="bg-transparent font-semibold text-foreground">{part.text}</mark> : part.text))}
                </span>
              )}
            </PolicyLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The courses a search found (D1000), in the market's language: the block's heading and each course's lesson count. */
async function foundCourses(courses: FoundCourse[], lang: string) {
  const { courseText, fill } = await import("@/lib/course-text");
  const w = courseText(lang);
  return { heading: w.title, courses: courses.map((course) => ({ ...course, count: fill(course.lessons === 1 ? w.lessonOne : w.lessonMany, { n: course.lessons }) })) };
}

/** The courses a search found: each a link to its page, with its lesson count, above the products. */
function FoundCourses({ found, base }: { found: Awaited<ReturnType<typeof foundCourses>>; base: string }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="kz-found-courses">
      <h2 id="kz-found-courses" className="text-xl font-heading tracking-tight">
        {found.heading}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {found.courses.map((course) => (
          <li key={course.slug}>
            <PolicyLink policy="intent" href={`${base}/courses/${course.slug}`} className="flex h-full flex-col gap-1 rounded-lg border border-border p-4 hover:bg-surface">
              <span className="font-medium">{course.title}</span>
              {course.summary && <span className="line-clamp-2 text-sm text-muted">{course.summary}</span>}
              <span className="text-sm text-muted">{course.count}</span>
            </PolicyLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

const exactHref = (path: string, typed: string) => `${path}?q=${encodeURIComponent(typed)}&exact=1`;

/**
 * What the store's text model understood a search as (D75), in words
 * Kaizen writes: category and tag names from the store, prices formatted
 * here from checked numbers. Nothing the model wrote is shown but the
 * shopper's own words it kept.
 */
function describeFilters(filters: SearchFilters, terms: Term[], m: Messages, market: Pick<Market, "locale" | "currency" | "priceStyle">): string[] {
  const name = (slug: string, kind: Term["kind"]) => terms.find((term) => term.kind === kind && term.slug === slug)?.name;
  // The shopper's own amount, not a product's price: shown as they typed it, with VAT as products' prices are compared.
  const money = (minor: number) => formatMoney(minor, market.currency, market.locale, market.priceStyle);
  const { minPriceMinor: min, maxPriceMinor: max } = filters;
  return [
    filters.text ? m.search.words(filters.text) : null,
    ...filters.categories.map((slug) => name(slug, "category")),
    ...filters.tags.map((slug) => name(slug, "tag")),
    filters.kind ? m.search.kinds[filters.kind] : null,
    min !== null && max !== null ? m.search.between(money(min), money(max)) : max !== null ? m.search.under(money(max)) : min !== null ? m.search.over(money(min)) : null,
    filters.inStock ? m.search.inStock : null,
    m.search.sorts[filters.sort] || null,
  ].filter((part): part is string => Boolean(part));
}

function Understood({ parts, exactHref, m, typed }: { parts: string[]; exactHref: string; m: Messages; typed: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">{m.search.understood}</span>
      <ul className="flex flex-wrap gap-2">
        {parts.map((part) => (
          <li key={part} className="rounded-button bg-surface px-3 py-1">
            {part}
          </li>
        ))}
      </ul>
      <Link href={exactHref} className="underline">
        {m.search.exact(typed)}
      </Link>
    </div>
  );
}

/** A row of a store's categories as chips, each to its page: search with nothing found and the store's 404 offer them (code review FF7). */
export function CategoryChips({ base, categories }: { base: string; categories: readonly { id: string; slug: string; name: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {categories.map((category) => (
        <li key={category.id}>
          <PolicyLink
            policy="intent"
            href={`${base}/category/${category.slug}`}
            className="inline-flex min-h-10 items-center rounded-button border border-border px-4 text-sm hover:bg-surface"
          >
            {category.name}
          </PolicyLink>
        </li>
      ))}
    </ul>
  );
}
