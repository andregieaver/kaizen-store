# Rules: Storefront

The storefront's rules in full. CLAUDE.md names this file in its map and keeps no line per rule: find a rule by searching this file for
the path, component or table you change, or list the rules with a search for lines that start with two hashes. Each heading is unique
(`src/lib/rules-index.scan.test.ts`). A rule changes here.

## Kaizen is multi-tenant (`docs/platform.md`)

- Kaizen is multi-tenant (`docs/platform.md`). `/` is the platform's home
  page, and Kaizen's own pages (D42) live at `/{page}`; each store lives at `/s/{store}`, a country chooser that suggests but
  never redirects (unless it has one market or opens its main one, D918), and `/s/{store}/{market}`
  (`no`, `se`, `dk`, …), each market its own root layout with its own
  `<html lang>`. With `NEXT_PUBLIC_STORE_DOMAIN` set (P7), stores are at
  `{store}.{domain}` on a domain of their own, routed by `src/lib/store-hosts.ts`
  in `next.config.ts`, and `/s/{store}/…` redirects there. Build links with
  `src/lib/paths.ts`, never by hand: `marketPath()` / `storeBase()` inside a
  store (empty base on its own host; `storeHome()` where a URL can't be
  empty), `storeHref()` to a store from the admin or Kaizen's pages, and
  `storeSiteUrl()` for full addresses (emails, Stripe, search engines).
  A store's primary domain of its own (P8, `src/server/domains.ts`) is looked
  up by the proxy as a request arrives (job 7, D1041); `storeOrigin()` reads
  it with the store's facts, so a change answers in a minute. A language may have a domain of its
  own, as an option (D313, `docs/language-domains.md`: `store_domains.language`,
  `setDomainLanguage()`), where its addresses leave the language out and the
  proxy reads it from the host (`languageHostDecision()`); so a full address is
  always `marketUrl()` (`marketOrigin()`), a page's metadata address
  `marketMetaPath()`, a link to another market `marketLink()`, never `storeSiteUrl() + marketPath()`. A store that sells in one country
  has no country in its addresses (D181, `docs/marketless-addresses.md`,
  `src/lib/store-address.ts`): `/s/{store}/home`, `/en/home`; the proxy
  rewrites them to the unchanged `[market]` routes and moves the long ones
  (308) both ways, and `marketPath()` makes them short from `store.address`,
  so never build a store link by hand, and use `marketHome()` where an
  address cannot be empty. A store in several countries reads another
  country's view with its own country's choices and its own country's
  language and currency, which are choices there (`/se-nb`, `/xi-nok` with
  Norway its own country; `viewOf()`).

## Stores and their markets come from the database (`getStore()`, cached per store; `resolveShop()` for URL params)

- Stores and their markets come from the database (`getStore()`, cached per
  store; `resolveShop()` for URL params). Every catalogue, cart and settings
  query takes a store id; never query a store-owned table without it.
  A store's address by its id is `storeSlugOf()` (`src/server/stores.ts`, cached a week
  under `storeIdTag(id)`); never write the lookup by hand (`store-slug.scan.test.ts`).
  The store layout (`src/app/s/[store]/[market]/layout.tsx`) awaits one Promise.all before `<html>` (the header, the footer and the text
  styles) and nothing inside its JSX; the standard footer (`StoreFooter`) reads the legal links itself, so a footer of the store's own reads
  none (bloat review step 2.18).

## Dates shoppers see are the store's own (D796, `src/lib/dates.ts`, `dates.scan.test.ts`)

- A moment a shopper reads (an article or comment published, a campaign's end, an order placed, a renewal, a link's last day, a parcel
  sent) is `dateIn(store, at, style, market.locale)`: the store's zone (`store.timeZone`, already loaded with the store, never a read of its
  own; `storeZoneOf(row.time_zone)` for a row read without a type) in the visitor's or the email's locale. Shoppers' emails carry it on
  `EmailStore.timeZone`. A calendar day (a release date, a due date) is `calendarDate(day, style, locale)`, never shifted. Kaizena Flow's
  own site and mail (the plans page's campaign, the theme store, owners' emails about plans and invoices) use `PLATFORM_TIME_ZONE`; the
  house store's pages are a store's and use its zone. Never a date formatted without a zone, a zone written out, or a day cut from a UTC
  string (`.slice(0, 10)`): `dates.scan.test.ts` keeps the few that are not dates people read, each with its reason.

## Interface text lives in `src/lib/i18n.ts` (each hand-written language in `src/lib/messages/{lang}.ts`, D212: a visitor's client component reads…

- Interface text lives in `src/lib/i18n.ts` (each hand-written language in
  `src/lib/messages/{lang}.ts`, D212: a visitor's client component reads
  `browserText()` (`{lang}-browser.ts`, so a text it uses goes there in every
  language) or the withdrawal flow's `returnsText()`, never `t()`) and
  `src/lib/email-text.ts`, by language, with English as the fallback. Legal texts do not: they need
  human review. Norwegian, Swedish, Danish and English are written by hand;
  other languages are translated by AI into `commerce.ui_translations` from the
  catalogue of the English messages (D111: `src/lib/ui-catalog.ts`, templates in
  `src/lib/icu-lite.ts`) and read into `t()`/`emailText()` key by key. A new
  English message needs nothing more, except one that chooses by a number or a
  yes/no, which goes in `CHOOSING` with a case in `ui-catalog.test.ts`; a
  placeholder in a plain text is `{name}` only. It reaches the translated
  languages by itself (D436, `src/server/ui-nightly.ts`, pure parts in
  `src/lib/ui-nightly.ts`): once a night from 02:00 Oslo time the five-minute
  dispatcher's `uiTranslations` claims the day (`claimDay()`, kept as
  `daily.ui-translations`) and the platform's AI translates, for each language
  that is switched on, not written by hand and already has interface text, the
  keys it has none for (`planGeneration(lang, "missing")`, `generateChunk(…,
  { accountId: null }, …, { missingOnly: true })`): never one that has a text
  (a person's or one whose English changed), never a hand-written-only one,
  at most `UI_NIGHT_KEYS_PER_LANGUAGE` a language and two minutes of calls a
  night, kept as unreviewed AI drafts and audited with no account
  (`nightly: true`); it waits while AI that acts on its own is paused. A
  language nobody translated stays English until a platform admin presses
  *Translate*; a text that must never be machine-translated goes under a
  `HAND_WRITTEN_ONLY` prefix before it is added. The languages stores can offer
  are `commerce.platform_languages` (`/admin/platform/languages`), never a
  list in code; never read the texts from the database while rendering (they
  are in memory, `src/server/ui-text-read.ts`). An instance reads them at start with two statements, builds a language when `t()` first
  reads it, and polls the one-row stamp `platform_settings.ui_text_version` every ten minutes only while it is asked for a translated
  language; every writer of `commerce.ui_translations` raises the stamp (bloat review step 0.8). The admin's browser never imports
  `src/lib/i18n.ts` or a language's module (`admin-bundle.scan.test.ts`, bloat review step 2.29): a screen that needs a storefront
  language's words gets them from the server as a prop, and a preview on the builder's canvas loads one language when it is drawn
  with `useSiteWords()` (`src/components/admin/site-words.ts`: null until it arrives, English for a language translated by AI).
  The admin's own catalogues (`src/lib/admin-messages`) are imported only by their area modules, the three words' context files and
  tests, and no store page reaches more than 0.21 MB of them (`admin-text-reach.scan.test.ts`, bloat review step 2.50); a catalogue
  file imports no code (`src/lib/admin-messages/imports.scan.test.ts`), so English that shoppers' code reads lives in a leaf.

## Language and currency are apart from the country (D109; offered only while Several languages and Several currencies are on, D178 step 4)

- Language and currency are apart from the country (D109; offered only while Several languages and Several currencies are on, D178 step 4): a market address is
  `{country}[-{lang}][-{currency}]` (`no`, `no-en`, `no-eur`, `no-en-eur`,
  `src/lib/market-slug.ts`), and `Market` is the country as shown: `currency`
  and `locale` are what the shopper sees, `nativeCurrency` and `ownLocale` what
  the country keeps. A store's languages and currencies are
  `store.localization` (`stores.locales`, `store_currencies`, edited at
  `/admin/{store}/settings/localization`), never `store.markets.map(m =>
  m.locale)`. Amounts are stored in the country's own currency and converted
  when read: use `shown(market, minor)` (and `convertedSql()` in queries),
  never a stored amount as it is, and write anything to the database (a
  subscription, a delivery) in `nativeCurrency`. Build links with
  `marketPath()`, which keeps the view. A new money read needs a euro scenario
  in `checkout-kinds.int.test.ts`. Page translations can be written by AI from
  the builder's sidebar (`src/lib/page-translate-ai.ts`); it only suggests, and
  every answer is checked (shape, length, `findClaims()`).
  A whole store is translated from `/admin/{store}/translate` (D110,
  `src/lib/store-translate.ts`, `src/server/store-translate.ts`): suggestions
  are read and ticked by a person before `applyTranslations()` writes them;
  pages are only saved as drafts, and legal texts (`isLegalPage()`, a product's
  safety information) start unticked. Never fall back to a currency of your own
  (`mainCurrency(store)`), and a new translatable text is added to that module's
  worklist as well as to the editor.

## The language a visitor sees first, the language switcher and the currency with the language (D479, `src/lib/language-rule.ts`, `src/lib/language-switch.ts`, `LanguageLinks`)

- The language a visitor sees first, the language switcher and the currency with the language (D479, `src/lib/language-rule.ts`,
  `src/lib/language-switch.ts`, `LanguageLinks`): a store's rule (`stores.language_rule`: `own`, `location`, `location-browser`,
  `browser`) and the visitor's own earlier choice (`kaizen_lang_{storeId}`, set only by choosing in a switcher) decide only at the front
  door (a new store starts with `browser`; stores made before D479 kept `own`): the proxy's 307 for a store in one country (`languageAtDoor()`, private, never cached, never for a crawler) and the chooser's links
  for one in several (`firstSlug()`). Never move any other address to another language (the Geo-blocking Regulation, art. 3(2), and
  search engines): a link to a page in one language opens in it. Links that change the language are built with `languageSlug()`, which
  takes the language's currency with it while the currency follows the language (`localization.currencyByLanguage`). The switcher is the
  site part `languages`; its look by screen size is the part stylesheet's (`languageSwitchStyle()`), so draw it with the part's class and
  never choose a layout while rendering. A new flag goes in `public/flags/` and `FLAG_COUNTRIES` (`src/lib/language-flags.ts`) together (a test holds them).


## The front door of a store in several countries (D918, `marketAtDoor()` in `src/lib/store-address.ts`, `stores.front_door`)

- A store in several countries shows its country chooser at its address (`front_door` `chooser`, the default) or opens its main country
  for every visitor (`main`): the proxy's 307 at the front door only (`/` on its host, `/s/{store}`), private and never cached, through
  `storeRequestAnswer()`, the same as a store in one country's language door. The country is the main one for everyone, never one chosen
  from where the visitor is (Geo-blocking Regulation, art. 3(2)); a person gets the language their own choice or the store's rule picks
  among the main country's (`chosenLanguage()`), with its currency while the currency follows the language, and a crawler the country's
  own view. Every other address names its country and is never moved. The owner switches it on the Countries settings while the store
  sells in several countries (`saveFrontDoor()`, `settings:write`, audited `localization.front_door`); it is kept while the store sells in
  one, whose address is its country's anyway. Kaizena Flow's site served from its store (D484) takes it as any store does.
- Languages and currencies says it too: while the store sells in several countries, *The language a visitor sees first* opens with what
  the address opens (the rule decides that front page only with `main`), the button that opens the main country (`saveFrontDoorAction`,
  `settings:write`) and the way to the other choices under Countries; it never claims the rule decides the front page while the address
  shows the chooser or International. An owner whose address kept showing the chooser changed the language rule there instead (Kaizena
  Life, 7 December 2026). `e2e/signed-in/front-door-languages.spec.ts` holds it.
## Catalogue reads in `src/server/catalog.ts` are cached (`'use cache'`, tag `catalog` and `catalog:{storeId}`); stock is read per request inside…

- Catalogue reads in `src/server/catalog.ts` are cached (`'use cache'`, tag
  `catalog` and `catalog:{storeId}`); stock is read per request inside
  `<Suspense>`. What only an owner sets about buying is `buyFacts()`
  (`src/server/buy-facts.ts`), cached with tags `buy:{store}` and `buy-platform`
  and carried in the product page's prerender; stock stays per request.
- A listing (`listProducts()`, `listGridProducts()`) asks each VAT rate once, in a rates CTE over the store's active products'
  categories (still `commerce.vat_rate(country, products.vat_category)`), and reads a picture's library row once: it never calls
  `commerce.vat_rate()`, `commerce.media_alt()` or `commerce.zero_shows_free()` per card (D1036: `commerce.zero_free_by_terms()` once). A card's picture and price reads name the product's store, so the
  `(store_id, product_id)` indexes serve them (D1030; `catalog-scale.int.test.ts` holds both on 2,000 products).

## A page has two cache tags (bloat review step 2.14, `src/server/page-refresh.ts`, `src/lib/page-list-facts.ts`)

- `page:{id}` (`pageTag()`) is on every cached read of one page's document: `findPublishedPage()`, `publishedPageById()`,
  `siteLayoutFor()`, `productLayoutById()`, `siteVersionContent()`, an entry layout in `findEntryPage()` and a recommending grid's
  words on a page or an article. `pages:{store}` stays on every one of them and on the reads of lists, menus and indexes.
- A publish refreshes `page:{id}`, and `pages:{store}` only when `savePage()`'s scope is `site`: a first publish, a page that was not
  live, a global part's spread, a header, footer, layout or variant, a change of `listFacts()`, or a page while the site has a grid
  of pages ordered by publishing. An unpublish, a delete, a revert and every other refresh stay store-wide.
- A new reader of one page's document adds `pageTag()`; a new field another page, list or file shows joins `listFacts()`, whose test
  fails for a field of the page index or a grid's card it does not map. The sitemaps and the feed keep a life of hours: a body-only
  publish's date reaches them within the hour (their pictures are list facts).

## Search (D72, `src/server/search.ts`, pure parts in `src/lib/search.ts`)

- Search (D72, `src/server/search.ts`, pure parts in `src/lib/search.ts`):
  keyword search in Postgres, no AI: `product_translations.search` (a
  generated tsvector, stemmed per locale by `commerce.search_config()`) and
  trigram indexes (`pg_trgm` lives in the `extensions` schema, so call
  `extensions.word_similarity()` and use `extensions.gin_trgm_ops`). The
  search page is `/s/{store}/{market}/search`, type-ahead goes through
  `suggestAction` (keyword only, never a model call; the header's search part
  can be the field itself, `searchField`, an icon on phones: code review FF8), and page searches are
  logged in `search_queries` for 90 days. AI search parts (Phase 2, S2–S5)
  must fall back to this when their model is unavailable. Search by meaning
  (D74): product translations' vectors are in `product_embeddings` (pgvector
  in `extensions`: write `extensions.vector` and `OPERATOR(extensions.<=>)`;
  the table is SQL only, outside the Drizzle schema), kept current because
  every saver of a product calls `refreshStoreEmbeddings()` at once (a new
  saver must too), and `refreshEmbeddings()` goes through every store once an
  hour (the first five minutes of the hour) as the net; `rankedSearch()` merges keyword and meaning by
  reciprocal rank fusion, and only compares vectors of the same `space`.
  Query understanding (D75, `src/lib/query-understanding.ts`,
  `src/server/query-understanding.ts`): the text model turns a search into
  `SearchFilters`, always through `cleanFilters()` (the store's own slugs,
  only categories and tags the search names (`namesTerm()`), words the
  shopper typed with the thing wanted kept, prices to minor units in code), applied by
  `filterClause()`; the model never names products or prices. Change the
  prompt or filters together with the eval (`src/lib/query-eval.ts`) and
  run it from the AI pages.
  A search's vector and filters are kept in `commerce.search_cache`
  (`cached()` in `src/server/search-cache.ts`, keyed by everything the
  answer depends on, 30 days), not in `'use cache'`, whose memory is per
  server instance.
  The search test (D77, `src/server/search-experiment.ts`): while one runs,
  the search page draws each search's arm (`drawArm()`), the keyword arm
  passes no `vectorFor` or `understand`, and result links go through
  `search/go`, which records the opened result (`search_clicks`). Set no
  cookie or storage for it: the unit is the search.

## Search of pages and articles (D1027 part 3, `src/lib/site-search.ts`, `src/server/site-search.ts`)

- Search of pages and articles (D1027 part 3, `src/lib/site-search.ts`, `src/server/site-search.ts`): the search page and the Search
  component find the store's published pages and articles with the shop on or off: a website's are all it finds (no type-ahead, the
  box's `suggest` off), a shop's are five below its products on the first page. `siteSearchDocs()` is the only reader: the words every
  visitor reads (`pageKnowledgeText()`, never a members' row) in a language, at the page's or the article's blog's address, a blog's
  listing page left out, at most 400 documents of 6,000 characters, cached an hour under `pagesTag(store)`; `docsForMarket()` keeps a
  market's (its country, the front page at the market's address, no role page, nor All products while the shop sells). Matching is only
  `searchSiteDocs()`, pure: every word typed starts a word of the title or the text, folded unit for unit (`foldText()`) so a snippet is cut
  from the same index. A website's header has no search icon (`SITE_PART_FEATURES.search` stays the shop's); the Search component is
  every store's (`partFeature()`). A website's searches are not logged in `search_queries`.

## Search merchandising (wave 6 unit F, D324, `docs/wave-6-catalogue.md` Unit F)

- Search merchandising (wave 6 unit F, D324, `docs/wave-6-catalogue.md` Unit F): a store's synonyms are `commerce.search_synonyms`
  (per language, `both` or `one_way`), written only by `src/server/search-synonyms.ts` and read per search by `synonymsFor()`; a search's
  alternatives are only `expandQuery()`, OR'd into keyword search and passed to query understanding as `aliases` (in its cache key). Pins,
  boosts, buries and search redirects are `commerce.search_rules`, written only by `src/server/search-rules.ts`; the order is only
  `merchandise()` in `searchProducts()` (the search's own order only; a pinned product the search missed only without filters, through
  `listGridProducts()`), a category's or tag's products through `termFacts()` (`inTerms()`), and a redirect only `searchRedirect()` in the
  search section, logged by `logRedirectedSearch()`: a reader that counts searches that found nothing leaves `redirected` out. The AI
  manager's `search_merchandising` reads them and `save_search_synonym`, `save_search_rule`, `delete_search_merchandising` (gate `public`,
  `preflightSearchTool()`) go through the same writers. Both tables are copied with a store (products and terms mapped).

## Videos and 3D in the product gallery (wave 6 unit G, D325, `docs/wave-6-catalogue.md` Unit G, `src/lib/product-media.ts`)

- **Videos and 3D in the product gallery (wave 6 unit G, D325, `docs/wave-6-catalogue.md` Unit G, `src/lib/product-media.ts`)**: a
  `product_media` item is a `kind` (`image`, `video`, `model`) with a video's `source` (`upload`, `youtube`, `vimeo`) and `media_url`, while
  `url`/`thumbnail_url` stay every item's picture (a video's or model's poster), so a reader of a product's picture never asks the kind; a writer
  of a plain picture uses `pictureItem()`. Limits are `mediaProblems()` (20 items, 5 videos, 3 models) and a file is the store's own only by
  `ownMediaFile()` (videos in `page-videos`, GLB models in `product-models`, `startModelUpload()`/`registerModel()`), both enforced by
  `saveProduct()`; a new place that keeps an item's file goes in `mediaUses()`, `rewriteAddresses()` and the store copy's files. The product
  page never plays a video by itself, loads YouTube or Vimeo only on a press and `<model-viewer>` only on *View in 3D* (a dynamic import,
  never in the first scripts). An item's words in other languages are `alts`, in the translation worklist as `media.{n}`.

## Content types (wave 6 unit H, D326, `docs/wave-6-catalogue.md` Unit H)

- **Content types (wave 6 unit H, D326, `docs/wave-6-catalogue.md` Unit H)**: an owner's own kinds of content (`commerce.content_types`, a
  fixed `key`, a web name, fields from `FIELD_TYPES`, title, summary and picture fields, `has_pages`, an `entry_layout` page) and their
  entries (`commerce.content_entries`, a draft and a published `EntryContent`), a store's (Website → Content) or Kaizena Flow's own (`store_id`
  null, `/admin/platform/content`, no money or file field); every query filters with `owned(storeId)` (`src/server/owned.ts`): the store's rows,
  or the rows with no store for Kaizena Flow; never `is not distinct from`, which no index serves (`ratchet.scan.test.ts` counts it per file).
  Types are written only by
  `src/server/content-types.ts` and entries only by `src/server/content-entries.ts`, values checked and drawn by the custom fields' own
  functions (`typeAsGroup()`); the screens are the shared views of `components/admin/content-views.tsx` given a `ContentSite`, and the editors' views are
  `content-type-views.tsx` and `content-entry-views.tsx`, so the lists do not load an editor. The field type
  `entry` holds the owner's own entries of one type (`keepOwnRelations()`), drawn as a link while published (`entryTargets()`), and deleting
  an entry clears every reference in its transaction (`clearEntryRefs()`, `withoutEntry()`). A grid's `entries` source is `gridEntries()`; a
  type with pages serves `/{type}/{entry}` where no page has the address (`findEntryPage()`: a store's `EntryPageView` with its layout bound by
  `shownEntryFields()`, Kaizena Flow's `PlatformEntryView` in `/` and `/no/`), in the sitemap (`listIndexedEntries()`), leaving a redirect of
  kind `entry` when a published entry's address changes (stores only). Entries are in `mediaUses()`/`rewriteAddresses()`, the store copy,
  the translation worklist (scope `content`) and the AI manager's tools (`src/server/content-tools.ts`: publishing and type changes gated
  `public`). A new reader of a type's entries reads `published` only.

## A standard product taxonomy (wave 6 unit I, D327, `docs/wave-6-catalogue.md` Unit I)

- **A standard product taxonomy (wave 6 unit I, D327, `docs/wave-6-catalogue.md` Unit I)**: Shopify's open Standard Product Taxonomy
  (release `v2026-10`, MIT, its notice kept) is files in `src/data/product-taxonomy/` (made by `scripts/product-taxonomy.mjs`), read on the
  server only by `src/server/product-taxonomy.ts` (`taxonomy()`, `taxonomyWords()`, never an import; each file read by a literal
  `path.join(process.cwd(), "src/data/product-taxonomy", "<file>")`, which Turbopack's trace follows, so the files sit only beside the
  functions that reach the reader and `next.config.ts` carries no include for them: `product-taxonomy.scan.test.ts` holds the form,
  `node scripts/trace-sizes.mjs --check` that the routes reading it carry every file, bloat review step 2.23), the rules pure in
  `src/lib/product-taxonomy.ts`. A product's `standard_category` (an id) and
  `standard_attributes` (`{attributeId: [valueIds]}`) are apart from its own categories and the tax code, checked by `standardProblems()` in
  `saveProduct()` and kept by a save that leaves them out; copies carry them. Listings filter by `t.<attribute>=<value>` (handles,
  `attributeFilters()`), feeds take Google's category and colour, material and pattern from them, the structured data its path, the CSV
  Shopify's `Product Category`. A model only suggests (`categoryCandidates()` by code, `readCategoryChoice()` keeps a listed id, feature
  `product_taxonomy`), staff accept; the AI manager names a category by id or English path and attributes by name, resolved by code. A new
  release that moves or retires an id comes with a migration mapping products' ids. A product keeps what its page shows of its category in
  `products.standard_shown` (paths by language, Google's id, the chosen attributes' English names), written by `saveProduct()` and by the
  dispatcher's `standardShown` job for every other writer (`refreshStandardShown()`; `standard-shown.scan.test.ts` holds every statement
  that writes the category to write it too); `getProduct()` reads it and never opens the files. The key in it carries the release, so a
  new release (`scripts/product-taxonomy.mjs` and `TAXONOMY_RELEASE`) derives every product again within a few runs (bloat review step
  2.23). It is derived, never typed by a person or an import.

## Speed (wave 7 unit B, D336, `docs/analytics.md` Speed, `src/lib/picture-sizes.ts`, `src/lib/speed.ts`, `src/server/analytics-speed.ts`)

- **Speed (wave 7 unit B, D336, `docs/analytics.md` Speed, `src/lib/picture-sizes.ts`, `src/lib/speed.ts`, `src/server/analytics-speed.ts`)**: a
  library picture is drawn with both its files by width through `SizedPicture` (`pictureSources()`, `sizes` from `gridSizes()` or
  `fixedSizes()`), so a new place that draws a product's or a page's picture passes the small copy and its sizes; a picture with one file is
  drawn as before. Speed is measured only by `SpeedBeacon` (inside `OffPayRoutes`, while the store counts visits, never with GPC or Do Not
  Track, no cookie or identifier) and kept only by `recordSpeed()` in `commerce.speed_samples` as the page's kind (`speedKind()`) and the
  screen, and on a page under an A/B test the versions it showed, only those the visitor's own A/B cookie confirms (`verifiedTags()`, D712;
  never the A/B visitor id); every figure is `speedRows()` (75th percentile, `MIN_SPEED_SAMPLES`, Google's `SPEED_THRESHOLDS`), never stored, and one with too
  few page loads says how many there are. The page, the CSV `speed.figures` and the AI manager's `speed_report` read `speedReport()`. CI's
  budgets are `SPEED_BUDGETS` in `e2e/performance.spec.ts`: a change past one is a regression to look at, not a number to raise. Kaizena Flow's own
  site and the admin are measured the same way (D390: `SpeedBeacon own`, `src/server/own-speed.ts`, the only writer of `own_speed_samples`,
  shown on Platform → Usage and limits). A picture in page content gets the library's 800 px copy when the page is read
  (`withSmallCopies()`, never saved), and its `sizes` follow its column's share on a phone (`phoneShare()` in
  `src/lib/column-share.ts`, server only).


## Heatmaps and recordings: what the storefront sends (D656, `docs/heatmaps-and-recordings.md`, `src/components/signals/`, `src/server/page-heat.ts`, `src/server/recordings.ts`)

- Nothing is sent until the store's owner switches heatmaps or recordings on (`stores.heatmaps`, `stores.recordings`); recordings also
  wait for `platform_settings.recordings_open`, which Kaizena Flow's own store passes. `SiteSignals` is drawn by `MarketExtras` only
  then, lazily once the browser is idle, inside `OffPayRoutes` and in `FORBIDDEN_ON_PAY_ROUTES`, so never on a pay route; never for staff
  on their own store, a visitor with Global Privacy Control or Do Not Track, or a robot. Heatmaps run under Statistics, with the version
  token `heat` so visitors are asked again; recordings are a consent category of their own (`recordings`, its bit written only when the
  version names it, so other cookies stay as they were). A withdrawal stops both at once, sends nothing buffered and deletes the tab's
  recordings (`forget.ts`, `/api/signals/forget`).
- Every definition (page view, dead and rage click, reach, fold, attention) is in the plan's section 3 and its constants in
  `src/lib/page-heat.ts` and `src/lib/click-signals.ts`; change one there first. Pages are the store's page keys (`signalPlace()` in the
  browser mirroring `placeOfPath()` and `speedKind()` on the server): never the cart, checkout, order, account, search or admin, never
  an address with a query. Heatmaps keep daily totals only (`page_heat_days`, `click_cells`), tagged `''` and `{experiment}:{version}`
  only as the visitor's A/B cookie confirms it for a running test.
- Recordings use rrweb 2.2.0, the whole family held to it by an override: every field masked to nothing (not even its length), text
  marked `data-kz-mask` to three dots, areas marked `data-kz-private` blocked (the chat, the cart drawer, forms, search suggestions,
  review pictures, the express area). **A new storefront component that shows what someone typed or personal data carries one of the
  marks** (`src/components/signals/marks.test.ts` lists them). Times are relative to the session's start, addresses lose their query,
  a tab's id is random and joined to nothing. The server keeps the checked body, never the bytes as sent, within its checks (same site,
  own page, consent, the hold, the plan's `recordings_month`, a day's slot, a budget that fails closed); 30 days, then gone with every file.
## Each country's own (wave 7 unit D, D338, `docs/wave-7-storefront.md` D)

- **Each country's own (wave 7 unit D, D338, `docs/wave-7-storefront.md` D)**: a store's page or article is for the countries in
  `PageContent.markets` (none: every country), asked only through `pageInMarket()` (the routes, `hreflang`, the sitemap, llms.txt, content
  grids), so a new place that lists or draws a store's pages asks it too. A product's description for one country is `product_market_texts`,
  written only by `saveProduct()` (`countryTexts`, left out = kept) and read by `getProduct()`; the title stays the language's everywhere. A menu
  label for one country is the label key `{locale}@{COUNTRY}`, read only by `menuLabel()` given the market's country and kept by `cleanLabels()`.
  A country's own domain is `store_domains.market` (written only by `setDomainCountry()`; never with language domains, never the primary):
  `countryHostDecision()` routes it before `languageHostDecision()`, and `marketHost()`/`marketPath()` write a market on it without its country,
  so full addresses still come only from `marketUrl()` and `marketMetaPath()`. The country suggestion (`CountryHintSlot`) is asked by
  the browser from `/api/shop/mine`, one small call a page load, only in a store with several countries; still off the pay routes, never for a
  crawler, never a redirect, dismissal in memory only.

## Private mode (wave 7 unit E, D339, `docs/wave-7-storefront.md` E)

- **Private mode (wave 7 unit E, D339, `docs/wave-7-storefront.md` E)**: whether a store is private is `stores.private_mode` (its password a scrypt hash
  in `private_password`, its `private_version`), written only by `src/server/private-mode.ts` (audited); a store template or demo store never is.
  The proxy serves a private store's pages to a visitor without the unlock pass (`kaizen_unlock_{storeId}`, `src/lib/unlock-pass.ts`, checked by
  `unlocks()`) from its landing page (`privateGate()` over `privateDecision()`, read from the store's few-second facts in `src/server/store-facts.ts`
  that the address decisions read too, bloat review step 2.20; the page role `private` at `/s/{store}/private/{market}` under a
  layout of its own): a new path a buyer reaches after the sale goes in `PRIVATE_OPEN_SEGMENTS`, and a new route a visitor reaches outside the
  pages (the proxy never sees `/api`) asks `lockedOut()`. A private store is never `indexable` and its robots.txt shuts everything. A new store
  is private until `completeSetup()` opens it; the test databases start stores public, so a test of it switches it on.

## What is sold where (wave 7 unit A1, D335, `docs/wave-7-storefront.md` A.1)

- **What is sold where (wave 7 unit A1, D335, `docs/wave-7-storefront.md` A.1)**: a product or a variant is switched off in one market by a row
  of `commerce.market_availability` (no variant: the whole product), its price kept; written only by `saveProduct()` (`writeAvailability()`,
  `ProductInput.availability`, left out = kept, only the countries the editor shows replaced). `commerce.current_prices` leaves out a variant
  that is off in its market (and a bundle with such a component), so every shopper-facing read, the cart and `placeOrder()` treat it as not sold
  there; the admin's own price reads use `commerce.kept_prices` (every current price). Who may read `commerce.prices` or `kept_prices` is
  `price-readers.scan.test.ts`: a new reader that decides what a shopper is sold reads `current_prices`. The CSV's `not_sold_in` and the AI
  manager's `not_sold_in` go through the same save.

## Producer responsibility (wave 7 unit H, D342, `docs/wave-7-storefront.md` H as built)

- **Producer responsibility (wave 7 unit H, D342, `docs/wave-7-storefront.md` H as built)**: a store's registrations per scheme
  (`PRODUCER_SCHEMES`, a product's `product_schemes`) and country, or an exemption in the owner's words, are `commerce.producer_registrations`,
  written only by `src/server/producer-registrations.ts` (Settings → Producer responsibility, `settings:*`; the AI manager's
  `save_producer_registration`, gate `public`, never automatic) after `checkRegistration()`, never copied. Whether a product is sold in a country
  for want of one is only the database's `commerce.registration_blocks()` (the gaps of `registration_gaps()` the store is on record for: a
  registration covers its last day on the store's own day, so sales stop the next; nothing recorded blocks too, the owner's decision of
  27 October 2026, so new products tick no scheme by default; a store template or demo store never blocks), read for a line by `commerce.line_unregistered()` in `getCart()` (status
  `unregistered`), `sellableQuantity()` and `placeOrder()` (problem `unregistered`), and by `blockedSchemes()` on the product page; never decide it
  again elsewhere, and a new way to put goods in a cart or an order asks it too (with a euro scenario). The numbers shown on product pages are
  the registrations with `show_number` valid today (`shownRegistrationNumbers()`, the safety part); shopper words are `m.producer`
  (`HAND_WRITTEN_ONLY`, for legal review). The invoice does not carry the number yet.

## Customs and duties (wave 7 unit I, D343, `docs/wave-7-storefront.md` I as built)

- **Customs and duties (wave 7 unit I, D343, `docs/wave-7-storefront.md` I as built)**: duty rates are the platform's own table
  (`commerce.duty_rates`: per destination country or `EU` and HS heading prefix, a rate in basis points, an origin's preference, a base row's
  duty and VAT-at-sale thresholds per consignment or item, a fixed amount per sub-heading, the import VAT rate where it differs, dates, `applies_to`
  a VAT scheme (IOSS, VOEC) or not, the source address, `verified`), written only by `src/server/duty-rates.ts` (platform admins, audited,
  `/admin/platform/duty-rates`); never add a rate without the address it was read from. The estimate is only `dutyEstimate()` (`src/lib/duties.ts`,
  BigInt, half up per line; a line without an HS code, a heading with no rate or an amount with no rate gives no estimate and its reason, never
  zero; no estimate where nothing crosses a customs border) through `loadCustomsFacts()`/`decideCustoms()` (`src/server/customs.ts`), which
  `cartSummary()` and `placeOrder()` both call on the tax decision's lines and shipping. A store's choice per country is `commerce.customs_settings`
  (DAP, no row, by default; DDP collects at checkout), written only by `saveCustomsSetting()` (Settings → Duties and import VAT, `settings:*`),
  never copied. What DDP collects is `orders.duties_minor`, OUTSIDE `total_minor` (so the invoice, VAT reports and every sales figure are
  untouched): the payment is the total plus it (`PlacedOrder.dutiesMinor` in `dueNowMinor`, a Stripe line of its own, no sale fee on it, never paid
  by a gift card); a subscription, a host's listing, a venue part or payment terms fall back to DAP; DDP with no estimate is refused (`customs`).
  The order keeps `orders.customs` (`OrderCustoms`: who pays, the estimate, its sources), shown on the order page and the confirmation by
  `orderCustomsSentence()`. Shopper words are `src/lib/customs-text.ts` (hand-written nb, sv, da, en, for legal review, never in the AI catalogue).
  A carrier's `book()` asks `bookingCustomsProblem()` first and refuses a parcel across a customs border without its lines (`BookingRequest.customs`,
  `bookingCustomsFor()`); Bring then declares them to its Customs API (`customsDeclarationBody()`), a refusal said and the booking kept. A new money
  read here needs a euro case in `checkout-kinds.int.test.ts`.

## Prices worked out per country (wave 7 unit A2, D335, `docs/wave-7-storefront.md` A.2)

- **Prices worked out per country (wave 7 unit A2, D335, `docs/wave-7-storefront.md` A.2)**: a market may take its prices from another of the
  store's by a rule (`commerce.market_price_rules`: base, percentage, `net` or `gross`, rounding step, ending; never chained, by trigger and
  `ruleProblem()`), worked out only by `derivedPrice()` (`src/lib/market-prices.ts`, BigInt) and written only by `src/server/market-prices.ts`
  through `commerce.set_price` with `prices.derived` (the only change the price history guard allows on an open row); a price typed by hand is
  fixed and never touched, an empty one follows the rule, gift cards and computed bundles are left alone; a rule between currencies needs
  both rates (`rateProblem()`), and a missing rate never ends its prices. Prices derive again in
  `saveProduct()`'s transaction (`deriveForProducts()`), on a rule's save, on a currency save and after the ECB's rates, each change logged
  (a product's in its save's entries, a batch as one entry); taking a rule away keeps its prices, fixed. A new writer of base prices or rates
  calls `deriveForProducts()`; a new caller of `set_price` is in `price-audit.scan.test.ts`. The AI manager's `market_price_rules` and the
  gated `set_market_price_rule` (never automatic) go through the same saver.

## Blogs in depth (wave 7 unit G, D341, `docs/wave-7-storefront.md` G)

- **Blogs in depth (wave 7 unit G, D341, `docs/wave-7-storefront.md` G)**: a store's blogs are `commerce.blogs` (the first, `main`, at `/blog`,
  made for every store by `stores_first_blog()`; others at `/blogs/{handle}`), its authors `commerce.blog_authors`, both written only by
  `src/server/blogs.ts` and read cached under `pagesTag(store)`. An article's blog and author are its content's `blogId`/`authorId` (kept by
  `savePage()` only when the store's own; none, or a blog gone, is the first blog's: ask `blogOfArticle()`); its address is only
  `articlePath()` (`blogPath()`, `feedPath()` in `src/lib/blogs.ts`), and an article asked for under another blog's address moves there
  (308), so a new place that links an article in its own blog asks `articlePath()` (an old `/blog/{slug}` link still arrives). Each blog's
  Atom feed is `{blog}/feed.atom`, only `blogFeed()` over `atomFeed()` (`src/lib/atom.ts`), linked in the page head (`feedAlternate()`).
  Comments are `commerce.blog_comments`, written only by `src/server/blog-comments.ts`: posted to `/api/blog/comments` (same site, no
  cookie or storage, counted per visitor under a keyed hash of the address in `chat_usage`, never the address), checked by `spamReasons()`
  and kept only as `commentOutcome()` says for the blog's `comments` setting (`moderated` by default, `automatic`, `off`); only `approved`
  ones are drawn (`approvedComments()`, `commentsTag()`), as plain text, and a visitor's words never reach a model (the AI manager's
  `blog_comments` gives ids and facts; `moderate_blog_comment` is never automatic). They are personal data (export `comments`, erasure,
  retention `blog_comments`). A page's or article's draft published at a set time is `commerce.page_schedules` (the start of D340's model),
  written only by `src/server/page-schedules.ts` and run only by `runSchedules()` in the five-minute dispatcher through `savePage()`, in the
  maker's name read again, never for a store that is not open or a page in a running A/B test; times are the store's clock
  (`scheduleInstant()`). F adds a way back and the other kinds to this table and module, never a second scheduler.

## Themes from outside (wave 7 unit J, D344, `docs/wave-7-storefront.md` J)

- **Themes from outside (wave 7 unit J, D344, `docs/wave-7-storefront.md` J)**: a store's live look is sent as a theme (or as the next version of
  a theme the sender is the author of) only through `src/server/theme-submissions.ts` (`submitTheme()`, `submitThemeUpdate()`; `website:write`, a real
  open store, the look by `takeSnapshot()` kept with the row, never its words or products), the only writer of `commerce.theme_submissions` and of a
  theme's `author_id`/`author_name`; the database moves a submission only forward. Kaizena Flow's admins review it at Themes → Submissions:
  `reviewSubmission()` makes a draft theme (`createDesign()`'s `look` origin, or `writeDesignLook()` for an update), `approveSubmission()` publishes
  only through `publishDesign()`, `rejectSubmission()` needs a reason the author reads. A theme from outside is free (`theme_prices_author_free()`),
  names its author on its page with the stores using it (`themeStorePage()`), and a new install waits for the owner's Update (`follows_updates`
  off by default, decision 4); a new way to bring a theme in goes through the same module. A submission may carry the store's
  published pages (D388, `src/server/submission-content.ts`: `pagesToSubmit()` copies them as a template when sent, never a page
  chosen for a place; the review's `makeSubmittedContent()` places them in a store template of their own;
  `adoptSubmittedContent()` makes it the theme's content only on approval), so a new kind of thing a submission sends is copied by
  `sanitizeTemplate()` there and never carries products, customers, recipients or secrets.

## By the clock, and links to share (wave 7 unit F, D340, `docs/wave-7-storefront.md` F as built)

- **By the clock, and links to share (wave 7 unit F, D340, `docs/wave-7-storefront.md` F as built)**: a page's, article's, header's or
  footer's draft is published at a time and, with `revert_at`, the published content from before (`before_content`, none: taken off the
  site) put back at another, both legs of `commerce.page_schedules` (written only by `src/server/page-schedules.ts`); an installed theme
  made live at a time and the theme before put back is `commerce.theme_schedules` (written only by `src/server/theme-schedules.ts`, through
  `switchToInstall()`). Both run only in `runSchedules()` (the five-minute dispatcher), in the maker's name read again, never for a store
  that is not open or a page in a running A/B test; each leg is settled once by its rules trigger, a way back touches only a page or look
  still as the schedule left it (`published_hash`, the live install) and fails with the reason otherwise, a publish whose way-back time
  passed first fails (`expired`), and a schedule never spends money (a premium theme not owned is refused, `themeScheduleProblem()`).
  Times are `scheduleInstant()`/`revertInstant()` on the store's clock; what waits or failed is drawn only by `scheduleChip()` in the lists
  and the theme library; a new kind of thing scheduled joins these modules and `runSchedules()`. A preview link is `commerce.preview_links`
  (written only by `src/server/preview-links.ts`, a token read only by `previewLinkOf()`): the token (`newPreviewToken()`, server only in
  `src/lib/preview-token.ts`) is shown once and kept as its SHA-256, 1 to 30 days, revoked once, for a page's or article's draft or an
  installed theme of the same store; `/admin/account/share/{token}` draws the draft per request (`getPageForEdit()`, `PageDrawing`) or the
  theme on the store's pages (`InstallPreviewView`, shared with the signed-in preview), `noindex`, `referrer: no-referrer`, no cookie,
  never the published page or a cache of it; it is made from the builder's *Share* and a theme's page (`ShareLinks`), never by a model
  (no tool: a token is a key). The live look's saves (`saveStoreTheme()`: Design settings, the Theme tab, saved colours) each keep the
  theme in `commerce.look_versions` in the same transaction, only through `keepLookVersion()` (never changed, the newest 50), taken back
  only into the theme editor as unsaved changes (`LookVersionsDialog`, the editor's `load()`). The words are the `schedules` catalogue; the
  AI manager has `list_scheduled_changes` and the gated `schedule_site_change`. All three tables are `never` in `COPY_RULES`.

## Comments on pages (D975, `src/server/page-comments.ts`, `/api/page-comments`)

- **Comments (D975)**: `commerce.page_comments`, written only by `src/server/page-comments.ts`: a page's (a store's, or Kaizena Flow's own
  with no store) comment by a team member (`author_id`) or by a client through the page's preview link (`guest_name`, `link_id`), on the
  whole page or one part (`block_id`, the builder's id). Its trigger holds the page's store and a client's link to the same page; only
  `resolved_at` and `resolved_by` change, and a gone account or link is cleared. It goes with its page and is never copied with a store.
- The team reaches them through `/api/page-comments` (GET, POST, PATCH to resolve or reopen, DELETE), checked on every call by
  `commentAccess()`: a member who may see the kind of page reads, comments and deletes their own; one who may change it resolves, reopens
  and deletes any; Kaizena Flow's own pages are the platform team's `website` area. Open comments are capped at 500 a page.
- A client reaches them through `/api/page-comments/review`, POST only (`op: "list"` or `"add"`) with the token in the body, through
  `previewLinkOf()`; they see only their link's comments. Budget `review_comment` and 200 comments a link; a name and words are cleaned
  by `cleanCommentText()` (`src/lib/page-comments.ts`). Only page links take comments, never a theme's.
- The builder's bar shows *Comments* where the context has `comments` (a store's pages and Kaizena Flow's; `null` in a sandbox); the
  review page shows it in its banner, with its words from `BUILDER_WORDS[lang].comments`. Its card loads on the first press
  (`page-comments-panel.tsx`): *Point at a part* takes the next press on `[data-builder-id]` (the canvas) or `[data-kz-pin]` (the review
  page's drawing, `PageDrawing pins`, `GridPlace.pins`, only there); pins follow the parts with open comments while it is open.
  Tests: `src/db/schedules.test.ts`, `src/server/page-comments.int.test.ts`, `e2e/signed-in/schedules-and-sharing.spec.ts`.

## Sorting and filtering listings (D78, `src/lib/listing-filters.ts`, `src/server/listing.ts`, `FilterDialog`, `ProductListing`)

- Sorting and filtering listings (D78, `src/lib/listing-filters.ts`,
  `src/server/listing.ts`, `FilterDialog`, `ProductListing`): the products
  page, category and tag pages and search results take their filters from
  the address (`parseListingParams()`/`listingQuery()`), applied by
  `listingProducts()`; the dialog offers `listingFacets()` (kinds,
  categories, tags, variant options, price range). Prices compare as shown
  (`shownPrice()`: without VAT for businesses). Listing pages draw their
  unfiltered grid once, prerendered (`data-grid-built`); the controls, a grid
  only when the address asks for another (`data-grid-listed`, which hides the
  built one by one CSS rule) and Show more stream in per request, all from one
  loader memoised with `perRequest()`. Conditions shared with search's filters
  live in `src/server/product-conditions.ts`.

## A model that sees pictures (D163, `src/lib/ai-vision.ts`, `src/server/ai-vision.ts`, `ai_providers.vision_model`, the *Model that sees pictures*…

- A model that sees pictures (D163, `src/lib/ai-vision.ts`, `src/server/ai-vision.ts`, `ai_providers.vision_model`, the *Model
  that sees pictures* field of both AI settings pages): anything that sends a picture to a model calls `seeing(connection)` first
  (the vision model, else the text model, else null: do not send a picture then) and never `connection.textModel` directly, so
  searches can stay on a quick text model; a model's name is never assumed to see, only *Check that it sees pictures*
  (`checkVisionFor()`, a random two-band picture and a colour question, one in twelve guesses right) shows it, and `visionModels`
  in `AI_PROVIDERS` only suggests. A new feature that sends pictures says so in its failure text and links to
  `/settings/ai#vision`.

## AI providers (D73, `src/server/ai.ts`, `src/lib/ai-provider.ts`)

- AI providers (D73, `src/server/ai.ts`, `src/lib/ai-provider.ts`): never
  name a provider or model in code. Kaizen's are set at `/admin/platform/ai`,
  a store owner's own at `/admin/{store}/settings/ai` (`commerce.ai_providers`;
  a store's row replaces Kaizen's while on). Get the connection with
  `aiFor(storeId)` (null: no AI) and call `embedTexts()` / `completeText()`,
  an OpenAI-compatible API; catch `AiError` and carry on without AI. Keep
  vectors with their `space`, so a new model never compares with an old one.
  Anthropic's Claude (D958) goes through its own Messages API instead
  (`src/server/ai-anthropic.ts`, loaded with `import()` by `ai.ts` only for a
  call to it): the same functions, answers and errors, its thinking given room
  above the caller's limit (`THINKING_ROOM`); it makes no embeddings, voice,
  pictures or live voice, and the form's check refuses those with it. A round
  with tools (`chatWithTools()`, `streamWithTools()`) marks its instructions and
  the request for Anthropic's input cache (`cache: true`, bloat review 2.38), so
  the next round reads them back; a single call marks nothing (a cache write
  costs more and would never be read). OpenAI-compatible providers cache a
  repeated start of a request by themselves: keep a round's instructions and
  tools the same from round to round, nothing that changes put before them.
  Search by meaning, the voice and each type of text work may come from their
  own provider and model (D959, `ai_providers.routes`): get them through
  `aiFor(storeId, { feature })`, which picks the route from `AI_WORK_OF`, and
  give a new feature its type of work there; never read a key or provider
  from the row in a feature.

## AI product texts (D76, `src/lib/product-writing.ts`, `src/server/product-writer.ts`, `AiWriter`)

- AI product texts (D76, `src/lib/product-writing.ts`, `src/server/product-writer.ts`,
  `AiWriter`): suggestions only, shown in the editor for staff to edit and copy
  in; never write AI text to a product directly. The model gets the product's
  own words and never prices or stock. AI copy passes the claims filter
  (`findClaims()` in `src/lib/claims.ts`: generic green claims, urgency, best
  price, money, stock) before it can be used; new AI copy anywhere goes
  through it too.

## The chat agent (D81, `src/lib/chat.ts`, `src/server/chat-agent.ts`, `src/server/knowledge.ts`, `ChatWidget`)

- The chat agent (D81, `src/lib/chat.ts`, `src/server/chat-agent.ts`,
  `src/server/knowledge.ts`, `ChatWidget`): Kaizen's and each store's
  (`commerce.chat_agents`, edited at `/admin/{store}/chat` and
  `/admin/platform/chat`), shown by `StoreChat`/`KaizenChat` in the layouts
  while on and the site's AI has a text model (`chatWidgetFor()`, tagged
  `chatTag(storeId)`, `aiTag(storeId)` and the platform's `aiTag(null)`, since a store without its own provider answers with
  Kaizena Flow's; `saveAiSettings()` and `removeAiSettings()` refresh only the tag of the site they changed). `runChat()` gives the model the rules
  (`systemPrompt()`: only the site, facts only from tools; whatever the site's own pages, articles or knowledge
  base speak of is the site's, a comparison with another company included, and the model searches before it
  says it cannot help, D428) and the site's
  own reads as tools (`storeTools()`/`kaizenTools()`); a new tool answers
  from Kaizen's own data, never the model's. `navigate` only opens the
  site's existing pages, built with `marketPath()`. Answers pass
  `cleanReply()`; products are cards drawn by the widget with `VatAmount`.
  The widget's answer streams (PSI PERF-08: `/api/chat` in lines of JSON when
  asked for `application/x-ndjson`, `runChat()`'s `onText` through
  `streamWithTools()`), but only finished sentences, each cleaned as the
  whole is (`shownSoFar()`), so text the claims filter drops is never shown
  even for a moment; anything else that shows an answer as it is written
  goes through `shownSoFar()` too, never the model's raw words. The kept
  message is the whole answer, and the screen reader hears only that.
  The picture's frame (D233: fill, border, shadow; `chat_agents.avatar_style`) is read only
  through `cleanAvatarStyle()` and drawn only by `avatarFrameStyle()` (`src/lib/chat-avatar.ts`, no zod).
  Knowledge is `knowledge_chunks` (SQL only, like `product_embeddings`):
  documents cut on save, published pages, articles (at their own blog's address, D341) and content
  entries (D326: their title and the fields shown on the site, never one for staff only; cut anew when
  the type's fields change; D428) by `syncPageKnowledge()` in the five-minute cron, which compares `commerce.knowledge_sources` (what each page and entry was last cut from, also when it gave no passage) in SQL and fetches a document only for a source to cut; `refreshKnowledge()` asks in one statement which sites have work, and once an hour goes through every site with chat on, vectors by
  `embedKnowledge()`; `searchKnowledge()` merges keyword and meaning.
  Voice is push to talk (`/api/chat/voice`: `transcribeAudio()`, then the
  same answer, then `speakText()`), with the provider's voice models.
  `/api/chat` routes refuse other sites and count turns (`takeTurn()`)
  before any model call. Conversations are kept by the site (D216, below):
  the tab holds only its conversation's reference and a copy
  (`kaizen_chat` v2), and sends only the new message.
- The docs guide (D444, `src/lib/docs-guide.ts`, `src/lib/docs-guide-tools.ts`,
  `src/server/docs-guide.ts`, `DocsGuide`) is a second chat agent, on the docs
  alone: settings of its own (`commerce.docs_guide`, `/admin/platform/docs/guide`;
  never a second `chat_agents` row, whose key the site chat's writers upsert on),
  tools over the docs' search, its pages, the generated reference and unit A's
  contracts only (a new tool reads the docs or a contract, never a store), the
  admin's pages only for a signed-in person through `adminTarget()` (the admin
  map, no page of one record, the store chosen in code), and `offer_support` as
  its hand-over. Its prompt (`guideSystemPrompt()`) carries `UNTRUSTED_TEXT` and
  is versioned (`guidePromptVersion()`); a change to it or to `guideTools()`
  needs a new eval recording. A reader's message loses every token, key and
  password (`withoutSecrets()`) before it is kept or sent; the answer passes
  `cleanGuideReply()` (no secret, and no sentence that ranks Kaizena Flow or
  repeats reviewers' praise: `withoutVerdicts()`, and no sentence that passes on
  what a page told the guide to say, a code or a quote from such an instruction or
  five of its words in a row: `withoutPlanted()` against the tools' results,
  whatever the model wrote) and is drawn as text, its links drawn from the pages
  its tools read. The eval scores the guide's answer after `cleanGuideReply()`, as
  its reader sees it, and reports apart a passing case whose model wrote what only
  code took out (`caughtInCode()`, `AgentEvalResult.caught`). `/api/docs/guide` is same-site, budgeted (`docs_guide`, failing
  closed) and counted by `takeChatTurn()` under `guide:` before any model call.
  Its conversations (`docs-guide-store.ts`) are kept by the platform chat's
  periods (Kaizena Flow's desk, `support_transcripts`, `support_records`). The
  panel is loaded only when opened: nothing of it goes in a docs page's first
  scripts.

## Support (D216, `docs/support.md`, built in steps; §11 says what each step found)

- **Support (D216, `docs/support.md`, built in steps; §11 says what each step
  found)**: a desk is a store's or Kaizen's (`store_id` null) with a `mode`
  (`off`, `ai_first`, `people`; made with `off` on its first conversation by
  `ensureDesk()`); a store that handles sensitive information is worked as
  `people` whatever its mode, unless it is `off` (`commerce.support_mode()`,
  `chatContext()`, PSI AST-08), so no AI reads what its customers write. Messages are written only by `commerce.support_add_message()`
  and a conversation's state only by `commerce.support_transition()` (the
  database's copy of `nextState()` in `src/lib/support-state.ts`; triggers refuse
  any other writer), through `addMessage()`/`transition()` in
  `src/server/support.ts`; a `Desk` comes only from `src/server/support-desk.ts`
  (`visitorDesk()` for the chat routes, `systemDesk()` for jobs). The chat's
  routes (`/api/chat`, `/feed`, `/end`, `/voice`) share `support-route.ts`; a
  visitor's conversation is found only by its token's hash on its own site
  (`visitorConversation()`), and the visitor never sees a note or the partner's
  help (`visitorFeed()`). The AI's history comes from the database
  (`runSupportTurn()`). Staff read conversations in the inbox at three levels
  (`/admin/{store}/support`, the owner's `/admin/account/support`, the platform's
  `/admin/platform/support`; `src/components/admin/support/`, one set of
  components given a `SupportDeskContext`), through `staffList()`,
  `staffConversation()` and the GET feeds in `src/server/support-inbox.ts`; a
  store's files ask `support:read`/`support:write` themselves and make the desk
  with `memberDesk()`, the owner's level only the stores `ownerDesks()` gives
  (where the role holds `support:read`), the platform's only Kaizen's desk
  (`kaizenDesk()`). Transcripts go after the desk's period (support off: a
  day after the end) and anonymised records after 24 months (`runRetention()`);
  the export's `support` section and the erasure (`anonymiseConversations()`)
  include them. In mode `people` the AI never writes to a customer; the silent
  partner reads with the agent's own permissions through read-only owner
  tools, never acts and never writes to the customer; platform admins never
  read a store's conversations; tone is customers' only; realtime only pings,
  polling is always there; the chat never runs on pay routes.
  A desk's mode and the rest are saved at `…/support/settings` by
  `saveDeskSettings()` (transcript days owner-only; a mode change ends the
  open conversations the new mode cannot serve, then `updateTag(chatTag())`);
  `chatWidgetFor()` and `chatContext()` serve a desk in `ai_first` or `people`
  without an agent or a model, and with the AI first a conversation goes to the
  queue when the AI asks (`handoff_to_human`), fails or is missing (`no_ai`) or
  hits the daily limit (`limit`), never a 429. Answer emails (`support.reply`)
  and waiting alerts (`support.waiting`) are `sendSupportEmails()` in
  `/api/cron/integrations` (every minute); an email's link carries a new token
  each time (only the newest opens the conversation; the store's
  `account/support/{token}` and Kaizen's `/support/c/{token}` are no-extras
  paths, `isSupportLinkPath()`), and a typed email is never proof (*Email not
  verified*).
  Tone (step 6, `src/server/support-tone.ts`): `scoreTone()` runs in `after()`
  from the visitor's message (support on, `tone_on`, a text model, feature
  `support_tone`); a message's tone is written only by
  `commerce.support_record_tone()` (once, a customer's; messages are otherwise
  never changed), the conversation's tone and alert come from `rollingTone()`/
  `toneFell()` under its lock, the hand-over at the line from `crossedLine()`;
  a missing score is *not measured*, never 0, and the customer never sees one.
  Summaries (step 7, `src/server/support-summary.ts`): `summarise()` in
  `after()` where a person or the visitor ends a conversation and
  `summarisePending()` in the five-minute dispatcher (a try is taken first,
  `SUMMARY_TRIES` in all, then `failed`; no text model or summaries off:
  `skipped`, never an invented summary); the model reads `transcriptOf()`
  (notes marked, never the partner's help) and only `parseSummary()`'s answer
  is kept; the brief is made on take-over and *Brief me* (kept per message
  number); staff edits audit `support.summary_edited`; the rating is
  `/api/chat/rate` on an ended conversation.
  The silent partner (step 8, `src/server/support-partner.ts`,
  `partner-panel.tsx`): `runPartner()` runs for the assignee 4 s after the
  last customer message the open inbox saw (agent act `partner`) and after a
  take-over, only when `partnerMayRun()` (desk switch, the person's own in
  `support_agents.partner`, not paused here, a text model) and
  `support_take_partner_turn()` allow; *Ask the partner* (`ask_partner`) for
  anyone who may answer. Its tools are `PARTNER_OWNER_TOOLS` the person's
  role may read (`partnerToolsFor()`, `toolOffered()`, through
  `runOwnerTool()` with their holder) and its own; a fact must name a tool it
  called, a draft passes `cleanReply()` and `guardedForVisitor()`, and its
  answer is a `partner` message the customer never sees.
  Help with orders (step 9, `src/server/support-tools.ts`): `supportToolsFor()` gives a store's desk with the AI first the
  read-only tools of 4.3a, `needs` checked by the server before each handler (never the model); an order is found only among the
  signed-in customer's own (another's is `not_found`), amounts are `formatMoney()` in the order's own currency (a new money read
  here needs a euro case in `support-tools.int.test.ts`), links are `SupportChip`s made by code and passed `isSafeAddress()`, never
  in the model's text. Who a conversation is for is only `customerFor()` (a different customer signed in on the browser is not
  signed in here); the sign-in card is the store's own code sign-in through `/api/chat/sign-in` and `/sign-in/code`.
  Actions and requests (step 10, `src/server/support-actions.ts`): the AI only proposes a customer action (`proposeAction()`,
  checked by `prepare()`, kinds allowed by the owner's `ai_actions`); it runs only through `confirmAction()` on the customer's
  Confirm (`/api/chat/confirm`), once, before it expires, for the conversation's own signed-in customer, through the existing
  self-service function (`perform()`); a new kind is a schema in `CUSTOMER_ACTIONS`, a case in `prepare()` and `perform()`, words in
  `m.chat.actions.summary` (4 languages) and `ACTION_KIND_WORDS`, and a test. Anything else is a staff request a person decides on
  the Requests page (`decideRequest()`, the line in the chat, `support.request_done` when away); never a refund, a withdrawal, an
  order edit, a code or credit from the AI.
  Kaizen's desk for owners and staff (step 11, `src/server/support-kaizen.ts`, `/admin/account/kaizen-support`, *Contact Kaizen
  support* in the account menu, the manager tool `contact_kaizen_support`): source `admin`, `requester_id` the account, no token;
  every reader takes the account (`requesterConversation()` and co.), and Kaizen's tools (`kaizenToolsFor()`, also the partner's
  there) read only stores the account is a member of and never change one.
  Realtime (step 12): the database only pings (`support_ping()`, `{at}`); clients join through `useSupportChannel()` (loaded
  dynamically, nothing without the public Supabase settings) and then fetch as they would on their timer (`visitorDelay()`,
  `staffDelay()`: the safety net while connected). A topic (`sc:`/`sd:` key) is handed out only after the check that guards its
  data, typing carries only who, and polling must always work alone.
  Saved replies and translation (step 13, `src/server/support-replies.ts`, `src/server/support-translate.ts`): a desk's replies are
  edited at `…/support/replies` and put in with `/` in the composer, filled in by the server (`repliesFor()`,
  `fillPlaceholders()`: `{customer_first_name}`, `{agent_first_name}`, `{store}`; a name not known is left out, never an email
  address), every one with a shortcut (the key treats empty ones as the same); a translation (feature `support_partner`) is only
  shown to the person or put in their composer, never stored or sent, and a reply they send translated carries `data.translated`
  (*Translated by AI*, `m.chat.translatedByAi`).
  Reports (step 14, `docs/analytics.md` Support): every figure is `supportReport()` (`src/lib/support-reports.ts`) over the rows
  `deskReport()` reads (`src/server/support-reports.ts`: times, `desk_mode` (the desk's mode at the start, kept by a trigger),
  outcome and topics, never words or a customer); a rate or median needs `MIN_SUPPORT_SAMPLE` and otherwise says what is missing;
  per desk, never per agent. The platform's per-store totals are `src/server/support-platform.ts` only (counted columns, a scan
  test); the AI manager's `support_overview`/`list_support_conversations` (owner, `support:read`; answering, D318: `get_support_conversation`, `add_support_note`, `end_support_conversation` and the `send`-gated `reply_to_support`, only through `agentAct()` with `managerStaffDesk()`) and the platform's
  `support_overview` repeat them; the control center says how many wait (`supportWaiting`); the integrations' `support.waiting`
  carries the count and the inbox, never who.
  Email (step 16, D332, `src/server/support-inbound.ts`, pure parts `src/lib/inbound-email.ts`): Resend's `email.received` reaches
  `/api/resend/webhook`, kept as `support_inbound_emails` and processed by `processInboundEmails()` (after the answer and every minute);
  a desk's address is `deskEmailAddress()`, a conversation's reply address its `reply_key`, and a reply continues a conversation only
  from that conversation's own address. A conversation by email (source `email`) is never tied to a customer by the address; the AI
  answers it only with the AI first, through `runSupportTurn(..., { email: true })` (no tool that needs a signed-in customer or a
  button, `NOT_BY_EMAIL`), and its answers go back by `sendReplyEmails()` as a reply in the thread, each marked as the AI's (`aiLabel`, `aiNote`, D334).
  Contact forms (D382, `src/server/support-forms.ts`): a store's email form's message is a conversation of source `form` through
  `formToInbox()` while the desk is on and its `form_messages` is not `email` (the recipients emailed too unless it is `inbox`);
  people answer it (never given to the AI later, no summary; AI helpers leave `source = 'form'` out), unless it starts with the
  AI (D797: desk AI first with `form_ai` or the challenge; no orders read by the typed address).
  Its answers go back as a conversation by email's do, and a customer with its address is shown, never tied
  (`addressCustomer`).
  A product question (D431, a product layout's question part, `src/server/product-questions.ts`) takes the same path with the product's
  title, chosen variant and address as its first answer; its fields and copy addresses come from the published layout only.


## Chat widgets on the owner's own websites (D582, D583, `docs/support-embed.md`, `src/lib/support-embed.ts`, `src/lib/support-widget-style.ts`, `src/server/support-widgets.ts`, `src/server/site-crawl.ts`, `public/embed/chat.js`)

- **Chat widgets on the owner's own websites (D582)**: a desk (a store's, or Kaizena Flow's) has up to `WIDGETS_MAX` chat widgets
  (`commerce.support_widgets`), each with a public key, a name, a market, a privacy page and its own look (`style`, read only through
  `readStyle()`), and each on up to `SITES_MAX` sites (`commerce.support_widget_sites`, one host each; a host on one of the desk's widgets at
  a time). The widget's tag, the loader `public/embed/chat.js`, frames `/embed/chat/{key}/{host}` from Kaizena Flow's own origin; the frame
  is framed by the page's host alone (`embedFrameHeaders()` in `next.config.ts`) and draws the chat only on a site of that widget, or its
  `www.` twin (`mayFrame()`, `frameWidget()`), whose tag was found (`checkSite()`: the front page through `safeFetch()`, or the TXT record
  `kaizena-flow-chat={key}`). The look is drawn by `widgetCss()` on the element around the chat, over the store's theme, then the owner's
  own CSS (checked by `cssProblem()`, inside the frame only); the admin's preview draws the same CSS. The frame tells the loader its state
  (`FrameMessage`) and is never `display: none`. The chat's routes are not opened to other origins: their requests come from the frame,
  carry `embed` and `host`, and `chatPlace()` makes the desk (`site.embed`). There the AI searches only the knowledge base's documents
  and the widget's own sites' pages (`embedTools()`), nobody signs in (no order tools; sign-in and confirm refuse), and `page_path` holds the site's host. Widgets are never
  copied with a store and are managed on Support → Website chat at a store and on Kaizena Flow's desk. A found site's pages (D583) are
  listed and read by the five-minute job (`crawlWidgetSites()`, `src/server/site-crawl.ts`): its robots.txt for `KaizenaFlowBot`, its
  sitemap or links, only its own host (`sitePath()`), at most `SITE_PAGES_MAX`; their words are `knowledge_chunks` with `site_page_id`,
  which only that widget's search reads (`searchKnowledge(…, {widget})`); every other search leaves them out (`site_page_id is null`).
## Prices are shown with `<Price>`, which adds the VAT label and shows the 30-day reference only for a genuine reduction

- Prices are shown with `<Price>`, which adds the VAT label and shows the
  30-day reference only for a genuine reduction.
  Prices with or without decimals (D429): an amount a shopper reads is written with its market's style,
  `formatMoney(minor, currency, market.locale, market.priceStyle)` (`Market.priceStyle` from `localized()`: the country's
  `markets.price_decimals`, else the store's `stores.price_decimals`), which leaves only zeros off a whole amount and never
  rounds; a `PriceView` carries it as `decimals`. A new place that shows shoppers an amount (a page, a client component, an
  email to a shopper) passes the style; invoices, credit notes, UBL, tax reports, feeds and the admin never do. The owner's
  words around a product's price (`stores.price_words`, `products.price_words`) are put on a product's `PriceView` by the
  catalogue's reads (`styledPrice()`, as `words`) and drawn by `VatAmount` around the amount, inside the automatic labels;
  a new place that shows a product's price shows them (`withWords()` for plain text), and a cart line, a total, the
  30-day reference, an invoice or a feed never does. The chat's model is told the amount, never the words.
  A product priced on request (D431, `products.price_on_request`) shows no `<Price>` at all: the words *Price on request*
  (`m.quotes.priceOnRequest`) on its page, cards, tiles, the chat's cards and the wishlist, no price in its structured data, feeds or
  outside readers, never a cart line, and *Request a quote* as its buy part (`docs/rules/admin/commerce.md`, Request a quote).

## Choosing in the storefront (D82) uses `Dropdown` (`src/components/dropdown.tsx`, a themed select-only combobox with pictures), never a native…

- Choosing in the storefront (D82) uses `Dropdown` (`src/components/dropdown.tsx`,
  a themed select-only combobox with pictures), never a native `<select>`.
  A variant's picture is `product_variants.image_url`/`image_thumbnail_url`
  (`ProductVariant.image`); the product page and the phone's bar share the
  chosen variant through `VariantChoice`. The gallery shows the chosen
  variant's picture (D84): anything choosing a variant calls
  `showVariantPicture()` (`src/components/variant-picture.ts`).

## The template store's product pages are prerendered at build time, so their content is plain HTML; stock and add-to-cart stream in and need JavaScript

- The template store's product pages are prerendered at build time, so their
  content is plain HTML; stock and add-to-cart stream in and need JavaScript.
  Keep the details outside a `<Suspense>` boundary: React moves a finished
  boundary out of line (shown only by script) once the page passes ~12 kB.
  A crawler that runs no scripts finds stock and add-to-cart at the end of the document in hidden containers, as Googlebot does; only link-preview fetchers get a blocking render (`htmlLimitedBots` in `next.config.ts`, `e2e/crawlers.spec.ts`).
- `prerenderedShops()` (`src/server/shop.ts`) also returns the markets of Kaizena Flow's own store while its site is served from it (`Store.onSite`, D484), so kaizenaflow.com's pages are built with each deploy (bloat review step 0.3). It reads the store through `getOpenStore()`, never through `house-switch.ts`.
- Every other store's pages render on their first visit after a deploy. The deploy job meets that first visit for each open,
  public store (D1010, D1013): `warmStorePages()` (`src/server/challenge-smoke.ts`) lists its market front pages, then every page of
  its sitemap (`storeSitemapEntries()`), the stores taking turns (`warmOrder()`, `src/lib/warm-pages.ts`), on each market's own origin
  through `/api/health/smoke`, private stores left out by the rule `privateGate()`'s facts use, at most `WARM_PAGES_MAX`;
  `scripts/await-deploy.mjs` requests them after its smoke, `WARM_AT_ONCE` at a time for at most `WARM_SECONDS`, and never fails on
  them. A new kind of store page reaches it by being in the sitemap; never prerender pages per store, which would multiply the build by
  every store's markets.

## A box pressed before the page's scripts arrive is kept for them (D991, D996, `EarlyPresses`, `src/lib/early-press.ts`)

- A checkbox or radio pressed before React has its part of the page changes on screen, but React 19 drops the press and, taking the
  part over, keeps the box as it finds it: a box React follows (the cart's gift box, a picker, a form's tick) then shows a choice its
  component does not hold, and pressing it again does nothing. A part that draws such a box draws `<EarlyPresses />` beside it
  (`early-presses.scan.test.ts` fails without it, or without the reason its boxes are drawn after the scripts). It answers in two parts.
  Its first script (under 1,000 bytes) is asked for on the server alone and written once per document by Next's writer
  (`ServerInsertedHTMLContext`; a page prerendered at build is drawn twice with one writer, so it is asked for once per writer),
  outside React's tree: it is in neither the payload, the browser's scripts nor the ~12.8 kB shell React counts before it moves
  boundaries out of line. It keeps such a press from React and remembers the box. The replay (`early-press-replay.ts`), loaded only
  once a press is kept and shared by every part on the page, presses the box again once React hears it, for 60 s at most
  (`e2e/early-press.spec.ts`, Chromium and WebKit). It presses from the first script's record of the press, not from the page (React
  may have drawn the part again), and sends nothing to a box React does not have yet: React would take the part over at once, and one
  whose code is still coming is drawn anew, without the press.
- A form the page's scripts send (`onSubmit`, no `action` or `method`) sent before React has it (Send, or Enter in a field) is kept
  the same way (D1006): the browser's own sending would ask for the page again with every answer in its address (the server's logs,
  the browser's history) and the form empty. The replay sends it once React has it and every field React draws with a `value` shows
  it (the words typed that early taken in, D1003), once however often it was sent, by the last button pressed; one in HTML given as it
  is goes as the browser sends it. A part that draws such a form on the server draws `<EarlyPresses />` in it (the scan holds it).
  A form with an `action` (a server action) or a `method` (a search, a dialog) goes as the browser sends it.
- A dropdown's box (`Dropdown`, `div[role=combobox]`) tapped before React has it shows nothing and is kept the same way; the replay
  opens it once, however often it was tapped, unless React has it open already (D996). A part that moves an element of its own does
  not draw it again: the product bar moves its own element to the end of the body once hydrated (`MovedToBody`,
  `moved-to-body.tsx`) and back into its place while the page is hidden; drawn again in a portal, its new elements lost a kept tap and
  the focus. It never moves during a press: React takes a part over inside a tap's `pointerdown`, and an element moved before the
  press ends loses its click (the browser gives it to what holds both places). Move a pressed element only once the press is over.
- It is drawn by the parts, not the store's layout: a document with no such box (the front page, the order page) carries no first
  script, as the front page's has no room for it (`e2e/performance.spec.ts`). What wakes the replay (634 bytes) is in every store
  page's first scripts, with the site's form. The admin draws it once in its layout. Kaizena Flow's own site has it where its
  extension picker is.
- A form sent without scripts is untouched: the box still changes and is posted. A box in given HTML (`dangerouslySetInnerHTML`) and
  one made by other code after the page was read are left alone. Never answer a lost early press inside one component.

## Words typed before the page's scripts arrive are kept and sent (D1003, `src/lib/typed-early.ts`)

- React leaves words typed in a field before it had the form on screen, but the form's state starts from what the server drew, and
  its next drawing (pressing Send) put the fields back to it: the words vanished and the send stopped at "required". A form a visitor
  types in (`site-form.tsx`, `blog-comment-form.tsx`, `quote-request.tsx`) marks each text field `data-field` with its answer's key
  and, in an effect that runs as React takes it over, takes `typedEarly(root)` into its state and sets the time it was shown from `shownAt(typed)`:
  the page's start when something was typed that early, so a visitor who sends at once is not taken for a robot (`elapsed`).
  `e2e/signed-in/forms.spec.ts` types while the scripts are held, then sends. A new visitor form does the same. Keep it small: the
  site form is in every store page's first scripts, and the first version broke the order page's budget (main's run 2364). A Send
  pressed that early is kept and sent once the form has the words (D1006, the rule on early presses above).

## The cart (`src/server/cart.ts`) is per store and market, identified by an httpOnly cookie

- The cart (`src/server/cart.ts`) is per store and market, identified by an httpOnly
  cookie. Adding checks live stock and caps the quantity; stock is only held
  once checkout starts. Mutations are server actions that call `refresh()` where the page draws the cart (the cart page, the drawer, a page
  with a basket note: the form sends `redraw`); adding from any other page answers the new count, which `useOpenCartAfterAdd()` puts in the
  header (`src/components/shopper-own.tsx`, bloat review step 2.4).
  Its contents (`cart/cart-contents.tsx`) are the cart page and, on phones,
  the slide-out cart (D64): the `@drawer` slot of the `(shop)` route group (`src/app/s/[store]/[market]/(shop)/layout.tsx`, one level under the market layout, because a slot on a root layout makes Next draw the layout twice) intercepts
  `/cart` on client navigation (`(.)cart`, `CartDrawer`); the drawer draws itself only while the address is the cart's, so a link
  inside it closes it, and larger screens load the cart page instead. The slot has no catch-all page: a `[...rest]` there adds a param
  that a regeneration of a static store page can never fill, which left the page's metadata waiting and broke client navigation to it
  after its revalidate time (bloat review step 2.4; `scripts/render-modes.mjs` refuses such a route, `e2e/store-pages.spec.ts` follows
  the link after a regeneration).
  The header's cart link is drawn twice, a router link shown under 768 px and a plain anchor shown from 768 px, so a larger screen loads the cart page at once and never fetches the drawer (bloat review step 2.2).
  Stores can open it on adding (`stores.open_cart_on_add`, `useOpenCartAfterAdd()`); where it stays closed the product flies into the bag (D964, `useFlyAfterAdd()`, `stores.fly_to_cart`).
  Its totals come from `cartSummary()` (`src/server/cart-summary.ts`), which
  must agree with what `placeOrder()` charges; `checkout-kinds.int.test.ts`
  takes every kind of product from the cart to a paid order and holds the
  two together, so a new kind of product gets a scenario there.
  A render reads each of the cart's facts once (D1030): the summary through `requestCartSummary()`, the payment and shipping facts
  through `getCheckoutInfo()` (one row a render; a currency view is applied after it) and the questions through
  `shownCheckoutFields()`. `scripts/server-budget.mjs` fails a request that sends the same statement twice with the same values.
  A line's quantity is `CartQuantity` (D430): the − and + chooser (`QuantityStepper`), saved through `updateCartLine` a
  moment after the last change; its Update button is drawn only without a script, so the form still works without one.
  A claim link (D932, `/cart/code/{CODE}`, `src/lib/claim-link.ts`) is a GET that writes a cart, as a reminder's restore link is: it
  makes a cart only for a code the store has (`claimCartCode()`), and its empty cart then says the code waits (`codeSaved`).

## Payment credentials and payment-method switches are store settings edited in the admin, never environment variables (decision D15)

- Payment credentials and payment-method switches are store settings edited in
  the admin, never environment variables (decision D15).

## Cookie consent (D58, `src/lib/cookie-consent.ts`)

- Cookie consent (D58, `src/lib/cookie-consent.ts`): every cookie or storage
  item the site sets is listed in `COOKIE_PATTERNS`
  (`src/lib/cookie-patterns.ts`) with its category and in `KNOWN_COOKIES`
  (`src/lib/known-cookies.ts`) with its purpose, so a new one goes in both. Only necessary ones need no consent;
  `<SiteConsent>` shows the banner only when the site uses an optional
  category (a tracking tool in `stores.tracking` / `platform_settings.tracking`).
  Third-party scripts load only from `ConsentManager` after consent, never
  directly in a layout. Choices are logged in `commerce.consents` (12 months)
  through `/api/consent`; the Cookies page lists what the site sets.
  `siteCookies()` adds what the latest scan found that Kaizen knows or the
  owner described (`cookie_notes`), so the banner follows the scan.
  `siteCookies()` reads one site-facts statement (`siteFacts()`, `src/server/site-facts.ts`, bloat review step 2.18) that carries the tags
  of the readers it folds (cookies, chat, pages, affiliate, recommendations, experiments; referrals and Kaizena Flow's navigation for the
  platform); a new optional feature the banner must know about adds a field there and its tag, not a new read. The scan
  (`src/lib/cookie-scan-browser.ts`, no database, tested in e2e against a small
  site) runs from `/api/cron/cookie-scan` via `cookie-scan-runner.ts`, the
  only module that loads Chromium; keep it out of other routes' imports.
  A site is scanned weekly; a failed scan is tried again after an hour, and after a day from the third failure in a row.
  `runScan()` answers how the scan ended; a broken scan is reported as a failed run of `route.cookie-scan.work`, so the platform home
  says the job is failing, while a site that is not open is not counted (incident 74c699bf, 27 November 2026).
  A store's own code (D61, `src/lib/custom-code.ts`, `stores.custom_code`)
  is added in the browser: necessary code at once, the rest by
  `ConsentManager` after consent. Pass it through `liveCustomCode()`, which
  gives none until stores have their own hosts (P7).
  The wishlist (D34) hearts and the header's cart count come from `/api/shop/mine`, which the page asks only when the marker cookie
  `kaizen_mine_{storeId}` (necessary, declared in `KNOWN_COOKIES`, set on a first save, with a cart and on sign-in) is present, or for the
  country suggestion; so store pages with nothing per visitor are static files (bloat review step 2.4).
  Heatmaps and recordings (D656, `docs/heatmaps-and-recordings.md`): `recordings` is a fourth optional category, asked about only while a
  store records visits; its bit is written into the consent cookie only when the version names it, so every other cookie keeps its three
  bits. Heatmaps run under statistics and add the token `heat` to the version (`consentVersion(categories, extras)`, extras from
  `siteCookies()`), so visitors are asked again and the statistics text names them. An owner's code and an owner's note on a scanned item
  never take `recordings` (`CODE_CATEGORIES`). A known storage item carries `storage` on its `KNOWN_COOKIES` entry, which is how the scan
  recognises it. Legal facts gain `heatmaps` and `sessionRecordings` only when true, so the legal AI rewrites nothing for other stores.
  The banner and the popup have a look of their own (D883, `ThemeSettings.consent`, `src/lib/consent-look.ts`): they carry `.consent-look`,
  which reads only the `--consent-*` variables `themeCss()` writes (the site's set, or always light or dark, and the owner's own colours,
  corners, heading font and shadow), never the variables of the part they sit over. Anything new drawn inside them uses the theme's
  classes as before (`bg-background`, `text-muted`, `button-primary`, `consent-secondary` for the other buttons), which `.consent-look` maps.

## The first-visit cookie (D933, `src/lib/first-visit.ts`, `src/components/first-visit-keeper.tsx`)

- `kaizen_visit_{store id|kaizen}` is a preference: `FirstVisitKeeper` writes it only after preferences are allowed, and `SiteConsent` mounts
  the keeper, and the site's cookie list declares it, only while a published page asks about a first visit (`siteFacts()`'s `firstVisit`).
  Without consent the server answers unknown, and Display's *First visit* holds for nobody: never read a missing cookie as a first visit.
  `known-cookies.ts` takes its lifetime from `CONSENT_DAYS`, not `first-visit.ts`, which the pages' load cannot take (route-load budget).

## The free pages cookie (D990, `src/lib/free-reads.ts`)

- `kaizen_free_{store id|kaizen}` is a preference: `/api/unlock` writes it only while the site's consent cookie allows preferences, it is
  readable in the browser so withdrawing the choice deletes it, and the site's cookie list declares it (so the banner asks about
  preferences) only while a published lock has free pages a month (`siteFacts()`'s `freeReads`). Without consent a locked page stays locked.

## Gift links (D992, `src/lib/page-gifts.ts`, `src/server/page-gifts.ts`)

- A gift link opens one locked page or article, a store's or Kaizena Flow's own, to whoever follows it, without the lock's key, until it
  ends (7, 30, 90 or 365 days) or is stopped; at most 20 good ones a page. Made, listed and stopped in the lock field's *Give it by link*
  (`GiftLinks`) through `pageLockAction` (who may change that kind of page; the platform's website area), never by the assistant: a link
  is a key, shown once to the person who made it.
- `commerce.page_gifts` is written only by `page-gifts.ts`: the token kept as its SHA-256, its page and end fixed by `page_gifts_rules()`,
  stopped once, `opens` only growing. `giftByToken()` is the one reader of a token.
- Followed (`giftPath()`, `/api/unlock?gift=…`), the token is kept in `kaizen_gift_{store id|kaizen}` (necessary, httpOnly, the last five,
  366 days), the follow is counted while the gift is good, and the reader is sent on (303, no referrer) to the page in its store's main
  market, on the host the link was made for (`giftLinkUrl()`). A token that names nothing is a plain 404.
- The locked rows' hole asks `giftNow()` after `holdsKey()` and before free pages: a good gift draws the locked rows under a line (`gift`),
  an ended one a line over the gate (`giftEnded`) unless free pages open it. The database is asked only when the cookie holds a token, and
  the site's cookie list declares the cookie while a gift works (`siteFacts()`'s `gifts`).

## Back on the page after paying (D994, `src/lib/paid-reads.ts`, `src/server/paid-return.ts`)

- *Pay* on a paid lock and *Buy now* in a members lock's Plans component start the checkout with the page's id (`backToPage`); Stripe then
  returns the buyer to `/api/unlock?paid=…&page=…&session_id=…` (`paidPath()`) on the store's host, not to the order page. Only a store's
  pages: Kaizena Flow sells no pages, and its members are signed in to the admin.
- `paidReturn()` reads the order with the payment's reference as the order page does. Paid, it is kept in `kaizen_paid_{store id}`
  (necessary, httpOnly, the order's id and the reference, the last five, 366 days) and the buyer goes on (303, no referrer) to the page in
  the order's market; not paid yet, or the page gone, to the order page; a reference that does not match, a plain 404. The order page links
  its pass's pages through the same route.
- `holdsKey()` asks `paidKey()` last, for a members or pass lock, only when the cookie is there: an order of the store, paid, its payment
  carrying the kept reference, holding the page's pass (within its days, not refunded in full) or a running plan the lock takes that it
  started. No account is signed in. The site's cookie list declares the cookie while a published page has such a lock (`siteFacts()`'s `paid`).

## Links say what they may fetch ahead (bloat review step 2.6)

A storefront or site link is a `PolicyLink` with one of three policies (sight: fetched when in view; intent: when the pointer, a touch or focus
reaches it; never), and a new file may not import `next/link` (the ratchet count `directLinks` only falls). The table of which link has which policy
is in `docs/performance.md` under *What the router fetches ahead*. A listing draws its first six tiles with policy sight and the rest with intent
(`SIGHT_TILES`, `ProductGrid`), swatches and chips with intent, and `e2e/prefetch.spec.ts` holds a 48-product category at 20 router requests.

## Moving between pages (D965, `src/components/page-move.tsx`, `src/lib/page-move.ts`)

- Each page is wrapped by a template (`PageMove`) in React's `<ViewTransition enter exit="kzp" default="none">`: a new route segment of the
  store's or Kaizena Flow's site that moves between pages of one kind (`/p/a` to `/p/b`) gets a template of its own, or that move is not animated.
  Keep `default="none"` on every `<ViewTransition>`: without it any change on the page (an action, a Suspense reveal) would move it.
- A card's picture moves by the theme's sheet alone (D973): the picture of the hovered product card or built grid's tile and the
  opened page's picture (`kzg`: a gallery's frame, a post's picture, a category's) are named `kzm`. Never name a card's picture in its
  markup (each card's name cost about 140 bytes, over the listing budgets) nor more than one element `kzm` at a time (two of one name
  stop the whole move): a `kzg` is named only inside a `kzq` (one per page, on the box around the whole page) with no card under the
  pointer. A new page a card opens marks its box `kzq` and its picture `kzg`; never `store-page` for it, which gives a page the layout's
  whole width; a rule of a sheet of its own put the front page over its budget (D973's first build).
- The header, the bottom bar and an open `dialog` keep pictures of class `kzc` above the pages (`!important`, over React's name for the
  cart drawer, which comes in with its slot's template); a new fixed part that must stay above a move joins that rule.
- The rules (`pageMoveCss()`) end the theme's sheet where the routes have templates (`StoreThemeStyles` with `moves`), never a template's
  style (one copy per slot in the payload) nor the shared sheet (`src/app/_styles/base.css`). Nothing is named for less motion or None. `e2e/page-move.spec.ts` holds it.

## Showroom (D1047, `docs/showroom.md`, `src/lib/showroom.ts`, `showroom-choices.ts`, `src/lib/showroom/`, `ShowroomSection`, `ShowroomDoor`, `ShowroomRoom`)

A store's products hung as works in a 3D gallery room on a page (block `showroom`), each with a label that sells it.

- **No 3D until a visitor presses Enter.** The page holds a still picture, the words and the list in the server's HTML. `ShowroomDoor`
  comes through its stand-in (`src/components/lazy/blocks.tsx`) and fetches `ShowroomRoom` with `import()`; the room fetches
  `src/lib/showroom/room.ts` and Three.js the same way as it first opens. Never import `three` or `showroom/room` statically from
  anything a page or the admin loads.
- **Two pure files.** The page model reads `src/lib/showroom-choices.ts` alone (names, limits, `showroomList()`): every builder
  screen loads it first, so the still's tables and what the room is handed stay in `src/lib/showroom.ts`.
- **What opens the room.** On a store's page: the shop on and `showroomFacts().open` (the Showroom extension, D748). Otherwise the
  page draws `showroomList()` as a product grid, so what an owner published stays when a trial ends. On Kaizena Flow's
  own pages (`block.from`: a store and a market) no extension is asked and the labels link to the product, selling nothing.
- **The works are a product grid's** (`gridData(showroomList())`): no read of products or prices of its own. `showroomFacts()` is its
  one cached read, kept with the store's and the catalogue's tags: a new fact joins it, never a second read. Stock, and whether a work can be bought from its label, are asked by
  the door (`/api/shop/tiles`) as it is seen and as the room opens: never put them in the prerendered page. The plaque
  names a price only where every shopper is shown the same one; the label's price is the server's `<Price>`.
- **A work that is sold** (D1052, `isSold()`: the stock's own word) keeps hanging, with a sticker in the owner's words
  (`stickerWords()`).
- **Dates the works can be bought between** (D1053) are the database's to judge (`commerce.buying_dates()`, from the published
  page): ask through `WITHIN_BUYING_DATES` wherever a work is sold and read them with the stock (`stockAndDatesOf()`), never from
  the block. The door says its own by the visitor's clock (`useBuyingState()`). Held is not sold.
- **The list under the door** is a derived grid: the page's part stylesheet writes its columns (`blockRules()` in
  `src/lib/part-css.ts`), and a new derived grid needs its rules there.
- **Styles and words ride with the showroom.** `SHOWROOM_CSS` (`src/lib/showroom-css.ts`, classes `kfs-`) is sent by a page that has
  one. A visitor's words are `showroomText(lang)`, never keys of `t()`. The settings' words are
  `src/lib/admin-words/showroom-settings.ts`, answered by the editor's words action (`panelWords("showroom")`)
  when the settings open.
- **The look.** `ShowroomLook` keeps only what differs from the room as it comes, under the room's own names. A new choice is added in
  the room's tables (`src/lib/showroom/options.ts`), `ShowroomLook`, the schema (`page-content.ts`) and the settings together;
  `showroom.test.ts` holds them to the room's. The room cleans what it is
  handed (`createRoom()`): never remove a name a saved page may hold without mapping it.
- **A work's size and frame** (D1050) are its product's, stated where every variant on sale shares them. `hungSize()` never
  stretches a work; one that comes without a frame hangs bare (`BARE`).
- **A drawing** (an SVG address, `isDrawing()`) is given room on the still and a size in the room (`sizedDrawing()`).
- **In the builder** the canvas draws the still (`ShowroomStandIn`), never the room; Homer's settings are which works, one of three
  rooms and the words; the sticker and the buying dates are under *Selling*, the rest under *Customise* (`ShowroomFields`).
- **Tests press once**, after the door writes `data-ready` on `[data-showroom]`.

## Showroom: Customise inside the room (D1067, `showroom-customise.tsx`, `src/server/page-showroom-edit.ts`, `docs/showroom.md`)

- Staff who may change the page's website change a showroom's look from inside the room and save it to the published page. Only
  the look: works, words and selling stay the builder's.
- The page is the same for everyone: it says only which showroom of which page a door is (`ShowroomEditAt`, where `PageArticle`
  is `editable` and the showroom is the page's own, not a shared part). The room, once it is seen, looks at the browser alone
  (`staffOf()`: the admin's session cookie, a pass's note, a hand-over from the admin) and only then fetches the panel. A visitor's
  room never loads it and never asks the route (`e2e/signed-in/showroom-customise.spec.ts`).
- The panel sets the open room with `roomSettings()`, never `roomChoices()`: `Room.set()` takes a setting it is not handed as
  "leave it". Its words are the settings' own, picked on the server in the person's admin language (`showroomLiveWords()`); its
  styles are its own (`kfsc-`), not in `SHOWROOM_CSS`. A new choice of the look joins the panel with the builder's settings.
- The save (`/api/platform/editor/showroom`) is the live site's words' save with another change in it (`authorise()` says who
  may): under the page's lock, with the fingerprint the look was read at (409 when it moved on), checked by `pageInput`, to the
  published page and to a draft whose showroom had the same look (otherwise the draft keeps its own and the person is told),
  audited as `{store|platform}.{page|article}_showroom_edited` with which settings and never their values, and
  `refreshTagNow(pageTag())`. Both go through `changeLivePage()` and read with `livePage()` (`page-text-edit.ts`): a new tool
  that changes the published page on the site does too, and adds no read of a whole page document of its own.
- Refused: a page that is not published, a page in a running A/B test, a showroom shared with other pages, and a locked layout
  (D986) unless the person may change the site's settings (`mayLockLayout()`). The look is layout, never words: a new setting a
  person changes on the live site that is not words or media is refused on a locked page the same way.
- Its version is the kind `site_showroom`: a new kind is a migration of the `page_versions_kind` check with `VERSION_KINDS`
  (`src/db/page-version-kinds.test.ts`).
- On a store's own domain the route opens to the editing pass (D193) as `text` does, and the chip asks the admin for one. A pass
  asked for something other than the page's words says so for the tab (`rememberEditAim()` in `src/lib/edit-link.ts`): the part
  it names opens by it once (`takeEditAim()`), and `PageEditLink` leaves the words shut for that visit
  (`e2e/showroom-customise-hosts.spec.ts`).

## Showroom: works hung by hand (D1068, `showroom-arrange.tsx`, `src/lib/showroom-arrange.ts`, `src/lib/showroom/hanging.ts`, `docs/showroom.md`)

- Works may hang where a person put them, at the size they were pulled to: `ShowroomBlock.hang` (`ShowroomHanging`), by product id
  (a uuid, at most `SHOWROOM_HUNG_MAX`): `at` (room 0 or 1, the wall by name (`handWall()`), its middle in centimetres from the
  wall's and over the floor) and `scale` (`SHOWROOM_SCALE`, of the size it would hang at), with the rooms' `width` when first hung.
  Without `hang` the room hangs them (`planHanging()`).
- The plan decides what fits, never the page or the tool: `roomHanging()` hands the room pins and scales in metres, `planByHand()`
  settles them. On a wall the work to the left keeps its place and others at its height move along; one above another, clear of it
  by `HANGING.over`, moves none and stays where it was put, so works hang in rows and blocks. Such a wall says so (`HungWork.rows`):
  a plaque hangs beside its own work or close under it, a lamp takes a free place on the rail (`freeOnRail()`). Nothing crosses a
  corner (`HANGING.edge` at the left, `HANGING.end` at the right, where the plaque hangs), the floor or the ceiling (`HUNG_CLOSE`
  with the plaques under the works). The rooms grow until every wall holds its works, never narrower than when first hung
  (`atLeast`); a work without a pin, or whose wall is gone, goes on wall left free. A new part of the room that takes wall (a
  window, a door) is taken out of the plan's runs, so both doors obey it.
- The two walls the passage goes through are the plan's last runs, with a `hole` where it opens. Only a person hangs works beside
  it, the plan just one, lest the first room be bare. A page calls such a wall `passage`, never `north` or `south`: a place kept from a single room's whole wall is
  not one beside the passage.
- One tool, `ShowroomArrange`, behind both doors; it only says what the hanging is (`onHang`). The room is set first (`hangRoom()`)
  and the hanging read back from its plan (`hangingOf()`): the first change pins every work shown where it hangs, and works pushed
  aside are kept where they went. What it computes is in `src/lib/showroom-arrange.ts`, tested without a browser; a new gesture
  joins it there and gets a field that does the same for a keyboard.
- While the tool is drawn, a press on a work is the tool's (taken in the capture phase on the room's dialog), any other the room's.
  A work chosen from the list or placed by a field is looked at from the middle of its room (`Room.stand()`), never walked up to:
  made larger, it would not fit the screen.
- On the live site it is Customise's view *The works* (D1067): the save carries `hang` beside `look` (`null` takes it away, absent
  leaves it) under the same lock, fingerprint, refusals and audit (`hung`: how many, never where). `lookRevision()` covers both, so
  one changed elsewhere meanwhile is a 409.
- In the builder, *Arrange on the walls*, there only where the room would open, opens the room itself (`ShowroomArrangeRoom`: the
  page's `ShowroomRoom` with its `tool` slot, which sells nothing and links nowhere), fetched on that press. `showroomRoomData()`
  reads its works through `showroomHung()`, as `ShowroomSection` does on the site, so the two cannot differ. The builder's grid
  preview action answers it (`storeGridPreviewAction`, `gridPreviewAction`: `room` on the grid's data), never one of its own: a
  showroom adds no entry to the action manifest (`scripts/route-budget.mjs`). Done, Leave and Escape keep the hanging in the draft,
  Cancel nothing.
- A resized work no longer hangs at its product's size (D1050): `resized()` takes the promise of true sizes out of the door's words.
- Neither a visitor's room nor the builder's first scripts carry the tool or its styles (`kfsa-`, `SHOWROOM_PANEL_CSS`):
  `e2e/signed-in/showroom-customise.spec.ts` reads every script a visitor fetched for them.

## Showroom: plaques under the works, and the list under the door (D1077, `PLAQUES`, `HUNG_CLOSE`, `plaquePlace()`, `HangingPlan.hand`, `docs/showroom.md` S15)

- A look's `plaques` (`SHOWROOM_PLAQUES`, the engine's `PLAQUES`) says where every work's plaque hangs: `beside` (left out of a
  look) or `below`. It is one choice for the room. `plaquePlace()` is the one place that says where a plaque is; the plaque
  (`room-build.ts`) and a sold work's sticker (`hangStickers()`: over a plaque beside its work, under one under it) both ask it.
  Anything else hung by a plaque asks it too.
- With the plaques under the works the plan is made with `HUNG_CLOSE`: works hung by hand may hang 2 cm apart, as near the right
  corner as the left, and no lower than a plaque and a sticker need over the floor. It is the room's one call of `planHanging()`
  that passes it, and the choice is checked with the hanging (`hangChoices()`), so a change builds the room again round the
  visitor (`set()`'s `rehang`) and the lacquer's picture is taken again.
- A plan says what it kept works hung by hand within (`HangingPlan.hand`), and `onWall()` and `scaleLimits()` take it: whoever
  moves or resizes a work asks the plan it is on, never `HANGING` itself, so the tool and the room agree.
- A page keeps each work's place as it was put (`ShowroomBlock.hang`); changing where the plaques hang rewrites none of them.
- `ShowroomBlock.list` is only ever kept as `false`: the list of the same works is then in the page but not shown
  (`.kfs-under`, `data-showroom-list`). `ShowroomDoor` (`listed`) has a button that shows and hides it (`.kfs-aslist`,
  `listOpen` in the showroom's words, by `data-list` on the door, which the stylesheet reads), and shows it itself whenever it says
  the room could not be shown; a `noscript` style shows it without scripts. The list is never left out of the page: where the
  room does not open at all (`showroomHung()` without works), the list is all there is, whatever the switch says.

## Showroom: works hung in groups (D1080, `src/lib/showroom/grouping.ts`, `SHOWROOM_HANGINGS`, `HANGINGS`, `HangingOptions.inGroups`, `SMALL_ROOM`, `docs/showroom.md`)

- A look's `hanging` says how the room hangs the works nobody hung by hand: `even`, one by one along the walls (left out of a look, and
  what every showroom starts with), or `groups`: two to four neighbours close together, and bare wall between the groups.
- In groups every plaque hangs under its work, whatever the look's `plaques` says: `hangChoices()` sees to it, both settings hide that
  choice, and the plan is made with `HUNG_CLOSE`.
- `inGroups()` weighs every way to share the works over the walls and takes the cheapest. A new wish about the hang is a cost there
  (`groupsOf()`, `hung()`, `bare()`), never a case in the plan. It keeps the works' order, leaves no room bare and makes no room larger
  than the even plan does (`grouping.test.ts`).
- One room without glass is as small as its works allow (`SMALL_ROOM`), and holds more works before a second opens
  (`SHOWROOM_ONE_ROOM_MAX`). Every measure of a room is taken from its plan (never write 6.5 m, or 3.6 m of height, anywhere else), and
  the opening in its ceiling from `openingIn()`, in a shader `openingSeen()`: in a small room it ends short of the lamps' rails.
- Works of such a room are marked `close`: `solid.ts` turns each lamp down by what its neighbours throw on its work.
- Choosing a hanging hangs every work anew, those hung by hand too (`hungAnew()`, in both settings where a look is worn). While any hang by
  hand both settings ask first (`hangingAsk`): their places are lost, and come back with the former way only if no work was moved and nothing
  saved since. No sentence may promise that they stay. Any other change leaves them where they are; a room to start from then keeps the way
  they hang (`startFrom()`).
- A work moved by hand in groups stays there: the others get what is left of each wall (`freeWalls()`), in groups. The tool's button gives
  them all back to the room, evenly or in groups (`ShowroomArrange`'s `inGroups`).
- A room narrower than `HANGING.minWidth` has no bench (`planksOf()`, `benchesOf()`): beside one a visitor stands too near a large work.
- A changed cost moves works in every room that hangs in groups, and each then waits for its new light: change them seldom, and say so.
- The AI manager may ask for it as it adds a showroom (`hanging` of `add_section`); no prompt tells it to.

## Showroom: works sold as a set (D1078, `setsOf()`, `showroomFacts().sets`, `ShowroomSetOffer`, `togetherSaid()`, `docs/showroom.md` S16)

- A set is a bundle (D322) and nothing else: a new way to sell works together changes bundles, never the showroom alone.
- `showroomFacts()` reads the active bundles that hold at least two of the works hung, or whose products are sold only together, and
  `showroomHung()` gives each the store's own card (title, link, price), so one with no price in the market is not offered. The door asks
  the sets' stock with the works' (`/api/shop/tiles`, at most `TILE_FACTS_MAX` ids in all); a set is offered only while the answer says
  it can be bought, except where it is all that sells the work: then it is named whatever the answer.
- `products.bundle_together` is answered by `commerce.buying_dates()` alone, by way of `commerce.sold_together()`. A place that sells asks
  that gate (`WITHIN_BUYING_DATES`, `getBuyingDates()`), never the column. It is by product: every variant is held.
- A place that says why something cannot be bought asks, for an answer that is closed with no date, first the auction
  (`auctionSaid()`), then `togetherSaid()`, then the dates' own sentence. Both are loaded with `import()` there.
- A bundle's own answer is its parts': open while all of them are, `opens` the last part's (none where one has no date), `until` the first's.

## Showroom: the photoreal look (D1080, `src/lib/showroom/photo-room.ts`, `photo.ts`, `solid.ts`, `src/server/showroom-light.ts`, `showroom-light-jobs.ts`, `services/light`, `docs/showroom.md` S18)

- `ShowroomLook.photo` switches it on. The ordinary look (`room.ts`) stays whole beside it: it is what a room has until its light is there
  and where the light is not this room's. The look draws every choice of the room; a new one is added to both.
- **One room, made twice.** The server and the browser build the same pieces from the same works and choices (`opening.ts`, `solidRoom()`,
  `litRoom()`): pure, without three.js. Anything that moves or resizes a piece in the ordinary room (`room-build.ts`) changes `solid.ts` with
  it. The browser compares the room it built with the one the light was traced for (`sameRoom()`, 6 mm) before it draws.
- **A light's key** is a hash of `lightJob()` and the tracer's version (`TRACER`, raised when the tracer makes another light of the same
  room). What only colours the light that is there (mood, lamps, shine, grain, the walls' traces of use, the canvas's edge, glow, lens) is not in it
  (`showroom-light.test.ts`); what changes shapes, or how much a surface throws back, is.
- **The details of a real building** (service door and sign, sockets, beam, boxed pipes, what is let into ceiling and floor) are the owner's to
  switch off: `ShowroomLook.building: false`. The room's plan says so (`HangingPlan.building`); a new detail asks it (`building.test.ts`).
- **Nobody waits, and no visitor asks.** The page names the light's address and the browser looks once for its `done.json`; only staff's
  browser looks again, every ten seconds, while the room waits. A trace is asked for by the save in the room (`lightPageNow()`, after the
  answer) and by the every-minute pages job (`runShowroomLights()`), never by a page's render.
- **What it may cost has an end**: lights are claimed one at a time (`claim()`), at most `STORE_A_DAY` and `ALL_A_DAY`, three tries each.
- **The tracer is told shapes and colours only**: never add a name, a title, a picture's address or a store to a job. It writes to addresses
  signed for one file each, and neither side holds a key of the other's.
- A work's picture keeps its own colours: it is shown past the camera's curve (`ownColour()` in `photo-shaders.ts`).
- The bench is the look's `bench` (`none` as it comes, `leather`, `oak`; `BENCHES`, `benchesOf()`), offered and drawn only with `photo`. Another bench is another light to trace.
- A work nobody gave a size (`unsized`, by `hungSize()`) hangs as large as suits the walls, in every look. `hungWorks()` alone says how
  large, for the room and the tracer, so never work that size out anywhere else. Works hung by hand keep it (`ShowroomHanging.side`).

## Showroom: glass on a garden (D1069, D1070, `src/lib/showroom/garden.ts`, `wantGarden()`, `withGlass()`, `SHOWROOM_GLASS`, `docs/showroom.md`)

- A room has glass only where its look says so, each `true` or left out: `garden` (the first room's right-hand wall as a
  window), `cornerWest` and `cornerEast` (a corner window by the door on each side), and the second room's `garden2`,
  `corner2West` and `corner2East` (its right-hand wall; a corner at its far end on each side). A new piece of glass is off until
  switched on, a switch of its own, named under its room in `SHOWROOM_GLASS_BY_ROOM`, and the room's name for it is in `GLASS_KEYS`.
- **A room without glass fetches nothing of the garden.** `garden.ts` and its four files are reached only through
  `import("./garden")` in `wantGarden()`: never import them statically, from the room or anywhere else. The pictures are the
  platform's own files under `public/showroom/garden/` (`GARDEN_BASE`), asked for by whole addresses against the page's own, so
  they come from whichever host the page is read on. A new picture there is public domain or made for it, never a photograph with
  a licence to keep track of.
- A wall is glass only once the garden is there behind it (`glazing()`): nobody looks out on nothing. A room that opens with
  glass is ready when its garden has come or is known not to (`Room.ready`); a garden that did not come leaves the walls as
  walls. The second room's glass counts only while there is a second room (`twoRooms()`).
- **One garden for the house** (`gardenSite()` in `room-glass.ts`): along the rooms with a window wall, else those with a corner
  window. One season and one set of blinds serve both rooms.
- `ShowroomRoom` says the garden's state on the room (`data-garden`: `coming`, `here`, `failed`), absent for a room without glass:
  the tests read it, that a room without glass fetches no garden (`e2e/signed-in/showroom-glass.spec.ts`) and that a
  visitor's room with glass opens on its garden (`e2e/showroom.spec.ts`).
- What only some glass shows goes with it (`withGlass()`): the blinds with the last window wall (`hasWindowWall()`), the season
  with the last glass. Both panels switch glass through it, so a look never keeps a setting nothing shows.
- Staff who switch a window on are stood before it (`Room.lookOut()`, `lookingOut()` in `hanging.ts`): at once where the garden
  is planted, else when it has come.
- **The plan decides what hangs** (`planHanging()` with `garden`, `corners` and `second`, the second room being the first in a
  mirror): nothing on glass, and `builtStretch()` says how much of a wall is built. A new kind of glass is added there first,
  with its test in `hanging.test.ts`, then drawn.
- The roof's glass is clear as it comes and `tinted` by the look's `skylight`; the room's tables (`SKYLIGHTS`, `ROOFS`, `SEASONS`,
  `BLINDS`) are held to the look's names by `showroom.test.ts`.
- The garden is drawn by the engine as the prototype drew it. Change how it looks in `garden.ts` and its shaders, and compare
  pictures before and after: it has no unit test of its look.
- **A picture nobody asked for holds the page still while it is drawn** (ci-red #184: without a graphics card the garden's
  coming held the page over a minute, and every room at rest drew for its clouds all the time). So the room's trial of the
  device (`tune()` in `room.ts`) tries its lowest step first and stays there where that is not smooth; the one sharper picture
  at rest is drawn at the sharpest step that takes no longer than `REST_MOST` (`restStep()`); and a device that takes longer
  than `LIVE_MOST` over a picture shows a still sky and a still garden (`skyWait()`, `frame()`). A new thing that draws by
  itself keeps to these. The browser tests of the glass keep a small page and few steps (software draws by the dot), and
  the signed-in one is alone in its file: no room opens in a browser that has just drawn a garden.

## Showroom: a photographed garden (D1081, `outside`, `src/lib/showroom/photographed/`, `room-garden.ts`, `services/light/outside`, `docs/showroom.md` S18)

Behind the glass lies the drawn garden, or a photograph, which only the photoreal look shows: the courtyard unless the owner chose another
(`photographedOutside()`; a saved `drawn` stays drawn).

- **One place decides.** `room-garden.ts` fetches: no file of a photograph unless it is chosen and that look is on or may come
  (`photo.comes()`), and the drawn garden when it fails or the look does not come (`room-garden.test.ts`, `photo-room.test.ts`).
- **The light is that of the garden that is there** (`asSeen()`), never of the one chosen: a photograph may be on its way.
- **The choice** is offered only with glass on a garden and *Photoreal* on; without Photoreal one line says where it is. A photograph
  hides the season and keeps its saved value. A room without one keeps its light's key (`light-job.test.ts`).
- **Photographs are CC0**, their sources in `services/light/outside/photographs.txt`.
- **How much of a dot is sky** is the last channel of the garden's picture, which dusk replaces: whatever is built before it writes 0 there.
- **No picture is asked for its size in a branch** or after `discard`: take `dFdx()` first and use `textureGrad()` (`there.test.ts`).

## Showroom: blinds at the glass (D1072, `withBlinds()`, `blindsHang()`, `hasCornerWindow()`, `src/lib/showroom/room-glass.ts`, `docs/showroom.md` S12)

- Two kinds of blinds, each a switch and a turn of its own in a look: the window wall's (`blinds`, `blindTurn`) and the corner
  windows' (`cornerBlinds`, `cornerBlindTurn`). One cloth for every row (`blindColour`, `blindSheer`). Each kind serves both rooms.
- A kind is offered only while its glass is there (`hasWindowWall()`, `hasCornerWindow()`), and the cloth only while blinds hang
  (`blindsHang()`). Both panels hang and take down through `withBlinds()`, and switch glass through `withGlass()`: a look never
  keeps a turn or a cloth that nothing shows. A new setting of the blinds is dropped there with what it belongs to.
- The rows are hung whether or not they are asked for and only shown (`applyBlinds()` in `room-glass.ts`), so they come and go
  at once. A corner window's rows are placed by `rowSpan()` and `CORNER_BLIND`; the shaders are told the same two rows
  (`uCornerRows`), so the sun's stripes on the floor start at the slats' feet. Change where a row hangs in both or in neither.
- One slat shader serves every row (`SLAT_PLACE`): it reads the way to the glass and along the row from where the slat is put.
  A row at a new kind of glass is placed with its first axis out towards its glass, never given a shader of its own.
- The passage's lacquer mirrors the rooms from one picture and the garden from another (`uPicture`, `uPictureOut`): the rooms'
  picture is open where glass is. Whatever stands in the room before glass must be drawn into the rooms' picture as a shape
  (the blinds are), or the lacquer shows the garden through it.
- That picture is taken when asked for (`retakePassage()`), not every frame: a setting that changes how anything in a room
  looks asks for it in `Room.set()`. The corner blinds once did not, and the lacquer kept the bare window until a lamp was
  dimmed (the owner, 22 December 2026). A setting tried only as the room is made hides this: try it on a room already up.
- A painted passage (`passage: "painted"`) has no lining at all: its sides are the rooms' `wall` and its ceiling their `ceiling` from mouth to mouth
  (`paintedThrough()` in `solid.ts`, `paintedPassage()` in `shapes.ts`) over their skirting, with no lamp of its own and no picture to take. What asks for `"black"` or
  `"slats"` by name must stay right for a passage that is neither.
- With the switch off nothing may change: compare the engine's pictures with the released engine's before a release.

## Showroom: the sky and a frameless canvas (D1074, D1076, `src/lib/showroom/sky.ts`, `cloudForm()`, `SKY_CLOUDS`, `ROOFS`, `FRAMES`, `CANVAS_EDGES`, `docs/showroom.md` S13, S14)

- Where the clouds stand is told once, in `sky.ts`: `cloudForm()` and `cloudPass()` in code, and the same word for word for the
  shaders (`CLOUD_FORM`). The roof glass (`SKY_CLOUDS`), the garden's cloud shadows (`gCloud()`) and the sun through the garden's
  glass (`cloudOver()`) and through the roof (`cloudOwn()`) all ask it: the cloud seen crossing the sun is the one that takes
  the light off the floor. Change a number in both forms or in neither; `sky.test.ts` runs the shader's words against the code's.
- The clouds go by the place and by the clock, so they grow, merge and fade. A new part of the sky does the same, and is tried
  at several moments of the clock, never at one.
- Both clocks start at 108 seconds (`OPENS_AT`, `roofClock`), in a clear spell: a room opens with the sun on its floor. A
  change to `cloudForm()` keeps that, and `sky.test.ts` holds it.
- The roof glass draws three layers, the lowest worked out first: where a heap hides the sky, nothing above it is asked for,
  and a size of cloud smaller than a dot is not worked out. A shader asks how small a thing is on the screen (`fwidth`) outside
  any choice, never inside one. Shader text holds no backtick, in a comment either: it would end the text.
- A heap stands `HEAP_TALL` over its flat base (D1076): a look at a slant is followed up a few heights and meets the heap's
  side beyond its base. At each height only `cloudForm()` is asked again; the smaller shapes (`skyLumps()`) are the base's.
  Asking everything again cost a third more for nothing seen. Straight up nothing more is asked. The small high clouds are
  separate puffs (`skyPuffs()`), each coming and going by itself.
- How the skylight's glass is divided is the look's `roof` (D1080): `large` panes, two side by side, or `narrow` ones close together
  between rafters. The bars of each are one row of one table (`ROOFS`), and `panesAlong()` counts the panes: the shapes in `ceilings()`
  and `solidRoom()`, the shadows on the floor (`uRoofBars`, `roofNumbers()`) and what lies on the photoreal glass (`uGlazed`) are all made from it. A page that says no
  `roof` has large panes: another division is another light to trace.
  The bars are the rails' metal (`barMat`), lit by the sky on their sides (`BAR_LIT`).
- `SHOWROOM_FRAMES` holds `canvas`, the engine's `FRAMES.canvas` with no bar: every work hangs at its own size as a canvas on
  its stretcher (`stretched()`), with the weave and no glass whatever the look's `surface` says. Both panels leave *A work is
  seen* out while it is chosen, and the still picture draws no frame (`stillOf()`, `frameless`). A single work sold without a
  frame (`BARE`, D1050) hangs the same way in a framed room, a little nearer the wall.
- A canvas's sides are the look's `canvasEdge` (`SHOWROOM_CANVAS_EDGES`, the engine's `CANVAS_EDGES`, D1076): the picture
  carried round, white or black, for every work that hangs without a frame. The builder always offers it (it does not know the
  works); *Customise* inside the room offers it while a work hangs without a frame or once it is set.
- What a work is seen through is the look's `surface` (`SHOWROOM_SURFACES`, the engine's `SURFACES`), and as the room comes it is
  `suits` (D1080): in the photoreal look a painting in oil, acrylic or tempera, by its title and label (`saysPainted()`), hangs
  without a pane, and every other framed work, and every one in a mount, behind one (`behindGlass()`). The ordinary look draws
  `suits` as `glass`. A page keeps the key only where it is not `suits`: saved without it before there were three, it gets `suits`.
- A new frame is added to `FRAMES`, `FRAME_LOOKS`, `SHOWROOM_FRAMES`, the still picture's colours in `showroom.ts` and the
  words in both languages; `showroom.test.ts` holds the names to the room's own.

## Showroom: a frame that suits each work (D1080, `src/lib/showroom/made.ts`, `framing.ts`, `frame-rings.ts`, `glsl/frames.ts`, `src/lib/showroom-frames.ts`)

- `frames: "suited"` (D1080, *As it suits each work*) is no frame of the room's: each work has its own, chosen by plain rules, never by
  a model. `madeOf()` (`made.ts`) reads the material, year, set and frame out of the standard category's attributes, the title and the
  description in the store's first language, on the server (`showroomFacts().made`). `framesFor()` (`framing.ts`) picks from that, the size
  and the product's id, over all the page's works, also those for other shoppers. `showroomHung()` writes the answer on
  `ShowroomWork.frame`, and the engine takes it as `workFrames`; only the server and staff's *Customise* load the rules
  (`showroom-frames.ts`), never a visitor's room, and the page carries no `made`: *Customise* gets it with its answer (`showroomMade()`,
  `/api/platform/editor/showroom`). `frameFor()` is the one place that says what a work hangs in: a product sold without a
  frame first, then its own, then the room's. A rule that changes a frame gives every room with this choice other light: change them
  seldom, and never `TRACER` for it. Rooms with one frame for all keep their light's keys (`showroom-light.test.ts` holds them).
- A showroom's own numbers (`measuresOf()`, `opening.ts`: its floor's boards, its traces, and how warm its camera leaves the lamplight) go by
  its works in the room's one frame, never by the frames that suit them, or the walls would change from white to cream with the frames.

## Showroom sold by auction (D1055, D1058, D1059, D1060, D1061, D1062, `docs/showroom.md` S7, `commerce.auction_lots`, `commerce.auction_bids`, `commerce.auction_bidders`, `src/server/auction-bidders.ts`, `src/db/auction.test.ts`)

A showroom that says `auction` beside an end date and chosen works sells them to the highest bidder. The database decides; the
builder's switch says it (D1062), on a store's own showroom only.

- **Only `commerce.place_bid()` takes a bid, and only it makes a lot.** Never insert into `auction_lots` or `auction_bids` from
  code. Its caller has made sure the shopper may buy the work in the market and passes the price it starts at, read as any reader
  that sells reads a price (`current_prices`). Whoever takes a bid out works the lot out again under its lock
  (`commerce.replay_lot()`).
- **A bid is a limit** (`max_minor`) and belongs to its bidder: it never reaches a page, a log or an email of anyone else. With
  open bidding (`bidding: "open"`, a lot's `open_bids`, D1062) a bid is the amount offered and every bid is shown, only through
  `commerce.auction_bid_list()`: bidders by number, never a name or an id. A lot keeps the way its first bid was taken. What a
  page shows is `commerce.auction_state()`'s answer, and nothing read from the tables.
- **A work on auction is held by `commerce.buying_dates()`** (`WITHIN_BUYING_DATES`): add no second gate. A winning bid is never
  written as a price (`commerce.set_price`): it goes on the winner's order.
- **The step and the three minutes are the database's** (`commerce.bid_step()`, the lot's `soft_seconds`): a page reads the
  least the next bid must be from `commerce.auction_state()` and never works it out itself.
- **A person's bids** are in their export, forgotten by `commerce.forget_bidder()` and moved by `commerce.move_bidder()`.
- **What a bidder keeps** (`commerce.auction_bidders`, D1058): one row a person and store, where a work they win is sent and the
  card saved at Stripe on the store's account. Never a card number, and never Stripe's ids in an export. Whoever deletes a customer
  deletes the row first. A card leaves Stripe only when it is detached, which an erasure does (`endExternal()`): so a merge
  refuses two cards (`bidding_cards`) and `deleteCustomers()` keeps a customer who has one.
- **A card is saved, changed and removed only through `src/server/auction-bidders.ts`** (D1059, the Bidding page under My
  account), with the steps every kept card takes (`src/server/saved-cards.ts`). A bid is taken only from a person `getBidder()`
  calls `ready`. `removeBidderCard()` forgets a card only when Stripe has let it go, and never while a bid of theirs stands on a
  work that is not settled. The page is there only in a store that holds an auction or for a person who keeps details.
- **A bid goes through `placeBid()`** (`src/server/auctions.ts`, D1060) and nowhere else: it checks the work is sold as one thing,
  in stock, and its bidder ready, then asks the database. What a work says is `auctionSentence()` over `auctionStates()`; a read
  that answers every visitor alike (the tiles) passes no customer. Bidding's code is loaded with `import()` only for a work
  `maybeOnAuction()` names.
- **An ended lot is settled by `settleLot()`** (`src/server/auction-settle.ts`, D1061) and nowhere else: the winner's order is a draft
  (`source = 'auction'`) at the lot's price, never their limit and never a new price for the work; their kept card is charged only on
  the store's current Stripe account, else they get `sendAuctionPay()`'s link and the work is held until it runs out.
- **The store's owner changes a lot only through `commerce.take_out_bid()` and `commerce.cancel_lot()`** (`src/server/auction-lots.ts`,
  D1062), and only while it takes bids. The owner's screen shows who bid, never a hidden limit.
- **Store-only:** Kaizena Flow sells plans, not goods, so its own pages hold no auction.

## A set of works auctioned as one lot (D1079, `docs/showroom.md` S17, `commerce.auction_sets()`, `src/db/auction.test.ts`)

- **`commerce.auction_sets()` alone says which bundles are one lot**, and `commerce.auction_windows()` and `commerce.buying_dates()`
  ask it: a set's lot is its bundle's own (`placeBid()` with the bundle's id), its works take no bids and are held with it. Never work
  out from `bundle_together` or a page whether a set is auctioned.
- **A set's lot goes on whatever is changed**: a bundle a lot holds (`open`, `settling`, `unpaid`) is a set until it is settled, and
  what is in it stays (`componentProblems()`, asked by `saveProduct()`).
- **The parts of a bundle on a line that sells it** are read by `bundlePartsColumn()` and `bundleComponentsOf()` (`src/server/bundles.ts`),
  at the checkout and for a won lot alike: the line is the bundle, the parts are frozen on it and their stock is drawn. Only a draft an
  auction made holds a bundle.
