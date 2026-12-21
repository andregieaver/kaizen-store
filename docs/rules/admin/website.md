# Rules: The website, the builder and themes

Part of the admin's rules (`docs/rules/admin/README.md`), moved verbatim from `docs/rules/admin.md` on 31 October 2026 (PSI CODE-05).
CLAUDE.md names this file in its map; find a rule by searching for the path, component or table you change.

## Pages (`/admin/platform/pages` for Kaizen, `/admin/{store}/pages` for a store; decisions D42, D53)

- Pages (`/admin/platform/pages` for Kaizen, `/admin/{store}/pages` for a
  store; decisions D42, D53): one `PageEditor` and `PageBuilder` serve both.
  The route passes a `PageOwnerContext` (`src/components/admin/page-context.ts`:
  owner, addresses, reserved slugs, upload and bound server actions); the
  server functions in `pages.ts`, `saved-parts.ts` and `taxonomy.ts` take the
  owner (a store id, or null for Kaizen), and store actions call
  `requireMember`. Never import owner-specific actions into the builder.
  `PageEditor` holds the whole
  page (title, address, picture, search texts, search/AI switches, blocks)
  and sends it as JSON to the save action, checked by `pageInput`
  (`src/lib/page-content.ts`, shared with the browser). Content is rows
  (`ROW_LAYOUTS`) of columns of blocks (D43), edited in `PageBuilder`
  (`src/components/admin/page-builder.tsx`: sidebar tabs, a canvas that
  renders the page as the site does with hover tools per row, column and
  block (D44, rules in builder.css), dialogs, dnd-kit) through the pure
  edits in `src/lib/page-rows.ts`. Rows, columns and components saved to
  use again (D46) are in `commerce.saved_parts` (`src/server/saved-parts.ts`,
  checked by `savedPartInput`); the page gets copies (`copyRow()` etc.).
  A saved part, a page layout too, is edited on the builder's own canvas
  (*Edit on the canvas*, `src/lib/saved-part-canvas.ts`): its content
  stands in for the page's rows until it is saved back or left, the page's
  undo resting meanwhile; a column or component sits alone in a holder row
  that is never saved, and a row, column or component must stay one.
  A global one (D98, `src/lib/global-parts.ts`, `src/server/global-parts.ts`)
  is kept the same on every page using it: pages hold copies marked
  `global` (ids from `src/lib/part-ids.ts`, parts inside marked `local` are
  each page's own), and a change is written to every page by
  `spreadGlobals()`; the editor sends the globals it changed as
  `globalEdits`. Copy parts with `copyRow()` and co., which keep uses uses.
  Pages saved as a plain
  block list are read as one row (`upgradeLegacy`). Blocks are rich text
  (Tiptap JSON, cleaned by `cleanRichText()` and rendered by `<RichText>`
  as elements, never as HTML), an image with a caption (D47, uploaded
  with `ImageUploadButton`; drawn at its own size, never wider and never stretched, shrinking to a narrower column or a phone: `maxWidth` makes it narrower and `align` places it, D151; the size is worked out only by `imageDisplaySize()`, and the wrapper `blockBox()` draws is the picture-sized box, limited by the class `max-w-(--picture-width)`, never an inline width, so owner CSS and the replicator's rules can override it), a heading or a button (D49), or a content
  grid (D51: items from `gridData()` in `src/server/content-grid.ts`, shown
  by `ContentGridView`; on the site through `ContentGridSection`, in the
  canvas through the grid preview action), all rendered by
  `<PageBlockView>` (`src/components/page-block.tsx`) on the canvas and
  the site. The plain text fields of blocks (a heading, a button's words, a caption, tab and
  question titles, an icon list's lines, testimonials' quotes, a form's button and success text, a custom
  grid item's title, price text and button) may hold inline markup (`src/lib/inline-text.ts`,
  `<Inline>`): `span` (a class, which the page's CSS styles; also `<span="name">`), `strong`, `b`, `em`, `i`,
  `u`, `s`, `mark`, `small`, `sub`, `sup`, `br`, and `a` only where `links` is on (never inside a link or
  button), read into elements and never drawn as HTML; every other tag or attribute stays the text typed, a
  class is a plain name, a link goes through `isSafeAddress()`. A new place that draws such a text uses
  `<Inline>` (a product's or a page's own title does not), and a place that needs the words alone (search,
  excerpts, `aria-label`s, structured data, the checks) uses `inlinePlain()`. Rows, columns and blocks take optional settings (D47–D49:
  spacing, border, corners, shadow, id and classes, backgrounds (a colour,
  or a picture with a colour and blur over it, `PartBackground`; rows also
  a video, uploaded from the browser to the `page-videos` bucket with a
  still for its poster, `VideoUploadButton`, and drawn by `BackgroundVideo`,
  without controls, still for reduced motion; with none or a colour, which
  can be see-through, `backdropBlur` blurs what is behind, D86), widths,
  column links, text alignment, picture shape, size and position; `frameStyle()`; a row's
  padding is 20 px until set, `ROW_PADDING`/`rowSpacing()`, and the page
  adds no room at the sides, nor above or below a row with a background,
  `pageRoomClass()`), changed with `patchRow()`/`patchColumn()`/`patchBlock()` in
  settings panels with Content (Layout), Design, Motion and Visibility tabs (D631), and drawn by the
  shared helpers in `src/components/page-parts.tsx` (the canvas leaves out
  ids, classes and links). Copies drop a custom id the page already uses
  (`htmlIds()`). `savePage()` keeps a draft
  (`pages.draft`); publishing copies it to `pages.published`. A published
  page's address moves only on publish, and the database leaves a redirect
  (`page_redirects`). Publishing, unpublishing and deleting call
  `updateTag(pagesTag(owner))`. A store's published pages are at
  `/s/{store}/{market}/{slug}` (D54, `StorePageArticle`), linked from its
  menus by address (`{ kind: "page", slug }`), and one can be its front page
  (`stores.front_page_id`, chosen on its Pages list), and one its All
  products page at `/products` (D83, `stores.products_page_id`,
  `productsPageOf()`; its own address redirects there, and product pages'
  trail names it).
  A store's blog, search page and 404 page are chosen the same way (D112,
  `commerce.page_roles`, `pageForRole()`, `PAGE_ROLES` in `src/lib/page-roles.ts`:
  a new place is a role there, a route that draws `pageForRole()` with the
  standard page as its fallback, a starter in `starterPage()`, and its page's
  address left out of the sitemap); the *Search* block (`SearchSection`) draws
  the store's search in any store page. The working pages are roles too (D113:
  cart, checkout, order, account, sign_in, wishlist, subscription, deliveries,
  cookies): a route draws its page with `<RolePage role route>` (the standard
  page as children), and the page holds a *shop component* (`StorePartBlock`,
  `STORE_PARTS` in `src/lib/store-parts.ts`, drawn by its route's `*-parts.tsx`) that
  draws only on its own route (`GridPlace.route`), from the route's
  `*-section.tsx` (never inline in a `page.tsx`); a new working page is a role,
  a part, a section, a case in `*-parts.tsx` and a starter.
  The cart, checkout and order also come in pieces (D117, `STORE_PIECES`,
  `routeOfPart()`, each a `storePart` block): the section draws the whole from
  the same functions the pieces are (`cart-contents.tsx`, `checkout-section.tsx`,
  `order-section.tsx`), reading the cart, checkout or order once per request
  through `perRequest()`; a piece is bare and draws nothing when it has nothing
  to show, so a new one is a key in `STORE_PIECES`, a function in the section,
  a case in `*-parts.tsx` and a place in the starter, never a role.
  A product content grid with `filters` shows the
  listing's `ListingControls` over it on store pages, reading the address
  through `GridPlace.listing` (pass it where a route renders a store page);
  the filter dialog is `live` there and on the listing pages, not on search. A store's page is
  written in its main language with texts in its other languages over it
  (D55, `src/lib/page-translation.ts`: `mapTexts()` lists every text, so a
  new block's texts go there too; `localizePage()` on the site; the builder's
  `translate` mode). New stores get the template's published pages and front
  page (`clone_store()`, D56); store builders also offer Kaizen's saved parts
  as a read-only library (`library`). Articles (D57) are pages of type
  `article` at `/blog/{slug}`, edited under Blog with the same editor: the
  page functions, actions and `PageOwnerContext` take the type (a page
  unless said); the routes share views in each `pages/views.tsx` (the lists and
  categories) and `pages/editor-views.tsx` (new, edit, preview), kept apart
  so a list never imports `PageEditor` (a route loads every client component
  its modules import: the builder's 1.7 MB, PSI PERF-01). Previews (`preview-views.tsx`) and the categories screen
  (`terms-views.tsx`) are files of their own for the same reason, for stores and for the platform, and a sandbox preview imports
  `params.ts`, never `editor.tsx`: a route loads every client component its server modules import (bloat review step 0.10). On the
  site, `ArticleView` draws an article's header over its rows, with
  `articleJsonLd()`; `/blog` lists (Kaizen's in `(platform)/term-listing.tsx`,
  a store's in `blog/blog-listing.tsx`) are content grids of articles. New block kinds go in `PageBlock`, `pageInput`,
  `newBlock()`, `blockHasContent()`, `blockText()`, `PageBlockView`,
  `mapBlockTexts()` (its texts, with labels, which translating lists), the
  builder's palette (`BLOCK_TYPES`, labels, icon) and an entry in
  `BLOCK_EDITORS` (`src/components/admin/block-fields.tsx`, D91: its General
  and Style fields; the generic dialog adds font, spacing, frame and
  Advanced). Components made of items use `ItemsEditor`.
  The AI page studio (D92, Pages → Create with AI, `src/lib/page-ai.ts`,
  `src/server/page-ai.ts`, `PageStudio`) interviews, plans sections from
  `PATTERNS`, writes each section's words and builds the rows with
  `buildPage()`, saving a draft; pictures come after, as `picture` jobs
  of `commerce.page_ai_jobs` in the builder's name (`queueStudioPictures()`,
  run by `runPageJobs()` after the answer and every minute, PSI PERF-07;
  the studio only asks how they come along, `studioPictureStates()`, so the
  owner may leave), or one per request where that job does not work (a demo
  store or template, `store_is_active()` false), never a page waiting on a
  loop of its own; each from the picture model named in the AI settings (`generateImage()`,
  `ai_providers.image_model`, never a model in code; `makePicture()` keeps
  them in the media library). A new design goes in `PATTERNS` and
  `sectionRows()`; the model only chooses designs and fills words, links
  only to `SiteFacts.links`, and every text passes the claims filter.
  Forms (D93, `src/lib/forms.ts`, `src/server/forms.ts`, `SiteForm`): the
  email form and newsletter keep their `recipients` in the page, never in
  the browser (`publicForm()`, drawn on the site by `FormSection`); `/api/forms`
  finds the form in its owner's published pages and emails each recipient,
  never the visitor; sign-ups are confirmed by email first unless switched
  off (`/api/forms/confirm`). Anything else that copies a page for another
  owner drops recipients (`withoutRecipients()`, `clone_page_content()`).
- A published page is read by `publishedPageById()`, addresses and titles by `publishedPageIndex()`; `listPublishedPages()` is only for readers of every document (`pages-list.scan.test.ts`).

## The settings panel (D631, `SettingsTabs`)

Code: `src/components/admin/settings-panel-parts.tsx`, `src/lib/settings-memory.ts`, `src/lib/settings-summary.ts`, `src/lib/style-copy.ts`.

- Every row's, column's and component's settings are one structure, built by `partTabs()` and `chrome()` in the builder's `Dialogs`: a trail to the part's row and column (`PanelTrail`), its ⋯ menu (`PartMenu`: Copy style, Paste style, Duplicate, Delete), Save as and Done in the footer, and four tabs: Content (Layout for rows and columns), Design, Motion, Visibility. A new panel goes through `partTabs()`; never add a fifth tab or a field of one tab's question to another.
- Inside a tab: the few fields most owners need are open at the top; everything else is a `Fold` whose summary says its value
  while closed (`settings-summary.ts`), and Advanced is the last fold (Content: Take from field and the anchor; Design: classes).
  Design is always its own look, then the text fold (named for what it styles), Spacing, Border and shadow, Advanced; Motion is
  the effects, then the entrance's Timing; Visibility is a sentence of what it comes to (`VisibilitySentence`), the screens, who
  sees it, *When*, and a row's popup. A class from Advanced is for the owner's own CSS: a Tailwind name is not promised on the live site, whose
  sheet reads no admin code (bloat review step 2.11).
- The panel remembers, for as long as the builder is open, the tab last chosen, how far each kind of part's tab was scrolled and which folds are open (`SettingsMemoryProvider`, `useRememberedTab()`, `useRememberedScroll()`); a component just added opens on Content (`fresh`).
- Copy style takes a part's Design settings (`styleKeys()`: every part's spacing, frame, typography and classes, plus its kind's
  own, such as a button's look or a row's section style and background) and their values at the smaller sizes, never its content,
  link, motion, visibility or anchor; Paste style lays it only on a part of the same kind, through `patchPart()` so Undo takes it
  back. The copy is kept in the browser (`kaizen:copied-style`, read back through `readCopiedStyle()`), so it pastes on another
  page. A new kind-specific look setting is added to `KIND_KEYS` in `style-copy.ts`.
- The panel's words come when it first opens, not with the page (bloat review step 2.27, `src/lib/builder-panel-groups.ts`): the groups of
  `builder` and `blocks` that only the panel and what it draws read are the areas `builderPanel` and `blocksPanel`, and with `animation`
  and `backdrops` they are answered by the editor's `panelWords` action (`builderPanelTexts()`, `src/server/builder-panel-words.ts`; the
  store's, the platform's, the sandbox's and a theme's workspace's), asked when the builder is idle and drawn by `LaterWords` around
  `Dialogs`. A store page opened on a part (`?part=`) hands them with the page. A part inside the panel reads them with
  `useBuilderPanelText()`/`useBlocksPanelText()` or `useAdminText("builderPanel" | "blocksPanel")`; a part outside it (the canvas, the
  sidebars, the Theme tab) reads only `builder` and `blocks`, and a group it needs stays out of the panel's lists, which the types
  enforce (`AdminAreaMessages["builder"]` lacks the panel's groups). A new panel-only group goes in those lists, so it adds nothing to the
  builder's first words (`e2e/signed-in/admin-handed.baseline.json`).
- The spacing scale (D984, `src/lib/space-scale.ts`, `SpaceSteps`): its steps, XS to XXL, write their pixels, as a side typed by
  hand does; never store a step's name, which the site would then have to read. A step's pixels changed later change no page, only
  which step shows pressed.
- The scroll scrubber (D985, `src/lib/scroll-scrub.ts`, `scroll-scrubber.tsx`): it only scrolls the Motion tab's sample and the canvas,
  never moves a part itself, so a new scroll effect is scrubbed as the page plays it; it measures a part by the element its effect
  does not move.

## Copying another website's page (D150, `docs/page-replicator.md`, `src/lib/replicate*.ts` pure, `src/server/replicate*.ts`, `ReplicatePanel` on…

- Copying another website's page (D150, `docs/page-replicator.md`, `src/lib/replicate*.ts` pure, `src/server/replicate*.ts`,
  `ReplicatePanel` on `/admin/{store}/pages/ai`): a job in `commerce.page_replications` (one active per store; `COPY_RULES`
  `never`) is run in ticks by the open page (`tickReplication()`; routes under `pages/ai/replicate/`, which check
  `getMembership()` and `sameSite()`; the browser work is `src/lib/replicate-open.ts`, free of server-only modules so
  `e2e/replicate.spec.ts` runs it). The page is built only from what the browser measured (`buildReplica()`: rows, columns,
  blocks, and a style model of rules by part id, `renderStyles()` into the page's CSS, phone rules in one media query); a model
  never writes structure, text or CSS: it describes (`analyse()`) and proposes declarations on existing parts
  (`parsePatchPlan()`/`applyPatchPlan()`, only `cleanDecl()`'s properties and values), and the page's own words reach it as data
  between `<page-data>` markers. Every fetch from another site goes through `safeFetch()` and every address through
  `parseReplicaUrl()`/`isBlockedAddress()` (never a plain `fetch` of a person's address; `REPLICATE_ALLOW_PRIVATE` is for tests
  and ignored on Vercel). Chromium is loaded only by `src/server/browser.ts` (the cookie scan's and this): keep it out of other
  routes. The copy's preview page `/admin/account/replica/{job}?t=` is open to a token (`src/lib/replicate-token.ts`) for one
  job's draft only. The summary (`buildSummary()`) is written in code from facts and must not flatter. A new thing the builder
  cannot hold is a note in `buildReplica()` (so the summary says it), a new property a pass may set is in `PROPS` with its value
  kind, and a new kind of block the copy may use goes in `makeBlock()` with its own rules. A copy's picture is told to fill its
  measured box (`#id img{width:100%}`, a poster-only video included), never left to its own size, and `.rp.rp` sets
  `box-sizing:border-box`; the converter never sets a picture's `maxWidth` or `align`. AI usage is the feature `page_replica`. The
  report (`src/lib/replicate-report.ts`, `summary.report`, copied from the panel as Markdown) is the brief for improving it: a new
  gap is a finding in `findingsOf()` with evidence, the change and the files, and anything the converter leaves out goes through
  `drop()` so the report can name it. Every look at a page is one browser of its own, closed after, with a time limit (`looking()`
  in `src/lib/replicate-look.ts`, `LOOK`): on the server Chromium is one process, and a second page opened in a browser that had a
  first hung for good (found on kia.no); never reuse a browser across looks or call `page.evaluate` or `screenshot` outside
  `looking()`. Chromium needs its files traced for each route that launches it (`outputFileTracingIncludes` in `next.config.ts`:
  the cookie scan and the replicate tick route); a new route that calls `launchBrowser()` is added there.

## Custom grid items and the carousel (D155, `docs/content-grid-custom-items.md`, `src/lib/custom-grid.ts`, `src/lib/custom-picture.ts`,…

- Custom grid items and the carousel (D155, `docs/content-grid-custom-items.md`, `src/lib/custom-grid.ts`,
  `src/lib/custom-picture.ts`, `src/lib/grid-source.ts`, `src/lib/carousel-settings.ts`, `src/components/carousel.tsx`): a content
  grid's `custom` source holds the owner's items in the block (`items`, `CUSTOM_ITEMS_MAX` 60), answered by `gridData()` from the
  block itself. A custom item's price is plain text (`priceText`), never `<Price>` and never in structured data, sitemap,
  llms.txt, search, feeds, recommendations or the chat agent; words by AI pass `claimsInItem()`; a picture passes
  `custom-picture.ts` everywhere it is read or copied; a link is a menu link by slug. Every reader of `block.source.type` goes
  through `sourceTraits()` (`grid-source.ts`, a table keyed by every source, so a new source is a compile error) and is listed in
  `grid-source.test.ts`. A carousel's settings (`carousel?: CarouselSettings` on content grids and testimonials) keep autoplay
  safe by construction (off by default, never under reduced motion, stops on any interaction, a Pause button always), rewind uses
  the real tiles only, and the track must stay a scrolling row without JavaScript. A grid that lies still on computers but scrolls
  on phones is a carousel at Small only (D179: `display` per screen size in `at.sm`, `carouselOnPhonesOnly()` in
  `src/lib/responsive.ts`; old `carouselOn: "phones"` is upgraded on read): a grid from Medium up, its arrows hidden there. New
  words go in nb, sv, da and en. The replicator (D155 C, `src/lib/replicate-grid.ts`, `src/lib/replicate-watch.ts`,
  `scripts/replicate-calibrate.ts`) builds a grid of custom items only when every word and link of every card fits an item
  (otherwise columns, with the reason via `drop()`), keeps every item word a measured word (property-tested), reads script sliders
  from geometry with class names as hints only, drops clones, bounds the autoplay watch in time, tries a grid scoring under 60 %
  as columns in the same pass (`weakGrids()`, `columnsBeatGrid()`), and says plainly in the report what it did and could not do. A
  grid's tile is measured as a column of parts (`pictureFrameOf()`, `flowAt()`: the picture's panel, each part's `order` and the
  space above it, a badge by its corner), a grid is judged against columns only from the first pass on, and calibration measures
  stacked columns each from its own top. The calibration script launches Chromium and fetches pictures outside the app's routes
  and `safeFetch()`: it is a developer tool, never imported by the app. Rows kept as a picture (D164, `docs/page-replicator.md`,
  `src/lib/replicate-backdrop.ts`, `startBackdrops()`): the original is photographed twice (also with its glyphs not painted,
  `Opened.textless`), a row still under `BACKDROP_BELOW` after the page was corrected by measuring (two rounds) is rebuilt as that
  strip with its words placed over it (`BuildInput.backdrop`, `backdropKey(path, top)`), and `buildFitted()` makes a row
  picture-only (words hidden) when words over a picture would not fit the page's 50 KB CSS (`renderStyles().level`); never use it
  before the measuring has had its pass, never for a row that only drifted (`stretchMatch` with `copyY`), and keep the page's
  words as text in both forms. Phone nodes are found by `alignTrees()` when paths disagree (`PATHS_AGREE`). Rows kept as pictures
  are a trial (`backdropTrial`, `revertBackdrops()`): they stay only if the page, corrected by measuring once more, matches no
  worse than before (`BACKDROP_WORSE`), and they go back if the look at the rebuilt page fails; a look that fails is tried again
  once (`copyLookFailed()`, `lookTries`); the strip with its words (`plain`) is cut and kept only for a row that is only a picture
  (the library fills fast); a group of more than six cards is never tried as columns (`COLUMNS_MAX`).

## Redirects and the 404 report (wave 2, D168, `docs/wave-2-redirects.md`)

- **Redirects and the 404 report (wave 2, D168, `docs/wave-2-redirects.md`)**: an address that changes leaves a permanent
  redirect: pages and articles in `page_redirects` (D42, by the page's id), products, categories and tags in `commerce.redirects`
  (kinds `product`, `category`, `tag`, written only by the triggers `products_leave_redirect()`/`terms_leave_redirect()`, pointing
  at the thing so they never chain, deleted when a thing takes the address), and **manual** redirects (kind `manual`, written only
  by `src/server/redirects.ts`, `validateRedirect()` in `src/lib/redirects.ts` is the one check: market-relative exact paths in
  the normal form of `src/lib/redirect-path.ts`, case-insensitive, never from a live address or a working page, never to another
  website, loops refused by the service, the import plan and `commerce.redirects_no_loop()`, 100,000 a store). A redirect is
  looked up **only where a request would be a 404**, through `missOrRedirect()` (`src/server/redirect-resolve.ts`: a cached lookup
  tagged `redirectsTag(store)` with a `revalidate` of one second, because a dynamic miss streams with status 200 (section 10), 308
  or 404 before the first flush, a bounded lookup that follows up to 10 hops and treats a loop or a failure as a 404); the five
  store routes' `notFound()` and the catch-all `[market]/[...rest]` call it, and `src/proxy.ts` calls it for a path with **no
  market** of a store that sells in several countries (`storeRequestAnswer()`, `parseLegacyRequest()`; D181's `STORE_MATCHER` kept
  in step by a test): never add a redirect lookup to a path that can be a live page. The address answered (`locationIn()`, `locationBy()`)
  always starts at the root: on a store's own host its main market has no path, and a target of `/`, `/#part` or `/?q` was once an empty
  or relative `Location`, a loop (9 December 2026). Imports and exports of redirects are D165
  jobs (`redirect_import`, `redirect_export`, Shopify's `Redirect from` and `Redirect to`), never a second pipeline. A hit is
  counted by `countHit()` in `src/server/redirect-live.ts`, and a miss recorded by `recordNotFound()` in
  `src/server/not-found-record.ts`, the one caller of `record_not_found()` (leaf files the proxy imports, bloat review step 2.20). The 404
  report (`commerce.not_found_hits`, `record_not_found()`, `recordablePath()`) keeps the address, the day and counts only: never
  an IP, user agent, cookie, referrer or query string, never a working page's, a token's or a person's address (eight or more
  digits, spelled any way, are a number a person could own: `recordablePath()`); `pruneNotFound()` in the daily cron. Categories'
  and tags' SEO title and description are `terms.seo` per language (`termSeoFor()`, never another language's text), in the store
  translation worklist (scope `terms`) and in the sitemap (`listIndexedTerms()`, live addresses only). New tables are `never` in
  `COPY_RULES`; `terms.seo` is copied by `clone_store()` and `duplicate_store()`. **The old shop's links (D445 step 1,
  `src/lib/old-shop.ts` pure, `src/server/old-shop.ts`, Redirects → *Old shop*)**: an old shop's sitemap is read only through
  `safeFetch()` and kept only by `old-shop.ts` in `commerce.old_shops`; where each address leads is worked out on every view with
  `fateOf()` (the resolver's `followChain()`, never a request to the store), and its redirects are made only through
  `addRedirects()` (the one press, targets worked out again on the server from `sureTarget()`) and `redirectFromReport()`: never a
  write of `commerce.redirects` of its own. A new old-shop address shape is a case in `counterpartOf()` and `kindOfOldPath()` with
  its test.

## Versions compared and staging (wave 9 unit E, D358, `src/lib/version-compare.ts`, `src/server/site-staging.ts`)

- **Versions compared and staging (wave 9 unit E, D358, `src/lib/version-compare.ts`, looks in `src/lib/look-compare.ts` so the Design pages load no page schema, `src/server/site-staging.ts`)**: what
  differs between two Since D385 a staged page is a COPY (`site_staging_pages.content`, with `base`, what visitors saw when
  copied): the builder edits it at `?staging=1` only through `saveStagedPage()` (draft-only, the page's own draft untouched),
  and *Make live* refuses while a copy's live page changed since (`liveChanges()`) until `keepStagedCopy()`; a new way into a
  set's copy goes through `stagedCopy()`. Each save of a site's own CSS keeps a version (`commerce.css_versions`, written only by
  `keepCssVersion()` in `saveSiteCss()`'s transaction, the newest 50), read back into the CSS panel unsaved, so a new writer of a
  site's own CSS from the panel goes through `saveSiteCss()`.
  versions of a page or the look is only `compareVersions()`/`compareLooks()` (pure, words from facts), shown by `VersionDifferences` and the
  versions dialogs' *Compare*. A staging set is `commerce.site_stagings` (one open per store) and `site_staging_pages`, written only by
  `site-staging.ts` (Website → Staging): it chooses drafts of `STAGED_TYPES`, one installed theme and menu changes (kept as `menuInput`) to go
  live together, and *Make live* goes only through `savePage()`, `switchToInstall()` and `saveStoreMenu()`, each part refused or made on its own
  and the outcome kept; a new part a set may hold is staged as the store already holds it and made live through its own saver, never products,
  orders or customers.
- Editing together (D987, `src/server/page-presence.ts`): a save carries `base`, the newest version the editor read
  (`EditablePage.version`), and `savePage()` refuses it when a newer one was kept, so a new writer of a page people edit keeps a version
  or its change is not seen. Who has a page open is `page_editors`, written only by `notePresence()`.
- Editing live (D989, `src/lib/page-live.ts`, `src/components/admin/page-live.tsx`, `page-live-session.ts`, loaded only with someone else on the page): the shared draft changes only through
  `LiveDraft` (`see()` for a change made here, `hear()` for one sent, `rebase()` for undo); a new part kind that holds others names its
  lists in `listsOf()`, or what it holds is not shared. The channel's name comes only from `liveChannel()`, with the beat, for who may
  change the page; a part someone else holds is never changed here.

## Themes, one concept (D273, `docs/themes-unified.md`, `src/lib/theme-admin-paths.ts`)

- **Themes, one concept (D273, `docs/themes-unified.md`, `src/lib/theme-admin-paths.ts`)**: a person or an assistant
  reads *theme*, *preset* and *demo store*, never *design profile* or *store template* (`src/lib/theme-words.scan.test.ts` walks
  every string; code keeps `design_presets` and `starters`, and the admin map's `keywords` keep the old names for search). A theme
  has presets, all shown on the theme's own content (D275, below); what a new store starts with is only that content, worked out
  on the server by `contentForLook()` (the Standard store when the theme has none published), never a choice of its own:
  sign-up, *Create a store* and approving a request send a theme choice only. The platform's admin is one Themes page, a rail
  section of its own beneath Website since D285 (`THEMES_ADMIN`: the themes, the *Starting content* card with set-up, pictures and
  Publish, a theme's Content tab, a demo store's page at `demoStoreHref()`), and Kaizena Flow's own site's installed themes are
  Website → Design (`SITE_DESIGN`); the old addresses no longer redirect (removed in bloat review step 0.37). Build these links with that module, never
  by hand; no store template is made from the admin any more.
- **A theme's style guide (D976, `src/lib/style-guide.ts`, `StyleGuideCanvas`)**: Design's *Style guide* (a store's at
  `/settings/design/style-guide`, Kaizena Flow's at `/admin/platform/site-design/style-guide`) draws the live theme in its own look
  and downloads its tokens in the Design Tokens Community Group's format (`designTokens()`), the CSS variables one step away
  (`tokensCss()`). Tokens hold only what the theme says: a value the format cannot hold is left out, never guessed. Specimens are the
  page's own drawing (`PageArticle`), inert and hidden from screen readers; the values beside them are what the browser draws.

## Store templates (D175, D177, `docs/store-templates.md`, `src/lib/store-starters.ts`, `src/server/store-starters.ts`,…

- **Store templates (D175, D177, `docs/store-templates.md`, `src/lib/store-starters.ts`, `src/server/store-starters.ts`,
  `/admin/platform/themes/demo-stores/{id}`)**: starting points for new stores, called *starters* in code (never confuse them with
  D125's templates) and *demo stores* in the interface (D273). A starter is a real store marked `stores.starter` (never also
  `is_template`, never unmarked, only a store with no orders or customers becomes one), made by `createStarter()` from the default
  template and set up in the normal store admin, described by `commerce.store_starters`. D177 (`docs/store-templates.md` 4a,
  `src/lib/lifecycle.ts`): details are saved as a `draft` and reach owners on Publish; Publish (`publishStarter()`) freezes the
  working store with `commerce.freeze_starter()` (`clone_store()` into a hidden copy, `stores.starter_copy_of`,
  `published_store_id`; the copy it replaces is closed); unpublish, archive (`archived_at`, never published while archived) and
  restore; delete only while no store was made from it and no access request names it (the database refuses,
  `store_starters.used`/`.requested`), its stores closed and kept. What a new store is copied from is decided only by
  `commerce.starter_source(starter)` (a published, unarchived starter's frozen copy, its working store if published before D177
  and not since, else the template; anything else refused): `createStoreForOwner()` and `approve_access_request()` (the request's
  `starter_id`, from `contentForLook()` since D275; one no longer offered gives way to the template, said to the admin) call it,
  and a scan test fails for a `clone_store()` call that does not. A starter described by no `store_starters` row (a frozen copy, a
  design profile's workspace, a deleted template's store) is the platform's: `loadMembership()` honours no membership of it, and
  nothing lists it (filter `not s.starter or exists (… store_starters …)` where memberships are listed). A starter source adds
  `commerce.clone_starter_setup()` at the end of `clone_store()`: a new setting a template should carry goes there, never a
  secret, a person's data or a registration. A starter is not a real store: write `not (s.is_template or s.starter)` wherever a
  store must be a real business (`store-starters.scan.test.ts` lists every reader of `is_template` with its meaning);
  `store_is_active()` is false for it, `orders_store_open()` refuses its orders (`orders.store_starter`), `sendEmail()` holds back
  its shopper and sign-in emails, its storefront is `noindex` and not `indexable` (no sitemap, no llms.txt) with
  `m.starterNotice`, and the cart shows `m.starterCheckout` (`getCheckoutInfo().starter`). Every change to a demo store's details,
  order or publishing calls `updateTag(STARTERS_TAG)` (the theme cards and the theme store read the packs' published templates
  under it).

## Design profiles (D176, D177, `docs/design-profiles.md`, `src/lib/design-presets.ts`, `src/server/design-presets.ts`, `/admin/platform/themes`)

- **Design profiles (D176, D177, `docs/design-profiles.md`, `src/lib/design-presets.ts`, `src/server/design-presets.ts`,
  `/admin/platform/themes`)**: a store's look kept to use again and applied to any store, called *design presets* in code
  (`commerce.design_presets`; never "template" or "starter") and *themes* in the interface (D241, D273). A profile is a versioned
  snapshot (`designSnapshotSchema`, `v: 1`) of the look only (`LOOK_FIELDS`: the theme's settings, the chosen header, footer and
  standard product layout as rows with CSS, the site's CSS), never the brand or content (`BRAND_FIELDS`: name, `navigation` logos,
  business details, menus' links, pages, products); it is cleaned when taken by `snapshotLayout()` (field components out, menus by
  role, then `sanitizeTemplate()`), and has no `store_id` (outside `COPY_RULES`). D177 (`docs/design-profiles.md` 2a): made from a
  store or from scratch, each profile has a **workspace** (`design_presets.workspace_store_id`, a hidden starter store copied from
  the default template, described by no template) whose theme, header, footer, product page and CSS are edited only from
  `/admin/platform/themes/{id}/…` (`ThemeEditor`, `PageEditor` in `draftOnly` mode with the profile's own actions in
  `workspace-actions.ts`, each calling `requirePlatformAdmin()` and `workspaceOf()`; never a store's actions); writing a look into
  it goes through `writeWorkspaceLook()`, which shares `placeSnapshot()` with applying and records no use; `snapshot` is the
  published look (Publish takes `takeSnapshot(workspace, { drafts: true })`), details are a `draft` until Publish, "unpublished
  changes" is `designChanged()`; unpublish, archive, restore, and delete only while unused (`design_presets.used`/`.requested`;
  the workspace closed and kept). `applyDesignPreset()` is the only writer of a profile's look into a store
  (`design-presets.scan.test.ts`; the workspace's writer is its internal variant): it refuses a store that is not open or not the
  account's, a store the platform keeps (a frozen copy, a workspace), an archived profile and an unpublished one (a platform admin
  may try one on a store template), installs the fonts, copies pictures into the store's library as `applyTemplate()` does, checks
  pages with `pageInput`/`pageRulesProblem()`, and in one transaction keeps the look before (the live install put away in the
  theme library, D241, and `design_preset_uses.previous`, put back by `restoreDesignLook()`), makes new published header, footer
  and product layout pages with the store's own menus by role (`layoutForStore()`, never over its own pages) and chooses them, and
  writes the theme and CSS; callers refresh `designTags()`. Owners apply from Design settings (`website:write`), platform admins
  from `/admin/platform/stores/{store}`; creation and sign-up choose one, and its look's demo store is the store's content
  (`access_requests.design_preset_id`, D273), applied after the store is made in application code, a failure keeping the store.
  The public preview (`/admin/account/themes/{id}/preview`, `noindex`, inert, cached) draws a published profile on a published
  demo store (its frozen copy) through `layoutForStore()`, never by applying it; `as=admin&draft=1` draws the workspace's draft
  for platform admins. A new look setting is part of `ThemeSettings` (and so of the snapshot); anything else a profile should
  carry is a new snapshot version.

## Themes and the theme library (D241, `docs/theme-phase-1.md`, phase 1 of `docs/theme-store.md`)

- **Themes and the theme library (D241, `docs/theme-phase-1.md`, phase 1 of `docs/theme-store.md`)**: a design profile is
  a *theme* in the interface (code keeps `design_presets`); each Publish of a new look is a `design_preset_versions` row
  (append-only, written only in `publishDesign()`'s statement). A store's installed themes are `store_theme_installs` (one live by
  a unique index; every store gets its live *Custom* from `stores_first_install()`), written only by
  `src/server/theme-installs.ts` and `applyDesignPreset()` (`theme-installs.scan.test.ts`). The live install's look **is** the
  store's columns (`stores.theme`, `custom_css`, `header_id`, `footer_id`, `product_layout_id`), read as ever; a non-live install
  keeps it in `look`. Applying installs and makes live after `putAwayLive()` (no "Before …" saved theme); `switchToInstall()`
  swaps in one transaction, checking the kept look as it goes in (`writeLook()`); `restoreDesignLook()` switches back. A new
  writer of the look columns is listed in the scan test with what it writes and writes the live look only; a new place that keeps
  a library file's address in a look is covered by the installs' `look` in `mediaUses()`/`rewriteAddresses()`.
  `detachThemeValues()` (`src/lib/theme-detach.ts`) is the exact, pure page migration of the plan's 4.4, run only as a dry run
  (`detachDryRun()`) until phase 2.

## Section styles (D242, `docs/theme-phase-2.md` step 1, `src/lib/section-styles.ts`)

- **Section styles (D242, `docs/theme-phase-2.md` step 1, `src/lib/section-styles.ts`)**: a theme's `ThemeSettings.sectionStyles`
  are named sets of elements; a row names one (`PageRow.sectionStyle`, a name only) and `themedRows(rows, elements, sections)`
  lays the style's elements over the site's for it (`layerElement()`), the row's own settings winning, a missing name drawing as
  `plain`. Read both with `themeLayersFor(owner)`; a new reader that draws a store's rows passes the sections too. The core names
  are `CORE_SECTION_STYLES`, which every Kaizena theme defines.

## A page's derived columns (bloat review step 2.16, `src/db/schema.ts` pages)

- `commerce.pages` has three columns the database derives from `published` and nobody writes: `published_title`, `published_titles`
  (each language's title) and `remembered_modal`. Menus (`publishedPageNames()`), the page index and the consent banner
  (`usesRememberedModals()`) read them; a write that names one fails.

## Lists, grids and the feed read no document (bloat review step 2.17, `src/server/pages.ts`)

- Lists, pickers, grids, the static params and the feed read a page's list fields from columns and the index, never its document:
  the Pages and Articles lists `listPages()` (in SQL, a hundred a page with `countPages()` and `Pager`; the parsed compare only for
  a live page whose copies differ as stored), every page of a kind by title `pageTitles()`, the published ones `publishedPageIndex()`,
  a grid's and the feed's cards `pageCards()` and `articleCards()`. A document is opened to draw the page, to edit it, for a card with
  neither excerpt nor search description, and where every document's body is read (the sitemaps' pictures, llms.txt's words). A new
  statement that returns `draft` or `published` whole is named in `ratchet.baseline.json`: in `pageDocuments` with its reason when it
  may read many rows, in `pageDocumentsOneRow` when it reads one page (`ratchet.scan.test.ts`).

## Pages following the theme (D243, `docs/theme-phase-2.md` step 2, `src/server/theme-detach.ts`)

- **Pages following the theme (D243, `docs/theme-phase-2.md` step 2, `src/server/theme-detach.ts`)**: *Let pages follow the theme*
  on Design settings runs `detachThemeValues()` for real on a store's pages (drafts and published) through `runDetach()`, never
  automatically; each changed page's versions before and after are `page_theme_detaches` (only `undone_at` changes, once; kept 90
  days, `pruneThemeDetaches()`), and `undoDetach()` restores a version only while it is what the run left. Test versions, pages in
  a running or scheduled test, layout pages a non-live install chose and global parts are left alone; a new place where a page is
  drawn under another theme than the live one is left out of `candidates()` too.

## Trying a theme (D244, `docs/theme-phase-2.md` step 3)

- **Trying a theme (D244, `docs/theme-phase-2.md` step 3)**: an installed theme that is not live is customised at
  `/admin/{store}/settings/design/themes/{install}` (`saveInstallLook()` in `theme-installs.ts`, the live save's checks through
  `checkStoreTheme()`; never write an install's look elsewhere) and previewed at `…/preview` in the admin's `(print)` group
  (`installPreview()`, inert, `noindex`, per request; never on the storefront). Rows drawn in a theme other than the store's live
  one get it through `GridPlace.theme` (`themeLayersOf()`); a store's header, footer and product layout pass the store's they are
  drawn with. *What changes* is only `whatChanges()` (`src/lib/theme-changes.ts`): sentences from facts, never colours or taste.

## Theme updates (D245, `docs/theme-phase-2.md` step 4, `src/lib/theme-update.ts`)

- **Theme updates (D245, `docs/theme-phase-2.md` step 4, `src/lib/theme-update.ts`)**: an install keeps what it placed
  (`store_theme_installs.placed`), so an update (`updateThemeInstall()`, the five-minute job's `runThemeUpdates()` for installs
  with `follows_updates`) lays the new version under the owner's changes (`mergeSettings()`, `cssFate()`), replaces only a layout
  page they have not touched (`layoutFate()`; an edited one stays and the new one is a draft beside it), and keeps the look before
  in `theme_install_updates` for `undoThemeUpdate()`; a new writer of an install's look records `placed` too. *What's new* is only
  `whatsNew()`; a version never drops a core section style (`coreStylesRemoved()` in `publishDesign()`).

## Theme checks and launch themes (D246, `docs/theme-phase-2.md` step 5)

- **Theme checks and launch themes (D246, `docs/theme-phase-2.md` step 5)**: every version passes `themeCheck()`
  (`src/lib/theme-check.ts`, through `checkedSnapshot()` in `publishDesign()`; a blocking finding refuses Publish) and a theme's
  workspace always has the core section styles (`withCoreStyles()`). Kaizena Flow's own themes are `LAUNCH_THEMES`
  (`src/lib/launch-themes.ts`), brought in and updated only by `syncLaunchThemes()` by their `launch_key`: change one by raising
  its `version` with `notes`, and every one passes `themeCheck()` (`theme-check.test.ts`). `e2e/signed-in/theme-switch.spec.ts`
  switches through them all and back with no content changed; a new content field of a store goes in its fingerprint, and
  staff-only page tools carry `data-staff-tools`.

## The theme store (D247, `docs/theme-phase-3.md`, phase 3 of `docs/theme-store.md`)

- **The theme store (D247, `docs/theme-phase-3.md`, phase 3 of `docs/theme-store.md`)**: `/themes` and `/themes/{slug}` on Kaizena
  Flow's own site read only `themeStoreCards()`/`themeStorePage()` (`src/server/theme-store.ts`: published, unarchived, with an
  address and a readable snapshot; cached under `DESIGNS_TAG`, so anything changing a theme's listing or publishing refreshes it).
  A theme's address and listing are `design_presets.slug`/`listing`, written only by `saveThemeListing()` and `markLaunchTheme()`
  and read through `readListing()`; what a theme includes is only `themeFeatures()` of its published version, never typed in. A
  theme is free or premium (D286): its prices are read with the cards (`ThemeStoreCard.prices`, `cardPrice()`, `priceLine()`) and
  are the only price on the pages and in their structured data (`themeJsonLd()`'s `offers`). A theme's further pictures are
  `listing.pictures` (D250, at most `THEME_PICTURES_MAX`, checked by `readListing()`/`parseListing()`, kept through
  `markLaunchTheme()`), and one without a main picture is shared with `themeShareCard()` (`/themes/{slug}/og.png`). A card without
  a picture of its own shows the one made from its photograph (D264, `cardPicture()`), else its colours. **The Standard store is
  never in the theme store (D274)**: a theme's page shows, previews and photographs its looks only on its own published content
  (D275, `shownLooks()`: all or none; a theme without published content shows its colours and no preview), `showcaseStores()`
  gives a look on none no store, and `themeShotsFor()` reads only sets taken on a demo store (`s.starter`); a new place in the
  theme store that draws a look asks `shownLooks()` too. **A theme's page and its full-screen preview (D276)**: the page opens
  with `ThemePreviewStage` (the theme large, a computer and a phone scaled from their real widths over the look's photographs,
  presets as `SwatchDot`s in each look's own colours (`ThemeLook.swatch`: `swatchOf()`, the palette the look is shown in, its dark
  one only when it is always dark, `baseScheme()`, D280), *Use this theme* and *Preview* for the chosen look), keeps the look in
  the address only in the browser (`?preset=`, read by `useSearchParams()` under `<Suspense>`, written by `history.replaceState`),
  so the page stays prerendered, and folds the details under *Details*; the full-screen preview is `/themes/{slug}/preview`
  (`themePreviewPath()`, `previewView()`, `lookChoice()`), a root layout of its own (`src/app/(theme-preview)/`, no site chrome)
  whose bar's choices are links, over the public preview with `show` (`designPreviewPath(…, show)`). Its own host (D249,
  `src/lib/theme-host.ts`): with `NEXT_PUBLIC_THEMES_HOST` set the host serves it at its root (`themeHostRoutes()`), Kaizena
  Flow's `/themes` moves there and the try route stays; link inside it with `themeStorePath()`/`themeStoreUrl()` and to Kaizena
  Flow with `platformHref()`, never `/themes` by hand; the host is never a store's (`themes` is a reserved store
  address). **Trying a theme (D248)**: `installDesignPreset()` adds a theme to a store's library without going live (the same
  `placeDesign()` as applying, look in the install's row, store columns untouched); *Try it in your store* is `/themes/{slug}/try`
  (`themeTryLink()`, sign in and back) to `/admin/account/themes/try/{slug}` (`themeTryPath()`, stores where the person holds
  `website:write`, through the store's `installThemeAction`), and Design settings offers *Add to my themes*. A new way into a
  store's theme library goes through `installDesignPreset()`.

## Kaizena Flow's own site on themes (D251, `docs/theme-phase-4.md`)

- **Kaizena Flow's own site on themes (D251, `docs/theme-phase-4.md`)**: its installs are `platform_theme_installs` (one live,
  whose look is `platform_settings`' theme, fonts, CSS, header and footer, read as ever; a non-live one keeps `PlatformLook`),
  written only by `src/server/platform-theme-installs.ts` (`switchPlatformInstall()`, `removePlatformInstall()`,
  `putAwayPlatformLive()`) and `installPresetOnPlatform()`, which places a theme through the store's `placeSnapshot()` with a null
  owner (no product page); `/admin/platform/site-design` (Website → Design, D273). A new writer of the platform's look columns is
  listed in `theme-installs.scan.test.ts`. Step 2 (D252): a non-live install is previewed and customised at
  `/admin/platform/site-design/{install}` (`savePlatformInstallLook()`, checked by `checkPlatformTheme()`, fonts written into the
  look's `fonts` too; never write an install's look elsewhere) and `…/preview` in the `(print)` group (`platformInstallPreview()`,
  `whatChangesForPlatform()` in `src/server/platform-theme-preview.ts`); Kaizena Flow's header and footer drawn in a look other
  than the live one take its layers (`KaizenSiteHeader`/`KaizenSiteFooter` `theme`). Step 3 (D253): updates are
  `updatePlatformInstall()`, `undoPlatformThemeUpdate()`, `platformThemeUpdates()` and the five-minute job's
  `runPlatformThemeUpdates()` beside the store's in `design-presets.ts` (the only writer of `platform_theme_install_updates`),
  with `platform_theme_installs.follows_updates` (`setPlatformFollowsUpdates()`); Kaizena Flow's fonts count as its theme's
  settings in the merge, and a theme's product page is never placed.

## Theme presets (D256, `docs/theme-showcase.md`, `docs/theme-showcase-phase-1.md`)

- **Theme presets (D256, `docs/theme-showcase.md`, `docs/theme-showcase-phase-1.md`)**: *Presets* in the interface, **variations**
  in code (`commerce.design_variations`, `DesignSnapshot.variations`, `src/lib/design-variations.ts`,
  `src/server/design-variations.ts`; never "preset" alone, which `design_presets` (themes) took): up to five named looks over a
  theme besides its own (`VARIATIONS_MAX`), each a whole `{ base, settings }`, sharing the theme's header, footer, product page
  and CSS. They are drafted as rows (key fixed, `design_variations_rules()`) and published into the version, so a snapshot with
  presets is **version 2** (`snapshotAsStored()`: one without stays version 1, so its versions and key do not change;
  `parseDesignSnapshot()` reads a version 1 with none). A preset is placed, checked and previewed only as `variationSnapshot()`
  (the theme with the preset's settings), so `checkedDesign()` checks each, `placeDesign()`/`installPresetOnPlatform()` take its
  key (`variation`, kept on the install for good, `installTitle()` *Calm · Coast*),
  `updateThemeInstall()`/`updatePlatformInstall()` follow it through `installedLook()` (the theme's own look while a version lacks
  it, said by `presetLine()`), and the preview takes `preset={key}`. Every place that offers a theme offers each preset as a look
  of its own (`panelLooks()`, the platform's own themes, the try page, `ThemePreviewStage` on the theme page); a new one does too,
  sending `preset` read by `presetChoice()`.

## A theme's own content (D275, `docs/themes-content-and-demo-stores.md`; replaces D258's showcase per look)

- **A theme's own content (D275, `docs/themes-content-and-demo-stores.md`; replaces D258's showcase per look)**: every look of a
  theme is shown on one store template, the theme's own content (`store_starters.design_preset_id`, unique; a launch theme's is
  its content pack's template, `LaunchTheme.content`, linked by `linkLaunchContents()` from both syncs and migration
  `theme_content_launch`; another theme's is its own copy, made only by `giveThemeContent()`:
  `clone_store(starter_source(source))` of published content, never an owner's store, the copy it replaces archived), read only
  through `publishedContents()` (the theme store, `themeLooks(title, presets, content)`, the photographs, the design cards) and
  `contentForLook()` (new stores), and drawn by the preview when no demo store is named (`readPreview()`). It is edited in its own
  store admin from the theme's **Content** tab (`openThemeContentAction()` through `joinStarter()`), published by the theme's
  Publish when never published or changed since (`themeContentOf().changed`, `publishStarter()`, a refusal only noted) or
  by *Publish the content*, and is never listed among demo stores (`listStarters()`, `previewStarters()`, `listOfferedStarters()`
  leave a theme's own copy out). The listing's `pack`/`presetPacks` are no longer read or written; a preset is another look on the
  same content. Applying or switching a theme never brings its content. Launch themes' presets are `LaunchPreset`s in
  `LAUNCH_THEMES` (written by `writeLaunchVariations()` through `syncLaunchThemes()`, the listing by `launchListing()`); a new one
  is a fixed key and changes over the theme's settings, and passes `themeCheck()` without a contrast warning; no two launch themes
  share a content pack.

## Demo stores (D277, `docs/themes-content-and-demo-stores.md` section 4, `src/server/demo-stores.ts`, `src/lib/demo-stores.ts`)

- **Demo stores (D277, `docs/themes-content-and-demo-stores.md` section 4, `src/server/demo-stores.ts`,
  `src/lib/demo-stores.ts`)**: a store template of kind `demo` (`store_starters.kind`, fixed once made; starting content is
  `content`), a live store a platform admin makes at *New demo store* (`createDemoStore()`: published starting content or a
  theme's content copied by `clone_store(starter_source(…))`, then `applyDesignPreset()` with the look chosen) and customises in
  its own store admin. It is published as it stands (`publishDemoStore()`; `freeze_starter()` refuses one), never a new store's
  content (`starter_offered_source()` leaves it out; every reader that offers store templates, previews or requests asks
  `kind = 'content'`), and copied as it stands by `starter_source()` while open and not archived. The theme it wears is its live
  install, read by `liveDemosOf()` for *See it live* on the theme's page (`SeeItLive`, under `STARTERS_TAG`, a few minutes); never
  choose a demo store on a theme. Its look reaches the theme store only by a copy made once: `demoLookAsTheme()`,
  `demoLookAsPreset()` (only while `liveLookChanges()` finds its header, footer, product page and CSS as the theme placed them,
  never for a launch theme, `presetCheck()`) and `demoLookIntoNextVersion()`. Until the demo domain (step 4) its address is its
  store-domain one (`demoStoreAddress()`).

## Starting from a preset (D259, `docs/theme-showcase-phase-1.md` step 4)

- **Starting from a preset (D259, `docs/theme-showcase-phase-1.md` step 4)**: a design choice in a form is `{id}` or `{id}:{key}`
  (`designLookValue()`, read only by `designLookChoice()`; `designChoice()` is its id); a request keeps the preset only through
  `publishedVariation()` (a key the theme's published version has), and approval and `createStoreForOwner()` apply it through
  `applyChosenDesign()` (the theme's own look when the key is gone). Every form that offers themes offers their presets
  (`DesignCards`' looks, each with the pack template it starts from as `data-starter`), and a link that starts a store with a look
  is `themeStartLink()`.

## A new store's demo content (D260, `docs/theme-showcase-phase-1.md` step 4b, `src/server/demo-content.ts`, `src/lib/demo-content.ts`)

- **A new store's demo content (D260, `docs/theme-showcase-phase-1.md` step 4b, `src/server/demo-content.ts`,
  `src/lib/demo-content.ts`)**: what a store template brought is marked once, after the design is applied, by `markDemoContent()`
  (`commerce.store_demo_items`; only `approveAccessRequest()` and `createStoreForOwner()` call it, never a copy of an owner's own
  store); *Remove demo content* on Home is the owner's (`demo-actions.ts`) and `removeDemoContent()` the only remover: it archives
  products (never deletes them), deletes pages, articles and terms, cleans menus with `withoutItems()`/`linksToRemoved()`, and
  keeps anything changed since its mark (`updated_at`, or a custom field written after), chosen for a role, in an A/B test or
  still used, naming each. So a writer that changes a product, page or term on the owner's behalf sets its `updated_at`, and a new
  way a page or term can be used that deleting would break is a reason to keep it there. "Still demo" for a product is only
  `isDemoProduct()` (the setup wizard's count and button use it).

## A demo store's home page (D261, `docs/theme-showcase-phase-1.md` step 4c, `src/server/home-takes.ts`)

- **A demo store's home page (D261, `docs/theme-showcase-phase-1.md` step 4c, `src/server/home-takes.ts`)**: an existing store
  takes a published content pack's home page as its front page only through `takePackHome()` (copied as a template:
  `sanitizeTemplate()`, pictures copied into its library from the pack's own, checked by `pageInput`/`pageRulesProblem()`; page,
  front page and the `store_home_takes` row in one transaction) and puts its own back only through `undoHomeTake()` (the front
  page before unless another was chosen since; the copy deleted unless changed, given a place or in an A/B test). Offered on the
  Pages list (`DemoHomePages`, `website:write`), never on Design settings, which never changes a store's words.

## Theme photographs (D264, `docs/theme-showcase-phase-2.md` step 1)

- **Theme photographs (D264, `docs/theme-showcase-phase-2.md` step 1)**: every published theme's looks are photographed on their
  showcase stores at a computer's and a phone's width by the job `/api/cron/theme-shots` (every minute, `pg_cron`; its own route,
  in `outputFileTracingIncludes`; Chromium only through `src/server/theme-shot-runner.ts`, one browser per look within `SHOT_MS`),
  never in Publish's request. What is wanted is only `wantedShots()` (each look of the latest version on its theme's own content's
  frozen copy, else nothing, D274, D275), queued by `queueThemeShots()` (also after Publish, a listing's save and a store
  template's publish, `askForThemeShots()`), a unit at a time (`commerce.theme_shots`, claimed `for update skip locked`, three
  tries in a row, then a rest and another round by itself (D284, `SHOT_RESTS`, `afterFailedTry()`: a look photographed while the
  server was busy still gets its pictures, whoever made the theme), `failed` only after the last round until *Try again*, its
  problem with the browser's own words (`shotProblem()`); one look at a time across every run, D278: `claimThemeShot()` takes none
  while another is being photographed, under a lock of its own, since runs overlap and two browsers in one function run out of
  memory), photographed from the public preview with `embed=1` (`shootLook()`, which refuses a page without
  `[data-design-preview]`; a photograph of one flat colour, `pictureIsBlank()`, is a failed try and never kept, D279), cut by
  `shotFiles()` (full length and first screen as WebP; from a computer an 800 × 600 card and a 1200 × 630 JPEG share image) into
  `product-media` under `platform/theme-shots/`, never into the media library, and marked done only after its files are stored. A
  look's older set is set aside when a newer one is made, and set-aside units go with their files after a week
  (`pruneThemeShots()`). The theme store reads them only through `themeShotsFor()` (card: `cardPicture()`, share and structured
  data: `sharePicture()`, the stage's posters, the design cards); the theme's own pictures always win. Highlights (D265, step 2):
  a `highlights` unit per theme's own look, claimed only once its computer and phone are made, drawn by `composeHighlights()`
  (`devices`, `collage`, `closeup`, 1600 × 1000, frames and backdrop in the theme's colours drawn by code, no words in a picture)
  from the files read back and the computer's `detail` (the product part at twice the pixels); their words are
  `ThemeListing.highlights` (`readHighlightWords()`), a person's, or *Suggest words* (`suggestHighlightWords()`, feature
  `theme_highlights`, the theme's facts only, kept only through `checkedSuggestion()`: `findClaims()` and no superlatives, never
  saved until the person saves), the launch themes' in `LAUNCH_THEMES`; the theme page draws them with `themeHighlights()`. Own
  pictures (D266, step 3): a platform admin puts a picture of their own in a made one's place per slot (`OWN_SLOTS`: the share
  image and each highlight; the card is the main picture, the screens the listing's further pictures) only through
  `saveThemeOwnPicture()` (`ThemeListing.own`, read by `readOwnPictures()`, kept by `saveThemeListing()`, `markLaunchTheme()` and
  a launch sync, which keeps the main picture too); every reader of a made picture asks for the own one first, and `mediaUses()`
  counts all of a theme's pictures (`theme_listing`).

## Premium themes (D286, `docs/theme-prices.md`, `src/lib/theme-prices.ts`, `src/server/theme-prices.ts`)

- **Premium themes (D286, `docs/theme-prices.md`, `src/lib/theme-prices.ts`, `src/server/theme-prices.ts`)**: a theme is free (no
  row in `commerce.theme_prices`) or has a price per currency, without VAT, set only by `setThemePrices()` (the theme's *Price*
  card; `LaunchTheme.prices` when the sync first makes one). A store pays once and keeps it. What making a theme live costs a
  store is only `themeCharges()`/`themeCharge()` (`ThemeCharge`: free, owned, at opening, now), worded by
  `chargeLine()`/`chargeButton()`; the price a store pays is only `commerce.theme_price_for()`. Purchases
  (`commerce.theme_purchases`) are made only by the database (`commerce.theme_installs_charge()` after an install goes live;
  opening turns `owed` into `due`, `stores_open_theme_purchases()`), go only forward and are never deleted; on an open store a
  premium theme the store does not have goes live only when the transaction carries the agreed price, so a new way of making a
  theme live calls `setThemeCharge(tx, account, chargeToken(price))` (or `grant` for Kaizena Flow's own) before it, and a form
  that offers it sends the `charge` it showed. Store templates and stores that are not open are never charged. They are invoiced
  only by `chargeDueThemePurchases()` (Kaizena Flow's Stripe account, the store's account as customer, the plan's card or an
  invoice due in 14 days; `after()` and the five-minute job) and settled only by `applyThemeInvoiceEvent()` from the billing
  webhook (a referrer earns, `theme_invoice:`). Never take money for a theme anywhere else.

## Signature themes (D267, D269, D281, D287, `docs/signature-themes.md`; Orbit, Atelier, Arcade, Botanica, Kinetic, Meridian)

- **Signature themes (D267, D269, D281, D287, `docs/signature-themes.md`; Orbit, Atelier, Arcade, Botanica, Kinetic, Meridian)**:
  a launch theme marked `signature` is made from scratch: its own header, footer, product page and CSS
  (`src/lib/signature/{key}.ts`, its rows written with the blocks of `src/lib/signature/kit.ts`, shared helpers in
  `src/lib/theme-kit.ts`), and a content pack of its own whose home and about pages are designed for it (`ContentPack.design`,
  `PACK_DESIGNS` in `src/lib/pack-designs.ts`) and whose pictures are photographs the picture model makes from a photographer's
  brief (D270: `ContentPack.photos`, the pack's `look` as the shoot's direction, `packPhotoPrompt()`, at the model's highest
  quality, made by *Make the pictures*; a briefed slot is missing until its photograph is made, `slotMissing()`, and a sync never
  puts art back over one), with its art (`ContentPack.art`) standing in until then: drawn by code from a seed
  (`node scripts/theme-art.mjs {key}`, recipes in `scripts/theme-art/`, a developer tool), kept as WebP in
  `public/demo/themes/{key}/`, placed into the pack store's library once by `syncContentPacks()` (`PackDeps.storeArt` in tests).
  Every signature theme passes `signatureCheck()` (`src/lib/signature-themes.ts`: own layouts and CSS, search and cart in the
  header, title, price, gallery and buy in the product page's first row, the footer's legal parts, a brief and art for every
  picture, no claim in any word), so a new one adds its art, its pack and its layouts together. `dressSignaturePacks()` (called by
  both syncs) puts the theme on its demo store and recommends it there; never write a store's look another way. A path written in
  a store's rows (`/products`, `/category/x`, `/about`) is the store's own: `PageRowView` draws it under the market shown
  (`withStoreLinks()`, `src/lib/store-links.ts`), leaving `/s/…`, `/admin`, `/api`, `/themes`, files and other sites as written. A
  signature theme's designed rows are its sections (D272, `LaunchTheme.sections`, `src/lib/theme-sections.ts`): one function per
  theme writes them, with its demo store's words for its pages and `SECTION_WORDS` (words for any store) for the builder's Rows
  tab, where they are offered while the theme is live (by the live install's `launch_key`) and placed only through
  `placeThemeSection()` (`src/server/theme-sections.ts`: pictures copied into the owner's library, checked as a saved row,
  audited); a new section is a key, a name, a line and its picture's slot there, and a new place a page is built offers them
  through `PageOwnerContext.themeSections`. A component a signature theme needs is built for everyone, never as theme code.

## Templates (D125, `src/lib/templates.ts`, `src/lib/template-content.ts`, `src/server/templates.ts`, `TemplatesTab`/`TemplatesModal`)

- Templates (D125, `src/lib/templates.ts`, `src/lib/template-content.ts`, `src/server/templates.ts`,
  `TemplatesTab`/`TemplatesModal`): saved parts (D46) have `sharing` (`private`, `stores` = the account's other owned stores,
  `marketplace`), chosen by owners only (`setPartSharing()`, `createSavedPart`/`updateSavedPart` refuse a staff change); Kaizen's
  own parts (null store) are always `marketplace`, on by default, and stores switch templates on or off in
  `commerce.template_activations`. Who sees a template is only `visibleTo()`; a hidden one (`hidden_at`, platform admins at
  `/admin/platform/templates`) is in no list. Using is a copy: `applyTemplate()` sanitises (`sanitizeTemplate()`) and copies
  pictures into the using store's library, and the builder gives it fresh ids with its own copy functions. Never place another
  store's part without going through it, and a new block kind's foreign references (ids, links, files) go in `template-content.ts`
  too. Templates actions are bound in each `pages/context.ts` (`templates`). Kaizen's own builder (D236) offers Kaizen's own parts
  only (`listKaizenTemplates()`, `applyKaizenTemplate()`, `previewKaizenTemplate()`: null store, not hidden, always on, nothing
  copied), with `previewStore: null` (`templatePreviewPath(null, id)`, drawn in Kaizen's theme) and the builder's `own` mode (no
  sources, switches or sharing).

## Page layouts and preview (D127, `src/lib/page-layout.ts`, `src/lib/page-layout-apply.ts`, `previewTemplate()`, `TemplatePreviewDialog`,…

- Page layouts and preview (D127, `src/lib/page-layout.ts`, `src/lib/page-layout-apply.ts`, `previewTemplate()`,
  `TemplatePreviewDialog`, `SaveTemplateDialog`): a whole page's rows and CSS are a saved part of kind `page` (`PageLayout`, only for
  pages of its own `pageType`, never global), shared, switched on and moderated like the other templates; a new kind of saved-part
  content goes through `sanitizeTemplate()`/`mapTemplateMedia()` for every row it holds. Using one is `applyPageLayout()` (replace
  or add, never past the row and block caps). Every template can be previewed before it is switched on or used:
  `TemplateActions.previewStore` (a plain string: everything the server hands the builder must be serializable, so never a
  function that is not a server action) names the store for `templatePreviewPath()`, a chrome-free, inert page drawn by
  `PageDrawing` in the store's theme (`/admin/account/templates/s/{store}/{id}/preview`, `(print)` group, `previewTemplate()`
  behind the same `visibleTo()`); it never copies, saves or audits anything, so a new way to see a template must not use
  `applyTemplate()`.

## Motion (D128, `src/lib/motion.ts`, `src/lib/motion-attrs.ts`, `src/lib/motion-runtime.ts`, `src/app/motion.css`, `src/lib/motion-plan.ts`,…

- Motion (D128, `src/lib/motion.ts`, `src/lib/motion-attrs.ts`, `src/lib/motion-runtime.ts`, `src/app/motion.css`,
  `src/lib/motion-plan.ts`, `src/server/motion-ai.ts`): owners choose effects from curated lists (`ENTER_EFFECTS`,
  `HOVER_EFFECTS`, `SCROLL_EFFECTS`, `BACKGROUND_EFFECTS`, gradient backgrounds) stored as names on `PartBase.motion` and
  `backgroundMotion`; never let owner data become CSS or script. Render motion only through
  `partFx()`/`backgroundFx()`/`layerFx()` (attributes and `--fx-*` properties, in `PageRowView`, `SiteRows`, `PartBackground`, its
  layers (D534) and the builder's canvas preview); a new effect is an id in the catalogue, its CSS in `motion.css` (a test fails
  if an id has none), its case in `motion-attrs.ts` and in the runtime if it needs JS. Content must stay reachable without JS,
  with reduced motion and after the failsafe; the first flow row uses CSS only and never starts a picture transparent; only
  `transform`, `opacity`, `filter` and `clip-path` move. The runtime loads only where `pageUsesMotion()` says so. "Make my page
  cool": the model only picks catalogue and part ids, `cleanMotionPlan()` validates everything, the summary is built in code,
  `ruleBasedPlan()` is the no-AI fallback, and a plan is applied to the editor unsaved (`applyMotionPlan()` keeps the owner's own
  motion). An entrance's `delay` (0–10 s) and `duration` (0.1–5 s, over its speed; D179 phase 3) are milliseconds on it, edited in
  the Motion tab's Timing fold (`AnimationFields`, D631) and drawn as `--fx-delay`/`--fx-duration` (registered as not inherited);
  a plan never sets a duration. The `marble` gradient (*Marbled ink*) is lines of ink on water, worked out once in code
  (`src/lib/marble.ts`, the mathematics of marbling: drops, then a wavy stylus) and drawn as an inline SVG whose colours are
  the gradient's (`MarbleInk`, `src/components/marble-ink.tsx`, a lazy part of `lazy/blocks`: the server draws it, and only a page
  with one loads its script and its CSS, `MARBLE_CSS` in `src/lib/marble-css.ts`, a `<style>` React keeps once a page; the first colour
  is the water, the others the inks, and the contrast check holds text to the water alone); its flow is a slow drift, its path data
  held under `MARBLE_BYTES` (`src/lib/marble.test.ts`). The Motion tab's library words (`motion.terms` by their English, each hint in
  `motion.hints` by its list and name, `enter.blur-up`) are handed in no English, the library's own showing; `src/lib/motion-terms.test.ts`
  holds Norwegian to a word for each. A scroll path (D961, `docs/scroll-paths.md`, `effect: "path"`) moves, scales, fades, turns and blurs a part
  between two waypoints (`SCROLL_WAYPOINTS`, CSS scroll timeline ranges) and runs back as the page scrolls up, with an optional way
  out in a fourth animation slot (its CSS, `PATH_CSS`, rides only with pages that have a path); it decides how the part comes in,
  so `partFx()` draws no entrance beside it. Where CSS has no scroll timelines the runtime sets the waypoints as shares of the
  part's pass (`motion-waypoint-share.ts`); `scroll-path.test.ts`.
  More scroll effects (D962, `docs/scroll-effects.md`): `read` (text), `unveil`, `draw` (only on `DRAWN_BLOCKS`), `sideways` (rows) and
  a row's `motion.hold`. Their CSS, `MORE_CSS`, rides only with pages that need it (`hasMoreMotion()`); a row's outer box takes
  `rowRoll()`'s attributes in both renderers. A `draw` moves `stroke-dashoffset` on icons' strokes, the one paint property an effect may
  move. An article's reading bar (`READING_CSS`) is on unless its `readingBar` is `false`. The tab and its hints (`motion-hints.ts`)
  load where drawn (`lazy/builder-fields.tsx`).
  motion.css is linked only where `motionNeeds().css` says (D1021, `MotionSheet`): a new `data-fx-*` gets a page in `SOURCES`.

## Kaizen's plans on its own pages (D142, `src/lib/plan-offer.ts` pure, `src/server/public-plans.ts`, `PlansView`/`PlansSection`, block `plans`)

- Kaizen's plans on its own pages (D142, `src/lib/plan-offer.ts` pure, `src/server/public-plans.ts`, `PlansView`/`PlansSection`,
  block `plans`): cards and the comparison table read from `plans`, `plan_prices` and `plan_features` where the page is shown,
  cached under `PLANS_TAG`, which any new way of changing a plan, its prices or its features must `updateTag()`. On Kaizena Flow's
  pages and its own store's (D484) the block shows Kaizena Flow's plans; on any other store's page and article (never its header or
  footer, `plansProblem()`) it shows that store's own plans (D912: its plan products through `getStorePlans()`, cached with the
  catalogue, mapped to the same shape by `storePlansData()`, each card's button a form to the cart's `choosePlanAction()`, prices with
  VAT as the store shows them, no fee); the builder offers it there while Subscriptions is on, without a currency or button address.
  The visitor sees only what `getPublicPlans()` returns (no Stripe ids,
  no store counts); Kaizena Flow's prices are what stores pay it, shown without VAT. The block speaks the page's language (`place.lang`,
  D312): its words from `t(lang).plans`, amounts, fees and limits in the language's format (one of a kind in the singular,
  `limitNamesOne`), and each plan's line and each feature's category, name and description through `plansIn()` from
  `PLAN_WORDS_NB` (`src/lib/plan-words.nb.ts`), by the English they are written in; plan names are names. A text changed in the
  platform's admin shows in English until its Norwegian is written there; a migration that adds a feature adds its Norwegian too,
  or `src/db/plan-words.test.ts` fails. Since D481 the block can leave the decimals off whole amounts (`decimals: "hide_whole"`,
  never rounding a price with cents) and let visitors switch between monthly and yearly (`switcher`): both sets of cards are drawn
  and the radio chosen shows one by CSS (`data-plan-switch` in `_styles/base.css`), never a script; each set names its headings apart.
  The AI a plan includes is in euros and shown in the block's currency at the ECB's latest rate (`euroRates`), carried through
  `plansIn()`. Each card's *What's included* (its features) can be turned off (`included: false`, the owner, 11 December 2026), for a
  pricing table whose comparison table lists them: the cards keep their prices, fee, button and limits.

## Kaizena Flow's extensions on its own pages (D748 E8, `src/lib/extension-offer.ts` pure, `src/server/public-extensions.ts`, `ExtensionsView`/`ExtensionsSection`, block `extensions`)

- The Extensions block draws each extension on offer (its smallest size's price, the founding price while offered, what it includes,
  the plans that include it, sold on its own) and the bundles with what each saves, read where the page is shown through
  `getPublicExtensions()` (public data only), cached under `EXTENSIONS_TAG` and `PLANS_TAG`: every writer of the catalogue, plan grants
  or the founding offer refreshes it. An ended offer is left out by the cached read (read again within the hour it ends, by the
  database's clock), so the view reads no clock. Only Kaizena Flow's pages hold it (`pageRulesProblem()`); its words are
  `platformText(lang).extensions`, the catalogue's through `extensionsIn()` (`EXTENSION_WORDS_NB`, by the English); amounts exclude VAT.
- It has the Plans block's settings (the owner, 20 November 2026): which price leads (monthly with the yearly under it, one of them, or
  the visitors' switch, `IntervalSwitch` shared with the Plans block and CSS-only), whole amounts, one extension or bundle to recommend
  (`highlightId`, marked and with a filled button) and a comparison table (`extensionComparison()`: each extension shown in a row against
  each bundle shown and each plan that includes one). A card's price is chosen as `planCards()` chooses one; a bundle's saving is against
  its parts at the same interval, founding against founding. The visitor words it shares with the Plans block are `t(lang).plans`', so
  the storefront's messages budget holds.

## Kaizen's own front page, blog and 404 page (D143, `src/lib/platform-roles.ts`, `src/server/platform-roles.ts`, `commerce.platform_page_roles`,…

- Kaizen's own front page, blog and 404 page (D143, `src/lib/platform-roles.ts`, `src/server/platform-roles.ts`,
  `commerce.platform_page_roles`, `PagePlaceForm`, `PlatformPageView`): one of Kaizen's published pages is chosen for each at
  `/admin/platform/pages` (Special pages); `/`, `/blog` and the platform's `not-found.tsx` draw it through
  `platformPageForRole()`, the page's own address redirects to the place's, and anything listing Kaizen's pages by address
  (sitemap, llms.txt) leaves a page with a place out. A new place is a role in `PLATFORM_ROLES` with its copy and starter, the
  table's check, and its route; every change to a place or to pages `updateTag(PAGES_TAG)`.

## The plan comparison (D132, `src/lib/plan-features.ts`, `src/server/plan-features.ts`, `PlanFeatureTable`, `/admin/platform/plans/features`)

- The plan comparison (D132, `src/lib/plan-features.ts`, `src/server/plan-features.ts`, `PlanFeatureTable`,
  `/admin/platform/plans/features`): `commerce.plan_features` (rows grouped by `category`) and `plan_feature_grants` (a row: the
  plan includes the feature). It only describes what plans include; it enables nothing; while no shown plan includes anything, the
  pages leave the table out (`comparisonTable()`). A new feature of the product that belongs in a plan is added there (the editor,
  or a migration like the seed's), and one the platform takes away is removed there.

## Responsive editing (D179, `docs/responsive-editing.md`, phases 1 to 4 built)

- **Responsive editing (D179, `docs/responsive-editing.md`, phases 1 to 4 built)**: four screen sizes (`src/lib/breakpoints.ts`:
  Small, Medium from 768, Large from 1024, Extra large from 1280, `ThemeSettings.breakpoints`), a part's settings as its Extra
  large values with per-size overrides in `PartBase.at` (`lg`, `md`, `sm`, read only through `valueAt()` in
  `src/lib/responsive.ts`, larger to smaller) and `visibility.hideAt`; old one-off phone switches (`hideOnPhones`,
  `stackOnPhones`, `reverseOnMobile`, `sideBySide`, `carouselOn`, `GridColumns`, `TextAlignments`) are folded in by the schemas'
  upgrade on read and never written again. Settings that vary by size are written as CSS rules (`src/lib/part-css.ts`, drawn by
  `PartStyles`/`CanvasPartStyles`; media queries on the site, container queries on the canvas's `kz-page`), `:where()`-scoped so
  owner CSS and the replicator's `#id` rules still win; every part keeps its `kz-{id}` class. A new setting that can vary by size
  goes in `at`'s schema and the CSS writer, never inline; `e2e/responsive-parity.spec.ts` holds saved pages unchanged. The builder
  edits one size at a time (phase 2, `src/components/admin/responsive-edit.tsx`: responsive mode with its bar, Ctrl/Cmd+Shift+R,
  the canvas's `kz-page` at the size's width, owner CSS's width `@media` as `@container` there by `containerCss()`, hidden parts
  faded by `canvasHiddenCss()`): a field of such a setting has its device icon (`SizeMark`) and writes the size only through
  `setAt()`/`clearAt()` (shown with `viewAt()`/`sizeSource()`), and a part is hidden by size in its Visibility tab
  (`visibilityPatch()`, D631), never by a switch of its own. Text's look is `Typography` (phase 3, `src/lib/typography.ts`:
  family, weight, size with unit, line height, alignment, letter spacing, transform, decoration, style, variant, shadow) per kind
  of text in `PartBase.typography` and `at.*.typography`, drawn only by `typographyRules()` in the part stylesheet and edited by
  `TypographyFields` in every Design tab's text fold; old size, weight, font and text-alignment fields are folded in on read
  (`foldTypography()`); a new text of a block is a kind in `TEXT_FIELDS` with a role in `textRoles()` (its element marked
  `data-kz-text` where no selector names it), which `typography.test.ts` holds for every text. A component's own Tailwind
  breakpoints are `kzb-md-…`/`kzb-lg-…` classes (`BREAKPOINT_CLASSES`, drawn by `BreakpointSheet` once per document, in the layout's
  `StoreThemeStyles` (Kaizena Flow's pass `rowSizes`); an admin preview of site rows draws `PreviewBreakpoints`; the canvas has its own), never `sm:`/`md:`/`lg:` inside a block. Who sees a part (phase 4) is `visibility.show` (never, signed in, signed out,
  or conditions: rules pure and closed in `src/lib/visibility.ts`, OR between groups, AND within, at most 30 such parts a page):
  the site draws every row, column and block through `<VisiblePart>`, a `<Suspense>` hole that reads `visitorFacts()`
  (`src/server/visibility.ts`, each kind once per request through `perRequest()`, from the request and the store's own rows) and
  draws the part or nothing, so hidden words are never in the HTML, and what a page says about itself (`pageExcerpt()`, the chat's
  knowledge) reads only `publicRows()`; nothing is stored or set. Ids in rules are the store's own on save (`keepOwnRuleIds()`)
  and dropped by `sanitizeTemplate()`; the checkout's payment form and terms and the withdrawal link always show
  (`displayLocked()`). A part's schedule (D432) is *Show from* and *Show until* under *When* in every row's, column's and
  component's Visibility tab (`ScheduleFields`, D631): it reads and writes Display's own date condition only through
  `scheduleOf()`/`withSchedule()`, keeping every other condition, so Display and the canvas (*Scheduled*) say the same; never
  store a schedule anywhere else.

## Theme elements, content width and resizing (D182, `docs/theme-elements.md`)

- **Theme elements, content width and resizing (D182, `docs/theme-elements.md`)**: the builder's Theme tab edits
  `ThemeSettings.elements` (row, h1 to h6, p, list, button: Typography, spacing, frame, a row's colour, per size),
  `layout.maxWidth` (px, over Narrow/Normal/Wide) and the palette's body background, saved by `saveThemeTab()` and nothing else of
  the theme. The theme is laid under parts only when they are drawn (`themedRows()`, `layerUnder()`: a part's own setting wins at
  the sizes it sets it at; rich text's inner paragraphs, headings and lists are `themeInner`, written as `& .rich-text p`), never
  saved into a page: a new reader that draws a store's rows goes through `PageRowView` or `themedRows()`, and a new part's setting
  that a theme element can hold goes in `layerUnder()`. A row's own width is `contentMax` (px, per size in `at`), drawn by
  `rowWidthStyle()` as `--content-width` on the element with `max-w-(--content-width)`. Canvas resizing is `RowWidthHandles` and
  `ColumnDividers` (`row-resize.tsx`, arithmetic in `src/lib/resize.ts`), writing at the size edited through
  `setAt()`/`setColumnShares()`; a canvas row's frame is `rowFrame()`, so it is as wide as the site's. A part's settings open in
  `FloatingPanel` (`SettingsPanel` in the builder), never a modal `<dialog>`; a dialog opened from it is still modal. The Row
  element also says how wide rows are (D190: `ThemeElement.width` and `contentWidth`, as `PageRow`'s, the row's own choice winning
  also when it is `content` over a theme that spans the screen; laid under a row by `layerUnder()` like the rest, so the site and
  the canvas read the row as drawn; a row's fields show what it comes to through `ThemeRowWidths` and write its own only where
  that is not what it would be without it, `rowWidthPatch()`).
- **Sizes that scale with the screen (D970, `fluidSize()` and `FLUID` in `src/lib/part-styles.ts`)**: `PartBase.fluid` slides a
  part's margin, padding and text sizes from their Small to their Extra large values between 375 and 1,440 pixels, written at every
  size (values set at Medium and Large give way), through `spacingDeclAt()` and `fluidFont()` in `part-css.ts`; only px and rem
  slide. The CSS reads `var(--kz-vw, 1vw)`: the builder's canvas sets `--kz-vw` to its page's width in pixels (never `1cqi`, which a
  nested container would answer), and a new canvas or preview that draws parts at a width that is not the window's sets it too.
- **A picture per screen size and a focal point (D971, `pictureSizeAt()` and `picturesAtSchema` in `src/lib/part-styles.ts`,
  `pictureRules()` in `part-css.ts`, `PictureSizes` in `picture-sizes-fields.tsx`)**: a picture background's `image` and an
  `ImageBlock` carry `focus` (drawn as `object-position`, over a row's top or bottom) and `atSize` (a picture for `lg`, `md`, `sm`; a
  size without one takes the next larger size's). Every picture is drawn, marked `data-kz-pic`, and the part's rules hide all but the
  size's, so it follows the store's screen sizes and the canvas's container queries; with pictures by size all load lazily, so a
  hidden one is never fetched. A new reader of picture URLs (small copies, library, templates) reads `atSize` too.

## The Theme tab and the site (D195)

- **The Theme tab and the site (D195)**: what the Theme tab holds is kept by `saveThemeTab()`; the page editor's Save and Publish
  call the tab's save first when it has changes (`onThemeState`), and leaving with them unsaved asks. Inside a rich text the
  list's text rule also names `:is(ul, ol) p`, because Tiptap's list items hold paragraphs that the paragraph element would
  otherwise style. `e2e/theme-elements-live.spec.ts` compares the site to the theme for every kind of setting the tab edits; a new
  Theme-tab setting adds a line there.

## Themes on every row, rows that meet, shadows, sidebars and the rail (D262)

- **Themes on every row, rows that meet, shadows, sidebars and the rail (D262)**: `PageRowView` lays the site's theme under every
  row it draws, a store's or Kaizena Flow's own (`themeLayersFor(null)`), with a place's `theme` used as it is; a test drawing
  rows without one passes `place.theme` empty (`{ elements: undefined, sections: undefined }`), and a button shaped Pill or Square
  keeps its corners over the theme's radius. Two rows next to each other that both draw a box (background or border at every size,
  no modal, no visibility rule, not a replicator's `rp` row) meet: only `meetsAbove()`/`rowAbove()` (`src/lib/row-join.ts`) say
  so, for the site (the row takes back `ROW_GAP`) and the canvas alike. A shadow's CSS is only `shadowCss(shadow, shadowOpacity)`
  (`shadowOpacity` per size, with its shadow when themed). The builder's sidebars are dragged by `RailResizer` (`railTemplate()`,
  `useRailWidth()`), the rail's names are `<html data-rail="names">` from `railNamesScript()`; every browser key the admin keeps
  is in `KNOWN_COOKIES` (`staff: true`).

## Saved colours and gradients (D183, `docs/theme-elements.md`)

- **Saved colours and gradients (D183, `docs/theme-elements.md`)**: `ThemeSettings.library` (`src/lib/colour-library.ts`, `ColourLibraryProvider`, `SavedColours`, `SavedGradients`) is copied into a part when used, never referenced; kept only by `saveLibraryAction`. `Typography.gradient` is a text gradient (`typographyDecl()`, a rule that makes the element fit its words); `GradientBackground.opacity`/`overlay` are drawn by `GradientLayer`. A pixel field uses `PixelRange` beside its number field.

## Lines of columns in a row (D187)

- **Lines of columns in a row (D187)**: a row's columns can sit in several lines, one under another (Beaver Builder's column
  groups). `PageRow.layout` is the first line's layout and `moreLines` the layouts of the lines under it (at most `ROW_LINES_MAX`
  lines of `LINE_COLUMNS_MAX` columns, 6 and 6); `columns` stays one flat list, line after line, which `columnLines(row)` and
  `rowLayouts(row)` split (the last line takes what is left, and `pageInput` refuses a count that does not add up), so a row of
  one line is stored, drawn and styled exactly as before. Column order, layout and shares are per line, and every edit goes
  through the pure functions in `src/lib/page-rows.ts` (`moveColumnAt()`, `insertColumnAt()`, `addColumn()`, `setLineLayout()`,
  `setLineShares()`/`clearLineShares()`, `removeColumn()`, `duplicateColumn()`; `linesOf()`, `locateColumn()`), never by splicing
  `row.columns`: a column dropped among others, or moved from a line to another, makes each line it touches share its width evenly
  again (any share set by hand at any size is taken back; a reorder inside a line keeps them), a line left without a column goes,
  and a line holding six columns takes no more. The site, the canvas and the modal preview draw a row of several lines as a box
  per line inside the row's grid (`RowMarkup`, `PreviewRow`; `rowGridStyle()` in `src/lib/part-css.ts` makes the row a flex column
  and each line its own grid or stack, per screen size, the order rules per line). In the canvas a column dragged by its handle
  can be dropped between columns or on a *New line* strip above or below a line (`NewLineZone`, drawn only while a column is
  dragged; `columnSpot()` in `src/lib/builder-drop.ts`), and the sidebar's Rows tab has a *Column* tile, dragged into a row (`palette-column`) or pressed
  (`onAddColumn`), that adds an empty column and shares the line's width evenly again. The row's layout choice and the Size tab's
  shares act on the line of the column they are opened from (`ColumnDividers` per line). A new reader of a row's columns that
  cares about their lines asks `columnLines()`, never `ROW_LAYOUTS[row.layout]` alone; A column dropped on a row outside any of
  its columns (the gap between two, the room around them) takes the place the pointer is at among them, never last by default
  (D189: `slotOnRow()` measures the row's columns on the canvas and `columnSlotAt()` in `src/lib/column-slot.ts` is the pure rule,
  the line it is in and the columns whose middle is before it; the same indicator shows it, `columnSlotTarget()`).
  `row-lines.test.ts`, `row-lines-render.test.ts` and `builder-lines.test.ts` hold the model, the markup and the builder's wiring.
  `column-slot.test.ts` holds the rule. A line taking a layout with fewer columns, where the columns that go hold anything
  (`columnsLostTo()`), asks under the layout first (D426, `LostColumnsQuestion`): *Delete them* (the main choice,
  `setLineLayout(..., "delete")`) or *Move them to column n* (the last that stays, as before); nothing changes until it is
  answered. A column's settings have *Delete column* (asked first when it holds text, as its tools' delete). Any column can be
  deleted, the last one too (the owner, 11 December 2026): a row's only column takes the row with it, a Columns component's only
  column the component (`removeColumn()`, as a column moved out of them does), and the question, where there is one, says so
  (`lastColumnNote()`, the delete dialog's `note`). A column's tools sit a step above its top (`admin/builder.css`, an empty strip under them keeping the pointer in the
  column), so they never cover its first component's in a narrow column and never move as the pointer goes to them.
- A grid row (D969, `isGridRow()`, `toGrid()`) is one line whose columns sit in areas on its own tracks, overlapping by `layer`:
  it never takes a second line, and a column moved or copied into it takes the next free place.

## Nested columns (D294, `ColumnsBlock` in `src/lib/page-content.ts`)

- **Nested columns (D294, `ColumnsBlock` in `src/lib/page-content.ts`)**: a column holds a *Columns* component (`type: "columns"`)
  with lines of columns of its own, laid out as a row's (`layout`, `moreLines`, `stack`, `reverse`, `gap`, `equalHeight`,
  `verticalAlign` (a block's `align` is its text's), per size in `at`), one level deep: a nested column holds any component but
  another Columns, and it and what it holds are never global (the schema refuses). Walk a column's parts with `withParts()`
  (blocks, nested columns and their blocks; `withChildren()` is blocks only, at every depth), `innerColumns()`/`nestedColumns()`,
  and change them with `mapChildBlocks()`/`mapInnerColumns()`; a new walker of a page that cares about columns or blocks sees them
  that way. It is drawn as a row's columns are from `columnsAsRow()` (the site's `RowMarkup`, the canvas's `ColumnLinesView`, the
  modal preview, the part stylesheet's `blockRules()`), and every column edit in `src/lib/page-rows.ts` works on it as on a row:
  the exported edits run on the rows with each Columns component as a row of its own (its *holder*, `held()`, `findHolder()`), so
  a column moves into, out of and within one, takes a new line there and shares its width with the row's functions, refused where
  it would nest deeper or lose a component. A new column edit is written for rows and exported through `held()`. Columns,
  the *Column* tile and a row layout are nested by dropping them on a column's *Nest columns here* strip (`NestZone`, drag kind
  `nest`, `nestColumn()`/`newColumnsBlock()`). On the canvas the smallest of the block or column under the pointer is where a drop
  goes. A column's tools show at its top-right whenever anything in it is pointed at (`admin/builder.css`), so its handle is reachable
  when a component starts at its top edge.

## Editing words where they are (D191, D192, D193)

- **Editing words where they are (D191, D192, D193)**: a heading and a rich text are edited in place on the builder's canvas by
  pressing them once (a double press, or the wrench, still opens the settings, which ends the in-place editing: `actions.open()`).
  `inlineKindOf()` (`src/lib/inline-edit.ts`) says which blocks: the two whose words are their own (never one bound to a custom
  field, never while translating). `InlineMarkupEditor` (`src/components/inline-edit/markup-editor.tsx`) is the heading's own
  element, at its level and in its classes, edited where it stands: one line (Enter ends it, a paste is plain text,
  `cleanHeadingText()` holds it to `HEADING_MAX`), Escape puts back what it was. `InlineRichEditor` is the panel's own Tiptap
  editor (`RICH_TEXT_EXTENSIONS`, so the same marks and nodes, checked again
  on the server) drawn in the `rich-text` class the site draws rich text in, with `RichTextToolbar` floating over it
  (`FloatingBar`: fixed on the screen in a portal, outside what clips the row; `barPosition()`), ending when the focus leaves the
  text and its bar. Both are uncontrolled after they start (React never writes the words again) and report each change through
  `onChange`, which the canvas turns into `patchBlock()`; a window losing the focus does not end them. A new component whose words
  can be edited in place is a kind in `inlineKindOf()`, an editor of its own and a branch in `BlockItem`. On the live site (D192)
  signed-in staff who may change the website edit the same two kinds of component without the builder: `PageEditLink` offers *Edit
  text* beside *Edit page* (only to the signed-in on the host that has the session, never on a working page (`route`), in a page
  shown in another language than the store's main one, or on a preview), and turning it on lazy-loads `SiteTextEditor`
  (`src/components/inline-edit/site-editor.tsx`: the same `InlineMarkupEditor` and `InlineRichEditor` with `endOnBlur` off and a
  Save/Cancel bar), so visitors never fetch the editor. `PageArticle`, given `editable` (only the pages and articles that draw
  `PageEditLink` beside them pass it, as `StorePageArticle` and `ArticleView` do; a header, a footer, a product's layout and a 404
  page do not), marks the page (`data-kz-page`) and each heading or text of the page's own (`data-kz-edit`, `data-kz-block`, from
  `inlineMarkOf()`: not shared with other pages (`isSharedBlock()`, a global part unless the page made it `local`), not in a
  modal, not on a preview or a page without an id): attributes only, never the words, so pages stay cached and the same for all. A
  press asks `/api/platform/editor/text` for the words (GET) and Save sends them with the revision that was read (POST `rev`,
  `revisionOf()` of `blockWords()`); both are `sameSite()`, `no-store`, clean the words again (`cleanHeadingText()`,
  `cleanRichText()`) and ask `src/server/page-text-edit.ts` who the person is and whether they may write that type of page
  (`checkPageTypeAccess(store, type, "write")`; a platform admin for Kaizen's own pages): `applyPageText()` locks the page row and
  refuses words changed since they were read (409), a page that is not published, a page in a running A/B test
  (`runningTestOf()`), an emptied heading or text, a block that is shared or of another kind and anything `pageInput` would
  refuse; it writes the published page and the draft only where the draft still has the same words in that block (otherwise the
  builder's draft keeps its own and the person is told), audits `{store|platform}.{page|article}_text_edited` with where and what
  kind (never the words) and expires `pagesTag(owner)` on the spot with `refreshTagNow()` (the person looks at the page at once;
  `refreshTag()` would serve the old page while the new one is made, and a route handler cannot `updateTag`). Nothing is saved
  until Save, Ctrl+Enter or Enter in a heading: the focus leaving the text does not publish it. Headers, footers and product
  layouts are not edited there (only pages and articles are); on a store's own domain (P7) the admin's session cannot be seen,
  which D193 answers with a pass (below). A new component editable in place on the site is a kind in `inlineKindOf()`, a case in
  `BlockEdit`, `applyBlockEdit()` and `blockWords()`, and an editor in `site-editor.tsx`. **On a store's own domain (D193,
  `src/lib/edit-grant.ts`, `src/lib/edit-link.ts`, `src/server/edit-pass.ts`)** *Edit text* starts with a short visit to the
  admin, for staff handed over from it (`handedOver`): `PageEditLink` sends the browser to `/api/platform/editor/grant` on the
  admin's host, which asks what the probe asks (`website:write` by the admin's sign-in; not signed in, it sends them to sign in)
  and answers with a redirect to `/api/platform/editor/enter` on the store's host, always the one `storeOrigin()` knows, never one
  the link names, carrying a signed `enter` token (store, account, kind, ninety seconds, good for the exchange only). The store's
  host checks the token and that the request is on one of the store's own hosts (`storeOrigins()`), sets the `edit` pass as the
  HttpOnly cookie `kaizen_edit` (thirty minutes, path `/api/platform/editor`, SameSite Lax; known as a necessary staff cookie,
  `staff: true`, and not declared to visitors) and sends the browser back to its page with `#kaizen-edit`, where the page turns
  editing on and notes the pass in local storage (`kaizen-edit`: only the time; scripts cannot read the pass); the mark is taken
  out of the address with `history.replaceState(null, …)`, never with the router's own state, or the router puts it back at the
  next `router.refresh()`. The routes that change words ask `checkPageTypeAccess()` and then `checkPassPageTypeAccess()`
  (`src/server/permissions.ts`): the pass names a store and an account and `passMembership()` (`src/server/auth.ts`, the row
  `loadMembership()` reads) looks the account up again each time, so a member removed, a collaborator whose time ended, a disabled
  account or a store no longer open ends it at once. What the second step stood at is not asked again: the admin gave the pass to
  a person it let in, and it ends in half an hour. A pass opens only the probe, `text` and `leave` (the cookie goes with their
  path only), never another route; a route that should open to it asks `checkPassPermission()` as well, everything else stays with
  the session. *Done editing* calls `/api/platform/editor/leave`, which ends the cookie, and drops the note. A token is signed
  with a key made from `SETTINGS_ENCRYPTION_KEY` for this use alone (`derive` in `edit-grant.ts`), cannot be used as the other
  kind, and the feature is off without that key or without stores' own domains. A dual heading (D425) is not edited in place: its
  two parts are written in its settings.

## Undo, redo and versions (D305), CSS on the live site (D306)

- **Undo, redo and versions (D305), CSS on the live site (D306)**: the page editor's undo and redo are `src/lib/edit-history.ts`
  (pure; changes of one kind within `GROUP_MS` are one step; the keys leave fields, texts and dialogs to their own undo), recorded
  by `remember()` in `edit()`/`changeCss()`, so a new way of changing the page goes through those. A page's versions are
  `commerce.page_versions`, written only by `keepVersion()` in the transaction of the save it records (`savePage()`,
  `applyPageText()`, `savePageCss()`; a new writer of a page's draft or published content that a person makes calls it too), never
  changed, the newest `VERSIONS_KEPT` per page; taking one back only puts it in the editor (`actions.versions`). *Custom CSS*
  beside *Edit text* (`SiteCssEditor`, `/api/platform/editor/css`, `src/server/page-css-edit.ts`) shows the typed CSS in place of
  the site's own `<CustomCss>` styles (found by `data-href`, so keep `CustomCss`'s `css-{name}-` naming), writes the published
  page and a draft that still has the same CSS, and checks as the builder does. A page not built in the builder (a product, a
  category, the cart) offers the whole site's CSS alone (`SiteCssLink`, loaded through `SiteCssSlot` in `back-to-admin.tsx` only for a
  browser that may be staff's; the route without `page`, `readSiteOnlyCss()`/`saveSiteOnlyCss()`), and stands back where the page's
  own `PageEditLink` is. On phones staff's tools are icons behind one pencil at the bottom left (`StaffDock`, 21 November 2026): each
  part hands its tools over with `useStaffDockItems()` and hides its worded buttons below `md`; a new staff tool on the live site does
  the same.
- The builder's precision tools (D977, `src/lib/builder-precision.ts` pure, `builder-precision.tsx` through
  `lazy/builder-precision.tsx`): Measure (Shift + R) and its move handle, which snaps (D983, `snapMove()`), Alt's distances, the arrow keys, Shift + click to align or space several, and the
  page's weight in the Checks tab. A move is only a setting the site has at the size edited (a margin the next one gives back, a grid
  area, a place, an alignment), made through `onRows`, so Undo takes it back and nothing new is stored. The tools load at the first sign
  they are wanted (the pointer or the focus on the canvas, Measure, Checks), not at idle, which has no room, and draw over the canvas,
  at the window's foot or in Checks, never beside it: what comes late beside it moves the canvas under a drag begun meanwhile. A part's drawn box is `data-builder-box` and the page `data-builder-page`; a new kind of part
  keeps them. The shortcut list (`?`) is fetched when first asked for, its names with it (`shortcut-dialog.tsx`; the layouts hand
  `SHELL_HANDED_WORDS`); a new shortcut is a row of `SHORTCUTS`.
- Layers (D978, `src/lib/builder-layers.ts` pure, `builder-layers.tsx` through `lazy/builder-panels.tsx`): the page as a tree in the
  builder's sidebar. A drop is the canvas's own move (`layerDrop()`), so a new kind of part that holds others (as panels and Columns
  do) is walked in `pageLayers()` and given its rule in `layerSpots()`. A part's `layerName` is the builder's alone: never render it on
  the site or hand it to a visitor. The Theme tab is `builder-theme-panel.tsx`, fetched when first opened like Layers: neither is
  imported directly by the builder (`admin-bundle.scan.test.ts`).
- The clipboard (D980, `src/lib/part-clip.ts`): a paste goes through `pasteClip()`, which refuses what a save would; a new page rule one
  part can break is checked there too. A new page drawn on the server passes `startSeed`, so its first ids (`seededIds()`) are the
  same in the browser: the canvas's tools find a part by its id.
- Edit together (D982, `src/lib/edit-together.ts`): a new setting that holds what a part says, shows or is goes in `OWN`, never spread.

## Dual page (D412, `docs/dual-page.md`, `src/lib/dual-page.ts`, `DualPageEditor`, `DualFrame`)

- **Dual page (D412, `docs/dual-page.md`, `src/lib/dual-page.ts`, `DualPageEditor`, `DualFrame`)**: two of the builder's documents
  side by side, the second in the address (`?with=`, read only by `parseDualWith()`; never for the staging set's copy or an A/B
  test's version, `context.dualPages` null there). One `DndContext` is the frame's (`DualFrame` in `page-builder.tsx`): every drag
  id on a canvas starts with its side (`DndPrefix`, `L|`/`R|`, none on a page alone), so a new droppable or sortable on the canvas
  takes `useContext(DndPrefix)` into its id and any id it compares with `target`. A drop is handled by the builder of the page it
  lands on; a row, column or component from the other page is copied, never moved, through `copyAcross()` (new ids, settings,
  global uses kept, translations carried) and `placeSaved(..., ready)`, after `dropProblem()` asks `pageRulesProblem()` (now
  `src/lib/page-rules.ts`, so the browser asks what a save asks) about a page holding only that part. Each editor is told its side
  by `EditorDual`: its canvas goes in its half, its sidebars and bar only while active, its keys only while active, its first save
  writes the address (`onCreated`), its saved parts reach the other (`takeParts`). Publish both saves both as drafts first and
  publishes only when both were taken; the checker's questions for both are asked in one dialog. A saved template as one of the
  two is `PageEditor`'s `template` mode (`templateAsPage()` in, `partFromRows()` and `updatePart` out), never published. A new
  drag kind, a new way of putting a part on a page, or a new key in the editor checks it holds with two pages open. What the frame
  shows is its address (D424, `DualLayout`: `?with=` a document, `empty` or `mirror`, `?first=empty`, `?swap=1`), read by
  `parseDualLayout()` and written by `dualHref()`; a half closes with `closeHalf()` and a document opens in one with `openIn()`,
  and only opening a document asks the server (closing, swapping and drawing the first page again only rewrite the address, so
  nothing typed is lost). A swap moves the halves' places, never what is in them; the edge between them is `DualSplitter`
  (`useDualSplit()`, the first document's share). The same document on both sides is one `PageEditor` whose builder draws a second
  canvas (`DualBuilder.mirror`, ids under `R|`, its own `useResponsiveMode`, `sizeEdit` the pointed canvas's, inline editing on
  the canvas it began on), registered for both sides and handed every drop as a move; anything a canvas looks up in the page
  (`measureLines()`) is looked up on the hovered canvas, never the first in the document.

## The page builder's sandbox (D457, `docs/builder-sandbox.md`, `src/lib/sandbox.ts`, `src/server/sandbox.ts`, `/admin/try`)

- **The page builder's sandbox (D457, `docs/builder-sandbox.md`, `src/lib/sandbox.ts`, `src/server/sandbox.ts`, `/admin/try`)**: a
  visitor without an account edits a store of their own in the real page builder. *Start building* (`/admin/try`, a form post,
  behind the platform switch `platform_settings.sandbox_on` on Platform → Access requests, within the `sandbox` budget and the
  daily cap) makes one through `commerce.make_sandbox()` alone: a copy of the source `starter_source()` decides, at a `try-`
  address, owned by the disabled sandbox account (`commerce.sandbox_account()`), marked `stores.sandbox`, private. The database
  keeps it private, without shopping agents, domains, payment providers, orders or any member but that account, and
  `store_is_active()` is false for it. The visitor holds a pass (`kaizen_sandbox`, HttpOnly, path `/admin/try`; only its secret's
  SHA-256 is kept), and `sandboxFor()` is the only way in: every page under `/admin/try/{sandbox}` and every action in its
  `actions.ts` opens the sandbox with it first, then calls the store's own server function as the sandbox account
  (`sandbox.scan.test.ts`). The sandbox lives outside `(gated)` and outside the admin map, so the AI manager's prompt does not
  change. Its builder context (`sandboxPageContext()`) is an allow-list: no videos or files, scheduling, share links, A/B tests,
  second page or sharing with other stores, and templates from the marketplace only, since one account owns every sandbox. Since
  S3 it offers pages, headers, footers, articles and product layouts (while the shop is on), uploads within its storage allowance
  (`uploadToLibrary()`), and the AI (pictures, background removal, *Change with AI* through `/admin/try/{sandbox}/ai/…`,
  translation and motion) only through `sandboxAi()`: the platform's connection while its AI allowance has room (limit overrides
  `make_sandbox()` writes from `platform_settings.sandbox_ai_micros` and `sandbox_storage_bytes`, removed by `adopt_sandbox()`),
  then a call from the `sandbox_ai` budget; the bar says when it is used up. Its words are a server-only area (`SERVER_AREAS`).
  `email.ts` suppresses every email of a sandbox store, of any kind. A query that leaves template stores out leaves sandboxes out
  too, or says why not (`store-starters.scan.test.ts`); limits still apply to a sandbox. It lasts 7 days after the last visit and
  30 at most; *Start over* and the dispatcher's `sandboxes` job end it (`commerce.expire_sandbox()`: the pass stops, the store
  closes), and the same job (and the retention kind `sandboxes`) purges an ended one: `purgeSandbox()` removes only files in its
  own folder, then `commerce.purge_sandbox()`, refusing anything but a closed, expired sandbox, deletes every row of its store in
  every `commerce` table with a `store_id`, its audit entries too, leaving its `sandboxes` row, its AI usage and the bare store.
  The guards that keep rows for ever let only that through (`commerce.sandbox_purging()` in their triggers' `WHEN`); a new guard
  on a table a sandbox can fill needs the same condition, or the purge stops and names the table. *Keep this store* (S2) is the
  sign-up's request naming the sandbox (`access_requests.sandbox_id`, kept only on a new request and for an open sandbox);
  `approveAccessRequest()`, at the confirmation's press or a platform admin's approval, takes the store over through
  `commerce.adopt_sandbox()` alone, the only way a store stops being a sandbox or a sandbox's address changes; a sandbox's copied
  content is marked as demo content when it is made, never at adoption. Since S4 a new sandbox opens on its front page with a
  guided path; *Try another look* (`/admin/try/{sandbox}/looks`) switches only to free themes, and the database never makes a
  sandbox owe a theme while `adopt_sandbox()` makes a kept one owe its live premium theme; *See your store*
  (`/admin/try/{sandbox}/store`) hands the browser the storefront's `staff` pass only after the sandbox's own; *Try it with this
  theme* starts from a free theme's demo store (`sandboxDemo()`); dual page opens the sandbox's own documents only; the funnel is
  beside the switch (D847). Every `sendEmail()` call names its store, so the gate that refuses a sandbox's emails sees each one
  (`sandbox.scan.test.ts`). S1 to S4 are built; the switch and the *Try the builder* page are the owner's (the doc's section
  8).

## Find and replace (D307)

- **Find and replace (D307)**: the builder's *Find and replace* (`FindReplaceDialog`, Ctrl/Cmd+Shift+H) finds and replaces only through `findInPage()`/`replaceInPage()` (`src/lib/page-find-replace.ts`) over the texts `mapTexts()` walks, so a new block's texts are found once they are listed there; it replaces in the page as the language being written reads, through `edit()` (one Undo step), never inside inline markup's tags or across rich text's marks, and never past a text's longest length.

## Before and after (D413, `src/components/before-after-slider.tsx`, `BeforeAfterBlock` in `src/lib/page-content.ts`)

- **Before and after (D413, `src/components/before-after-slider.tsx`, `BeforeAfterBlock` in `src/lib/page-content.ts`)**: two
  pictures of the same view, one over the other, with a slider down the middle that shows more of the before picture on the left
  or of the after picture on the right. On the site it is `BeforeAfterSlider`, loaded only where drawn (`lazy/blocks.tsx`, D211):
  the browser's own range input laid over the whole picture and unseen, so a press or drag anywhere moves it, the arrow keys, Home
  and End move it, and a screen reader hears its name and how much of each shows (`browserText().beforeAfter`, en, nb, sv, da);
  the line and handle follow it, the handle outlined while the input has keyboard focus. It is drawn at the before picture's size
  or the crop `shape` chooses, never enlarged and no wider than `maxWidth` (`beforeAfterDisplaySize()`, `hasPictureBox()`: its box
  is the picture's width, as a picture's, D151); the after picture is fitted to that box (`object-cover`). It shows only with both
  pictures (`beforeAfterShows()`). Each picture has its description (translated as `block.{id}.beforeAlt`/`afterAlt`, taken from
  the library where empty, asked for by the page check); the words in the corners are the owner's (`beforeLabel`, `afterLabel`,
  translated only when written) or the visitor's language's "Before" and "After", or none (`hideLabels`); `start` is where the
  slider begins, the middle unless set. A template's or a copy's pictures come along (`mapTemplateMedia()`), and the library's
  small copies are given to phones (`withSmallCopies()`). Its settings are `BLOCK_EDITORS.beforeAfter` (General: the two pictures,
  the words, the start; Style: shape, width and position through `ImageSizeFields`). Tests: `src/lib/before-after.test.ts`.

## Remove background on picture fields (D413, `RemoveBackgroundButton`, `PictureEditorProvider`, `editLibraryPicture()`)

- **Remove background on picture fields (D413, `RemoveBackgroundButton`, `PictureEditorProvider`, `editLibraryPicture()`)**: every
  picture field below the page editor's `PictureEditorProvider` (the builder's components, a row's or column's background picture,
  custom grid items, brand logos) offers *Remove background* next to *Make with AI* once it has a picture, where the site's AI has
  a model that edits pictures (`canEditPictures()`: the *Model that edits pictures* chosen, else the picture model where it edits
  too, OpenAI's gpt-image models, `pictureEditModel()`; the store's `/admin/{store}/media/edit` or the platform's, `website:write`
  or a platform admin). It sends the field's address; `editLibraryPicture()` takes a picture by its library id or by its address,
  and only a picture the site's own library holds (another store's, or one only linked, is refused with the reason, nothing sent
  to the model). A background taken away is asked for see-through (`background: transparent` as a PNG, which a gpt-image model
  needs beyond the prompt's words). The result is the library's AI edit (D349): a new picture marked `ai_edited` with
  `edited_from`, the original kept; the field takes it and keeps its description, and the builder's Undo gives the old one back.
  Tests: `picture-editor.int.test.ts`.

## Timeline (D414, `src/components/timeline-view.tsx`, `TimelineBlock` in `src/lib/page-content.ts`)

- **Timeline (D414, `src/components/timeline-view.tsx`, `TimelineBlock` in `src/lib/page-content.ts`)**: events over time, in the
  order the owner lists them, each its date as written ("1998", "Spring 2024"), a title, a few words and an icon if chosen, else a
  dot. On the site it is an ordered list drawn on the server (`TimelineView`, no script), so a screen reader hears how many events
  and which comes where; the line and markers are decorative (`aria-hidden`), solid in the theme's accent or `markerColor` so they
  show on any row's background. Along one side, or `layout: "alternate"`: from the `md` width the line runs down the middle and
  the events take turns either side, on a phone they sit along one side. An event with neither title nor words is left out
  (`timelineItemShows()`). Texts are translated as `block.{id}.{item}.date`/`title`/`text`; the Typography panel has Dates, Titles
  and Texts. Settings are `BLOCK_EDITORS.timeline` (General: the events, each duplicable; Style: layout and colour). Tests:
  `src/lib/timeline.test.ts`, `src/components/timeline-view.test.ts`, `e2e/timeline.spec.ts`.

## Cards (D916, `src/components/cards-view.tsx`, `CardsBlock` in `src/lib/page-content.ts`)

- **Cards (D916)**: a grid of cards alike, each led by the block's `marker` (an icon in a soft circle of its colour, its number on the
  accent, letters on their own colour, a round picture, or nothing), then a small line, a title with an optional badge (neutral,
  accent, green or orange), words, points (each `{id, text}`, ticks or dots in the accent or `pointColor`) and a link with its words.
  `columns` on wide screens, at most two on a tablet and one on a phone (written as the grid classes the stylesheet already holds); boxed in the theme's surface, border and card corners, or
  plain; `centred` for a team or steps. Drawn on the server (`CardsView`); with `filters` and more than one group, chips (`CardsFilter`,
  the only script) hide the other groups' cards, and all show without script; the first chip's words are the owner's (`allLabel`), so
  they translate with the page. A card with no title, words or points is left out (`cardShows()`). Texts are translated as
  `block.{id}.{card}.eyebrow`/`title`/`text`/`badge`/`group`/`linkLabel`/`alt` and `block.{id}.{card}.{point}`. One block of N cards
  in place of N styled columns keeps a page well under its hundred components. Tests: `src/components/cards-view.test.ts`.

## App preview (D916, `src/components/app-preview-view.tsx`, `AppPreviewBlock` in `src/lib/page-content.ts`)

- **App preview (D916)**: a picture of an app drawn from parts in the theme's colours (its accent, muted text, border and surface, and
  the usual green and orange), so its words are the page's own and translate with it instead of a screenshot per language. A `window`
  (three dots and a bar holding an address, or the screen's name with `barTitle`) or a plain `card`; a sidebar (`sideTitle` and `side`,
  the first item drawn as chosen) from a medium screen up when it has items; then its `parts` in a grid of two, a `half` part beside the
  next half part from a small screen up, each `boxed` or not. A part is one of eleven kinds: `title` (with a note, plain or a pill, in a
  tone), `briefing` (an icon, a title, 0 to 3 grey lines, dots), `checklist` (lines ticked off from the top, as circles, boxes or ticks),
  `progress`, `bars` (heights 0 to 100, the last `soft` ones lighter as a forecast, captions), `pairs`, `chat` (yours first, then the
  reply, in turn), `rings`, `heatmap` (4 or 5 weeks, days marked), `kanban` (1 to 4 columns of cards) and `rows` (each with a toned dot).
  Every figure is the owner's, drawn as typed: an illustration, never data read from anywhere. A line with no words is drawn as a soft grey
  bar, so a new block (`newBlock()`: a title, a briefing, a checklist and a chart) looks like an app before it is written. `alt` is what a
  screen reader is told it shows (`role="img"`); without it the words are read as they are. Texts are translated as `block.{id}.bar`,
  `sideTitle`, `side.{item}`, `alt`, `block.{id}.{part}.title`/`aside`/`captionStart`/`captionEnd`/`legendFirst`/`legendSecond`/`caption`,
  `block.{id}.{part}.{line}` and a board's `block.{id}.{part}.{column}.{card}`. The view uses only classes the stylesheet already holds and
  inline styles for its colours (the stylesheet budget, `e2e/performance.spec.ts`); its fields are their own module, loaded when the
  settings open (`lazy/block-editors.tsx`). Tests: `src/components/app-preview-view.test.ts`.

## Icon list descriptions (D414, `IconListItem.description`)

- **Icon list descriptions (D414, `IconListItem.description`)**: an icon list line can have a description under its words
  (`description`, up to 500 characters, optional; an empty one is not kept). It is drawn smaller and muted (`data-kz-text=body`,
  the Typography panel's Descriptions), inside the line's link where it has one; while any line has a description the lines start
  at the top, the icon beside the words. It is translated only where written (`block.{id}.{item}.description`) and read in the
  excerpt and the page check.

## Dual heading (D425, `HeadingBlock.second`, `isDualHeading()`)

- **Dual heading (D425, `HeadingBlock.second`, `isDualHeading()`)**: a heading can have a second part (`second`, up to
  `HEADING_MAX`, optional; an empty one is not kept), written after the first in its settings. It stays one heading (`<hN>`, one
  name to a screen reader, its level the heading's) holding two marked parts (`data-kz-text=first` and `second`), each with its
  own look in the Typography panel (*First part*, *Second part*, over the heading's own `text`, their colour the heading's unless
  set), listed only while there is a second part (`textRoles()` reads it). Side by side on one line, with a space between, or one
  under the other with *One under the other* (`stack`, per size in `at` as a dual button's; `part-css` makes each part a block
  there). Its words are both parts' (`blockText()`, the page check's heading outline and its colour checks per part); the second
  is translated as `block.{id}.second`. It is not edited in place on the canvas (`inlineKindOf()`). Tests:
  `src/lib/dual-heading.test.ts`, `e2e/signed-in/dual-heading.spec.ts`.

## Table component (D194, `src/components/table-view.tsx`, `src/lib/table-edit.ts`)

- **Table component (D194, `src/components/table-view.tsx`, `src/lib/table-edit.ts`)**: a `table` block is `rows: string[][]`
  (rectangular: every row as long as the first, at most `TABLE_ROWS_MAX` by `TABLE_COLUMNS_MAX`, a cell plain text with inline
  markup, drawn by `<Inline>`), `header` (the first row, optional), `rowHeaders`, `striped`, `caption` and `mobile` (`stack` by
  default, or `scroll`). On a phone a stacked table's parts are blocks and each value carries its column's name (an `aria-hidden`
  span from the header row; the header row stays for screen readers as `sr-only`); from Medium, by the store's screen sizes, the
  `kzb-md-table*` breakpoint classes make it a table again (never Tailwind's `md:`); `scroll` keeps the columns in an
  `overflow-x-auto` box. Cells change only through `addRow()`, `addColumn()`, `removeRow()`, `removeColumn()` and `setCell()`
  (they keep it rectangular and keep one row and one column); the builder's `TableFields` is a grid of fields with add and remove
  buttons per row and column. A cell is a translatable text (`r{row}c{column}` in `mapBlockTexts()`, kind `text`). D197:
  `headerColor`/`headerBackground` and `stripeColor`/`stripeBackground` (`#rrggbb`, drawn as inline colours only when set)
  `sectionColor`/`sectionBackground`, and `sections` (a divider above a row, by row index, `null` none, kept in step with `rows`
  only through `addRowTo()`/`removeRowFrom()`/`setSection()`; translatable as `s{row}`). D201: a cell's words may hold `{{name}}`
  icon tokens (`ICONS` names only, `src/lib/table-icons.ts`: `cellParts()` reads them, `withoutIcons()` is the words alone for
  search, the checks and column labels), drawn by `TableView`'s `Cell` as `ListIcon` with the icon's name for screen readers,
  coloured by `iconColor`; the editor's palette puts a token at the cursor of the cell last typed in. Rows and dividers are each
  dragged by their own handle in `TableFields` (dnd-kit; `entriesOf()` lists the body, `moveEntry()` moves one entry and refuses
  two dividers together or one at the end; the header is fixed). D203: `fixedHeader` (`popup` unless set, `always`, `never`) and
  `maxHeight` put the table in `TableScroll`'s `.kz-table-box` (rules in `_styles/base.css`: a box as tall as `--kz-table-max` or
  70dvh, header cells `.kz-th-head` and section titles `.kz-th-section` sticky, the titles under the header at `--kz-head-h`,
  which `TableScroll` measures); inside a `dialog` the `popup` setting applies, so a long table scrolls rather than the pop-up. A
  margin may be negative (`marginSides`, −240 to 240; `spacingDecl()` and `spacingStyle()` write any non-zero margin), padding
  never. `e2e/table.spec.ts` holds the phone and the computer.

## Brands (D204, `src/components/brands-view.tsx`, `src/components/brands-carousel.tsx`, `src/lib/brands.ts`)

- **Brands (D204, `src/components/brands-view.tsx`, `src/components/brands-carousel.tsx`, `src/lib/brands.ts`)**: a `brands` block
  is `items` (`{ id, name, picture }`, a brand with neither is left out), `view` (grid or carousel), `columns` and `at.*.columns`
  (logos in a row, or in view in a carousel; read only through `brandColumns()`, written as `--brand-cols` on `[data-brands]` by
  `blockStyle()`), `gap`, `logoHeight` (tallest logo, 16–300 px, CSS `max-height`), `showNames` (a logo's alt text is its name
  only when names are off) and, for a carousel, `movement` (`continuous`: a CSS marquee, `speed` seconds a logo takes to pass, a
  second hidden copy; `snap`: `interval` seconds between steps). `none` (D205: moved by the visitor only, arrows where there is a
  fine pointer, a swipe on a phone). Never name the field `motion` (a part's entrance effect). A moving carousel pauses under the
  pointer or focus, stands still for reduced motion and has a Pause button (`.kz-brands-controls`; WCAG 2.2.2, PSI 2026-10-24,
  reversing D204's choice of none), and its hidden second copy is `inert`. `greyscale` and `colourOnHover` (`data-grey`) and an
  item's `href` (`isLinkAddress()` on save, `isSafeAddress()` when drawn, mapped by `template-content.ts`) are D205; logos'
  pictures are mapped by `mapTemplateMedia()`. `e2e/brands.spec.ts` holds the sizes, the movement and the height.

## Hover timing, button hover effects and logo colours (D206, `src/lib/hover-timing.ts`, `src/components/admin/hover-fields.tsx`)

- **Hover timing, button hover effects and logo colours (D206, `src/lib/hover-timing.ts`,
  `src/components/admin/hover-fields.tsx`)**: how long hover changes take and their easing are `--kz-hover-dur`/`--kz-hover-ease`,
  written only from `hoverTimingVars()` (milliseconds 0–2000, easings from `HOVER_EASES`, never owner text as CSS): the theme's
  for the site (`ThemeSettings.hover`, kept by the Theme tab through `saveThemeTab()`, written by `themeCss()` only when set) and
  a part's own for itself and what it holds (`PartMotion.hoverTime`, set in the Motion tab's Hover with `setHoverTime()`, drawn by
  `partFx()` and on the canvas by `canvasFx()` even with the preview off, as a part's CSS hover effect is, D214). `_styles/base.css`
  gives links, buttons, fields, `[data-button-frame]`, product cards and logos the time and easing (the properties that move are a
  `@layer base` rule, so a component's own `transition-property` stays), `motion.css`'s hover effects read the same properties
  with their own times as fallbacks, and reduced motion makes every change instant. A new hover anywhere reads the two properties.
  Buttons answer the pointer from `BUTTON_HOVERS` (`fade`, as before, `darken`, `lighten`, `lift`, `grow`, `shadow`, `sweep`,
  `invert`, `underline`, `arrow`, `shine`, `glow`, `none`): the button's or dual button's own `hover` (`data-hover`), else the
  theme's `hover.button` (`data-button-hover` from `themeAttributes()`), else `fade`; `buttonLook()` gives every button `kz-btn`
  and its variant's class and `--kz-btn-fill`, never Tailwind `hover:` classes. Brands' `tint` (`brand` = the theme's accent,
  `white`, `black`, `custom` with `tintColor`, drawn as a CSS mask of the logo over it in `.kz-brand-mask`, which needs the
  picture served with CORS; `invert` is a filter) wins over `greyscale`; `colourOnHover` shows the logo as uploaded under the
  pointer. `e2e/hover-timing.spec.ts` holds the theme's and a part's timing, an effect and a tinted logo.

## Menu hover and active (D207, `src/lib/menu-hover.ts`, `src/components/menu-glide.tsx`, `MenuHoverFields`)

- **Menu hover and active (D207, `src/lib/menu-hover.ts`, `src/components/menu-glide.tsx`, `MenuHoverFields`)**: a menu
  component's `itemHover` (`kind` `line` or `background`, `edge`, `travel` `grow` or `slide`, `thickness`, `color`, a background's
  `gradient` and `radius`, `textColor`, `active`) becomes attributes and custom properties only through `menuHoverStyle()`
  (checked `#rrggbb` and numbers, never owner text as CSS), on a `.kz-menu` box `MenuTreeView` draws around the list (rows and
  columns, never the phone's drawer), whose top links' items are `.kz-mi`; the rules are in `_styles/base.css` (growing as background
  layers on the link, so the mega menu's `::after` stays free; gliding as the one `.kz-mi-ind` marker). `MenuGlide` (drawn inside
  a `<Suspense>`, D268: it reads the address) marks the page shown in the browser (`isCurrentPath()`, `aria-current="page"`,
  `data-active`; never on the server, so pages stay cached; a link to a place on a page, `/#…`, never is, or the marker would rest
  on it on the front page) and moves the marker (`data-mi-on` on its link), setting
  `data-mh-ready`, until which a gliding menu grows on each link. Every move reads the hover timing (D206).
  `e2e/menu-hover.spec.ts` holds both.

## Components in panels: an FAQ's answers, accordion sections and tabs (D208)

- **Components in panels (D208)**: an FAQ's, an accordion's and a tabs block's items are `PanelItem` (`FaqItem` is the same type),
  each holding up to `PANEL_CHILDREN_MAX` blocks of `PANEL_CHILD_TYPES` under its text (`isPanelChildType()`; `holdsPanels()` names
  the three holders), refused by the schema when global, moving, shown to some visitors only (`visibility.show`) or bound to a
  field. They are blocks of the page: every reader that walks a page's blocks sees them through
  `withChildren()`/`childBlocks()` (`pageParts()`, `pageBlocks()`, the part stylesheet, ids, the a11y checker, pictures,
  templates' `editPart()` and `partBlocks()`, saved parts, global parts' `kids()`, `themedRows()`) and every writer through
  `mapChildBlocks()`; a new reader of a column's blocks that cares about each component does the same. The builder's `findBlock()`
  finds them (with `parent`), so `patchBlock()`, `removeBlock()`, `duplicateBlock()` and the settings panels work on them as on
  any block (no Motion, Display, Save as or global there); `insertChild()`/`moveChild()` add and order them (`PanelPartsFields`
  under each item's text), and `copyBlock()` gives them new ids. They are drawn by `PageBlockView`'s `renderChildren` (the site's
  `answerParts()` in `page-article.tsx` with their boxes and fonts, the canvas's `AnswerParts`, which opens each one's settings)
  inside `PanelParts` (`kz-panel-parts`), translated as `block.{id}.…` with "Answer n:", "Section n:" or "Tab n:" labels
  (`withPanelParts()`), and an FAQ's words (text and headings) go into the FAQPage data, which leaves out an answer with none.
  `src/lib/faq-children.test.ts`, `src/lib/panel-children.test.ts` and `e2e/faq-children.spec.ts` hold it.

## Tabs that move on by themselves (`TabsBlock.cycle`, `src/components/tabs-view.tsx`)

- A tabs block may move on to the next tab by itself every `cycle` seconds (`tabsCycle()` holds it to `TABS_CYCLE_MIN` to
  `TABS_CYCLE_MAX`, 3 to 20; the editor offers `TABS_CYCLE_DEFAULT`, 6). A thin line under the chosen tab fills over that time
  (`data-tab-cycle`, CSS alone: `CYCLE_CSS`, a `<style>` drawn only beside tabs with a cycle) and moves on when it ends. It never runs with reduced motion, waits while the tabs are out of view
  and while the pointer or focus is on them (WCAG 2.2.2), and stops for good once a visitor picks a tab. The server draws no cycle
  (the first tab, as without it). Its panels share one grid cell, the others unseen (`invisible`, out of the tab order and the
  accessibility tree as `hidden` is), so the block keeps its tallest panel's height and the page never jumps as it moves on. Each of those classes is written as a whole word (a space before any `${`): Tailwind skipped `row-start-1` written against `${` and the panels stood one under another (16 December 2026); `src/lib/stylesheet-sources.scan.test.ts` holds that for every `className` template. `src/lib/panel-children.test.ts` holds the limits and the server's markup.
- Its tab row scrolls sideways when wider than the page, with no scrollbar drawn, and draws the line under the tabs inside its own
  box (an inset shadow the tabs cover), so nothing reaches below it and a scrollbar that takes room (Windows) never shows.

## The HTML block's frame (D91, `HtmlFrame`, `src/lib/html-frame.ts`)

- The owner's HTML runs in a sandboxed `srcdoc` frame without `allow-same-origin`, whose document (`frameDocument()`) reports its
  height. With no height set the frame grows to its content and its document never scrolls (`overflow: hidden` on its `html`): with
  a scrollbar that takes room (Windows), content that narrows as one appears (a drawing at full width) would fit only with it
  showing, and keep it. A height the owner sets keeps the frame that tall and lets it scroll. `src/lib/html-frame.test.ts` holds it.

## Window rows: a fixed background (D184, D951, `docs/theme-elements.md`, `src/lib/window-row.ts`, `src/lib/canvas-window.ts`)

- A row's picture, video or gradient can stay still on the screen while the page scrolls over it (`backgroundFixed`): on the site a
  `position: fixed` layer in a frame clipped by `clip-path: inset(0)` (`PartBackground` with `fixed`), never `background-attachment:
  fixed`, which phones ignore; it takes no motion effect. Homer's way in is the Rows tab's *Window* (`windowRow()`: full width, *Fills
  the screen*, fixed, opening on Design with Background on *Picture*); ticking *Fixed background* goes through `fixedPatch()`, which
  gives a picture or video on a row without a height of its own `fullHeight`, and never a gradient's row. A new ready-made row is a
  `DragData.ready` value with its own maker, never nested as columns.
- The canvas's page is a container, which would hold a fixed layer in it (D214): the canvas draws a fixed background `windowed`, a
  `data-canvas-window` layer that `useCanvasMotion()` places over what of the page is in view while the motion preview is on
  (`followWindows()` and `canvasWindowBox()`; placed on scroll, resize and parts coming and going, once a frame at most), and as an
  ordinary background with the preview off. Never `windowed` on the site. `canvas-window.ts` is fetched with `import()` when the
  preview is turned on: the builder's first scripts are at their budget (`e2e/signed-in/admin-scripts.spec.ts`).
- *Steady on phones* (`backgroundSteady`, `FixedBackgroundFields`, off unless set, only while a picture or video is fixed) sizes the
  fixed media to the screen at its tallest (`100lvh`, `100vh` without it); it is cleared when the background stops being fixed.

## A column that stays in view (`PartSizeSettings.sticky`, `rowGridStyle()`)

- A column may stay in view while the rest of its row scrolls past (`sticky`, per screen size like any size setting; the Size
  tab's *Stays in view while the row scrolls*). `rowGridStyle()` draws it as `position: sticky` under the header
  (`stickyTop` pixels, per size, under *Distance from the top*; else `var(--kz-sticky-top, 6rem)`) with `align-self: start`, and
  only where the row's columns sit side by side: a stacked row draws no sticky column, whatever is set. Rows clip with `overflow: clip`, which keeps sticky working.
  `src/lib/sticky-column.test.ts` holds it.
- A column's height and where its components sit (D1048, `ColumnHeightFields`): a column may be at least so many pixels tall (`minHeight`, per screen size; 0 at a smaller size takes a larger size's back,
  `columnStyle()` writes `min-height`), and its components, one under another, sit at its top (the default), middle or bottom,
  or spread from top to bottom (`vertical`, `COLUMN_VERTICAL`; `spread` is `space-between`: a heading at the top of a picture
  card and a button at its foot). The column's own place beats the row's for equal columns (`columnBox()`); a column of
  components side by side keeps its `justify`. Both are on the column's Layout tab (`column-height-fields.tsx`, in the row's height's
  words and a side-by-side column's places). `src/lib/column-height.test.ts` holds it.
- A row's columns as a carousel (D1049, `rowCarousel()` in `src/lib/part-css.ts`, `RowCarousel` in `page-parts.tsx`, `RowCarouselFields`): as a content grid's tiles
  (D155), `display: "carousel"` per screen size (`"grid"` at a smaller size: columns there), `inView` columns at once per size
  (`ROW_IN_VIEW`, 3, 3, 2, 1 unless set), `peek` and `carousel` (`CarouselSettings`: arrows, dots, rest, rewind, autoplay, with its
  safety rules, `step`: columns an arrow moves, at most and unless set those in view). Only on a row that is no grid row and no modal (`carouselFits()`); a row of several lines is one track of
  all its columns, line after line (its lines `display: contents` there, the controls measuring their columns as tiles). The row's grid is the track
  (`data-carousel-track`) inside the grid's own `Carousel`, on the site and on the canvas; `rowGridStyle()` names the track to beat
  its base rules, lays it still where it is no carousel and hides its controls there, and sticks no column while it scrolls. On the canvas the track keeps room above its columns for their tools (`builder.css`). The
  settings are on the row's Layout tab in the content grid's words. `src/lib/row-carousel.test.ts` holds it.
- A boxed site (D1051, `boxCss()`, `ownBoxCss()`, `boxMark()`, `boxOf()` in `src/lib/part-css.ts`, never `theme.ts`, `SiteBoxFields`, `PageBoxField`): the whole site
  (header, page, footer) in a box of so many pixels in the middle of the window, a colour around it, and no row wider than the box, a
  full-width one included. Set in the builder's Theme tab (`ThemeSettings.layout.box`: Homer's one check, its width and colour; Lisa's
  exceptions by kind of page, category or tag) and on a page, article or product layout itself (`PageContent.box`: as the site, boxed,
  full width). Order: the page's own, then a category's or tag's (a product's categories with those above them, `productTermIds()`),
  then a kind's (page, article, product, list), then the site's. No lookup per page: a page says what it is (`data-box-kind`,
  `data-box-terms`, `data-box-own`), the theme's sheet on a site's routes (`StoreThemeStyles` with `moves`) asks it of `<body>` with
  `:has()`, each level more specific, and a page's own choice is a `<style>` it draws. Stores and Kaizena Flow's site alike. Its words
  are answered by the editors' words action with `"box"` (`site-box.{en,nb}.ts`).
  The canvas draws the page's box in the same order (`boxOf()`), the Theme tab's as edited. `src/lib/theme-box.test.ts` holds it.

## Gallery (D209, `src/lib/gallery.ts`, `src/components/gallery-view.tsx`, `src/components/gallery-lightbox.tsx`)

- **Gallery (D209, `src/lib/gallery.ts`, `src/components/gallery-view.tsx`, `src/components/gallery-lightbox.tsx`)**: a `gallery`
  block is `items` (`GalleryItem`: `kind` `image` or `video`, `picture` (a video's still or chosen picture), `alt` (a video's
  title), `caption`, and for a video `source`, `video`, `link`; at most `GALLERY_ITEMS_MAX`), `view` (grid or carousel, the site's
  own `Carousel` with `carousel` settings), `columns` and `at.*.columns` (read only through `galleryColumns()`, written as
  `--grid-cols` on `[data-gallery]` by `blockStyle()`), `gap`, `ratio`, `lightbox` (on unless off) and `showCaptions`. What shows
  and what the lightbox draws is `gallerySlides()` (`galleryItemShows()`: a picture, an uploaded file, or a video address
  `embedUrl()` reads). Tiles are links to the piece itself (`data-gallery-open`), so it works without a script; `GalleryLightbox`
  opens them in a native modal `<dialog>` (buttons, arrow keys, swipe, going round with `stepSlide()`), never in the builder's
  canvas or a preview, and a YouTube or Vimeo video there is still `EmbeddedVideo`, which loads nothing before its play press. Its
  pictures and videos are mapped by `mapTemplateMedia()`, its alt texts filled from the library by `withLibraryAlts()`
  (`block.{id}.{item}.alt`), translated per piece, and a picture without alt text or a video without a title is `image_alt`. Words
  are `m.galleryClose` and `m.galleryOf` (the lightbox is named `m.galleryLabel`) (nb, sv, da, en by hand). D210: a carousel with
  one tile in view at every size may `transition: fade` (`fadeMs`), decided only by `galleryFades()` and drawn by `GalleryFade`
  (tiles stacked in one grid cell, the others `inert`; a swipe across steps as the arrows do, the press ending it is swallowed so
  it opens no lightbox, `touch-action: pan-y` keeps the page's scrolling; the carousel's settings and autoplay rules as
  `Carousel`'s; a row to scroll under `@media (scripting: none)`); `hoverZoom` (percent) and `hoverZoomMs` become
  `--gallery-zoom`/`--gallery-zoom-ms` only through `galleryZoomVars()`, the zoom otherwise taking the hover timing (D206). A tile
  has no background of its own (`.kz-gallery-frame`), so a see-through picture shows the row or column behind it.
  `src/lib/gallery.test.ts` and `e2e/gallery.spec.ts` hold it.

## What a visitor loads (D211, `docs/performance.md`)

- **What a visitor loads (D211, `docs/performance.md`)**: no client component a visitor's page draws may import zod or
  `lib/page-content` (`storefront-bundle.scan.test.ts` walks them): a module with plain helpers and schemas keeps the schemas in
  `*-schema.ts` beside it, and the browser imports the plain one. Every client component a route's server code imports joins the
  scripts every page of that route loads, so one that only some pages draw is imported from `components/lazy/`
  (`lazyView(dynamic(() => import(...)))`, the `import()` written inside `dynamic()` so the server preloads it where it is drawn;
  `showChildren` for one that wraps the server's content), never a form or anything a visitor uses at once. A row that may be on
  the first screen (`eager`: a page's or a header's first, never a footer's) loads its pictures at once and first, as does the
  first grid's first row of tiles; a background picture is drawn by `backgroundSources()` with the library's small copy
  (`withSmallCopies()`, never saved). A footer revealed on scroll is pinned only after a scroll near the page's end
  (`FooterRevealGuard`), and while it is, the page above it (`.over-footer`) casts a soft shadow on it (_styles/base.css, heavier on
  dark colours). Font stylesheets are `immutable` under `FONT_CSS_VERSION`. `e2e/performance.spec.ts` holds the first scripts'
  budget; `pnpm perf` runs Lighthouse.

## Compressing pictures and videos (D213, `docs/media-compression.md`)

- **Compressing pictures and videos (D213, `docs/media-compression.md`)**: every upload is compressed in the browser before it is
  sent, to the lowest quality that still looks the same: pictures by `compressPicture()` (`src/lib/image-compress.ts`;
  `shrinkImage()` is it), judged only by `looksTheSame()` (`src/lib/image-quality.ts`), AVIF only for page pictures (never
  products, logos, share or chat pictures, which leave the site), and videos by `compressVideo()` (`src/lib/video-compress.ts`,
  WebCodecs through mediabunny, falling back to the original). An upload that compressed marks itself (`compressed` in the form,
  `compressed` on a video's start) and the library keeps `media.compressed_at`; a marked file is never compressed again. The
  library's Compress (`compressPlan()` in `src/lib/media-compress.ts`, `src/server/media-compress.ts`) uploads the smaller file
  beside the original and moves every editable use in one transaction (`rewriteAddresses()`), never overwriting an address; a new
  place that keeps a library file's address goes in `rewriteAddresses()` as well as `mediaUses()`. The encoders load only in the
  admin when a file is compressed, never in a visitor's scripts.

## A video that plays once, and uploads that arrive (D536, `src/lib/video-play.ts`, `src/lib/upload-retry.ts`)

- **A video that plays once, and uploads that arrive (D536, `src/lib/video-play.ts`, `src/lib/upload-retry.ts`)**: how an uploaded
  video plays is `videoPlay()` alone, read by the site's player (`UploadedVideo`, `src/components/video-view.tsx`) and by the
  builder's Style fields (`VideoStyleFields`), never worked out twice. A video that starts by itself loops unless
  `VideoBlock.once` is set: the builder's *Loop* switch writes `once` while *Start by itself* is on and `loop` while it is off, so
  videos from before D536 play as they did. Set to play once it has no loop, shows no picture before it plays (`videoPoster()`:
  its still is taken a little way in and would flash before the first frame; the builder does not ask for one), rests on its last
  frame, and shows that frame (`restingTime()`) to visitors who prefer less motion and where the browser will not start it.
  With *Show the player's controls* off that is an animated logo: nothing to press, nothing left moving. Nothing is drawn behind
  an uploaded video, so a WebM with a see-through background shows the page through it; Safari ignores a WebM's transparency and
  draws it on black, which the Video component does not work around: a see-through animation is the Animation component's (D538),
  which every browser plays. `compressVideo()` leaves a video that can be transparent as it is (`canBeTransparent()`: H.264 has no
  transparency, so compressing would paint its background black), and the Video component's and the gallery's uploads keep their
  sound (`VideoUploadButton`'s `keepSound`; only a row's background drops it, and only it shows the button's hint about playing
  without sound, on a loop). The admin's English words are in every admin screen's first scripts, whose budget is tight
  (`e2e/signed-in/admin-scripts.spec.ts`): D536 added none (the Loop switch is explained in *Start by itself*'s hint). An upload
  is held in the tab's memory and sent through `putWithRetry()`: twice when the first try never got an answer or Storage itself
  failed, once when Storage refused it, and a second try that finds the file already there counts as sent. A video that never
  arrived is taken out of the media library again: `uploadVideoFile()` calls its `StartVideo` with `abandoned` (the path it was
  given), and each of the three start actions hands it to `forgetUnstoredVideo()`, which forgets only the owner's own row whose
  path holds no file. A new way for a video to play goes into `videoPlay()` and its test first.

## An animation, and a logo that is one (D538, `src/lib/animation.ts`, `src/lib/animation-make.ts`, `src/components/animation-view.tsx`)

- **An animation, and a logo that is one (D538, `src/lib/animation.ts`, `src/lib/animation-make.ts`,
  `src/components/animation-view.tsx`)**: an animation is a picture that moves with a see-through background: the Animation
  component (`AnimationBlock`), and a header's or footer's logo part (`SiteBlock.animation`). It is kept as `AnimationFile`: an
  H.264 MP4 holding the picture as it looks on black above its mask, the last frame as a see-through picture, and the picture's
  size inside the video. Never a WebM for visitors: only Chromium shows a WebM's transparency. The owner's browser makes both
  files from one WebM (`makeAnimation()`, mediabunny and WebCodecs, loaded when a file is chosen), and `AnimationUpload`
  (`src/components/admin/animation-fields.tsx`) uploads the picture with `uploadPicture()` and the video with `sendVideo()`,
  marked as compressed: the library must never compress it again, which would move the picture off its mask. The sizes are
  `stackedPictureSize()` (picture and mask together inside the 8,704 blocks a frame that H.264 levels 4 to 4.2 allow, never
  enlarged, even sides) and `stillSize()` (the source's, 1600 at most, what `uploadPicture()` keeps); what a file is refused for
  is `refusalBeforeOpening()` and `refusalOnceOpened()`, each with words in `ANIMATION_WORDS.refusals`. The site draws it with
  `AnimationPlayer` alone (a lazy view, `lazy/blocks`): a WebGL canvas from `PLAYER_FRAGMENT_SHADER` (mask from the video's bottom
  half, picture from the top, never brighter than the mask allows), started when a quarter of it is on the screen, then the still
  laid over the canvas's last frame and the video let go. The still is shown at once, and the video never fetched, for visitors
  who prefer less motion and without scripts (by classes and a `noscript` copy: keep both working without our script), where it
  cannot be drawn or started, and after `ANIMATION_START_WAIT_MS`. It loops only with `loop` (*Play again and again*, Style). On a
  page it is sized, placed, linked and described as a picture (`animationDisplaySize()`, `ImageSizeFields`, the publish check's
  `image_alt`), and copied with both files or left empty (`mapTemplateMedia()`). As a logo, `Brand` (in `store-layout.tsx` and
  `platform-layout.tsx`) draws `AnimatedLogo` in the logo's place, as tall as the logo and as wide as its shape, played once a
  visit: `once` names it (`logo:{store}`), the tab's storage remembers it (`animationSeenKey()`), and `animationSeenScript()`
  right after it marks it as seen before the page is drawn, so later pages never wait for scripts to show the logo; the name goes
  into that script as data. The site's logo in Settings stays what every other place shows. The fields' words are the
  `animation` area (English in `src/lib/animation-words.ts`), which comes with the settings panel's words (`builderPanelTexts()`, bloat
  review step 2.27) and is read with `useAdminText("animation")`, so no admin screen's first scripts or first words grow
  (`e2e/signed-in/admin-scripts.spec.ts`); a new word for it goes there, never into `builder` or `blocks`. A new way for an
  animation to play goes into `animation.ts` and its test first.
- **A Lottie, Rive or Spline (D972, `AnimationVector` in `animation-model.ts`, `vectorPlays()` and `lottieSafe()` in `animation-vector.ts`, `vector-animation-view.tsx`)**:
  `AnimationBlock.vector` plays instead of the video (`animation` null). A Lottie (a `.lottie` unpacked by `unpackDotLottie()`) and a
  Rive file go to `page-videos` (`startVectorUpload()`); their players load from the site when the box is near (lottie_light, no eval;
  Rive's wasm from `rive-wasm.ts`, never a CDN). A Spline scene is only `splineFrameUrl()`'s address, framed on a press.

## Icon list gradient (D199)

- **Icon list gradient (D199)**: `IconListBlock.iconGradient` (`TextGradient`, `textGradientSchema` from `typography.ts`) fills the icons' strokes through `ListIcon`'s SVG `linearGradient` (id from the colours and angle, defined beside the icon, taking no room) and wins over `iconColor`; edited with `GradientText` from `typography-fields.tsx`.

## Text styles (D393, `docs/text-styles.md`, `src/lib/text-styles.ts`, `src/server/text-styles.ts`, `src/components/admin/text-styles.tsx`)

- **Text styles (D393, `docs/text-styles.md`, `src/lib/text-styles.ts`, `src/server/text-styles.ts`, `src/components/admin/text-styles.tsx`)**: a
  site's named looks for words are `commerce.text_styles`, written only by `src/server/text-styles.ts`, drawn as the class `ts-{slug}` (a slug
  never changes) only from `textStylesCss()` (a gallery look's CSS written by code, or a `custom` style's own CSS as its rule's body, any
  property and nested rules, refused only where the site's own CSS would be by `styleCssProblem()`: never owner text as CSS another way;
  words wearing a style are outlined in every editor through `data-style-marks`, never on a page), after the theme and before the owner's
  own CSS. Words take a style only through the *Style* menu (`StyleMenu`): the rich-text mark `textClass` or `<span class="ts-…">` in inline
  markup, which a heading edited in place and a panel's plain field (`MarkupInput`, `TextField`'s `markup`) write through the one-line
  editor (`src/lib/inline-doc.ts`); a new plain field that takes inline markup is a `MarkupInput`. Content placed from another site carries
  the styles its words wear through `carryTextStyles()` after its own transaction, so a new way to place another site's content calls it. A new place that draws a store's
  rows outside its layouts draws its styles too; a new place that edits words where they stand offers `StyleMenu`. The rich-text editor's
  HTML view reads HTML back only through the editor's schema and names what it left out (`htmlLeftOut()`); a rich text is never saved as HTML.

## Layers over a background, backdrops and the hue (D534, `src/lib/background-layers.ts`, `src/lib/backdrops.ts`, `src/lib/hue.ts`)

- **Layers over a background, backdrops and the hue (D534, `src/lib/background-layers.ts`, `src/lib/backdrops.ts`, `src/lib/hue.ts`)**: a row or
  column keeps its `background` and takes up to `LAYERS_MAX` layers over it (`backgroundLayers`, the lowest first: a glow, a pattern, a
  horizon, a picture), drawn by `BackgroundLayers` through `PartBackground` (pass `layers` and `hue` wherever a part's background is drawn)
  as real elements in a frame of their own, never pseudo-elements. A picture layer (D537) is the owner's own file: whatever walks a
  page's pictures walks the layers' too (`layerPictureUrls()`; small copies in `withSmallCopies()`, copying to another store in
  `mapTemplateMedia()` through `mapLayerPictures()`), its address is checked as `http(s)` by the schema and again by `layerDraw()`, it is
  an `<img>` with an empty alt text, and the hue does not turn it. A layer is only names from the lists, `#rrggbb` colours and whole numbers inside
  limits (`background-layers-schema.ts`); it reaches the page through `layerDraw()` (attributes and `--fx-*` properties, each value remade)
  and `layerFx()` (its travel on the frame's scroll timeline as `--fx-sk`, its movement by itself as `data-fx-amb`), drawn by `motion.css`:
  never write a layer's value into a style yourself. A new layer starts at its kind's depth (D584: `GLOW_DEPTH`, `HORIZON_DEPTH`,
  `PATTERN_DEPTHS`, `PICTURE_DEPTHS`), never *With the page*, and a change of pattern or fit carries the depth only where the owner left
  the old kind's (`setPattern()`, `setPictureFit()`); a new kind gets a depth there too. A new kind, pattern, fade or movement is an id in `background-layers.ts`, its CSS in
  `motion.css` (a test fails without it), its words in `BACKDROP_WORDS` and `backdrops.nb.ts`, and its fields in `backdrop-fields.tsx`; only
  `translate`, `scale` and `opacity` move, and a glow or a horizon is a gradient on a box no larger than the frame needs, never a
  shadow or an element larger than the part. A layer is two elements, the one that travels and inside it the one that draws; a layer's
  `blur` (D535, depth) is a filter on the one that draws (`[data-fx-soft] > *`), never on the one that travels and never animated, so it
  is painted once and only moved, and whatever draws reaches past the frame by twice the blur (`--fx-e`). `backgroundHue` turns every colour of the
  background and its layers (`shiftHue()`, Oklab: as light and as strong as before); whatever reads a part's background colours reads them
  turned (`huedBackground()`: the part stylesheet, `surfaceOf()`, the page check). A ready-made backdrop (`BACKDROPS`) is plain page
  content (`backdropPatch()`); a new one must keep its tone at every hue and pass the page check with theme text (`backdrops.test.ts`).
  The builder's panel (`BackdropPicker` for Homer, `LayerFields` for Lisa) is loaded lazily and reads its words with
  `useHandedText("backdrops")`, which come with the settings panel's (`builderPanelTexts()`), English from `backdrops.ts` otherwise: keep
  it out of `builder.en.ts`, which every admin screen loads first.

## Text on a part's own background (D390, `src/lib/background-surface.ts`)

- **Text on a part's own background (D390, `src/lib/background-surface.ts`)**: a row or column whose own background hides what is behind it is
  marked `kz-on-light`/`kz-on-dark` by `rowBox()`/`columnBox()` (`surfaceClass()`), and `themeCss()` gives what it holds that colour set, so text
  in the theme's colours reads on it in both; a new box that draws a part's background takes the class too. A button disabled while it sends
  gets the focus back from `KeepFocusEverywhere` (one listener per page, storefront and Kaizena Flow's own site), so a new form needs nothing.
  The page check reads the same (D534): text with no colour of its own on such a part is held to the theme's colour made for that
  background (`ThemeSet.onLight`/`onDark`, filled by `themeSetsOf()`), whatever set the page shows, and a background whose hue is turned is
  read in the colours it is drawn in.

## Text colour (D180, `docs/text-colour.md`)

- **Text colour (D180, `docs/text-colour.md`)**: a text's colour and opacity are two more `Typography` keys (`color` as `#rrggbb`,
  `opacity` 0–100, solid unless set), per kind of text and per screen size like the others, on every component, row and column;
  the part stylesheet writes them (`colourCssAt()` in `typographyRules()`) as `:where()` rules with `!important`, as the inline
  styles they replace were, and a row's or column's passes down. The Typography panel opens with Colour (`ColorField` in
  `src/components/admin/colour-field.tsx`: picker, hex, ×, opacity slider, the theme's swatches from `PageOwnerContext.colours`,
  `themeSwatches()`/`platformSwatches()`). A colour with an opacity becomes CSS only through `colourCss()` (`src/lib/colour.ts`,
  text and colour backgrounds alike). Text colours kept on their own before (a heading's, a button's, each of a dual button's two
  in its `first`/`second` role, a grid's and a form's button's) are folded in on read by `foldTypography()`; never write
  `textColor` on a block again (a header's overlay keeps its own, a social link's custom colour and an icon list's icon colour are
  not text colours). Rich text's colour is the `textStyle` mark, kept by `cleanRichText()` only as `#rrggbb` and 0–100 and drawn
  by `<RichText>` as a style on a span; inline markup in plain text fields stays classes only. `pageIssues()` blends a colour with
  its opacity over its background (`blend()`) before `contrastRatio()`, at every screen size (`valueAt()`, `colourAt()`), taking a
  block's colour from its column or row where it sets none, and checks rich text's marked colours.

## Duplicating pages (D126, `src/lib/page-duplicate.ts`, `src/server/page-duplicate.ts`, `DuplicateButton`)

- Duplicating pages (D126, `src/lib/page-duplicate.ts`, `src/server/page-duplicate.ts`, `DuplicateButton`): a copy goes through `savePage` as an unpublished draft (never anything but that), from the builder with the editor's current content minus `globalEdits`/`fields`; anything new kept per page (like custom field values) is copied there too.

## Combined listings (D566, `docs/combined-listings.md`, `src/server/product-groups.ts`, `/admin/{store}/products/{id}/listing`)

- **Combined listings (D566, `docs/combined-listings.md`, `src/server/product-groups.ts`,
  `/admin/{store}/products/{id}/listing`)**: separate products are shown as one listing only through `product_groups` and the
  products' `group_*` columns, written only by `src/server/product-groups.ts` (`products:write`). A product is in one listing at
  most; a listing of fewer than two products is dissolved. Shoppers see a listing only through `groupsFor()` in
  `src/server/catalog.ts`, inside the cached catalogue reads: offered, active products only (`OFFERED`), and nothing for a listing
  with fewer than two of them. Each product keeps its own page, canonical, price, stock and reviews; never merge them into one
  product or redirect between them.

## Product layouts (D79, `src/lib/product-layout.ts`, `src/components/product-parts.tsx`, `src/server/product-layouts.ts`)

- Product layouts (D79, `src/lib/product-layout.ts`, `src/components/product-parts.tsx`,
  `src/server/product-layouts.ts`): a product's page is a layout of rows
  with `product` blocks (`PRODUCT_PARTS`) drawn by `ProductPartView` with the
  product; `ProductLayoutView` renders a layout for the site and the admin
  preview. Layouts are pages of type `product_layout` (store only, no
  terms; `savePage` refuses product blocks elsewhere), chosen by
  `productLayoutFor()`: the product's, its nearest category's, a tag's, the
  store's (`product_layout_id` on `products`, `terms`, `stores`), else
  `DEFAULT_PRODUCT_LAYOUT`. A new part goes in `PRODUCT_PARTS`,
  `ProductBlock`'s settings, `ProductPartView`, `productPartShows()` and the
  builder's `ProductFields`/`ProductStandIn`. Keep the product's details
  outside `<Suspense>`; only the buy part streams in. The buy part's
  `quantity` (D430: `buttons`, `box` or `hidden`) overrides the store's
  quantity chooser (`stores.quantity_picker`) on the layout's pages; absent,
  the store's applies (`pickerFor()`).

  The *Product question* part (D431, `part: "question"`, `src/lib/product-question.ts`) is one component with a Kind: *Question* (to the
  support inbox, or emailed while support is off, with optional copy addresses) or *Request a quote* (a quote request of the product, D431);
  the owner sets the heading, the words over it, the button, the thank-you message and, one step away, which fields are asked or required
  (the email address always is) and the copy's addresses. The buy part's `quote` places *Request a quote* beside (default) or instead of Add
  to cart where the store offers quotes.

## Modals (D121, `src/lib/page-modal.ts`, `src/components/page-modal.tsx`, `ModalFields`)

- Modals (D121, `src/lib/page-modal.ts`, `src/components/page-modal.tsx`, `ModalFields`): a row with `modal` set (`RowModal`: key,
  triggers, frequency, look) is not in the page's flow; `PageRowView` draws it through `ModalRow` in a native `<dialog>`
  (`PageModal`), so pages, articles, headers and footers (site-wide), product layouts and Kaizen's pages all get it. Its content
  is an ordinary row; its Design tab is the panel's (`rowBox(row, mode, true)`, `modalPanelClass()`). Anything counting rows for
  the page's flow uses `flowRows()` (`pageRoomClass`, `headerOverlays`, main heading); a new such count does too. Its dialog id
  `modal-{key}` is a page id (`htmlIds()`, `repeatedHtmlId()`), and `copyRow()` gives a copy a fresh key. Triggers are delegated
  listeners (one click listener on `document`, `hashchange`, timers, `mouseout`), never inline handlers; the timer and exit intent
  open by themselves at most once per page view, never over another modal, never on working pages (`autoAllowed()`) or in the
  builder. Frequency (`shouldAutoOpen()`, `rememberClose()`) is stored as `kaizen_modal_{key}`, a `preferences` item in
  `KNOWN_COOKIES`, written only after consent (`mayRemember()`), and declared by `usesRememberedModals()`, which reads the generated column
  `remembered_modal`, whose expression must match the rule of `src/lib/page-modal.ts` (`src/db/commerce.test.ts` holds the two together);
  changing the rule is a migration that drops and adds the column. New interface text goes
  in `m.modal`. A modal row that nothing in shows (`rowShows()` in `src/lib/page-content.ts`, the one rule of the site, a header's
  overlay and the builder: mostly a row whose only component is a newsletter or email form with no recipients) is left out of the
  page like any empty row, so its dialog is not there and no link or class can open it (D188): the canvas badge (`ModalBar`), the
  Modal settings and a button's `ModalPicker` say so (`MODAL_LEFT_OUT`).

## Claim your discount: a cart left, and a claim link (D932, `cartLeft`, `src/lib/claim-link.ts`, the route `cart/code/[code]`, `src/server/claim-codes.ts`, `ClaimCodeField`)

- **Cart untouched (hours)** (Display's `cartLeft`) is the hours since the shopper last changed a cart that holds something, read only from
  `carts.updated_at` through `getCart()`'s `changedAt`: a new writer of a cart that is not the shopper's own change (a job, a sweep) must
  not set `updated_at`, or every popup on a cart left would wait again.
- **A claim link**: a button's *Link to* *Discount* writes `/cart/code/{CODE}` (`claimHref()`, read back by
  `claimCodeOf()`/`linkKindOf()`), choosing among the store's shared codes only (`claimCodeChoices()`; never a single-use or reward code;
  absent on Kaizena Flow's own pages and with the shop off, where a claim link stays an address). The codes and the field's words
  (`claim-code.en.ts`) arrive together when the field opens (`claimChoicesAction()`, the editor's `ClaimCodesContext`), never with the
  builder's first words, whose budget (`admin-handed.baseline.json`) has no room. The functions stay out of `discounts.ts`, which every page
  reaches. The route puts the code on the cart only through `claimCartCode()` (a
  cart made only for a code the store has, then `addCartCode()`), answers the same whatever the code, and opens the cart or a store path in
  `?to=` (`claimTarget()`, never another site). The link stays under `/cart`: a pay path, so a full page load that nothing fetches ahead, and
  a store path drawn under the visitor's market (`withStoreLinks()`); never move it to a path a link may prefetch. A claimed code on an empty
  cart is said by the empty cart (`codeSaved`).
- **A plan's code** (D934): on Kaizena Flow's own site (the house store's builder, `claimChoicesAction()`, and the platform's,
  `platformClaimChoicesAction()`) the field answers `plan: true` with the platform's typed plan codes (`planCodeChoices()`) and writes
  `/sign-up?code={CODE}` (`planClaimHref()`, read back by `planCodeOf()`). Its path to the plan is in `docs/rules/admin/platform.md`
  (*Self-serve sign-up*).
- **First visit** (D933, Display's `firstVisit`, *Yes* or *No*) reads the browser's first-visit cookie per request (`firstVisitOf()` in
  `src/server/visibility.ts`, loaded by `import()`), under preference consent: unknown holds for nobody. Its cookie and banner are in
  `docs/rules/storefront.md` (*The first-visit cookie*).

## Headers and footers (D80, `src/lib/site-layout.ts`, `src/components/site-parts.tsx`, `src/server/site-layouts.ts`)

- Headers and footers (D80, `src/lib/site-layout.ts`, `src/components/site-parts.tsx`,
  `src/server/site-layouts.ts`): pages of type `header` and `footer` built
  with `site` blocks (`SITE_PARTS`, drawn by `SitePartView` with a
  `SiteContext`, a store's in its country or Kaizen's); `siteLayoutFor()`
  gives the chosen one (`header_id`/`footer_id` on `stores` and
  `platform_settings`), else the layouts draw the standard `StoreHeader`/
  `PlatformHeader`. Menus in them are `menu` blocks (D85), not site parts.
  `siteLayoutProblem()` keeps site blocks in headers and
  footers, the owner's own parts, and the business details and cookies link
  in footers. A header's `overlay` lies over pages that `headerOverlays()`
  covers (only over a first row with a background): pages mark themselves
  `data-header-overlay` and render `HeaderOverlayMark` (visited pages stay in
  the document hidden, so the shown one marks `<html data-overlay-on>`), and
  _styles/base.css does the rest. A page may have a header of its own (`PageContent.header`, the *Header* setting made for the
  special pages, 21 November 2026; only the owner's headers, `isOwnHeader()` in `savePage()`): `StorePageArticle` (given `shop`)
  and `PlatformPageView` draw it above the page (`headerLayoutById()`, `pageOwn`), render `PageHeaderMark`, and _styles/base.css hides
  the site's header while it is shown, as the overlay's mark does; one not published shows the site's. The phone menu's links stay
  the site header's. The phone's bottom bar (`HidingBottomBar`) dresses as the slide-out menu (21 November 2026): it copies the
  header menu button's drawer background, colour set and blur (`DrawerLook`), and its Menu button takes that button's `data-menu-*`,
  so a new look setting of the menu reaches the bar through `DrawerLook` too. Its links are the store's choice (D949): a menu named in
  `navigation.bottomMenuId` (Header and footer's *Phone's bottom bar*) puts its first four top links in the bar (`barLinks()`,
  `src/server/stores.ts`), each with its own icon or its kind's (`barIcon()`, drawn by `BarIconView` in `store-layout.tsx`), then Menu;
  none, or nothing to show, is the standard bar. The bar's code stays on the server (`readNavigation()`, `withBarIcons()`,
  `withSentBarIcons()`, `BAR_ICONS`): the shared `navigation.ts` and `navigation-schema.ts` that shoppers' scripts carry hold only its types. `StoreBottomBar` and `PlatformBottomBar` draw both. A new part goes in
  `SITE_PARTS`, `SiteBlock`, `SitePartView`/`sitePartShows()` and the
  builder's `SiteFields`/`SiteStandIn`.

## Design themes (D60, `src/lib/theme.ts`, `src/server/themes.ts`)

- Design themes (D60, `src/lib/theme.ts`, `src/server/themes.ts`): a store's
  look is `stores.theme` (template, saved theme, settings; `parseStoreTheme()`
  fills gaps from the template), edited at `/admin/{store}/settings/design`
  (`ThemeEditor`); saved themes are `commerce.store_themes`. Storefront code
  draws the theme through variables and classes, never fixed colours: the
  main action is `button-primary`, buttons and chips `rounded-button`, page
  containers `max-w-(--content-width)`, headings `font-heading`, product
  cards `product-card`/`product-card-image`, highlights `bg-accent
  text-accent-foreground`. A new setting goes in `ThemeSettings`, both
  templates, `themeCss()`/`themeAttributes()` and the editor. The cookie popup's look (D883) is `ThemeSettings.consent`, the *Cookie popup*
  card on every `ThemeEditor` (stores and Kaizena Flow's Site design alike). Store fonts
  are the theme's (`store.fonts` is derived from it). Logos are drawn with
  `LogoPicture` and `darkBehindLogo()`, which swap in the logo for dark
  backgrounds (`navigation.logoDark`) where the theme puts it on a dark one.
  A store's theme is drawn on `<html>` under `STORE_THEME_SELECTOR` (D268), heavier than _styles/base.css's own colours for a mode, so a theme
  that is always dark keeps its own. Kaizen's own site has a theme too (D235, `platform_settings.theme`, a store's
  shape, read by `platformTheme()`/`getPlatformTheme()`: Minimal until changed,
  which is what Kaizen always looked like, with `platform_settings.fonts` laid
  over it): drawn by the platform layout as a store's (`StoreThemeStyles`,
  `themeAttributes()`), laid under Kaizen's pages by `themeLayersFor(null)`,
  and edited in Kaizen's page builder's Theme tab and saved colours
  (`savePlatformThemeTab()`, `savePlatformThemeLibrary()`, sharing the store's
  `themeTabSettings()`/`librarySettings()`). Kaizen's builder is the store's
  builder given Kaizen's context: a new builder capability is wired into both
  `pages/context.ts` files, or said why it is a store's only.

## Fonts (D59, `src/lib/fonts.ts`, `src/server/fonts.ts`)

- Fonts (D59, `src/lib/fonts.ts`, `src/server/fonts.ts`): Google Fonts,
  always self-hosted. A family is installed (`installFont()`: downloaded once
  into `commerce.fonts`/`font_files`) before anything uses it, from the
  picker (`FontPicker`, through the owner's `installFont` action) and again
  when a page or a site's fonts are saved; sites load `/api/fonts/css/{slug}`
  (`<FontLinks>`), never Google. A site's fonts are its theme's (D60) /
  `platform_settings.fonts` (heading and body; `siteFontStyle()` on the
  layout's body); a row's, column's or block's is its typography's `family`
  (D179, per kind of text and size), drawn as the family's `kf-{slug}` class
  by `blockBox()` (a family that differs by size as a rule), and listed by
  `partFonts()`/`pageFonts()` for its stylesheet and its install on save.
  (D316) A stylesheet linked with `precedence` that fails to load makes React give
  up the streamed `<Suspense>` boundary holding it (drawn again in the
  browser, the server's copy left hidden: two of everything), so the route
  never fails one: a slug of `FONT_SLUG`'s shape with no stylesheet (not
  installed, kept empty, the database not answering) is an empty stylesheet
  with a short cache, `fontCss()` keeps a miss for seconds only, and
  `<FontLinks>` links no other name (`e2e/missing-font.spec.ts`). An empty
  stylesheet counts as not installed, so `installFont()` replaces it.

## Kaizena Flow's own site in more than one language (D312, `docs/platform-admin-i18n.md`, `src/lib/platform-lang.ts`)

- **Kaizena Flow's own site in more than one language (D312, `docs/platform-admin-i18n.md`, `src/lib/platform-lang.ts`)**: English
  The links to a page in the site's other languages are the *Languages* part of Kaizena Flow's header or footer (D427, `SitePart`
  `languages`, Kaizena Flow's only, drawn by `LanguageSwitch` while more than one language is on), placed by the owner: nothing is
  added under a footer of the owner's by itself (the standard footer, drawn when there is none, has them). Kaizena Flow's built
  pages keep room above a first row that draws no box and none under the last, so the page meets the footer
  (`pageRoomClass(c, "pt-10", "")`).
  at its addresses as ever, Norwegian under `/no` (its language still tagged `nb`) in the route group `(platform-nb)` (a root layout of its own, `PlatformRoot` with
  `lang`); a platform route is a thin page over its shared view in `src/components/platform-routes/` taking `lang`, so a new platform
  page gets a Norwegian twin there too. Build the site's own links with `platformPath(lang, path)` (header, footer, menus, `GridPlace.lang`),
  metadata with `languageMeta()` (canonical and `hreflang`); never redirect by the browser's language (`LanguageHint` only suggests). A
  language is offered only while `platform_settings.locales` names it (`getPlatformLangs()`, `/no` a 404 otherwise) and is turned on at once
  from Platform → Languages, with no review first (the owner). Norwegian legal and financial words come
  from the glossary (`src/lib/i18n-glossary.ts`; its test holds every Norwegian catalogue to it) and legal pages state rights in the law's
  own words (`LEGAL_WORDING_NB`, proofread by a person; the withdrawal form from the state form Q-0319B). The chrome's words (header,
  footer, the routes' own words, sign-up and its errors, cookies, not found, unsubscribe, the theme cards) are `platformText(lang)`
  (`src/lib/platform-text.ts`, `src/lib/messages/platform-{en,nb}.ts`, Norwegian by hand), never written into a component
  (`platform-chrome.scan.test.ts`); a new word of the chrome goes in both catalogues. The theme store too (P3): `/no/themes`,
  `/no/themes/{slug}` and the preview `/no/themes/{slug}/preview` (its own root, `(theme-preview-nb)`), `/no`, `/no/{slug}` on the theme
  store's host (`themeHostRoutes()`), every link through `themeStorePath(sub, lang)` and the helpers that take `lang`; its words are
  `platformText(lang).themeStore` (a client part's as plain texts with `{name}`), and a theme's own summary, description and highlights in
  a language are `listing.words` (`readListingWords()`, the listing form's *In Norwegian*, launch themes' `LAUNCH_WORDS_NB`), laid over the
  English by `inLanguage()`, which names what stays English (`english`) for `lang="en"`; a language's prefix is never a theme's address.
  Kaizena Flow's pages (P4): written in English with the site's other languages' texts over them (D55; `ownerLanguages(null)` is
  `PLATFORM_PAGE_LOCALES`, `en` then `nb-NO`, so the builder's translate mode and `translatePlatformPageAction` serve them), drawn in a
  language only through `inPlatformLang()`/`pageLocaleOf()` (pages, articles, metadata, the 404 page, Kaizena Flow's built header and
  footer, page grids by `place.lang`); words are edited on the site in English only (`editable`, `textEditable`), and menu links have a
  label per language (`platformMenuLink(…, locale)`, page titles from `MenuPage.titles`). A new place that draws a Kaizena Flow page in a
  language goes through `inPlatformLang()`.
  The admin's language (A0, `src/lib/admin-lang.ts`): per account (`accounts.admin_locale`, `en` or `nb-NO`, set from the browser's
  `Accept-Language` at the first sign-in by `setFirstAdminLang()`, chosen on Your account and in the account menu), never per store. Its
  words are catalogues per area (`src/lib/admin-messages/{area}.{en,nb}.ts`, English the type), read on the server
  as `<AREA>_WORDS[lang]` (the area's module in `src/lib/admin-words/`; several areas: `areaTexts()` in `src/lib/admin-area.ts`; step 2.25) and `useAdminText(area)` under the signed-in layout's `AdminTextProvider`; `admin-strings.scan.test.ts` counts English written
  into admin files against `admin-strings.baseline.json`, which only shrinks (rewrite it with `UPDATE_ADMIN_STRINGS=1` after a
  conversion), so a new admin word goes in a catalogue. The shell (A2): `AdminFrame` takes `lang` (the `shell` catalogue); the
  navigation stays English in `store-nav.ts`, `owner-nav.ts` and `platform-nav.ts` and is shown through `navWord()` (`NAV_NB`), so a new
  section, heading, page label or card line gets its Norwegian in `nav.nb.ts` (`admin-nav-words.test.ts`), and a new `ADMIN_PAGES` entry its
  Norwegian title and words in `pages.nb.ts` (`PAGES_NB`, matched by `findPages()`; the title the navigation's word,
  `admin-pages-nb.test.ts`). The overviews (A3): the setup wizard is the `setup` catalogue, Home, the control center and Your
  stores the `home` one; `attentionFor()`, `changeText()` and the demo content's words take the catalogue's words (English unless
  given), so a new attention item is a `{ one, many }` pair in both `home` catalogues read through `countWords()`, and an order's
  status in a list is `common.orderStatus`. Orders (A4) are the `orders`, `order`, `drafts`, `returns` and `invoices` catalogues:
  a page hands its client parts their slices with `AdminTextScope`, a library function that writes words takes them as an optional
  last parameter (English, unchanged, when none are given), and a server action's refusal before a member is known uses
  `actionAdminLang()`, never `requestAdminLang()`, which needs a request. Products (A5) are the `products`, `product`,
  `inventory`, `giftCards`, `reviews` and `fields` catalogues; a page that draws another area's part adds that area to its
  `AdminTextScope` (the field parts read `fields`, the term picker `products`). Customers and marketing (A6) are the `customers`,
  `privacy`, `marketing`, `discounts` and `loyalty` catalogues; an English refusal a server module writes for its other readers
  (the AI manager, the tools) is shown in the account's language by matching the catalogue's templates (`marketingProblem()`,
  `discountProblemText()`), and stays as written when none matches. The Website section (A7) is the `builder`, `blocks`,
  `website`, `design`, `redirects` and `experiments` catalogues; a store's editor pages scope all six areas the builder draws
  (`builder`, `blocks`, `fields`, `products`, `design`, `website`), so a new part in the builder that reads another area adds it
  there. Settings (A8) are the `settings`, `tax`, `payments`, `shipping`, `notifications`, `legal`, `staff` and `billing`
  catalogues; the "feature is off" notice is `common.features`, and a built-in role is named through `roleNameIn()` (a role an
  owner typed stays as typed). Analytics (A9) is the `analytics`, `finance`, `taxReports` and `reports` catalogues; a shared
  analytics part reads `analyticsWords()` (the language `analyticsContextFor()` set for the request, English for tools, CSV files
  and jobs), and no figure ever comes from the words. Support, Work, the AI manager and the emails to owners and staff (A10) are
  the `support`, `work`, `assistant` and `staffEmails` catalogues; an email to staff is built in each recipient's `admin_locale`
  (a contact address in the store's main language when it is nb), and the AI manager is told to answer in the account's language.
  Kaizena Flow's own admin and the remaining store pages (A11) are the `platform`, `platformSite`, `platformTools` and `bookings`
  catalogues; a component shared between the platform and stores reads one area, and every page that draws it scopes that area.
  A request to open a store keeps its language (P6, `access_requests.locale`): its emails are `accessEmail()` (`src/lib/access-emails.ts`,
  `platformText(lang).accessEmails`, kinds `platform.access_*`), sent once each by `sendAccessEmail()` in `src/server/platform.ts`, and
  the new owner's admin starts in it. The stores' Norwegian legal starters state every right from `LEGAL_WORDING_NB` and cite its section
  (P5, `RIGHT_STATEMENTS` in `legal-wording-nb.test.ts`): a new statement of a right goes there with its passages. Kaizena Flow's own terms, privacy notice and
  data processing agreement (P5, `src/lib/platform-legal.ts`, texts by hand in `platform-legal/{en,nb}.ts`, the same sections in both) are
  made and published only by `writePlatformLegalPages()` from Platform → Pages (English the page, Norwegian its `nb-NO` texts; facts from
  the business details, a missing one a placeholder, never invented); a new sub-processor is named in both languages' privacy notice and
  data processing agreement. What a page draws from code or data rather than its own texts follows the page's language too (the `/no` sweep
  of 2026-11-06, every page compared with its English twin): `placeLang()` is the page's language on Kaizena Flow's pages (a modal's close
  button, D121), a table says its icons and an untitled section in it (`TableSection`, `t(lang).icons` and `tableSection` in every
  hand-written language, D201), a platform menu's screen-reader name is said by `platformMenuName()` (`menuNames` by the name the admin
  gave, else "Meny"), sign-up's look cards by `designCardsIn()` (the Standard card, each theme's `listing.words`, the demo store's
  `packDemo`), a theme page's changelog from `changelogIn` (`themeChangelog()` with `platformText(lang).themeStore.changelog`, a launch
  theme's note by its English, and the admin's `whatsNew` words) and its structured data's genre in it, and the media library's alt texts
  have their `nb-NO` in `media.alt_translations`. The site's default title is per language in the platform's SEO settings (`seo.title.nb`).

## The docs portal (wave 14 unit E, D442, `src/lib/docs-content.ts`, `src/lib/docs-host.ts`, `src/server/docs.ts`, `content/docs/`)

- **The docs portal (wave 14 unit E, D442, `src/lib/docs-content.ts`, `src/lib/docs-host.ts`, `src/server/docs.ts`, `content/docs/`)**:
  an article is a Markdown file `content/docs/{track}/{section}/{slug}.{lang}.md` (the owners' track in `en` and `nb`, the developers' in
  `en`) with the front matter `compileDocs()` reads, its section titled by `_section.{lang}.md` (which may also hold a short body, drawn above the section's pages and checked as an article's: the WordPress plugin's downloads), written from the rules and the code, never
  from memory, naming its decisions in `sources:` and shipped in the same commit as the change it describes. Its body is the docs' Markdown
  (`docs-markdown.ts`): a subset read into a tree that React draws (`DocsMarkdown`), never HTML; a link goes only to `/docs/…` (written as on
  Kaizena Flow's site, whichever host serves the docs), `#a-heading`, the site's own routes, an admin page as the admin map has it
  (`/admin/{store}/…`) or `https:`/`http:`/`mailto:`, and a picture only to `public/kaizen/docs/`. `src/lib/docs-content.test.ts` compiles
  every file and fails on any problem: front matter, `DOC_AREAS`, links and anchors, admin addresses, decisions, pictures, features, an
  owners' page in English without its Norwegian page unless `content/docs/missing-nb.json` gives the reason, and operations and tools once
  unit A's registries exist. The files are read from disk by `docsIndex()` alone (traced into the docs' routes, `outputFileTracingIncludes`),
  never imported. Every address is prerendered in the route groups `(docs)` (`/docs/…`) and `(docs-nb)` (`/no/docs/…`), each a root layout
  of its own (`DocsRoot`, the platform's theme, no site chrome or scripts), drawn by `src/components/docs/docs-routes.tsx`; the frame's words
  are `platformText(lang).docs`. Build the docs' addresses with `docsPath()`, `docsUrl()` and `docsSiteHref()` (on `NEXT_PUBLIC_DOCS_HOST`
  the docs are the host's root and `docsHostRoutes()` routes it as the theme store's host is routed); no docs page is ever under `/api`. Each
  page also answers as Markdown at its address plus `.md` (the route `/docs/md/…`), and the docs have their own `sitemap.xml`, `llms.txt`,
  `llms-full.txt` and, on their host, `robots.txt` (`docs-text.ts`). *Was this page helpful?* is `commerce.docs_feedback`, holding nothing
  about the reader, written only by `src/server/docs-feedback.ts` through `/api/docs/feedback` (`sameSite()`, budget `docs_feedback`, a
  page the docs have, a sentence only by its answer's id within the hour) and read at `/admin/platform/docs/feedback`. The generated
  reference (E4) and the guide (E5) build on `docsReferencePath()`, the host's `/reference` and the search below (its index and its hand-over).
- **The docs' search (wave 14 unit E3, D443, `src/lib/docs-search.ts`, `src/lib/docs-search-rules.ts`, `src/lib/docs-index.ts`, `src/lib/docs-reference.ts`,
  `src/server/docs-search.ts`)**: one engine, `searchDocs()`, behind the API `GET /api/docs/search` (public, no same-site rule, budget `docs_search` that
  fails closed), the dialog and the search page `/docs/search` (`/search` on the docs' host), whose panel (`DocsSearchPanel`) is the same in both. Its
  index, `commerce.docs_index` (SQL only), is rows `docsIndexRows()` makes from the articles and unit A's contracts, written only by `refreshDocsIndex()`
  when their fingerprint moved (the five-minute dispatcher; a search that meets an empty index writes it first), with vectors from the platform's AI when
  it has an embedding model; search works without them. A new article or contract needs nothing more: its rows come with the deploy. Never read the
  contracts (`docs-reference.ts`) from a docs page: a section's filters (`DocsSectionFilters`) count its own articles' rows at build. A reference item
  leads to the article that names it in `operations` or `tools`, else to `REFERENCE_PAGES` until unit E4's pages. Every filter value, order and
  *Show more* is a link to the search page with the search in its address (a plain click with JavaScript searches in place), so the page works without
  JavaScript (drawn at request, `instant = false`, nothing streamed) and an address shares a search; keep it so. A synonym goes in `DOCS_SYNONYMS` only
  when readers are known to use the word for what the docs name otherwise, both ways, reviewed. Misses (`docs_search_misses`, the words by `missQuery()`)
  and reads (`docs_reads`, for *Most read*, never under GPC or DNT) are counts with nothing about the reader, one reader's same search or page once an
  hour, through `/api/docs/search/miss` and `/api/docs/read` (`sameSite()`, budgets `docs_miss` and `docs_read`); the gap list is at Platform → Docs
  feedback. The guide's hand-over (`DOCS_ASK_EVENT`, `?ask=`) is shown only while `DOCS_GUIDE_READY`, which unit E5 sets. Words are
  `platformText(lang).docs.finder` in English and Norwegian.

## Sites' icons (D62) are `navigation.favicon` (a 512 and a 64 pixel PNG made in the browser by `squareIcon()`), linked by `siteIcons()` in every…

- Sites' icons (D62) are `navigation.favicon` (a 512 and a 64 pixel PNG made
  in the browser by `squareIcon()`), linked by `siteIcons()` in every root
  layout's metadata; `/favicon.ico` redirects to the site's icon, and
  Kaizen's default is `public/kaizen/favicon.ico`.

## Menus (D85, `commerce.menus`, `src/server/menus.ts`, `MenuEditor`)

- Menus (D85, `commerce.menus`, `src/server/menus.ts`, `MenuEditor`): each
  owner's (a store's, or Kaizen's with a null store) named lists of links,
  edited at `/admin/{store}/menus` and `/admin/platform/menus` after
  WordPress's editor (add from pages, products, categories, tags, articles,
  the site's own links or a custom link; order by dragging, a link under the
  one before it by dragging right or the Move buttons). Items are a flat list
  with `depth` (0–`MENU_MAX_DEPTH`, each at most one deeper than the one
  before; `MenuEntry`), turned into a tree by `menuTree()`; moves are the
  pure functions in `src/lib/menu-structure.ts`. Menus know nothing of
  places: the standard header (and the phone's menu) and footer show the
  ones chosen under Header and footer (`header_menu_id`/`footer_menu_id` on
  `stores` and `platform_settings`), the phone's bottom bar the one in `navigation.bottomMenuId` (D949, a top link's
  `MenuEntry.icon` its icon there; `menuUses()` lists it as `bottom`), and a `menu` block (`MenuBlock`,
  `MenuSection`) shows one by id in any page, header or footer. Store menus
  come with the store (`store.menus`, saves `updateTag(storeTag)`); Kaizen's
  with `getPlatformChrome()`. Draw any menu with `MenuLinks` (store or
  platform), which renders `MenuTreeView` (`src/components/menu-view.tsx`:
  side by side with lists opening below on hover or focus, a column, or the
  phone's drawer). A list or mega menu (`data-menu-panel`) opens 0.1 s after the pointer or focus reaches its link and stays 0.3 s
  after it leaves (`_styles/base.css`), so a slanting way to it holds and the one opening lies over one closing; a pressed link shuts it
  at once (`MenuCloser`). It opens on plain `:hover` in `_styles/base.css`, never Tailwind's `hover:`, which holds only under `(hover: hover)`:
  a touch-screen laptop or a tablet with a trackpad may count touch as its main input, and its pointer then opened nothing
  (`e2e/menus.spec.ts`). Its words start at the left whatever the menu block's alignment, and a list is as wide as its longest
  link, up to 20rem. A top link can be a mega menu (D87, `MenuEntry.mega`:
  columns and centring; the links right under it take a picture,
  `MenuEntry.image`), drawn side by side across the header's width. `clone_store()` copies menus and `clone_page_content()`
  swaps their ids in copied pages.

## The theme store's pages (D285, `src/lib/theme-store-parts.ts`, `src/components/theme-store-section.tsx`, `src/components/theme-page-parts.tsx`)

- **The theme store's pages (D285, `src/lib/theme-store-parts.ts`, `src/components/theme-store-section.tsx`, `src/components/theme-page-parts.tsx`)**:
  Themes is a rail section of its own beneath Website. `/themes` and `/themes/{theme}` draw the page chosen for the places `themes` and
  `theme` (`THEME_STORE_ROLES`, `platformPageForRole()`) while it is published, else the standard page drawn from the same parts; those
  pages are made (`createThemeStorePage()`, a draft in its place) and edited only from Themes (`themeStorePageHref()`), never listed under
  Pages or offered as its Special pages (`SPECIAL_ROLES`). The `themeStore` component (Kaizena Flow's pages only, `themeStoreProblem()`)
  is the themes list anywhere, and a theme's parts only where the route passes `GridPlace.themeSlug`; a new part is a key in
  `THEME_STORE_PARTS` with its copy, a case in `ThemeStoreSection` and a component in `theme-page-parts.tsx` the standard page draws too.
  The full-screen preview's Previous and Next are `previewNeighbours()` only.

## The media library (D88, `src/server/media-library.ts`, `MediaLibrary`)

- The media library (D88, `src/server/media-library.ts`, `MediaLibrary`):
  `commerce.media`, one row per uploaded file per owner (a store, or Kaizen
  with a null store), at `/admin/{store}/media` and `/admin/platform/media`.
  Every upload is registered: pictures through `uploadToLibrary()` (which
  the upload actions call; send the file's `name`), videos by `registerVideo()`
  when their upload starts; a new upload path does the same. Where a file is
  used is worked out on request by `mediaUses()`, so a new place that keeps a
  picture's address goes there too. Search is keyword plus meaning
  (`media_embeddings`, SQL only, `embedMedia()` from the five-minute cron for
  sites `refreshMediaEmbeddings()` lists: a picture new or changed, or a vector
  a week old, when where it is used is read again; every site once an hour),
  fused as the storefront's (a file's name is searched by name alone,
  `isFileNameQuery()`; vectors come from alt texts, never ids, D90); the
  address is read by `mediaQuery()`.
  Deleting removes the file from Storage (`removeStoredFiles()`) and the row; several are deleted together from *Choose files* (`deleteMediaMany()`, `MEDIA_DELETE_MAX` 100 a request, the library asks again for a larger choice, one audit entry a request, the confirmation says how many are in use).
  Alt texts (D89, `src/server/alt-texts.ts`, `src/lib/alt-text.ts`): a
  picture's in the main language (`media.alt`) and the others
  (`alt_translations`), by `alt_source` `ai` or `staff` (the AI never writes
  over staff's). The AI sees the picture's small copy (`imagePart()`) and
  what uses it, and its texts pass `parseAltTexts()` (claims filter, colours
  allowed); the library runs it on one or all pictures, the five-minute
  cron on new ones (`sitesDueForAltText()` lists a site only while a picture
  without a text is due; a language added since is filled by the hourly pass;
  after five failures in a row, `media.alt_tries`, only a person's run tries a
  picture again). The site shows them where a picture has no alt text of
  its own: SQL reads of product and variant pictures through
  `commerce.media_alt(url, locale)`, page loaders through `withPageAlts()`;
  a new place that draws a library picture does the same, and changes call
  `updateTag()` for the pages and catalogue tags. Uses carry `siteUrl`, the
  address on the site.
  Pictures from a person's Canva (D898, *Canva* in `docs/rules/admin/integrations.md`) come in as new items with
  `made_by = 'canva'` (an edited copy names `edited_from`), through `storePicture()` like any other.

## Kaizen's own header and footer (`/admin/platform/navigation`) use the store's `NavigationEditor` (logos, icon, which menus, and business details);…

- Kaizen's own header and footer (`/admin/platform/navigation`) use the
  store's `NavigationEditor` (logos, icon, which menus, and business
  details); menu links take platform kinds (`PlatformMenuLink`: a page by
  id, home, sign-up, sign-in, a web address); `getPlatformChrome()` feeds
  `src/components/platform-layout.tsx`.

## Light and dark (D99, `src/lib/color-mode.ts`)

- Light and dark (D99, `src/lib/color-mode.ts`): a person's choice is
  `data-color-mode` on `<html>`, else the device's; _styles/base.css, `dark:`,
  store themes (`themeCss()`) and logos (`LogoPicture`) follow it, so never
  read `prefers-color-scheme` directly (use `showsDark()`/`useShowsDark()`).
  The admin's is the account's (`accounts.color_mode`, Your account and the
  headers' switch); a store's visitors choose where `visitorSwitch` is on.

## Owners' own CSS (D100, `src/lib/custom-css.ts`, `CssPanel`)

- Owners' own CSS (D100, `src/lib/custom-css.ts`, `CssPanel`): a page's
  (`PageContent.css`) and the site's (`stores.custom_css`,
  `platform_settings.custom_css`, `saveSiteCss()`), edited in the builder's
  Custom CSS panel. Draw it only through `<CustomCss>` on the site and
  `<ScopedCss>` in the admin (kept inside its box), which check it with
  `cssProblem()` again; never put owner CSS in a page any other way. In the box a rule that starts at the page's root
  (`html`, `:root`, `body`) starts at the box (`pageRootsAsScope()`, as heavy as on the site), so the canvas draws what the site does.
  The panel's editor is `CssCodeEditor` (D394, CodeMirror, loaded only when the panel
  opens): its own suggestions are `src/lib/css-completions.ts` (`THEME_VARIABLES`, a
  new theme variable goes there; `knownClassNames()`), and the plain field stays its fallback; the live site's
  panel uses it too. Where a panel sits and how big it is are only `src/lib/panel-box.ts`, kept per browser.

## Stock and Add to cart on product tiles (D557, `src/lib/shop-tiles.ts`, `src/server/shop-tiles.ts`, `TileShop`, `/api/shop/tiles`)

- Stock and Add to cart on product tiles (D557, `src/lib/shop-tiles.ts`, `src/server/shop-tiles.ts`, `TileShop`,
  `/api/shop/tiles`): the store's switches are `commerce.product_settings` (Settings, Products), a grid's own choice
  `ContentGridBlock.shopTiles`, combined only by `tileAsk()`/`tileShows()`. The store's two switches are read on the server from a
  cached read under their own tag (`productSettingsCached()`, refreshed by `saveProductSettings()`), so a grid that would show
  neither draws no island and asks nothing; stock is never drawn on the server or cached: only a grid that shows it asks the
  route, once a page; a stock sentence is the product page's own (`tileStockText()`), and a product is buyable from its tile only
  when nothing must be chosen first (one variant, goods or bundle, no subscription it must have, a price shown, not sold out),
  through the product page's `AddToCart`.

## Basket notes: free shipping and you saved (D558, `src/lib/shop-notes.ts`, `src/server/shop-notes.ts`, `src/components/shop-notes.tsx`)

- Basket notes: free shipping and you saved (D558, `src/lib/shop-notes.ts`, `src/server/shop-notes.ts`,
  `src/components/shop-notes.tsx`): `STORE_NOTES` are shop parts that draw on several routes (`drawsOn()`), offered only on a page
  chosen for the cart, checkout, category or tag (`noteRolesOf()`), and product parts of the same names in product layouts. Free
  shipping follows `shippingCost()` with the market's flat rate; a saving is only a genuine reduction against the 30-day lowest
  price (`lineSaving()`, never a price list's, break's, subscription's, booking's or gift card's price) plus the cart's discounts,
  worked out in code, never by a model.

## Goes well with: upsells from the cart (D559, `recommendForCart()`, `src/components/cart-upsell.tsx`)

- Goes well with: upsells from the cart (D559, `recommendForCart()`, `src/components/cart-upsell.tsx`): the recommendations engine anchored on the cart, plain ranking only (never the AI, never a session), through the same pipeline and its exclusions; a new placement of it goes through `recommendForCart()`, and the standard cart draws it only while the store's recommendations are on.

## An Instagram feed (D560, `src/lib/instagram.ts`, `src/server/instagram.ts`, `InstagramBlock`, `InstagramSection`)

- An Instagram feed (D560, `src/lib/instagram.ts`, `src/server/instagram.ts`, `InstagramBlock`, `InstagramSection`): only the
  connected account's own posts (one per store, or Kaizena Flow's with a null store), never a public hashtag search; a page reads
  the posts kept in `instagram_accounts` (never Instagram), refreshed by the dispatcher's `instagram` job; every picture goes
  through `/api/instagram/…` from Instagram's hosts only (`isInstagramPicture()`), so a visitor's browser never loads from Meta;
  the token stays encrypted and is never logged or audited.

## A countdown timer and animated stats (D561, `src/lib/countdown.ts`, `src/lib/stats-count.ts`, `CountdownView`, `StatsView`)

- A countdown timer and animated stats (D561, `src/lib/countdown.ts`, `src/lib/stats-count.ts`, `CountdownView`, `StatsView`): a countdown only ever counts to a fixed moment the owner chose, the same for every visitor, and draws nothing once it has passed; never add one that starts again per visitor (false urgency). Stats' figures are the owner's own, in the server's HTML as typed; the count is decoration only, never under reduced motion and never read to a screen reader.

## Moving parts (D963, D964)

- A ticker band (`TickerBlock`, `src/lib/ticker.ts`), a heading's words that take turns with its second part (`HeadingBlock.turns`, `heading-turns.ts`) and a scroll story
  (`StoryBlock`, `story.ts`) are drawn on the server and moved by CSS alone; each one's CSS (`TICKER_CSS`, `TURNS_CSS`, `STORY_CSS`) is a
  `<style href precedence="parts">` drawn with the part, never in the site's stylesheet or `motion.css`, which every page loads (both are
  full, `e2e/performance.spec.ts`). A new rule for them goes in their own sheet. Their views load through one stand-in (`MovingPart`,
  `moving-parts.tsx`), so a page without them carries none of their files (`route-load.graph.test.ts`) and every store page names one more
  stand-in, not three.
- Every text is read once by a screen reader: a ticker's copies (`data-copy`) and the stacked words are hidden from it, with the whole
  words in a hidden line; a scroll story draws its stage or each step's own picture, never both. With less motion a ticker is a still,
  wrapped line, only the first word shows and the story's pictures sit above their steps; a ticker also stops under the pointer, on focus
  and with its Pause switch (a checkbox its CSS reads, WCAG 2.2.2), named in the band's own words, not the visitor text every page carries.
- Film grain is a pattern layer (`grain`, D534) with no colour or size: the `[data-fx-grain]` noise in `motion.css`, still at any scroll.
- A shoppable picture (`SpotsBlock`, `spots.ts`, `SpotsSection`) keeps a product spot's id only: its name, price and page are read on
  the server from the market (`listGridProducts`), and a spot whose product has no card there is not drawn. A card is a popover placed
  by CSS anchor positioning, centred where a browser lacks it; no script opens it. A spin (`SpinBlock`, `spin.ts`) stacks its photos
  and shows one; it is a slider the arrow keys turn. Both load through `MovingPart` and draw their CSS with the part.
- Into the cart (`fly-to-cart.ts`) loads after the first add, from `useFlyAfterAdd()` (Add to cart and the product bar only, never the
  shared `useOpenCartAfterAdd()`, which an order's booking changes carry), and flies only to a bag in view inside the server's
  `data-cart-link` mark (the store's `fly_to_cart`), never where the cart opens instead or for less motion.

## Interactions and the pointer (D966, D968)

- A part's looks and clicks live in its motion (`PartMotion.states`, `PartMotion.click`); `tidy()` keeps them, so a motion edit never
  drops them. A look is CSS in the part's own stylesheet (`stateRules()`), never a script; only switching (`data-kz-on`) needs one.
- The click script and the state sheet are reached by `import()` only (`initPage()` in the lazy motion runtime, `PartStyles`'s `StateSheet`, the canvas preview):
  a page without a click or a state loads neither, and neither may join a store route's static imports or the site's stylesheet.
- A part hidden until a click is hidden only `@media (scripting:enabled)`: without scripts every part shows. Its coming in waits for
  `prefers-reduced-motion:no-preference` and leaves a part with its own entrance or scroll effect alone.
- Every click is reachable by the keyboard: a part that is not a button takes `role="button"` and `tabindex="0"` (`partFx()`, never on
  the canvas), and the script says what it did with `aria-expanded` or `aria-pressed`. A button's own link acts and stays on the page;
  any other link or field inside a part goes where it goes.
- Homer's "When clicked" hides the part it shows and shows it again when no click is left on it (`clicksOn()`); a copied part's
  click on a part inside the copy follows the copy (`relinkClicks()`). Tests: `src/lib/interactions.test.ts`, `e2e/interactions.spec.ts`, `e2e/signed-in/interactions.spec.ts`.
- The site's own cursor (`ThemeSettings.cursor`, `data-kz-cursor` on `<html>`) and a part's (`PartMotion.cursor`, `data-fx-cursor`) are
  drawn by `pointer-cursor.ts`, fetched by `initPage()` only where one is set; a layout draws `MotionRuntime` for a theme's cursor (the
  stand-in is already in every store and platform route's scripts, and its selector is written short: the order page's budget is full).
- The browser's cursor is hidden only by the marks the script sets on `<html>` while it draws (`data-kz-cur-live`, `data-kz-cur-parts`),
  never over a field one types in, an open dialog or popover (top layer), a frame, or a part set to the browser's own. Nothing is drawn
  without a fine pointer that hovers, for less motion or with forced colours; it follows changes to those. A part's cursor is a sign,
  never words. Moving with the pointer (`follow`) is the runtime's: an inline `transform` eased each frame, as hover owns `transform`.
  Tests: `src/lib/pointer.test.ts`, `e2e/pointer.spec.ts`.

## Global variants (D967)

- A component inside a global marked `ownContent` keeps each use's words, picture and link (`OWN_CONTENT`, `src/lib/global-parts.ts`)
  and takes the rest from the global. Three places decide what a use shares and must agree, each through `ownsContent()`:
  `expandUse()` (what a use keeps), `syncedIds()` (whose texts in other languages are the page's) and `fingerprint()` (what is an
  edit to the global). A component with words joins `OWN_CONTENT` with its words', picture's and link's keys only, never its look's.
- Variants are globals of one family (`saved_parts.family`: the global the family started from, null for that one; not a reference,
  so a family outlives its first). A variant is made from a use (`globalContent()`), so the ids keep their relation and `switchUse()`
  keeps the use's ids, its page's own parts and words. `createSavedPart()` takes a family only from a global of the same owner and kind.
- Switching changes the page's texts in other languages with its rows, as one edit (`onSwitchUse`); a saved part edited on the
  canvas switches its rows only. Tests: `src/lib/global-parts-own.test.ts`, `src/server/saved-parts.int.test.ts`,
  `e2e/signed-in/global-variants.spec.ts`.

## A Christmas calendar (D928, `src/lib/advent.ts`, `src/server/advent.ts`, `AdventBlock`, `AdventSection`, `AdventCalendar`, `/api/shop/advent`)

- A Christmas calendar (D928, `src/lib/advent.ts`, `src/lib/advent-days.ts`, `src/server/advent.ts`, `src/server/advent-admin.ts`,
  `AdventBlock`, `AdventSection`, `AdventCalendar`, `AdventFields`, `/api/shop/advent`): a store's page or article only, with its shop
  on (`partFeature()` "shop"); Kaizena Flow sells plans, not goods, so it stays store-only (`docs/platform-parity.md`). It has exactly
  24 doors, each a product or none (a greeting). Door `n` opens at midnight on day `n` counted from the first day (1 December, or the
  owner's `start`) in the store's time zone, never the shopper's clock: `adventAnswer()` is the only place that counts it.
- No peeking: the page's HTML holds the frame and the numbered doors only, and is cached with the page (nothing there reads the clock or
  a product). What is behind the doors comes from `/api/shop/advent`, which reads the calendar from the published page by its id and
  the block's (never a mapping the browser sends) and answers no door after today's; a door still to come is never read.
- A day price is a percentage campaign of the store's (`saveAdventPrices()`, `marketing:write`), one a door, for everyone, running from
  midnight to midnight of the door's day in the store's zone; the block keeps only its `campaignId`. The calendar shows a day price only
  while that campaign runs for that product in the market, so it never shows a price the cart would not charge; the percent is taken off
  in code (`dayPriceMinor()`), and a reduction is said only against the 30-day lowest price before the door opened (`prior_price()`), with
  no struck price or badge when that is not higher.
- A look (`ADVENT_LOOKS`, D929) is a set of `--kfa-*` tokens in `ADVENT_CSS` over one calendar: the doors, swing, sparks, reveal, day prices and
  no peeking never change with it. A look may also set the doors' corners, trim and ornament, what is in the air, the lights and edge, and
  its sound (`ring()`); a look's typeface is named in `ADVENT_LOOK_FONTS`, which `partFonts()` adds to the page's fonts so saving installs
  it (D59) and the page links it, never a font from another host; the block's schema accepts the looks named there, and one without a
  typeface is listed in it by hand. A new look adds its tokens, its swatch in `AdventFields` and its name in `advent-settings.{en,nb}.ts`;
  `advent.test.ts` holds each look to its own block of tokens.
- A layout (`ADVENT_LAYOUTS`, D930) only places the doors (the grid, a coverflow or a carousel), with any look; `hide` (`ADVENT_PARTS`)
  turns parts around the doors off, the heading staying for screen readers. The coverflow's glide is stilled with the rest. Lisa's, under
  Customise (D931): the door a coverflow or a carousel starts at (`from`) and the doors in view (`inView`, `ADVENT_IN_VIEW`).
- What a shopper opened is kept in their browser only (`kf-advent:*`), never on the server; the bell is off until the shopper turns it on,
  and the owner can take it away (`sound: false`). Reduced motion stills the snow, the creak, the sparks, the swing and each look's own
  motion (`!important`, which a look's rule cannot outrank). Words reach the
  island as plain strings in the page's language (`AdventWords`), so it carries no language's whole text.
- The shopper's words are not in `t()`: `adventText()` reads them only where a calendar is drawn (hand-written in en, nb, sv and da,
  another language's from its AI translation, key by key: `ui:advent.*`, kept in `fullCatalog()` and `ui-text-read.ts`). The builder
  hands down only the canvas's words (`blocks.advent`); the settings' words (`advent-settings.{en,nb}.ts`) come with the store's products
  from `adventChoicesAction()`, and `saveAdventPrices()` names the campaigns with them.

## Forms as their own records, kept responses and form templates (D705, D738, `docs/forms.md`; F1 to F6 built, its AI tools live)

- Read `docs/forms.md` (section 9 is F1 as built) before changing a page's form components, `src/lib/forms.ts`, `src/lib/form-records.ts`,
  `src/server/forms.ts`, `src/server/forms-admin.ts` (the only writer of `forms` and `form_responses`) or the checkout's question rules, which
  forms will share (`src/lib/questions.ts`, F3).
- A saved form reaches the site and `/api/forms` only as `formAsBlock()` makes it, so D93's checks, emails, inbox, confirmation and limits
  serve it; it takes answers only while active, able to deliver and on a published page (`formIsPublished()`). The site reads it through
  `siteForm()` (tag `forms:{storeId}`), which every write refreshes.
- A form is a row of `commerce.forms` (kind `message` or `signup`), picked by id in the page's `form` component, which keeps only its
  look. Its responses are kept for the form's `keep_months` and are a person's data from the first step (D162): register, export,
  erasure and the retention job ship with them.
- Copies take forms (F2): `clone_page_content()` copies a template's forms without recipients, code or tags, `copy_remap()` a source's
  forms as they are; only the source's own, never responses. A page's own form moved by `lift_page_forms()` keeps a findable id
  (`lifted_form_id()` / `liftedFormId()`).
- A question is asked only as `shownQuestions()` says (F3), in the browser and in `checkMessage()` alike; a number's and a date's rules are
  `src/lib/questions.ts`, shared with the checkout's questions. A form's `delivery.inbox` routes a message only while the support desk is on.
- A hidden field (F6a, D738, `docs/forms.md` 15.1) is answered only by `fromAddress()` from the path the form was sent on, never from what
  the browser sends under its id; it is never drawn (`askedQuestions()`) and no question is asked on one; a page's own email form has no such kind.
- A file (F6b, `docs/forms.md` 15.2) is taken only through `takeFile()` (a picture as `readPicture()` reads it, a PDF as `pdfProblem()` passes it)
  and stored by `storeFiles()` before its response's row; it leaves the bucket only through `fileForStaff()` as `fileDownload()` makes it (an
  attachment), never in an email, event or API answer; `pruneFormFiles()` is the only remover.
- A form's payment (F6c, `docs/forms.md` 15.3) is one of the store's products, paid only through the store's own checkout: `startFormPayment()`
  puts it in the visitor's cart and writes `form_payments` in the same transaction; never a payment outside an order, never on Kaizena Flow's forms.
- A form template never changes a form made from it; a form on a page is archived, never deleted.
- A form component's fields (D878) look only as its `fieldStyle` says, drawn by `FORM_LOOK_CSS` (sent only with a styled form) from `fieldStyleAttrs()`; anything
  unset is the theme's, so an unstyled form looks as before. A hidden or animated label stays the field's label for screen readers.
- A saved form's views (M4.3, D871) are only `commerce.form_view_counts`, a counter per form and day, written only by `recordFormSeen()`
  from the lazy one-pixel image `FormSection` draws beside a saved form (`/api/forms/seen`, no script, cookie or storage; robots and privacy
  signals not counted), never client code on the form's path (first-scripts budgets); the forms
  list reads them with its answers through `formReport()`.
- Form templates (F4) are `commerce.form_templates`, written only by `src/server/form-templates.ts`: Kaizena Flow's seven starters are
  seeded rows (`starter`), hidden but never deleted; a template holds no recipients, subject, inbox, welcome code or tags; only a store's
  owners share one beyond the store.

## Locked content (D974, D979, D981)

How: `docs/locked-content.md`; code: `src/lib/content-lock.ts`, `content-lock-edits.ts`, `src/server/content-lock.ts`, `content-unlock.ts`, `/api/unlock`.

- A page's lock is its gate row (`PageRow.gate`): one a page, in the flow, Display Always, holding the email box (`unlock`), which stands
  nowhere else (`lockProblem()`). Pages, articles and their A/B versions only; never a working page (`page-rules.ts`).
- The site splits the rows at the gate before any row is left out (`splitAtGate()` in `PageArticle`): the locked rows are drawn only in
  `KeyHole`, a `<Suspense>` hole whose fallback is the gate row, after `holdsKey()`; never in the page's stylesheet, a client prop or a
  modal of their own. The admin's preview draws every row.
- What a page says about itself reads `publicRows()`/`openContent()`: the excerpt, cards, feeds, sitemaps' pictures, knowledge and
  recommendations stop at the lock line. A new reader of a published page's rows for anyone but its owner reads the same.
- The email key is a proven email: a signed-in customer with `email_verified_at` on a store's page; on Kaizena Flow's own a customer of its
  house store, or a person signed in to the admin. Opening is signing in (`content-unlock.ts`, loaded by `/api/unlock` alone): the account's
  code and limits, no cookie of its own. The newsletter box is unticked and its consent goes through `setAccountSubscription()` with the
  words shown; reading never depends on it.
- `pages.lock_keys` is derived from `published`; `page_unlocks` is written only by `countUnlock()`. A store's customer accounts cannot be
  switched off while a published page is locked (`saveAccountsMode()`). Locked cards carry *Free with email*; their structured data says
  `isAccessibleForFree: false`. The box's and the badge's words are `lockText()`, apart from `t()` as a calendar's (the layout's budget).
- The members key (D979) is a plan: on a store's page a signed-in customer with an active subscription to one of its plan products
  (`storeMember()`); on Kaizena Flow's own an account on a live store or workspace whose plan is active or trialing (`platformMember()`),
  or the platform's team. `gate.plans` narrows both and is the gate's Plans component's `planIds`. A reader without a plan is signed in
  and told so; a members lock offers no newsletter. Its cards say *For members*.
- The pass key (D981, stores only, not the builder sandbox) is a page's own hidden product (`products.kind = 'pass'`, one digital variant,
  skipping the cart), made, priced and changed only by the lock field (`savePagePass()`, `pageLockAction`, `products:write` to save);
  `saveProduct()`, the product editor and the Admin API leave it out (`EDITABLE_KINDS`), and `OFFERED` leaves it out of every list. The
  key is a signed-in customer's paid, fulfilled or closed order of it, within its `download_days` of payment and not refunded in full
  (`storePass()`); a guest's order is claimed by signing in with its email. The gate's pay box buys it through Buy now (a plain form
  posted to `/api/unlock`, `buyPass()`) with the withdrawal consent for content supplied at once (`passConsent`); the order page links
  the pages its passes open (`orderPasses()`). Its cards say *Pay to read*.
- The lock field's words (`lock`) and the checker's (`issues`) are settings-panel groups: what reads them draws inside `LaterWords`.
- A locked layout (D986, `src/lib/layout-lock.ts`, `layoutLocked`) is another lock: of who edits, not who reads. Who may not lock it
  (`mayLock`: a store's `settings:write`, the platform's owners) saves words, pictures and links only; `savePage()` refuses any other
  change, a lock change or a global's new layout, and the live CSS editor its CSS. What is layout is `layoutOfValue()`: every key but
  `WORD_KEYS` and `MEDIA_KEYS`; a key a new part says with goes there. The builder (`wordsOnly`, `actions.fixed`) only spares the refusal.

## Locked content's results and the AI manager (D988)

How: `docs/locked-content.md` §7; code: `src/server/lock-results.ts`, `src/lib/lock-results.ts`, `edit_page`'s `lock` and `unlock`
(`src/lib/site-tools.ts`, `src/server/site-tools.ts`).

- What a lock brought in is `lockResults()` alone: a published locked page's readers who opened it at its gate (`page_unlocks`) over the
  last 30 days on the owner's clock, and a paid page's pass orders, paid and not refunded in full (`NOT_REFUNDED`, as `storePass()` reads
  it), with their total with VAT in the main currency. The Pages and Articles lists, the *Who may read it* card and `list_pages` read it.
- `edit_page`'s `lock` and `unlock` change the draft with the builder's `withLock()`/`withoutLock()` and ask no approval: publishing is
  `publish_page`'s. A paid lock makes the page's pass once (`savePagePass()`, `products:write`) and never changes a price a page has (it is
  live at once); Kaizena Flow's own pages take email and members only.

## Free pages a month (D990)

- A gate's `free` (1 to 10, with any key) lets a reader without the key open that many of the site's locked pages free in a calendar month
  (UTC). Set in *Who may read it* (a box that gives three, the number Lisa's), by `withFreeReads()`, and by `edit_page`'s `lock` with `free`;
  `withLock()` keeps it when the lock changes.
- The pages opened free are the site's `kaizen_free_{store id|kaizen}` cookie (the month and an eight-digit mark a page): a preference,
  written by `/api/unlock` (`recordFreeRead()`) only while the consent cookie allows preferences, readable in the browser so a withdrawn
  choice deletes it. A page never sets it: the locked rows' hole reads it (`freeReadNow()`, after `holdsKey()`) and draws the locked rows
  under a line and `FreeReadKeeper`, or the gate with a line once the month's are read. Without consent the reader meets the lock.
- Each page is counted once a reader and month in `page_unlocks.free_reads`, through `countUnlock()` alone; the results line adds
  "· 12 read free" and `list_pages` `free_30_days`.
- A gift link (D992) opens one locked page to whoever follows it: its rule is in `docs/rules/storefront.md`, *Gift links*.
- A buyer from a lock (D994) comes back from Stripe to the page, opened for their browser: the rule is in `docs/rules/storefront.md`,
  *Back on the page after paying*.
- A whole company (D993, stores only): a members or paid gate's `company` lets a signed-in customer of a company (D108) that is switched on
  read when one of its main accounts holds a plan the lock takes or bought the page (`companyKey()`, in `holdsKey()` and the unlock's sign-in).
  Offered while the store's Business feature is on (`lock.companies`), set by `withCompany()` and `edit_page`'s `company`; `withLock()`
  keeps it while a plan or the page opens the lock. Kaizena Flow's own pages take none: their members key counts a whole team already.

## Courses (D995)

- `docs/courses.md`; `src/lib/courses.ts`, `src/server/courses.ts` (the admin), `src/server/course-site.ts` (the site). A paid
  extension and a store feature (both `courses`): shown only while both are on (`coursesOn()`). The permission area
  `courses`; every admin write goes through `courseAction()`, bound per form, never a new exported action.
- A course is lessons in order under one lock, `courses.gate`, a `RowGate` read by `readGate()` and opened
  by `holdsKey()` with the store as owner: anyone, an email, members with plans, or its own pass (D998). `/api/unlock` takes `course` in
  place of `page`. A preview lesson is read by anyone; a locked lesson is `noindex`. Published only with a lesson.
- A paid course (D998) is a page's pass (D981), saved by `sellCourse()` (`products:write`); bought with `buyPass()`, back after paying
  (`paidReturn()`), consent `passConsent()`.
- *Students* (`course-students.ts`): learners and buyers (paid, not refunded), 200 shown; who they are only with `customers:read`.
- A learner is the store's signed-in customer who may read the lesson; *Done* is a form to `/api/courses/done` (same site, a `to` path of
  one leading `/`), refused to a guest and a reader the lock keeps out. A progress row's lesson is in its course (the trigger
  `course_progress_same_course`).
- `courses` and `certificates` are reserved page addresses (`reserved-slugs.ts`). Site words: `ui:course.*` (`courseText()`), only on course routes.
- Progress, starts, quiz results and certificates are the shopper's personal data (section *courses*): exported, erased, moved in a merge; courses,
  lessons and sections leave with the store's export, never copied to another.
- A lesson read aloud (D1001, `course-narration.ts`, `course_narrations`): only through `askNarration()`, read by Azure AI
  Speech in the EU (`speech.ts`), kept in the private bucket `course-audio`, played by a signed address under *Read aloud by an AI
  voice.*, marked as AI's in its ID3 tag (`withAiId3()`); at most `NARRATION_CHARACTERS_A_MONTH` a store a month.
- Slides (D1002, `slides.ts`, `slide-deck.tsx`): only where the course's `slides` is on; the lesson's own or made from its text at each
  read, never stored. The reading keeps each part's second (`course_narrations.marks`); the deck turns with it when they are as many.
- A lesson presented (D1004, `course-presenter.ts`, `course_presenters`): only through `askPresenter()`, within
  `PRESENTER_SECONDS_A_MONTH` (used plus held); kept in the private bucket `course-video` only with its XMP mark read back; the site always
  says *Presented by an AI avatar and voice.*; its videos go with the lesson.
- Sections (D1015) are headings in the lessons' one order.
- Opening over time (D1016): a lesson's `open_days`, counted in the store's days from the learner's `course_starts` row (Start or a first
  lesson done, never buying), or `open_on`; `lessonOpen()` decides. A closed lesson serves nothing and is not
  marked. The email the morning one opens is the job `courseOpenings`; its token also stops at `/api/unsubscribe`.
- Quizzes (D1018, `course-quiz.ts`): the page draws `quizAsked()`, never the right choices; `takeQuiz()` checks the plain form and keeps the
  best try (`course_quiz_results`); `mustPass` holds *Done* back in `markLesson()`. The AI writes in `course-quiz-writer.ts`.
- Certificates (D1019, `course-certificates.ts`): made only by `issueIfDue()`; their page `/certificates/{token}` is a private route
  reached by the token alone; only the learner renames one.
- Kaizena Flow's academy is its own store's courses; the platform's *Courses* sends its team there.
- A workspace's course site (D1005, `docs/courses.md` 11): a learner's pages ask `resolveCourseShop()`/`getCourseSiteStore()` (a workspace
  with the feature; `coursesOn()` at the request); every other storefront route keeps `resolveShop()`. Its front
  page opens its courses; its facts reach the proxy without a private version.
