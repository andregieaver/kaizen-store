# Rules: Orders, payments, tax, shipping and selling

Part of the admin's rules (`docs/rules/admin/README.md`), moved verbatim from `docs/rules/admin.md` on 31 October 2026 (PSI CODE-05).
CLAUDE.md names this file in its map; find a rule by searching for the path, component or table you change.

## Products (`/admin/{store}/products`)

- Products (`/admin/{store}/products`): `ProductEditor` is one client
  component holding the whole product; Save sends it as JSON to
  `saveProductAction`, which validates it with `productInput`
  (`src/lib/product-input.ts`, shared with the browser) and `saveProduct()`
  (`src/server/products.ts`), which writes everything in one transaction.
  Prices only change through `commerce.set_price`; variants taken out are
  switched off, never deleted. Pictures are shrunk to WebP in the browser
  (1600 px plus a 480 px thumbnail) and uploaded with `uploadImageAction`.
  A product's own words around its price (D429, `products.price_words`: null for the store's, `{"mode": "none"}`, or its own
  by language) are `ProductInput.priceWords`, left out by an import or a tool so the product keeps them; `saveProduct()` checks
  each word (`priceWordProblem()`) for the store's languages and writes SQL null, never a JSON null, to follow the store.
  The responsible person a manufacturer established elsewhere needs (D452, `docs/product-safety-eea.md`) is worked out per country
  the store offers (D943, below) from `commerce.country_memberships` (EU and EEA, never one inferred from the other) and the configured
  `commerce.product_safety_rules`, by `src/lib/product-safety.ts` in code and `commerce.responsible_person_areas()` in the publish
  trigger; read them through `productSafety()`, never `countries.in_eu`, and change a rule only by a migration of those rows.
  EEA establishment never satisfies an `eu` rule.
- What one unit measures (D1050, `product_variants.width_mm`, `height_mm`, `framed`): a shipped variant's own width and height, typed
  in centimetres with one decimal under the variant's details and kept as whole millimetres (1 to `SIZE_MM_MAX`), and whether it comes
  framed, asked once both sides are typed. `VariantInput.size` is left out by an import, the AI manager or an older editor, so a variant
  that is kept keeps what it has (`saveVariants()`); given, its three facts are written, the frame only with a size. `productProblems()`
  and the check `product_variants_size` hold a width and a height together. A download or a service has none. Its one reader is the
  showroom (`showroomFacts()`); the product's own page, the feeds and the product file do not carry it yet. A copied store keeps it:
  `clone_store()` and `duplicate_store()` name every column they copy, so a new column of a variant is added to both (or, as here, to
  the wrappers round them) in the migration that adds it.
- The list (D597, D834, `src/server/product-list.ts`): `adminProductPage()` reads a hundred a page with the count of what the view (`show`: all, active,
  draft, stock, archived) and the search (name, handle or SKU, on the server) find, All putting the sold out and the drafts first;
  `adminProductCounts()` gives the views' figures. The table's head chooses the page; *Choose all … that match, on every page* is offered only when
  more match, and `matchingProductIds()` reads the same filter and order, at most `BULK_MAX_PRODUCTS`. Only goods and bundles with a shipped variant
  keep stock (`keepsStock`, read on the server), as the cart, the stock alerts and `inStockNow()` read it: a plan (D912), a download, a service, a
  booking or a gift card is never sold out or short of stock, and says so ("A plan, no stock kept").

## What a product may leave out (D1073, `src/lib/variant-skus.ts`, `digitalDelivery()` in `src/server/orders.ts`)

- Nothing is asked that a sale does not need (D1073). A SKU is optional: every variant still has one, unique in the store, so `saveProduct()`
  fills an empty one (`withSkus()`, `src/lib/variant-skus.ts`: the variant's own, else made from the web address and its options), before
  anything finds a variant by it; the browser names the fields of a variant without one by its place (`variantFieldsKey()`). The product
  import still asks for a SKU: it is how a row finds its variant. A product without options is its one variant: the editor names no
  variant and shows no *For sale*, and publishing switches it on. A digital product needs no file: `digitalDelivery()`
  (`src/server/orders.ts`) says which of an order's digital goods have files and which the store delivers itself, read by the order
  page, the account, the confirmation and the admin's order.

## Digital goods the store delivers itself (D1075, `src/server/store-delivered.ts`, `src/lib/digital-delivery-text.ts`)

- A digital line sold without a file (`STORE_DELIVERS` in `product-conditions.ts`) is `order_lines.store_delivers`, set by `placeOrder()` and never changed. Its
  buyer ticked that the right of withdrawal ends once delivery begins, so its `withdrawal_exclusion` is `none` until staff press *Mark
  as delivered* (`setStoreDelivered()`: `digital_content` and `store_delivered_at`; *Undo* takes both back), refused while the buyer is
  withdrawing. Until then the right lasts 14 days from the order (`lineEligibility()`). A download still loses it with its own tick.
- The words are the owner's approved ones (22 December 2026), hand-written in four languages: never reword or translate them by AI.
  A basket or product with both kinds says both sentences beside one tick (`withStoreDelivers()`), and the confirmation repeats what
  was ticked. Orders from before, and a subscription's renewals, have no button: their buyers agreed to a download's words.

## A first product in four fields (D941, `src/lib/quick-product.ts`, `src/server/quick-product.ts`, `QuickProductForm`)

- While a store has no product of its own (`getSetupProgress().counts.ownProducts === 0`), the setup path's Products step and
  `/products/new` show the quick form in place of the editor: a name, a photo (shrunk and uploaded as it is chosen,
  `uploadPicture()`), a price for each country the store sells in (the first required) and how many there are. `?full=1` is the
  editor as it is (*All the settings*), and a store with a product of its own only gets the editor.
- `addQuickProduct()` fills the editor's blank product (`emptyProduct()`, `quickProductInput()`) and saves it through `productInput`
  and `saveProduct()`: never a second way to write a product. The web address and SKU come from the name (`freeName()`, free in both,
  `-2` when taken). The maker is the one every new product starts with (`context.newMaker`, D942, the next section).
- It goes on sale when it can. When `saveProduct()` refuses it as a published product, the same input is saved as a draft and
  nothing typed is lost; `addedProduct()` reads what the draft still needs from what is stored (`productProblems()`), and
  `AddedProductNote` says it, with *Add business details* when the one thing missing is the store's own details
  (`MANUFACTURER_NEEDED`). A new requirement for publishing needs no change here: it becomes a sentence in that note.
- The tick *Remove the demo products once this one is on sale* acts only when the product is on sale: a draft takes none out.
- A link from the admin into the store (*See it in your store*, *Place a test order*) is `staffStoreHref()` (`src/lib/paths.ts`):
  while the store is private, as it is until it opens, it goes through *Preview the store*, which lets the member in.
- `quick-product.test.ts`, `quick-product.int.test.ts`, `e2e/signed-in/first-product.spec.ts`.

## A new product's maker is the store's own company (D942, `newProductMaker()` in `src/lib/product-input.ts`, `cameWithStore()` in `src/server/products.ts`)

- One rule wherever a product is started (the editor's blank product `emptyProduct()`, the quick form, the AI manager's
  `create_product`, which is also the Admin API's `POST products`): `EditorContext.newMaker` is one of the store's own companies (the one named as its business, else the first by
  name), else its business as a new company from complete business details (the picker opens filled in), else none, and a published
  physical product is asked for its manufacturer (`MANUFACTURER_NEEDED`). A new place that starts a product reads `context.newMaker`,
  never `operators[0]`. An import names no maker (`product-import.ts`). A new company the store already has, word for word, is that
  one (`resolveOperator()`), so the business filled in twice is one company.
- Never a company that came with the store: the template's demo maker and responsible person. `clone_store()` copies them in the
  transaction that makes the store, so their `created_at` is the store's own, and one the owner adds is later (`cameWithStore()`;
  the template's own companies are its own; a copy of a store keeps its companies' times, so nothing came with it). A change to how
  `clone_store()` writes them must keep that, or mark them: `quick-product.int.test.ts` fails otherwise.
- They stay in the editor's list (`context.operators`), for the demo products that name them. Moving in's *Who makes your products?*
  (`makersView()`) offers only the store's own.

## A responsible person is asked for the countries a store offers (D943, `commerce.responsible_person_areas()`, `checkupFindings()`)

- The countries that count are the ones the store offers (D178): every active market while *Several countries* is on, else its own
  alone. The product check reads them from `store.markets` (`context.markets`); the publish trigger from
  `commerce.responsible_person_areas()`, which makes the test `commerce.market_offered()` makes (`feature_on(store, 'countries')`
  or `home_market(store)`). Never count every active `commerce.markets` row: a store made from the template keeps Sweden and
  Denmark active behind *Several countries*, and was asked for an EU responsible person for countries it does not sell in.
- The check runs when a product is saved, so a country offered later (*Several countries* turned on, a market activated, a rule
  changed) leaves products on sale without the responsible person it asks for. One read finds them
  (`src/server/product-safety.ts`, by the same function, asked once for each maker's country): Settings, Countries names them in a
  note, each a link to its editor (`productsMissingResponsible()`), and the store checkup counts them (`responsible_person`,
  `missingResponsibleCount()`), which the briefing and the AI manager's `store_checkup` say. Read them through these two, never
  with a second query. Until one is added, a save of such a product is refused with the check's own sentence.
- Tests: `src/db/commerce.test.ts` (its own country alone, *Several countries* on, an EU country as its own);
  `quick-product.int.test.ts` (a new store's first product goes on sale with its Norwegian business as its maker; the finding and
  the list); `e2e/signed-in/countries-safety.spec.ts` (the note).

## Checkout (`src/server/checkout.ts`, decision D16)

- Checkout (`src/server/checkout.ts`, decision D16): `placeOrder()` turns an
  open cart into a `pending_payment` order at current prices and holds stock
  under row locks (`inventory_reservations`); `startCheckout()` then opens a
  Stripe Checkout session as a direct charge on the store's connected account
  (`{ stripeAccount }`, decision D17), with Kaizen's fee as
  `application_fee_amount`. The Connect webhook
  (`/api/stripe/connect/{mode}`, which finds the store from `event.account`)
  and the order page (`getShopperOrder`, which asks Stripe if the webhook is
  late) both go through `applySession()`. `/api/stripe/webhook/{storeId}` only
  serves payments started with stores' own keys before Connect. Paying and cancelling are single SQL
  functions: `commerce.complete_order_payment` and
  `commerce.cancel_unpaid_order`.

## Order numbers (D141, `src/lib/order-numbers.ts`, `src/server/order-numbers.ts`) are one sequence per store, without gaps, as some countries require

- Order numbers (D141, `src/lib/order-numbers.ts`, `src/server/order-numbers.ts`) are one sequence per store, without gaps, as
  some countries require: only `placeOrder()` and the subscription renewal insert an order, and each takes its number from
  `commerce.next_document_number(store, 'order')` in the same transaction (a unit test scans the source for this). The database
  refuses to renumber or delete an order, or to lower, skip or re-prefix an issued series; never write code that deletes an order
  (cancel it) or numbers one another way, and a test that needs fewer orders cancels them. Copied orders (`C-…`) are outside it.
  `commerce.order_number_audit()` checks a store, and `store_checkup` reports a broken sequence.

## Shipping is one flat rate per market (`commerce.shipping_rates`), optionally free above a basket value; a store with a carrier connected can also…

- Shipping is one flat rate per market (`commerce.shipping_rates`), optionally
  free above a basket value; a store with a carrier connected can also offer its
  services at checkout next to it (D135).

## Ship goods (D1025, `shipping` in `src/lib/store-features.ts`)

- Everything about sending goods by post (shipping rates and methods, pickup, local delivery, carriers, labels, suppliers, customs, free
  shipping, the To send tab, the shipping policy, the TV board's parcels, the quick form's count) stands behind the store feature `shipping`, which needs the shop: a new page, tool,
  builder part or storefront note of sending carries `feature: "shipping"` or asks `featureOn(store, "shipping")`, never `"shop"`.
- Off, `saveProduct()` refuses a physical variant or a bundle, and a new product starts as a download; it is refused off while a paid
  order has goods to send or a product is sent by post (`physicalProducts`). Checkout keeps asking shipping by the basket's lines, not by
  the feature.
- `setFeatures()` judges a feature that goes off with one it needs by that one (a website's answer takes Ship goods off with the shop, demo
  goods and all), as `setFeature()` lets it sleep; the wizard's answers keep Ship goods while its blockers stand.

## Stripe Connect (`src/server/connect.ts`, `src/server/stripe.ts`)

- Stripe Connect (`src/server/connect.ts`, `src/server/stripe.ts`): Kaizen's
  platform keys come from `STRIPE_SECRET_KEY_{TEST,LIVE}` and
  `STRIPE_PUBLISHABLE_KEY_{TEST,LIVE}` (`platformStripe(mode)`). Each store
  gets an Accounts v2 account (full Dashboard, Stripe-owned fees and losses,
  merchant + customer configurations) in `commerce.stripe_accounts`, whose
  copied status (`card_payments`, `requirements_due`) decides whether checkout
  is on. Owners onboard with Stripe's embedded components
  (`StripeAccountPanel`, loaded only on the pages that show it); the thin
  account webhook (`/api/stripe/connect/{mode}/accounts`) keeps the status
  current. Never pass `payment_method_types`: stores choose methods in their
  own Stripe Dashboard. In test mode the owner does nothing: `ensureTestAccount()`
  creates the store's test account with Stripe's test values (decision D20),
  in the background from the store admin layout (once per server instance while
  the account is active, `needsTestAccountCheck()`; the payment methods likewise,
  `needsMethodsCheck()`), on the Payments page, or at checkout.

## Withdrawals and returns (D153, `docs/returns.md`, `/s/{store}/{market}/withdraw`, `/admin/{store}/returns`)

- Withdrawals and returns (D153, `docs/returns.md`, `/s/{store}/{market}/withdraw`, `/admin/{store}/returns`): the withdrawal
  function is two steps and a durable-medium acknowledgement (`src/server/withdrawals.ts`, `confirmWithdrawal()` sends the email
  in the same request; a failed email never undoes the withdrawal), the physical return is `returns` (`src/server/returns.ts`:
  lifecycle in `src/lib/return-status.ts` and mirrored by the database's rules, forward only; a withdrawal return is never
  declined or cancelled), eligibility and the 14-day clock are only `lineEligibility()`/`withdrawalWindow()`
  (`src/lib/withdrawal.ts`: the period counts from a recorded receipt, never an estimate), and the refund amount is only
  `refundFor()` (`src/lib/return-refund.ts`) paid through `refundOrder()`, never a second Stripe path (claimed on the return
  first). Never ask a reason for a withdrawal, never email an address the shopper typed (the order's own address), never answer
  differently for a wrong email or order number, set no cookie or storage there, and count abuse by hashed keys in the database,
  not by IP. `placeOrder()` keeps who pays return shipping and the standard delivery cost on the order (so refunds agree with what
  was shown); a new money read here needs a euro scenario. Every consumer text is hand-written and needs legal review; new tables
  are `never` in `COPY_RULES` except `return_settings`. A booked service keeps the right unless its product is `dated_service`
  (D407): its 14 days count from the order (`serviceEligibility()`), withdrawing cancels its booking, the express request is
  `orders.service_request_at` (recorded, never required by the server) and a part already provided is `serviceShare()`.

## Tax profile and VAT engine (D157, `docs/wave-1a-tax.md`, `src/lib/vat.ts`, `src/lib/vat-treatment.ts`, `src/lib/ioss.ts`,…

- Tax profile and VAT engine (D157, `docs/wave-1a-tax.md`, `src/lib/vat.ts`, `src/lib/vat-treatment.ts`, `src/lib/ioss.ts`,
  `src/lib/tax-profile.ts`, `src/server/tax-treatment.ts`, `src/server/vat-checks.ts`, `src/server/vies.ts`,
  `src/server/vat-admin.ts`, `/admin/platform/vat`, `/admin/{store}/settings/tax`): VAT categories are rows
  (`commerce.vat_categories`; a product's `vat_category` is a foreign key); rates are `commerce.vat_rates` with validity dates,
  source, checked-on date and a verified flag, written only by `commerce.set_vat_rate()` (audit-logged, never edited in place) and
  read only through `commerce.vat_rate(country, category, at)` (`vat-readers.scan.test.ts` scans the source); no row means the standard
  rate, and shipping takes the standard rate unless a person verified a country's rule (`shipping-vat.ts`; each country's law and draft rule: `docs/shipping-vat-by-country.md`, D935). Never read `vat_rates`
  or `countries.standard_vat_rate` elsewhere. The store's registration is `store_tax_profile` (settings in `COPY_RULES`;
  `duplicate_store()` blanks the numbers, `clone_store()` copies none). What VAT an order carries is only `vatTreatment()` (pure,
  one reason code per refusal) through `decideTax()` in `tax-treatment.ts`, which `cartSummary()` and `placeOrder()` both call; a
  new money read needs a euro scenario in `checkout-kinds.int.test.ts`. Reverse charge: a private buyer, the seller's own country,
  a booking, subscription or host listing, goods sent from outside the EU or from the delivery country, a seller number not
  checked valid, a stale check or a number for another country all charge VAT; the VAT not charged is `orders.vat_relief_minor`
  inside `discount_minor` (like D130 credits), the order keeps `vat_kind`, the check and both numbers, and Stripe gets net amounts
  at quantity 1 with no coupon. IOSS marks only private buyers' shipped goods of at most 150 EUR sent from outside the EU to a
  listed market; downloads are no consignment. VIES (`vies.ts`) is reached only through an injectable fetch with the one constant
  host, 4 s, one retry; never call it while placing an order; its failure never blocks and never exempts; limits are taken
  atomically from `commerce.chat_usage` (buckets `vies:*`: cart 10, client 20, store 60 plus a reserve of 30, owner pool 20, per
  clock hour); answers are logged in `vat_checks` (24 h cache), and `pruneVatChecks()` clears carts' numbers 30 days after the
  cart ends, then old checks. A buyer's number and VIES's answer never appear in anything public. Consumer VAT texts
  (`vat-text.ts`) are hand-written nb/sv/da/en, flagged for legal review, and kept out of the AI catalogue.

## Legal pages and terms at checkout (D158, `docs/wave-1-trust.md`)

- **Legal pages and terms at checkout (D158, `docs/wave-1-trust.md`)**: a store's terms, privacy, returns, shipping,
  withdrawal-information, imprint and accessibility pages are *linked roles* (`LEGAL_ROLES` in `src/lib/legal-roles.ts`, rows of
  `page_roles`, served at their own address, in the sitemap when published, never A/B tested, `isLegalPage()`); starters are made
  as drafts from `legalFacts()` by `legalStarter()` (`src/lib/legal-starters/{nb,sv,da,en}.ts`, hand-written, never AI, each with
  the `legal-review-notice` row and `[[placeholders]]`, which the builder's checker blocks publishing over, in every language of
  the page). Never link the EU ODR platform (repealed). `stores.terms_at_checkout` (`link`, `checkbox`, `off`) draws the
  `checkout_terms` piece (and `CheckoutPayment` when the page has none); the pay press calls `recordTermsAcceptance()` before
  Stripe's `confirm`, writing `order_terms` and the immutable `legal_snapshots` (never columns on `orders`; copied orders refuse).
  A new legal kind is a role, a starter in each language with its `REQUIRED_TOPICS`, and an entry in `LEGAL_REVIEW_MANIFEST`.
  A page that holds a legal role stays on the site (D950): `unpublishPage()` refuses it (`code: "legal_page"`, `unpublishRefusal()`)
  with the role's `LEGAL_ROLE_COPY` name and the way out (another page, or None, in Legal pages), in every path: the page editor's
  bar (`HeldNotice`, a button to Legal pages), the sandbox's and the platform's actions, the AI manager's `unpublish_page` (refused in
  preflight, before the owner's yes) and a scheduled way back (`legal_page`). The other roles (D112) let their page go and keep it,
  their standard page showing meanwhile. Kaizena Flow's own terms, privacy notice and data processing agreement
  (`PLATFORM_LEGAL_SLUGS`), and the house store's copies while kaizenaflow.com is served from it, are refused the same way.
  Where no payment page follows (an order on terms, gift cards that pay it all, a booking paid wholly at the venue, D379) the cart
  shows the sentence and records it through `startCheckout()`'s `recordTerms` before the order is confirmed; a subscription's
  renewal reads its first order's record (`termsForOrder()`), and the order confirmation links each accepted text
  (`termsBlocks()`). The privacy starter's automated-decisions section says only what the store does: the chat assistant
  (`privacy.automated.chat`), customer service answered by an AI on its own while the desk works AI first
  (`privacy.automated.answers`, D658), tone and summaries while on. Every text needs human review; the row stays partial until one
  has.

## Pay routes (D158, `docs/pci.md`)

- **Pay routes (D158, `docs/pci.md`)**: `/cart`, `/checkout` and `/order` send `checkoutCsp()` (`next.config.ts` `headers()`,
  every address shape, with and without the market (D181); `CSP_ENFORCE` is the one-line Report-Only fallback), draw nothing from
  `OffPayRoutes` (consent manager, owner code, chat, affiliate capture, business popup), and are entered by full page loads
  (`PayRouteGuard`, a scan test); the checkout page may not hold an `html` or embed-video block. A test fails if the layout or a
  pay route imports a module in `FORBIDDEN_ON_PAY_ROUTES`. Never add a script origin to the policy without a reason in
  `docs/pci.md`. Keep zod out of the pay routes' client bundle (its JIT probe is reported as a CSP violation) or set it jitless
  there; the SAQ A is the company's. Every path also sends the site-wide `Content-Security-Policy-Report-Only` (D389,
  `siteReportOnlyCsp()`, no nonce: the pages are prerendered), reported to `/api/csp-report` and counted as `csp.violation` log
  lines only (`cspViolations()`: directive, blocked origin, area), so a new origin a page loads is named there; the failing-job
  alert is `alertFailingJob()` (`src/server/cron-alerts.ts`), and security events (`admin_sign_in.*`, `auth.permission_refused`)
  are `log()` lines with ids only.

## Checkout branding (wave 7 unit C, D337, `docs/wave-7-storefront.md` C)

- **Checkout branding (wave 7 unit C, D337, `docs/wave-7-storefront.md` C)**: Stripe's payment form is drawn only by
  `stripeAppearance()`/`stripeFonts()` (`src/lib/checkout-appearance.ts`: no zod, types only from the theme, held by
  `pay-routes.graph.scan.test.ts`) from the plain data `checkoutAppearanceFor()` (`src/lib/checkout-look.ts`) works out on the server
  from the theme: each colour set's colours, the body font's stack and our own stylesheet (`/api/fonts/css/{slug}?…&for=stripe`,
  on the page's own origin, never a font host's), the fields' corners from the theme's field corners and the buttons' from its
  button corners, in pixels. The checkout's own choices are `ThemeSettings.checkout` (`CheckoutLook`; the logo's switch is `mark`,
  as a theme holds no `logo`), edited in the theme editor's *Checkout look* card and saved with the theme; the page's pay button
  reads them through `themeCss()`'s `--checkout-*` variables under `.checkout-look` (`src/app/_styles/base.css`), which the checkout section
  draws around the payment form. A new checkout choice is a key of `CheckoutLook` and its schema, read in
  `checkoutAppearanceFor()` (and `themeCss()` where the page draws it), a field in the card, words in the `design` catalogues and
  a case in `checkout-appearance.test.ts`; never a new origin in the pay routes' policy for it.

## Invoices and credit notes for shop orders (D159, `docs/wave-1b-invoices.md`)

- Invoices and credit notes for shop orders (D159, `docs/wave-1b-invoices.md`): an invoice is issued **only** by
  `commerce.issue_order_invoice()` inside `commerce.complete_order_payment()` (a sub-block: a failure rolls back only itself and
  never stops the payment) and a credit note **only** by `commerce.issue_credit_note()`, which a deferred constraint trigger runs
  at commit for every refund that becomes `succeeded`, by any path (`refundOrder()`, the Stripe `refund.created`/`refund.updated`
  handler `applyStripeRefund()`, D153 returns, a refund made in Stripe, raw SQL), and for a return refunded outside; never write
  code that inserts into `invoices` or `credit_notes` (a scan test), numbers one another way, or deletes or edits one (the
  database refuses; only a one-time `pdf_path` and `anonymise_expired_documents()` may change a row). A new refund path needs no
  call but must be listed in the enumeration of spec 2.6 and tested. Documents are the snapshot (`src/lib/invoice-snapshot.ts`:
  `buildInvoiceSnapshot()` is the oracle `invoice-parity.test.ts` holds the SQL to), drawn only from it by `OrderDocumentView`; a
  credit note never exceeds the invoice per rate (`creditAllocation()`, `creditVatConverted()`, `src/lib/credit-allocation.ts`)
  and a refund of a payment that is not on the invoice (a no-show fee) gets none (`payment_on_invoice()`). Copied (`C-…`), host,
  Stripe-test-mode (`payments.test_mode`) and invoicing-off orders get none; a store with incomplete details, a non-VAT-registered
  seller whose order charged VAT, or no exchange rate waits (`invoice_eligibility()`, `issueWaitingInvoices()`, the five-minute
  job). The VAT in the seller's currency is `vatHome` (`homeVatRequirement()`); `vatMain` and `buckets[*]` are what unit 1c reads.
  A new money read here needs a euro scenario in `checkout-kinds.int.test.ts` (it checks the invoice and its credit notes). A PDF
  is `renderToStaticMarkup()` of the same view loaded into Chromium with every request refused (`src/server/invoice-pdf.ts`;
  Chromium only there, the two PDF routes and `/api/cron/document-pdfs`, each in `outputFileTracingIncludes`), stored once in the
  private `documents` bucket, the print page the fallback. The hosted page is `/s/{store}/{market}/account/documents/{token}`
  (token `inv_`/`crn_`, no cookie, noindex, no tracking or chat extras: `isNoExtrasPath()`). Admin: `/admin/{store}/invoices`
  (`orders:read`; CSV and *Check again* `orders:write`), `/admin/{store}/settings/invoices` (owner). Invoicing is off for stores
  with live history until the owner turns it on. All consumer wording is `src/lib/invoice-text.ts`: hand-written, flagged for
  review, never in `i18n.ts` or the AI catalogue. A document as EN 16931
  UBL (D403) is only `invoiceUbl()`/`creditNoteUbl()` (`src/lib/einvoice.ts`) over its snapshot, never a figure worked out again: one that would not
  add up is refused with its reason (`documentUbl()`).

## Unit price (D160, `docs/wave-1d-unit-price.md`, `src/lib/unit-price.ts`, `unit-price-rules.ts`, `unit-price-text.ts`, `unit-price-editor.ts`)

- Unit price (D160, `docs/wave-1d-unit-price.md`, `src/lib/unit-price.ts`, `unit-price-rules.ts`, `unit-price-text.ts`,
  `unit-price-editor.ts`): a goods variant's `measure_amount`/`measure_unit`/`measure_base` (the pack's total and the owner's
  preferred base) become the price per kg, litre, metre, m2 or piece beside every price. The per-measure figure is **only** worked
  out by `unitPrice()` (BigInt, half up to the minor unit) and asked for through `unitPriceShown()`, from the price **as the
  surface shows it** (after `shown()` for the currency and the VAT display, `withoutVat()` first for a business buyer). It is
  never converted from another currency's unit price and never taken from `referenceMinor`. It is `null` when it equals the price,
  the price is 0 or it rounds to nothing, and it never changes a total. `checkout-kinds.int.test.ts` holds it in every scenario
  through `expectUnitPrices()`, euro included, and `unit-price-readers.scan.test.ts` keeps the arithmetic in one file.
  `order_lines.measure_*` is a frozen snapshot copied by `placeOrder()`, the subscription renewal and `copy_orders()`, so the
  order page, checkout, emails and subscription page never read the variant; the cart reads the variant live. Naming:
  `unitPriceMinor` is the price per item; the per-measure figure is `unit` or `measure`, never `unitPrice` as a field. Which base
  a market shows is `effectiveBase()` from `UNIT_PRICE_COUNTRY_RULES`: no country allows 100 g or 100 ml today (Germany, Norway
  and Sweden read, Denmark unread and closed), and the market's country decides, not its language or currency. Tests open a
  country with `allowSmallBase()` and restore it. Required: `commerce.unit_price_required()` (product `sold_by_measure`, or a
  product category or ancestor with `requires_unit_price`) and the deferred trigger `check_unit_price()` refuse an active product
  without a measure on an active physical goods variant, and a measure on a service or download; a category marked later
  grandfathers, reported by `productsNeedingMeasure()`. Basket-level reductions never change the line's unit price. Draw it with
  `<Price>` (its unit line), never by hand; a new surface that shows a price per item shows the unit price too, and a new money
  read needs a euro scenario. JSON-LD uses `priceSpecification` (`UnitPriceSpecification`, `referenceQuantity`, `valueReference`),
  not `unitPricingMeasure` (a feed attribute, wave 5). Words are in `m.unitPrice` (nb, sv, da and en by hand). No new table, so
  nothing new in `COPY_RULES`; `clone_store()`, `duplicate_store()` and `copy_orders()` are patched. Every rule that comes from a
  law is flagged for review.

## VAT, OSS and IOSS reports (D161, `docs/wave-1c-reports.md`, `/admin/{store}/analytics/tax?view=vat|oss|ioss`, `src/lib/tax-*.ts`, `oss-return.ts`,…

- **VAT, OSS and IOSS reports (D161, `docs/wave-1c-reports.md`, `/admin/{store}/analytics/tax?view=vat|oss|ioss`,
  `src/lib/tax-*.ts`, `oss-return.ts`, `ecb-history.ts`, `src/server/tax-reports.ts`, `tax-reconciliation.ts`,
  `tax-report-exports.ts`, `ecb-rates.ts`)**: the owner's data for their accountant, never a tax return or a filing; the page and
  every file say so. Reports read documents only (invoices and credit notes, D159) through the one reader
  `commerce.tax_document_groups()`; never recompute VAT from orders. An order with no document (invoicing off, waiting, test mode)
  is counted and itemised in the reconciliation by cause, never added. Delivery country is `orders.market_code`. Dispatch country,
  seller country and member state of identification are frozen on `orders.vat_treatment` (`dispatchCountry`, `sellerCountry`,
  `ossMemberState`; a live-profile fallback is counted as assumed), so editing the store later never moves a filed period. Where a
  sale is reported is only `classify()` (`tax-classes.ts`: Union 2a, 2b, 2d, non-Union NU, IOSS, national, or a named reason it is
  in no return); a non-EU market is the store's national return only when the store is established there, else
  `non_eu_market_foreign`. Euro figures of OSS and IOSS convert from the document's own currency, once per group in BigInt, at the
  ECB reference rate of the period's last day or the next publication day (`commerce.ecb_reference_rates`, append-only, filled by
  the daily job; the owner's audited override in `tax_rate_overrides`); never at today's rate and never through `vatMain`, which
  is used only for the main-currency VAT table. A missing rate makes the return incomplete and the return CSV is refused. Books
  mode counts a credit note in its own period; filing mode nets same-quarter credits and makes later ones Part 3 corrections of
  the original period, and negative Part 4 balances are not in Part 5. Part 2b and 2d are totalled per Member State of dispatch.
  The reconciliation ties the report to Finance's `periodTotals().vatMinor` and to sum(`tax_minor`) of PAID orders by named,
  counted causes, exact per currency; the page, the AI tools and exports read it in one REPEATABLE READ snapshot
  (`taxSnapshot()`). CSV layouts are fixed (`tax-csv.ts`, formula-safe, the reconciliation has a direction column); exports are
  POST with `analytics:write`, logged in `tax_report_exports` with a drift line; ECB rate fetch and override are owner-only, and
  ECB fetches are limited to 10 an hour per store and 60 in all (`takeEcbSlot()`, `chat_usage` bucket `ecb:fetch`). The AI
  manager's `vat_report` and `oss_return_data` are read-only and ungated. A new part of a return is a case in `classify()` with a
  test and a row in spec 4.3; a new money read gets a euro scenario. The classify() rules, the dating by payment day (Directive
  Art. 63 and 65, not 66a) and the euro conversion need an accountant before real use. The EC Sales List and national return
  mapping are not built (wave 2). Scheme users keep records 10 years (`retentionCutoff(..., { scheme })`).

## Inventory (wave 3, D172, `docs/wave-3-inventory.md`)

- **Inventory (wave 3, D172, `docs/wave-3-inventory.md`)**: stock is `inventory_levels` per variant and location, and every change
  of it is an append-only row of `inventory_movements` written by a trigger (reason, source, account, order, return), with the why
  passed by `withStockContext()` (`src/server/stock-context.ts`; `stock-writers.scan.test.ts` fails for a writer without it).
  Never write a level another way, nor edit or delete a movement (the guard refuses; only `pruneInventoryMovements()`
  removes any older than 24 months, and the newest of each level stays). Stock is read only through
  `commerce.variant_availability` (`getVariantStock()`), never `available_stock` directly (`inventory-readers.scan.test.ts`);
  `in_stock` floors each location at zero as `allocate()` does. A variant with `stock_policy = 'continue'` (physical only,
  `backorder_days` 1 to 90 required) may go below zero and nothing else may (trigger). `placeOrder()` allocates with `allocate()`
  (`src/lib/stock-routing.ts`: keep an order together, else by location rank, the backordered remainder at the first location that
  stocks the variant) and locks level rows in (variant, location) order. `commerce.draw_order_stock()` (inside
  `complete_order_payment()`) keeps each checkout's physical claim (`inventory_reservations.backorder_quantity` is the part beyond
  stock) and writes `order_lines.backorder_quantity`. Refunds, cancels and returns restock through `restockPlan()`/`restockRoom()`
  (never above what the order took) to the original location or one staff choose. Backorder wording is `m.backorder.*` and
  `emailText().backorder`: hand-written nb, sv, da and en, flagged for legal review, never machine-translated (`HAND_WRITTEN_ONLY`
  in `src/lib/ui-catalog.ts`); policy and days are read per request, never in a `'use cache'` function; a gift or a weekly box is
  never backordered (`noBackorder`). Locations: staff add, rename and rank, owners deactivate (`locationImpact()` first; refused
  while checkouts hold stock there or for the last active one), never delete one. Low-stock level per variant: `stock_alerts` and
  `sendLowStockNotices()` (one digest email per store per run, one per crossing; a variant created or set at or below its level is
  a crossing at once, read as not yet told by `untold()`/`UNTOLD_SQL`, D370). Stock files are D165 jobs (`inventory_import`,
  `inventory_export`); `on_hand_was` (written by the export, D370) makes a row a conflict when the stock moved. Transfers and
  purchase orders (wave 11 unit D1, D383) are written only by `src/server/stock-transfers.ts` and `src/server/purchase-orders.ts`
  (movements `transfer_out`/`transfer_in` and `received`, the document as `job_id`; the database moves both only forward,
  `stock_documents_rules()`); a variant's cost changes are kept by the trigger `variant_cost_keep()` in `variant_cost_history` (a
  writer naming its source sets `kaizen.cost_source`); a location with `fulfils_online` off is left out of `variant_availability`
  and `allocate()`, so a new reader of a store's sellable locations asks `active and fulfils_online`. Which location an order
  takes from first is `allocateStock()`'s `order_settings.stock_routing` (`rank`, or `nearest` through `routingOrder()` given the
  delivery country); a new caller passes the market's country. A read of a cart's or an order's lines takes the cart's lines first
  (`cartLinesFirst()`), never a filter the planner may scan the catalogue for. New money reads here need a euro scenario in
  `checkout-kinds.int.test.ts`; a new stock reason widens the `inventory_movements` check and `MOVEMENT_REASONS`;
  `inventory-perf.int.test.ts` guards the reads and the 20-line order (note: flaky on a busy or long-lived database). A pre-order
  (D396) is a variant that keeps selling with a release date (`preorder_until`): whether it is one is only
  `variant_availability`'s `preorder_until` (the date while in the future) through `availabilityOf()`, its words only `m.preorder`
  with `releaseDate()`, the order line keeps the date, and *To send* leaves out what waits for it (`PREORDER_WAITING`), so a new
  place that shows a variant's stock or an order line's backorder asks the same. With several active locations the product editor
  sets each one's level (D397, `VariantInput.locationStock`, each figure beside what was read): `writeStock()` writes only a
  changed figure to an active location of the store's own, so a new writer of a variant's levels from a form sends what it read
  too.

## Drop shipping (D550, D482, `docs/drop-shipping.md`, `src/lib/drop-shipping.ts`, `src/server/suppliers.ts`)

- **Drop shipping (D550, D482, `docs/drop-shipping.md`, `src/lib/drop-shipping.ts`, `src/server/suppliers.ts`)**: a supplier that
  ships for the store is the row of `commerce.suppliers` its bills are booked on (D492) with `drop_ships` on, written only by
  `src/server/suppliers.ts` (`products:write` to add, edit and mark variants; stopping it is the owner's). It has one location of
  its own (`inventory_locations.supplier_id`, ranked above `SUPPLIER_PRIORITY_BASE`), which the Locations page and its changes
  leave out, a store's copies never take, and every routing reader takes after the store's own places: **own stock always goes
  first** (`routingOrder()`, `allocate()`). A drop-shipped variant names its supplier (`product_variants.supplier_id`, physical
  goods only). The store stays the seller in every text (contract, VAT, invoices, withdrawal, refunds). Supplier orders (D551) are
  written only by `src/server/supplier-orders.ts`: made by the five-minute job from the sale movements at a supplier's location,
  sent after the store's wait, answered on `/supply/{token}` (only the token's hash kept, never in the email log), the parcel
  recorded by `markSent()` for the supplier's lines alone and emailed by `sendShipped()`; a supplier's words are data, shown as
  text. A supplier's own system uses the supplier API (`/api/supply/v1`, D553) with a key only the owner makes (its hash kept,
  budget `supply`), seeing only its own orders, lines and variants; stock it posts is written at its own location with a stock
  context. Late suppliers are reminded once and the owners told once; the checkup's `supplier_late` carries them to the briefing.
  The plan and what is left are in `docs/drop-shipping.md` 10; a change there is made in that file first. Store-only: Kaizena Flow
  sells plans, not goods.

## Environmental claims (D552, `src/lib/green-claims.ts`, `src/server/green-claims.ts`, `/admin/{store}/products/claims`)

- **Environmental claims (D552, `src/lib/green-claims.ts`, `src/server/green-claims.ts`, `/admin/{store}/products/claims`)**:
  vague environmental claims (the ECGT, from 27 September 2026) are found in what the store publishes, not only in AI text:
  `greenClaimsReport()` reads active products' texts in every language and published pages and articles (`textOfContent()`), and
  the checkup's `green_claims` points to the page that lists them. Its words are the claims filter's `green` stems
  (`src/lib/claims.ts`), so a word added there is found everywhere at once. It never changes a text and never blocks a save: the
  owner decides. A new place a store publishes text (a new content kind) is added to `greenClaimsReport()`.

## Digital Product Passports (D554, `src/lib/product-passport.ts`, `src/server/product-passports.ts`, `/passport/{id}`)

- **Digital Product Passports (D554, `src/lib/product-passport.ts`, `src/server/product-passports.ts`, `/passport/{id}`)**: a
  product's passport is one row of `commerce.product_passports`, written only by `src/server/product-passports.ts`
  (`products:write`) and checked by `passportInput`; its id is printed on products as a QR code, so it never changes and a
  passport is taken offline (a draft) rather than deleted or given a new id. Facts the product already has (identifiers,
  manufacturer, responsible person) are read from the product, never typed twice. The public page and its JSON show only published
  passports and only the store's text, as text; links are https only. A product group's own required fields are added to
  `passportInput` when its delegated act applies, without breaking stored passports (`readPassport()` reads what no longer fits as
  empty).

## Orders: list, tags, archive, drafts, gift (wave 3, D173, `docs/wave-3-orders.md`)

- **Orders: list, tags, archive, drafts, gift (wave 3, D173, `docs/wave-3-orders.md`)**: the Orders page's state is its address,
  parsed only by `parseOrderListParams()` (`src/lib/order-list.ts`; unknown keys dropped, invalid values ignored) and turned into
  SQL only by `orderListWhere()` (`src/server/order-list-sql.ts`: the list, the count, the bulk "all matching", saved views and
  the AI tool); never build a list condition elsewhere. Search matches number, email, name, line title and SKU, tag and tracking
  number, with `restricted_at is null` on email and name (D162) and every `LIKE` word escaped and bound; paging is keyset, and the
  total sort compares converted totals (`valueFactors()`), never `total_minor` across currencies. Saved views are `order_views`
  (the store's, 30 at most, `title` not `name`); bulk actions (`runBulk()`, 250 at most) run order by order and report each
  refusal; the actions behind the screen are `list-actions.ts` and `ops-actions.ts` (`orders:write`, held by
  `order-actions.int.test.ts`). Tags are `order_tags` (`normaliseTag()`: 40 code points, 250 per order, case-folded key; the
  history event carries the words in `data.note` so erasure covers it); archive is `orders.archived_at`, a visibility flag set
  only by `src/server/order-archive.ts` under `archiveBlock()`; both work on copied orders (the two copied-order guard functions
  allow exactly `archived_at` and three event types). **Orders are inserted and numbered only in `src/server/order-insert.ts`**
  (called by `placeOrder()`, the renewal and `placeDraftOrder()`; a scan test). A draft (`draft_orders`) is priced only by
  `priceDraft()` (`src/lib/draft-order.ts`, built from `decideTax()`, `basketShipping()`, `allocate()` and half-up rounding; equal
  to `cartSummary()` for the same goods) and becomes an order when **sent** (order `pending_payment`, `source = 'draft'`, stock
  held to the draft's expiry, tags carried over); sells goods and custom service items only (a custom item is for businesses until
  the legal review, `custom_consumer`; the delivery address must be in the market's country). The buyer pays through
  `/s/{store}/{market}/account/pay/{token}` (token kept only as a hash, only under the order's own market, Stripe's **hosted**
  session with an idempotency key per press, `isNoExtrasPath()`); `applySession()` never cancels a draft's order on a session
  expiry, `expireDrafts()` does at the draft's expiry; a Stripe session is closed only when Stripe says it is gone
  (`settleOrderSessions()`). Money taken outside Kaizen is a `payments` row with `provider = 'manual'`, a method and `received_on`
  (owner-only unless `order_settings.staff_mark_paid`; cash ceilings are data in `cash-limits.ts`, `verified: false`), the invoice
  says `paid_outside` and a staff discount is its own invoice kind, and a refund of it is a `refunds` row recorded `succeeded`
  with no Stripe call, capped under the order lock and by `refunds_manual_cap`; never add a reader of `payments.provider` outside
  `payment-readers.scan.test.ts`'s list. No campaigns, codes, credits or VAT-number checks on a draft; no AI tool records a
  payment; the gated `send_draft_order` sends only the version the owner was shown. A staff-made order counts everywhere except
  conversion, the funnel and channels (`docs/analytics.md`). Gift messages (`order_settings.gift_messages`, default off): `carts`
  and `orders` carry `is_gift`, `gift_to`, `gift_from`, `gift_message`, cleaned by `cleanShopperText()` (`src/lib/gift.ts`, no
  zod: the cart is a pay route), refused not cut, frozen by a trigger, shown to the buyer, staff and the price-free slip, never in
  `sendShipped()` and never emailed to anyone but `order.email` (`gift-shipping.int.test.ts`). New words are hand-written and
  flagged (`HAND_WRITTEN_ONLY`); consumer texts need legal review.

## Request a quote and price on request (D431, `src/lib/quotes.ts`, `src/server/quote-requests.ts`, `src/lib/product-question.ts`, `src/server/product-questions.ts`)

- **Request a quote and price on request (D431)**: who may ask is `order_settings.quote_requests` (`off` by default, `everyone`,
  `business`: a buyer for a business, `buysForBusiness()`: the store sells only to businesses or the shopper chose Business, D63,
  or a signed-in customer of a company account or a customer group, D108), saved under Settings, Orders.
  `products.price_on_request` (goods only, `products_price_on_request_goods`; not with purchase options) hides the price
  everywhere a shopper or an outside reader looks and offers *Request a quote* as the only way to buy, whatever the setting: the
  price part and cards say the words (`m.quotes.priceOnRequest`), a grid tile, the wishlist and marketing emails (`priceLines()`)
  too; the chat's tools tell the model it is priced on request and its cards carry `price: null`; the JSON-LD offers carry no
  price and no shipping; feeds leave it out (`price_on_request`); the WordPress plugin's lists, its product page and the
  storefront API's product (`productPageOf()` answers 404), the agents' catalogue (UCP) and a company's catalogue leave it out;
  `llms.txt` says "price on request". It is never put in a cart: `sellableQuantity()` (every add: the cart, the hand-over, the
  API's carts) refuses it, `getCart()` marks a line of it unavailable and `placeOrder()`'s read refuses it. It may be a part of a
  bundle with a price of its own, never of one priced from its products' prices (D433, under Bundles): those reads look only at
  the line's own product, so such a bundle is bought as any bundle at its own price; a new read that decides what is sold keeps to
  the line's own product. The price kept per market is staff's guide on a quote. A request (`/api/quotes`, `requestQuote()`) comes
  from the buy part (beside or instead of Add to cart, the buy part's `quote`; a product priced on request always), the cart
  (*Request a quote for these items*, only when every line is goods sent by post and bought once; the lines are read from the
  cart, never the browser) or a product layout's question part of kind *Request a quote*; it is checked by the pure
  `checkQuoteRequest()` in the browser and on the server (the email always required, the other fields as the part asks), held as
  forms are (a hidden field, the time taken, `VISITOR_HOURLY` per visitor across the store's forms through `form_submissions` of
  kind `quote`, `QUOTES_PER_STORE_DAY` a store) and made a draft order of `source = 'quote'` (D173) in the shopper's market view:
  its lines at the list price as shown, a product priced on request at 0 with `price_requested`
  (`draft_order_lines_price_requested`), the shopper's name in the shipping address, email, phone, `request_note` and the company
  they typed as `request_company` (their own words, shown to staff beside the note with how to invoice it: it never fills
  `company_name`, which would make the draft a business sale without the organisation number the editor asks for, so staff could
  not save it); a signed-in customer's own (`customer_id`, the form prefilled), whose company account's name and organisation
  number on record (D108) do become the draft's company. Staff who get new orders are emailed (`staff.quote_requested`, the number
  and lines, never who asked) and pushed (`sendQuotePush()`), the shopper gets a receipt in their language (`quote.received`: what
  they asked about, from the catalogue, and nothing they typed, as a form's confirmation, since the address is anyone's). In
  Orders, Drafts the filter *Quote requests* and the chip *Quote requested* / *Declined*; the draft editor shows the note
  and *Decline the request* one step away; a line priced on request blocks a send (`price_requested`) until a price is typed, and
  a product priced on request is never at its list price (`customPrice` on its lines, no stale-price warning); a line still
  waiting for its price is kept at 0 but has no custom price (`lineOf()`), so the editor's price box starts empty and a save of
  anything else leaves it waiting, never sent at 0; *Send quote* is `sendDraft()`, its pay link worded as a quote
  (`emailText().quote`, `sendDraftLink()`), and the pay page it opens reads as the quote (D435): `payPageFor()` reads the draft's
  `source` (typed, `draftByToken()`) and `PayView` takes `m.draftPay.quote` for the heading (*Your quote {number} from {store}*,
  the order's number as the email names it), the line that paying accepts the quote, the summary's name, the validity, the button
  (*Accept and pay*) and the paid, expired and processing sentences, while a staff draft keeps the order's words exactly; the
  words are hand-written nb, sv, da and en under `ui:draftPay.` (`HAND_WRITTEN_ONLY`), and a new sentence on that page that says
  "order" gets its quote word beside it; paying makes the order as any draft. `declineQuote()` (`orders:write`) keeps the reply on
  the draft (`quote_declined_at`, `quote_reply`, `draft_orders_quote`), emails it (`quote.declined`), blocks any send
  (`quote_declined`) and the daily clean-up removes the draft 30 days later; audited without the reply. Personal data:
  `draft_orders.request_note` and `quote_reply` are registered (D162) and exported with the account's drafts. The product question
  part (`part: "question"`, kind *Question* unless set) sends to `/api/product-question` (`askProductQuestion()`): the part's
  fields and copy addresses are read from the published layout (`findProductPart()`), never the browser; the question goes to the
  support inbox as a conversation of source `form` (`formToInbox()`, people only, D382) with the product's title, chosen variant
  and address as its first answer, a copy to the part's addresses; while the desk is off (or set to email) it is emailed to them,
  else the store's contact address, else its owners. The AI manager reads, prices and declines requests and changes who may ask
  (D437, `docs/rules/admin/ai.md`), never reading the shopper's note.

## Fulfilment and order editing (wave 3, D174, `docs/wave-3-fulfilment.md`)

- **Fulfilment and order editing (wave 3, D174, `docs/wave-3-fulfilment.md`)**: shipments are written only by `markSent()`, which
  always writes `shipment_lines` (no lines = everything still to send; older shipments are `legacy`), and the database refuses a
  parcel that is not legacy and has no lines at commit (`shipments_have_lines`, a deferred constraint trigger: write a shipment
  and its lines in one transaction). Units still to send are read only through `toSend()`/`commerce.line_to_send()` (quantity −
  shipped − withdrawn − closed: withdrawal returns only, `withdrawn_quantity()`; units staff closed as never to be sent,
  `commerce.unsent_closures`, append-only, written by `refundOrder({ notSent })`), never computed elsewhere; a closed unit is
  counted as taken for withdrawals (`loadFacts()`). An order stays `paid` while *Partly sent* and becomes `fulfilled` only through
  `refresh_fulfilment()`; `markDelivered()` needs it sent in full, and each parcel has its own email listing its lines. A parcel
  is undone, never deleted, only by `undoShipment()` (`commerce.undo_shipment()`, under the order's lock; refused after a return
  or withdrawal made since the parcel, while a change waits for payment, on a copy or an order that is not paid or sent): an
  undone parcel (`shipments.undone_at`) counts nowhere (what is sent, the order's state, slips, labels, emails, the list, the
  shopper's page, the AI tools: a new reader of `shipments` filters `undone_at is null`), a `fulfilled` order goes back to `paid`,
  the receipt date is cleared, and a carrier's booking is not cancelled at the carrier (staff are told) nor is the customer
  emailed. An order's lines and amounts change after `pending_payment` **only** inside `applyOrderEdit()` and the change payment
  (`src/server/order-edits.ts`, edit context `kaizen.order_edit`; triggers refuse anything else;
  `order-edit-writers.scan.test.ts`): sold units keep their price and discounts (`splitLine()`), added goods are priced by
  `priceOrderEdit()` with `shown()` and `decideTax()` and equal `cartSummary()`, a lower total is claimed under the order lock
  before Stripe is asked and refunded through `refundOrder({ within: tx })`, a higher total applies only when the customer pays
  the link (`/s/{store}/{market}/account/change/{token}`, Stripe's hosted page; `applySession()` branches on
  `payments.order_edit_id`) or staff record it paid outside Kaizen under D173's cash ceiling (`checkEditCash()`). Never charge a
  saved card for a change and never renumber (D141). `refundOrder()` splits any refund over the order's captured payments
  (`splitRefund()`); a new refund path goes through it. Only orders `editBlock()` allows are edited. What a change's failed refund
  still owes is only `EDIT_REFUND_OWED_SQL` (the order page, the checkup, the control center's `editRefundsOwed` and the Orders
  filter `ship=edit_refund_owed`, D392). A carrier booking (Bring, Helthjem, Porterbuddy) takes the order's booking lock without
  waiting (`oneBookingAtATime()` in `src/server/carrier-booking.ts`, D372), checks the parcel under it (`bookingPrecheck()`, with
  the fulfilment the page showed as `seen`) before the carrier is asked or paid, and sends the parcel's own reference
  (`parcelReference()`, Porterbuddy's idempotency key); *Book labels* on the Orders list (D374, `src/server/bulk-labels.ts`) books
  through the same functions only, and a new carrier's booking does the same. A change issues documents only through
  `commerce.issue_edit_documents()` (an edit credit note and a `kind = 'order_edit'` invoice referring to the original); the
  order's documents are one pool for later credits; a change's refund gets no credit note and is not a refund in analytics; a late
  change payment is refunded in full and moves no bonus or affiliate credit (`commerce.payment_of_order()`). Slips print what is
  still to send (`packingSlipData()`) or one parcel (`parcelSlipData()`); the pick list is `pickList()` (`src/lib/pick-list.ts`).
  The change emails, the pay page, the parcel words and the edit documents are hand-written nb, sv, da and en
  (`HAND_WRITTEN_ONLY`), never tell a business buyer of a statutory withdrawal right, and need legal review.

## Shipping methods, pickup and local delivery (wave 3, D237, `docs/wave-3-shipping-methods.md`)

- **Shipping methods, pickup and local delivery (wave 3, D237, `docs/wave-3-shipping-methods.md`)**: **Methods.** A market's
  shipping is its methods (`shipping_methods`, rates in `shipping_method_rates` per zone and profile), priced only by
  `methodPrice()`/`deliveryOffer()` in `src/lib/shipping-methods.ts`. Tiers count the minimum and not the maximum, a mixed basket
  pays the sum per method, a zone with no rate for a profile offers no method, and goods without a weight weigh the store's
  default per unit (`shipping_settings`). **Flat rate.** The flat rate (`shipping_rates`) is the fallback, and the only shipping
  of subscriptions, weekly boxes (`placeOrder({ flatRateOnly })`) and drafts. **Zones, pickup, local areas.** Zones are postal
  patterns (`src/lib/postal-patterns.ts`, most specific wins). Pickup is per place (`pickup_options`). Local delivery is per area
  (`local_delivery_areas`); a radius is measured between `postal_points` centres, never by calling a geocoder. **The cart's
  choice.** The cart holds one choice. `chosenDelivery()` is still the one reader for `cartSummary()` and `placeOrder()` and
  re-prices on every read; `delivery-readers.scan.test.ts` lists who may read the rate tables. A new money read here needs a euro
  scenario in `checkout-kinds.int.test.ts`. **Refunds.** The standard delivery for refunds is `standardShippingMinor(offer)`, the
  cheapest option actually offered. **Handovers.** A handover is a `shipments` row of method `pickup` or `local`, written through
  `markSent()` by `markCollected()` (which also sets `delivered_at`; today before noon means now) and `markOutForDelivery()`.
  Pickup and local orders are never in *To send*. **Postal-code mismatch.** Never re-charge a postal-code mismatch:
  `flagDeliveryMismatch()` sets `orders.delivery_mismatch_at`. The event's codes are personal data, which `anonymise_order()`
  removes. **Places and copying.** A place with a pickup option or an area is not deleted while orders wait at it. New tables are
  `settings` in `COPY_RULES`. **Legal texts.** The legal starters show an `[[Add: …]]` placeholder for a market that methods
  price, never the fallback flat rate alone.

## Customer notifications, tracking and staff alerts (wave 3, D238, `docs/wave-3-notifications.md`)

- **Customer notifications, tracking and staff alerts (wave 3, D238, `docs/wave-3-notifications.md`)**: the order and return
  emails are `NOTIFICATIONS` (`src/lib/notifications.ts`); every sender of one asks `notificationOn()`
  (`src/server/notifications.ts`, the only reader of `notification_settings` and `email_templates`) before an automatic or
  `notify` send, and required ones (confirmation, renewal, change, withdrawal acknowledgement, return decisions) cannot be off,
  also in the database; a refund email switched off still lets its credit note go out (`sendPendingDocumentNotices()`,
  `refundEmailOffSql()`). Owner text is only the subject, heading and intro of a notification per language, applied by
  `withTemplate()` with placeholders filled by `fillTemplate()` (`src/lib/email-template.ts`) after `templateProblems()` (named
  placeholders only, no web address by shape, no claim), checked again at send; the blocks the law and the money need stay the
  code's, and a missing slot is the fixed text of the order's language, amounts in the order's own currency; copied with a store
  only with *Email texts* (copy group `emails`). A new notification is an id in `NOTIFICATIONS`, `EMAIL_KINDS`, the database
  checks and its sender's `notificationOn()`. Carrier events are polled into `shipment_tracking` (`pollTracking()`, five-minute
  cron; parcels older than 30 days stopped, events pruned 90 days after), mapped by `phaseOf()` (`src/lib/tracking-phases.ts`:
  only a `verified` code, Bring's today, sends an email or records a delivery; a Bring consignment of several packages is
  delivered only when all are, `parseTracking()`), and shown to shoppers from the stored rows (`ParcelTracking`), never fetched
  while a page renders (the order page is a pay route); `delivered_at` from a carrier is written only by
  `commerce.record_carrier_delivery()` (sent in full, every parcel delivered, never before the order or over a date), and every
  writer of `delivered_at` sets `delivered_source`. Parcel emails and `m.tracking.*` are `HAND_WRITTEN_ONLY` until their legal
  review. Staff alerts read `store_events` (queued by triggers in the paying transaction, once per event, also for an order paid
  after it was cancelled) and go to `alertRecipients()` (members whose role may read the email, or the contact address; owners by
  default), with no shopper's name, email, phone or address; amounts are what was charged, with a venue balance as its own row.
  Rules (`order_rules`, a closed list in `src/lib/order-rules.ts`, at most 50) run once per event and log `order_rule_runs`; a
  held order (`orders.held_at`) cannot get a shipment (`shipments_not_held()`).

## Exchanges and return labels (wave 3, D239, `docs/wave-3-exchanges.md`)

- **Exchanges and return labels (wave 3, D239, `docs/wave-3-exchanges.md`)**: **What an exchange is.** A D153 return whose credit
  pays for a new order: `return_exchanges` and `return_exchange_lines`, with the lifecycle in the database. **Pricing and
  credit.** Replacements are priced only by `priceExchange()` (over `priceDraft()`, equal to `cartSummary()`, in the original
  order's market view, no order-level discount). The credit is only `refundFor()`'s and is never lowered. **Agreement.** It is the
  customer's own press on `/account/exchange/{token}` (a no-extras path; a token kept as a hash). Staff may record agreement for a
  voluntary return only. A withdrawal's proposal goes only by email to the order's own address, with no share link
  (`link_withdrawal`), and is refused once staff changed the order's email after the withdrawal (`email_changed`,
  `emailChangedSinceReturn()`). The once-shown share link is held by `ExchangeLinkHolder` (`exchange-link.tsx`), above the
  builder, so the refresh after a proposal keeps it on screen. **Processing.** `processExchange()`, offered where the refund would
  be, makes the order through `insertOrder()` (`source = 'exchange'`, D141), and only then is stock held. **Moving the money.**
  The credit moves as a `refunds.kind = 'transfer'` row and an `exchange` payment, with no Stripe call. The rest goes through
  `refundOrder()`'s exchange option, whose `restockIf` puts stock back once, or through a pay link to Stripe's hosted page
  (`applySession()` branches on `payments.exchange_id`), or is recorded as paid outside Kaizen. **Documents.** One
  `return_exchange` credit note per exchanged return, none for its refunds. **Later refunds.** A refund of the `exchange` payment
  is made at the original order's Stripe payment. A return's refund split over several payments (D174) is recorded by its first
  part with every part named in `kaizen.return_refund_parts` (D392), so a new writer of `returns.refund_id` that records a split
  refund does the same. The bonus and affiliate refund triggers count `exchange` payments in the paid base. **Return labels.**
  `bookReturn?()` on `ShippingCarrierAdapter` (feature `return_labels`, Bring only), booked from the return's page or by
  `bookPendingLabels()` for withdrawals with `label_auto`, one booking at a time under an advisory lock. The booking is kept as
  `returns.label_*`. The shopper's label is fetched by `/returns/{token}/label` from the carrier's own host with the store's keys,
  and is never stored or attached. **Label cost.** It is recorded at booking and taken off only at refund, through
  `labelDeduction()`: when staff confirm the parcel came with the label, the shopper pays, it is never above the cost and never
  for a test label. **Words and money reads.** New words are hand-written (`HAND_WRITTEN_ONLY`) and need legal review. A new money
  read here needs a euro scenario. **Pages that read the time.** A storefront page that reads the time calls `await connection()`
  inside its `<Suspense>`.

## Payment facts, risk and disputes (wave 4 unit A, D288, `docs/wave-4-payments.md` 3, `src/lib/payment-facts.ts`, `src/server/payment-facts.ts`,…

- **Payment facts, risk and disputes (wave 4 unit A, D288, `docs/wave-4-payments.md` 3, `src/lib/payment-facts.ts`,
  `src/server/payment-facts.ts`, `src/server/payment-disputes.ts`)**: what a Stripe payment was (`payments.method_type`, `wallet`,
  `card_brand`, `risk_level`, `risk_score`, `charge_reference`, `facts_read_at`) is read once from its charge through the store's
  connected account by `readPaymentFacts()` (in `after()` from `applySession()`, and `readMissingPaymentFacts()` in the
  five-minute job), kept as Stripe gave it through `factsOfCharge()`; an unread payment is *Unknown*, never guessed, and other
  providers have none (a check). A payment's method in words is only `methodGroup()`/`methodWords()`. Disputes are
  `commerce.payment_disputes`, written only by `applyStripeDispute()` from `charge.dispute.*` (`DISPUTE_EVENTS`, in
  `WEBHOOK_EVENTS`), one row per provider reference, identity fixed and a closed one kept as it closed by a trigger, never
  deleted; staff hear through the staff alert event `dispute` (`sendDisputeAlert()`, once per recipient, and
  `sendDueDisputeReminders()` three days before the deadline), never with a shopper's name or address. A lost dispute is money out
  in the Finance bridge (`Totals.lostDisputesMinor`, line `lostDisputes`, in the period it closed, without VAT plus the fee where
  known), never a refund, a credit note or a restock. Stripe's risk is shown only when elevated or highest (`riskShown()`),
  filtered by `pay=elevated_risk`/`pay=disputed` and the rule condition `risk` (never met while unread; `ruleFacts()` reads the
  charge first). *Payments by method* is a Finance section (`paymentMethodsReport()`, `paymentsByMethod()`, with VAT as the money
  moved, CSV `finance.payment_methods`). A new reader of `payments.provider` goes in `payment-readers.scan.test.ts`.

## The chargeback assistant and customers who return a lot (D417, `src/lib/dispute-evidence.ts`, `src/server/dispute-evidence.ts`)

- **The chargeback assistant and customers who return a lot (D417, `src/lib/dispute-evidence.ts`, `src/server/dispute-evidence.ts`)**: evidence for a
  dispute is drafted only by `draftEvidence()` from what `evidenceFacts()` reads of the order, and a field with no fact behind it stays empty (why no
  refund was due is the owner's, never drafted). `commerce.dispute_evidence` is written only by `saveDisputeEvidence()` (`orders:write`); evidence goes
  to Stripe only from the evidence page's *Send to Stripe* with its tick, never from a tool, the AI manager or the autopilot, and a send is claimed in
  the row before Stripe is asked. Sent evidence is never changed (`dispute_evidence_guard()`), only emptied when its order is anonymised
  (`dispute_evidence_forget()`); a new personal field in the evidence is also emptied there. Whether a customer returns a lot is only `returnsOften()`
  over `customerReturns()`.

## Authorise now, capture later (wave 4 unit B, D289, `docs/wave-4-payments.md` 4, `src/lib/capture.ts`, `src/server/payment-capture.ts`)

- **Authorise now, capture later (wave 4 unit B, D289, `docs/wave-4-payments.md` 4, `src/lib/capture.ts`,
  `src/server/payment-capture.ts`)**: when the card is charged is the owner's `order_settings.capture` (`at_checkout`,
  `when_sent`, `by_hand`); which orders may wait is only `captureModeFor()`, kept on the order as `orders.capture_mode` by
  `prepareCapture()` in `startCheckout()` (the only session made with `captureLater`; drafts, pay links, changes, exchanges and
  boxes never are). A held card's order is `authorized` (between `pending_payment` and `paid`, with `capture_before`), made only
  by `commerce.authorize_order_payment()` from `authorizeFromSession()`; it is not a paid order anywhere (no captured payment), so
  a reader that means "bought" keeps asking for a captured payment or `paid`. It becomes paid only through `capturePayment()`
  (Stripe first, then `complete_order_payment()`; less than held is a `refunds.kind = 'release'` row for the rest, succeeded, no
  provider reference, credited like any refund), and ends only through `voidAuthorization()`, `applyIntentCanceled()` or
  `runCaptureJobs()` (`cancel_unpaid_order()`). Anything that sends or hands over goods calls `captureForSending()` first and
  records nothing when it fails; a carrier booking waits for the capture. A trigger that acts on `pending_payment → paid` acts on
  `authorized → paid` too. The order page reads `orderCapture()` (stored rows), never Stripe.

## Payouts and real fees (wave 4 unit C, D290, `docs/wave-4-payments.md` 5, `src/lib/payouts.ts`, `src/server/payouts.ts`,…

- **Payouts and real fees (wave 4 unit C, D290, `docs/wave-4-payments.md` 5, `src/lib/payouts.ts`, `src/server/payouts.ts`,
  `src/server/payouts-report.ts`)**: a store's Stripe payouts (`commerce.payouts`) and their balance transactions (`payout_lines`)
  are written only by `applyPayout()` (the `payout.*` webhook events, `PAYOUT_EVENTS`) and `runPayoutJobs()` (daily per store
  through `payout_reads`, in the five-minute dispatcher), for the store's own account in `stripe_accounts` only (never a host's);
  append-only by trigger (no delete, identity fixed, a line's tie set once, a line in its payout's currency). Whether a payout
  adds up is only `reconcilePayout()` (lines' net against its amount; money not tied to an order named; a manual, unpaid or
  incomplete payout says so, never guessed). A payment's real fee (`payments.provider_fee_minor`, `application_fee_minor`,
  `fee_currency`) is written once, by `writeFee()`, from the charge's balance transaction; Finance's payment fees take it for each
  order whose every captured Stripe payment has one in a convertible currency and the estimate for the rest
  (`Totals.realFeeOrders`; the label says *estimated* unless all are real), as *Payments by method* does per payment. Analytics →
  Payouts and one payout's page show each payout in its own currency, totals of paid live payouts in the main one
  (`payoutReportOf()`, a currency without a rate left out and counted); the CSV `payouts.list` has a currency per row
  (`rowCurrency`). A new money read here needs a euro case in `payouts.int.test.ts`.

## Payment methods per country (wave 4 unit D, D291, `docs/wave-4-payments.md` 6, `src/lib/payment-methods.ts`, `src/server/payment-methods.ts`)

- **Payment methods per country (wave 4 unit D, D291, `docs/wave-4-payments.md` 6, `src/lib/payment-methods.ts`,
  `src/server/payment-methods.ts`)**: the methods are `PAYMENT_METHODS` (a new one is an entry there with its Stripe type and
  capability); an account is made with `BASE_CAPABILITIES` and `ensureStorePaymentMethods()` asks for the rest, one at a time when
  refused together; Stripe's state of each is `stripe_accounts.method_states` (`capabilityStates()` in `saveStatus()`), shown by
  `PaymentMethodsCard`. The owner's switch is `commerce.payment_methods` (`enabled = false` is off, no row is on, cards always
  on), written only by `saveMethodChoices()`, and a country's checkout leaves out only `excludedPaymentMethods()` in
  `excluded_payment_method_types` (`openPaymentSession()`, for the order's own country); never pass `payment_method_types`. A
  completed unpaid session with no card held is a bank payment on its way: only
  `awaitBankPayment()`/`commerce.await_bank_payment()` makes the order wait (`orders.awaiting_bank_since`, stock and booked times
  held `BANK_WAIT_DAYS`), and it stays `pending_payment`, not a sale, until `async_payment_succeeded`; `OrderView.awaitingBank` is
  what pages say.

## Express checkout and wallets (wave 10 unit J, D373, `src/lib/express-checkout.ts`, `src/server/express-checkout.ts`)

- **Express checkout and wallets (wave 10 unit J, D373, `src/lib/express-checkout.ts`, `src/server/express-checkout.ts`)**: the express area on a
  product page and in the cart (`ExpressArea`) is a button until pressed; the press is only `expressCheckoutAction()` (a product page's variant put
  in the cart by `addToCart()`), then `startExpress()` (`src/server/express-start.ts`): `expressFits()` (goods sent by post, bought once), `deliveryReady()`, and the order and
  session made by `startCheckout()`, never another path; Stripe's element (`express-panel.tsx`) loads only then and confirms after the checkout
  page's steps. It is offered only where `expressOn()` says; Klarna's line (`KlarnaMessage`) only where `klarnaMessaging()` says. Each web
  address's wallets are `stripe_accounts.wallet_domains`, written only by `checkWalletDomains()` (Payments page, owners). A new place that offers
  express payment asks `expressOn()` and `expressFits()`, and a new kind of line a wallet's sheet cannot ask about is refused by `expressFits()`.
  The store's part of `expressOn()` and `klarnaMessaging()` is cached in `buyFacts()` where the product page calls them with the facts
  (step 2.13); the shopper's part is read per request, and the cart's press (`expressOn()` with two arguments) reads live. The same facts
  carry the quote mode (Request a quote, D431) and back in stock.
  A writer of payment, checkout-field, quote, back-in-stock, price-break or scheme settings calls `refreshBuyFacts()` after its write has
  committed, and the platform's checkout look `refreshBuyPlatform()` (`buy-writers.scan.test.ts`).
  A file a product page imports never imports `src/server/checkout.ts` statically (bloat review step 2.47): the actions that place an
  order load it with import(), and `route-load.graph.scan.test.ts` holds it for the product page, a category and the search.

## Payment providers (wave 4 unit E, D292, `docs/wave-4-payments.md` 7, `src/lib/payment-providers.ts`, `src/server/payment-providers/`,…

- **Payment providers (wave 4 unit E, D292, `docs/wave-4-payments.md` 7, `src/lib/payment-providers.ts`,
  `src/server/payment-providers/`, `src/server/payment-outcome.ts`)**: what becomes of an order from its payment is decided once,
  for every provider: the provider's answer is a `PaymentAnswer` (`open`, `paid`, `unsettled`, `failed`, `expired`, who paid),
  `paymentFate()` decides and `applyPaymentAnswer()` acts (Stripe's `applySession()` only makes the answer, `stripeAnswer()`, and
  passes Stripe's own steps as hooks). Anything done to a payment already taken goes to its own provider through `providerOf()`
  (`refresh()` for the late read, `close()` for an open payment, `refund()` for each refund part); never call a provider's API for
  a payment from elsewhere, and a new provider is an id in `PAYMENT_PROVIDERS` and a `PaymentProvider`. Mollie (E2,
  `src/server/mollie.ts`, `src/server/payment-providers/mollie.ts`, `src/lib/mollie.ts`): a store's connection is
  `mollie_connections` (OAuth by the owner, tokens encrypted, written only by `src/server/mollie.ts`, which makes every call to
  Mollie through `mollieCall()` with an injectable fetch) and its checkout's provider per mode `checkout_providers`
  (`checkoutProviderOf()`); Mollie's page asks for no address, so a Mollie cart asks who pays first (`cleanPayer()`, no zod) and
  the order keeps it; a webhook names only an id and the payment is always fetched from Mollie (`handleMollieWebhook()`), its
  refunds through `applyRefundReport()` and chargebacks through `writeDispute()` (the writers Stripe's use); a Mollie payment
  keeps its mode in `payments.test_mode` (a test payment never gets an invoice number); what only Stripe does (subscriptions,
  deposits, hosts, boxes, pay links) stays Stripe's; never send Mollie card data or open a Mollie frame on a pay route.

## Payment terms for company accounts (wave 4 unit F, D293, `docs/wave-4-payments.md` 8, `src/lib/payment-terms.ts`, `src/server/payment-terms.ts`)

- **Payment terms for company accounts (wave 4 unit F, D293, `docs/wave-4-payments.md` 8, `src/lib/payment-terms.ts`,
  `src/server/payment-terms.ts`)**: who may buy on terms is only `termsOffer()` through `decideTerms()` (the business feature, a
  signed-in owner or employee of an active company with `payment_terms`, goods bought once only, the credit limit in
  `credit_currency` with what the company owes converted at the store's rates, never guessed); `placeOrder({ terms })` checks it
  again under the company's row lock and writes `order_payment_terms` (`due_on` fixed, claims and `paid_at` set once, by trigger)
  with the whole total as `balance_minor`, and `confirmOnTerms()` completes it with a pending `terms` payment (never money: the
  order page's key, so every reader of that key lists `'terms'`, and what a cancellation voids). An order on terms is `paid` as a
  shop status but no sale until a captured payment (`PAID` unchanged): it is paid only by `settleTerms()`
  (`applyPaymentAnswer()`'s `terms` purpose, any later Stripe payment of an order with terms that is not an edit's or exchange's)
  or `recordTermsPaidOutside()`, and cancelled unpaid only by `voidTerms()` from `cancelOrder()` (a `void` refund: its credit
  note, no money; `NOT_EDIT_REFUND` and every refund reader leave `kind = 'void'` out). The venue's *Mark paid*
  (`markBalancePaid()`), order changes (`terms_unpaid`) and the `balance_due` filter leave orders on terms out; a company that
  owes is not deleted (`releaseCompanyTerms()`). Reminders are `runTermsJobs()` in the five-minute payment jobs
  (`order.payment_due`, `order.payment_overdue`, the staff alert `payment_overdue`, never a customer's name in it). Shopper and
  email words are `m.paymentTerms` and `TERMS_EMAIL_TEXT`, hand-written nb, sv, da and en (`HAND_WRITTEN_ONLY`), and need legal
  review; the invoice's are `invoice-text.ts` (`dueDate`, `termsDays`, `toPayBy`). A new money read here needs a euro case in
  `checkout-kinds.int.test.ts`. Since D387 a balance may be paid in part (`applyTermsMoney()`: money outside with an amount, or a
  payment; paid when it reaches zero), *Pay now* goes through Mollie for a store whose checkout is Mollie's, and an order on terms
  counts as a sale when its balance is paid in full (`orders.sold_at`, written only by the trigger `order_payment_terms_sold()`;
  `infinity` until then): an analytics reader dates a sale by `SOLD_AT` and filters by `soldIn()` (`analytics-sql.ts`), never
  `placed_at` alone.

## Gift cards (wave 5 unit F, D300, `docs/wave-5-marketing.md` 8, built in steps; F1 the model, F2 selling, F3 spending, F4 the owner's screens and…

- **Gift cards (wave 5 unit F, D300, `docs/wave-5-marketing.md` 8, built in steps; F1 the model, F2 selling, F3 spending, F4 the
  owner's screens and figures)**: multi-purpose vouchers only. A card keeps no code (`code_hash`, `hashGiftCode()` in
  `src/server/gift-card-codes.ts`; a code is shown once, in its email or to the staff member who issues it), and its balance is
  only `commerce.gift_card_balance()` over `gift_card_entries`, written only by the `gift_card_*` SQL functions (issue, hold,
  release, spend, refund, adjust, expire, void; triggers refuse any other writer and keep cards and entries as written); never
  compute a balance in code or write a card or an entry another way; a delivered card's code changes only through
  `commerce.gift_card_new_code()` (D381, `sendNewGiftCardCode()`). A card is money, never a discount: it pays at checkout (F3).
  Selling one (F2): a product of kind `gift_card` (feature `gift_cards`, VAT category `voucher` and only it, every variant
  `digital`) is cartable like goods with who it is for on its line (`src/lib/gift-card-line.ts`: `cleanGiftCardRecipient()`,
  `giftCardKey()`, which the cart's forms send back as `giftCardKey`); nothing comes off a gift card line and it counts towards no
  threshold, in `cartSummary()` and `placeOrder()` alike (`voucher`), so a new discount or threshold skips it in both; it is no
  download (no tick, no downloads block). Cards are issued only by the database when the order is paid with a captured payment
  (`issue_order_gift_cards()`), codes are made and emailed only by `deliverGiftCards()` (the log keeps `[code]`,
  `sendEmail({ secrets })`), and a withdrawal voids only whole cards (`gift_card_withdraw()`). Spending one (F3): a card is found
  only by `findGiftCard()` and kept on a cart only by its id (`cart_gift_cards`, `addCartGiftCard()`, tries counted); what cards
  pay is only `giftCardsPay()` (`cartSummary()` and `placeOrder()` alike), each card a `payments` row of provider `gift_card`,
  held, spent, released and refunded by the database's triggers (`payments_gift_card()`, `orders_gift_card_payments()`,
  `refunds_gift_card()`), never a discount; a card never pays for a gift card, a subscription, a host's listing, terms, a change
  or an exchange; an order the cards pay in full is confirmed by `confirmPaidByGiftCards()`, who pays asked on the cart; a new
  list that finds an order by its payment's reference, a new test-mode rule or a new refund path includes `gift_card`. The owner's
  screens (F4, `src/server/gift-cards-admin.ts`, `src/lib/gift-card-admin.ts`, `/admin/{store}/gift-cards`): a card's state is
  only `cardState()`; issuing by hand (`issueGiftCard()`, `products:write`) shows the code once and keeps it nowhere; changing,
  deactivating and expiring (`expireGiftCards()`, daily) go through the ledger's functions. A card moved from Shopify (D445 step
  8, `src/server/shopify-gift-cards.ts`) is made only on move day by `commerce.gift_card_issue_moved()` (one for each Shopify
  card, `moved_from`; its balance, currency and expiry as Shopify's), emailed to its holder or left for the owner to issue (code
  shown once); a spend of its old code on Shopify in the 14 days after is taken off it by `gift_card_adjust()`,
  `moved_balance_minor` kept by `gift_card_moved_seen()`. Finance leaves a gift card sold out of every sales figure
  (`GIFT_CARD_LINE`, `VOUCHER_NET` in `analytics-sql.ts`), so a new sales figure leaves it out too, and reports what customers
  hold per currency (`giftCardLiability()`, never converted or added across currencies, CSV `finance.gift_cards`); the invoice
  marks a gift card line `voucher` (SQL and `buildInvoiceSnapshot()` alike).

## Owed to customers (wave 11 unit B, D381)

- **Owed to customers (wave 11 unit B, D381)**: what bonus credit and gift cards owe is only `liabilityRows()` (`src/server/liabilities.ts`): each
  ledger's own sums before and at the end of the period with each kind's movement between (`rollForward()`, `COLUMN_OF` in
  `src/lib/liabilities.ts`), never a balance worked out in code; held now is `bonus_balance()` summed, and live delivered cards. A new kind of
  ledger entry is a column in `COLUMN_OF` (else it shows as *other*).

## Checkout rules and questions (wave 9 unit D, D357, `src/lib/checkout-rules.ts`, `src/server/checkout-rules.ts`)

- **Checkout rules and questions (wave 9 unit D, D357, `src/lib/checkout-rules.ts`, `src/server/checkout-rules.ts`)**: a store's rules
  (`commerce.checkout_rules`) and questions (`commerce.checkout_fields`) are written only by `src/server/checkout-rules.ts`; what the rules do to a
  basket is only `applyCheckoutRules()` through `checkoutRuleOutcome()`, read once by `cartSummary()` and by `placeOrder()` and handed to
  `resolveDelivery()` (`rules`), which lays it over the offer (`rulesOnOffer()`); every other reader of a cart's delivery passes the buyer
  (`customerId`). A new condition or effect is a kind in `CONDITION_KINDS`/`EFFECT_KINDS`, its schema in `checkout-rules-schema.ts`, its case in
  `conditionHolds()`/`goneIn()` and the editor, and a test; a rule never changes a product's price, VAT or a legal page, and prices a delivery
  option only as `delivery_price` (D402) through `pricedBy()` in `rulesOnOffer()`, never below zero. Payment methods a rule left out are
  `orders.rule_hidden_methods`, read by `excludedPaymentMethods()` given the order. A rule that orders delivery options
  (`order_delivery`, D399) only moves them (`orderedBy()`), never the default. The phone and a person's name besides the email
  (D594) are `stores.checkout_phone` and `stores.checkout_name`, written only by `saveCheckoutContact()` and read through
  `contactAsked()`; what a shopper typed is kept on the order only by `saveOrderContact()`, and a paid session keeps it where it
  gives none. A question may be a tick list (D598, `checklist`: options kept by id, a `none` option clearing the others, and a
  `sensitive` one refused by `cleanAnswers()` without the shopper's explicit consent), a dropdown or a choice of one (D601,
  `select` drawn with `Dropdown`, never a native select, and `radio`: 2 to 30 options, no `none`, the answer of kind `choice`), or
  longer text (D601, `textarea`: its lines kept, at most 2,000 characters), a whole number, a date, an email address or a phone
  number (D613: `number` and `date` with optional `bounds`, a date's days counted from the store's today by `storeToday()`; each
  checked for its shape by `cleanAnswers()` with `AnswerContext`, once when the cart keeps it and again when the order is placed),
  and asked only for some baskets (D618, `checkout_fields.conditions`: the rules' conditions, all holding, `fieldAsked()`; the
  cart, the kept answers and `placeOrder()` read `askedFields()`, which reads the basket through `cartFacts()`, the rules' own
  reader). Options belong only to `checklist`, `select` and `radio` (`hasOptions()`); a question turned into another kind is
  checked against its kept options. A question is `full` or `half` width (D596, only `half` kept, the order deciding the side; a
  change without a width keeps it). Questions are asked in their `position`, changed only by `moveCheckoutField()` (the store's
  questions locked while it writes them; the Admin API's `position` goes through it too). The Admin API reaches rules and
  questions only through this module's writers (scopes `checkout:*`). Answers are kept on the cart through `cleanAnswers()` and
  copied
  by `placeOrder()` (`orders.checkout_answers`, read by `readAnswers()`): personal data, in the export, erasure, retention and `anonymise_order()`.

## Refund to store credit and customer accounts (wave 10 units A and B, D364, D365, `docs/wave-10-must-haves.md`)

- **Refund to store credit and customer accounts (wave 10 units A and B, D364, D365, `docs/wave-10-must-haves.md`)**: a refund to store
  credit is only `refundOrder({ toCredit })`: refunds of kind `store_credit` (no provider call, capped by the database) and ONE gift card issued
  only by `commerce.gift_card_issue_refund()` in the refund's transaction (source `refund`), its code emailed to the order's own address by
  `sendRefundCredit()`; a new reader of refunds counts it as a refund. Whether shoppers may, must or cannot have an account is
  `stores.customer_accounts`, written only by `saveAccountsMode()` and read only through `accountsMode()` (`src/lib/customer-accounts.ts`):
  `placeOrder()` refuses `sign_in_required`, so a new way to an order needs nothing more; a new account page reached only through the account
  is a segment of `ACCOUNT_ONLY_SEGMENTS` and asks `accountsShown()`, and a new feature that needs accounts goes in `FEATURES_NEEDING_ACCOUNTS`.
  A broadcast starts from `BROADCAST_TEMPLATES` (hand-written nb, sv, da, en, no claim; a new one is a key with all four) or the store's own
  `broadcast_templates`, written only by `src/server/broadcast-templates.ts` and read through `startingContent()` (D368).

## Shipping carriers (D133, `docs/shipping-carriers.md`, `src/lib/shipping-carriers.ts`, `src/server/shipping-carriers.ts`,…

- Shipping carriers (D133, `docs/shipping-carriers.md`, `src/lib/shipping-carriers.ts`, `src/server/shipping-carriers.ts`,
  `/admin/{store}/integrations/shipping/{carrier}`): Posten / Bring (D134), PostNord (D136, booking D459), Porterbuddy (D137),
  Helthjem (D138), Instabox, DHL Express and UPS (D458), DHL Paket and nShift (D459) are connected, each as far as its `available`
  features in the registry say: the store's own agreement (non-secret details, encrypted secrets with hints) is saved in
  `commerce.shipping_carriers`. A carrier's connection implements `ShippingCarrierAdapter`, gets its agreement only from
  `carrierContext()` (secrets never reach a page or an action), confirms its credential fields against the carrier's
  documentation, falls back to the flat rate when the carrier fails, and keeps `cartSummary()` and `placeOrder()` in agreement. A
  new carrier is an id in `CARRIER_IDS` (the three checks that name carriers follow it: write a migration), an entry in `CARRIERS`
  with its words in both `shipping.*.ts` catalogues, a mark colour in `IntegrationMark` and a name in `parcel-tracking.tsx`, its
  adapter in `carriers/index.ts`, its label fetcher in `carrier-label.ts`, its services in
  `CHECKOUT_SERVICES`/`CHECKOUT_COUNTRIES`/`CHECKOUT_PRICING`, its tracking codes in `tracking-phases.ts` (unverified until read
  in its documentation), and it stays out of store copies. A carrier that ships from anywhere asks for `senderCountry`
  (`format: "country"`); read the sender through `senderAddress()`, never assume Norway. Sendcloud (D483,
  `docs/sendcloud-labels.md`, `src/lib/sendcloud.ts`, `src/server/carriers/sendcloud.ts`, `src/server/sendcloud-shipping.ts`) is
  the shop's own Sendcloud account on API v3: `checkable` lets its connection be checked before any feature is `available`
  (`canCheck()`), and its sender address is a `pick` field chosen from the account's own addresses, never typed. Its keys go only
  to Sendcloud's host (`nextPage()` follows a page only there), and its test environment will book only `SENDCLOUD_TEST_OPTION`,
  as Sendcloud has no sandbox.

## Posten / Bring (D134, `src/lib/bring.ts`, `src/server/carriers/bring.ts`, `src/server/bring-shipping.ts`)

- Posten / Bring (D134, `src/lib/bring.ts`, `src/server/carriers/bring.ts`, `src/server/bring-shipping.ts`): the first carrier
  connection. Pure request/response code lives in `lib/bring.ts`; the adapter takes an injectable `fetch` and never throws raw
  errors to a page (plain sentences); orders are booked only through `bringBook()`, which in the store's test environment books a
  test shipment and does NOT mark the order sent, and otherwise marks it sent through `markSent()` with its `booking` (carrier id,
  consignment number, label address). Labels are fetched from Bring when printed and never stored; only `api.bring.com` addresses
  are fetched, with the agreement's keys, for staff. A new carrier connection follows the same shape and is registered in
  `carriers/index.ts` with its `available` features in the registry.

## Delivery options at checkout (D135, `src/lib/delivery-options.ts`, `src/server/delivery-options.ts`, `src/server/delivery-choice.ts`,…

- Delivery options at checkout (D135, `src/lib/delivery-options.ts`, `src/server/delivery-options.ts`,
  `src/server/delivery-choice.ts`, `DeliveryChoice`, piece `checkout_delivery`): the shopper gives a postal code,
  `quoteDelivery()` keeps the carrier's services for the cart as `commerce.delivery_quotes` (price = carrier price + the country's
  standard VAT + the store's percentage and amount, via `shopperPrice()`, in the country's own currency; shown with `shown()`),
  `chooseDelivery()` puts one on `carts.delivery_quote_id`, and `chosenDelivery()` is the only reader: a quote of the cart, its
  country, not expired, pickup point chosen when needed. `cartSummary()` and `placeOrder()` both use it as the basket's shipping
  rate in place of the flat rate (`commerce.shipping_rates`, which stays as the default and the fallback, so stores keep it set
  up), so they agree (scenarios in `checkout-kinds.int.test.ts`; a new delivery kind or price rule gets one, euro included). Never
  call a carrier while placing an order, and never read a quote's price from anywhere but `chosenDelivery()`. Subscriptions ignore
  the choice (flat rate on each delivery). The order keeps `orders.delivery` (`readOrderDelivery()`); name the service with
  `order.delivery?.label ?? m.shipping`, the pickup point with `pickupPointLine()`. A new carrier's checkout services add to
  `CHECKOUT_SERVICES`, `CHECKOUT_COUNTRIES` and its adapter's `rates`/`pickupPoints`.

## PostNord (D136, `src/lib/postnord.ts`, `src/server/carriers/postnord.ts`)

- PostNord (D136, `src/lib/postnord.ts`, `src/server/carriers/postnord.ts`): connected for the check, service points and tracking
  only; the adapter has no `rates` or `book`. A carrier's checkout services are priced by `CHECKOUT_PRICING`: `carrier` (its
  `rates()` plus `shopperPrice()`) or `store` (what the owner entered in `checkout_prices`, with VAT, per country: never add VAT
  or a markup to it). `quoteDelivery()` asks every active carrier (`activeCarriers()`) and lists their services together; a new
  carrier with its own price service is `carrier`, one without is `store`. Booking and labels for PostNord wait for its EDI
  specification.

## Porterbuddy (D137, `src/lib/porterbuddy.ts`, `src/server/carriers/porterbuddy.ts`, `src/server/porterbuddy-shipping.ts`)

- Porterbuddy (D137, `src/lib/porterbuddy.ts`, `src/server/carriers/porterbuddy.ts`, `src/server/porterbuddy-shipping.ts`): sells
  delivery *windows*. `rates()` is an availability request and returns options with a `window` (and `includesVat` for a price made
  for the shopper); at checkout each is a quote with `window_start/window_end` (read with `chosenDelivery()`, kept on
  `orders.delivery.window`, shown with `formatWindow()` in the store's time zone). Never book with the token the shopper saw:
  `porterbuddyBook()` asks again and uses the fresh one, and books nothing when the window is gone. Labels of every connected
  carrier are served by `carrierLabel()` (only the carrier's own hosts are fetched, never kept).

## Helthjem (D138, `src/lib/helthjem.ts`, `src/server/carriers/helthjem.ts`, `src/server/helthjem-shipping.ts`)

- Helthjem (D138, `src/lib/helthjem.ts`, `src/server/carriers/helthjem.ts`, `src/server/helthjem-shipping.ts`): `store`-priced
  like PostNord, with a weight limit per service (`CHECKOUT_SERVICES[...].maxWeightGrams`, checked against the cart's weight in
  `offersFrom()`). Our service ids are `home` and `collect`; what Helthjem books is the store's own transport solution for each
  (`solutionFor()`), never a fixed id in code. The token lives in a module-level cache (`forgetHelthjemTokens()` in tests). Only
  Helthjem's own hosts are sent the token (`isHelthjemUrl()`).

## Instabox, DHL Express and UPS (D458, `src/lib/{instabox,dhl,ups}.ts`, `src/server/carriers/{instabox,dhl,ups}.ts`, `src/server/carrier-delivery-booking.ts`)

- The three book through `bookCarrierDelivery()`, the one path for the order page and *Book labels*: the customer's choice with
  that carrier, or for UPS and DHL (`STAFF_CHOSEN`) a door service staff choose on an order whose customer chose no carrier and
  that is shipped; never an order whose customer paid for another carrier. A label a carrier gives only once
  (`BookingResult.labelPdf`, DHL Express) goes to `commerce.carrier_labels` through `keepLabel()` and nowhere else; retention kind
  `carrier_labels` deletes it after 30 days and erasure with the person's orders. Instabox's parcels are not polled
  (`FOLLOWED_CARRIERS`). DHL books the product code Rates gives the lane for the store's service, never a code fixed in code.
  UPS's label is fetched again through Label Recovery (`labelUrl()` holds the tracking number after `#`; only UPS's hosts are sent
  the token). A carrier price in another currency than the market's is converted at the store's rates in `offersFrom()`, and
  dropped when the store has none.

## DHL Paket, nShift, PostNord's booking, collection, cancelling and return labels (D459, `src/server/carrier-cancel.ts`, `src/lib/carrier-collection.ts`, `src/lib/return-services.ts`)

- PostNord, DHL Paket and nShift book through `bookCarrierDelivery()` like D458's carriers. A carrier's features say what the
  shared code does: `collection` (the booking box offers *Ask … to collect it* when the carrier page has `collectionHours`, and
  only from `collectionCountries` when the carrier lists them; the adapter reads `BookingRequest.collection` and answers
  `BookingResult.collection`, never failing the booking for it), `cancel` (`cancelAtCarrier()` after `undoShipment()`, the parcel
  undone whatever the carrier answers, a kept label deleted when it cancels), `return_labels` (a service in `RETURN_SERVICES` and
  `returnCountries`; a service chosen for another carrier is never sent). A label given only in the carrier's answer goes to
  `carrier_labels` through `keepLabel()` (a parcel) or `keepReturnLabel()` (a return), never anywhere else, and is printed from
  there before any fetch. nShift's options are the store's own nShift checkout: `checkout` switched on offers all of them
  (`switchedOnOption()`), each with its own pickup points, named by the carrier that delivers, never "nShift"; no label cost is
  kept from its prices. PostNord's 19 is MyPack Collect and 17 MyPack Home (PostNord's own examples). Packstation is never offered
  (it needs the shopper's DHL Postnummer).

## Custom fields (D118, `docs/custom-fields.md`, `src/lib/custom-fields.ts`, `src/server/custom-fields.ts`)

- Custom fields (D118, `docs/custom-fields.md`, `src/lib/custom-fields.ts`,
  `src/server/custom-fields.ts`): a store's own groups of fields
  (`commerce.field_groups`, made at `/admin/{store}/fields` by
  `FieldGroupEditor`) and what was entered in them for products, pages and
  articles (`commerce.field_values`: one row per thing and language, `locale`
  empty for what is the same in all, keyed by the field's `id`, never its
  name). A group applies by its location rules (`groupApplies()`, OR of AND,
  evaluated in the browser as the thing changes and on the server when it is
  saved); a field shows by its conditional logic (`fieldShows()`), and a hidden
  one is kept but never required. The entry form is `FieldsForm`/`EntityFields`
  (`applicableGroups()`); values travel in the editor's own JSON (`fields`:
  `changesFrom()`, a `null` takes a value away) and are written by
  `saveFieldData()` in the same transaction, checked by `parseFieldChanges()`
  against the groups the finished thing gets. A new field type is a key in
  `FIELD_TYPES`, its case in `parseValue()`, `displayText()`, `FieldInput` and
  the renderer. Only texts are per language (`isTranslatable()`). Fields are
  private until the owner makes them public: the site reads only public ones
  through `shownFieldsFor()` (cached under `fieldsTag`, read inside the
  product page's own cached read), drawn by `CustomFieldView` in the product
  layouts' `fields`/`field` parts and the page builder's `customField` block;
  any change to a group or to values calls `updateTag(fieldsTag())`. Never
  render a field's value as HTML.
  Phase 2 (D119): a **group** and a **repeater** hold `subFields`; their
  structure and non-text cells are in the shared row and only translatable sub
  fields' texts in the locale rows, each repeater row with a stable id
  (`newRowId()`) so a translation follows its row. Read and write a field only
  through `readField()`/`writeField()`/`parseStructural()`, never the storage
  shape (the form shows another language its own view, `ownView()`). **Link**
  (a page, product, category, tag or web address), **product/page/term**
  relations and **file** hold ids and addresses, never names: the server drops
  ids that are not the store's (`keepOwnRelations()`) and files outside
  `field-files/{storeId}/` (`isOwnFieldFile()`, uploaded straight from the
  browser to the public bucket by `startFieldFileUploadAction`), and
  `shownFieldsFor()` turns them into links in the shopper's market
  (`resolveRelations()`), leaving out what no longer exists; links are drawn
  only if `isSafeAddress()`. Things with fields (`FIELD_ENTITIES`): products,
  **variants** (`shownFieldsForVariants()`, `ProductDetail.variantFields`, drawn
  per variant by the `fields`/`field` parts through `VariantFields`, which
  follows the picker via `announceVariant()`; entered in the product editor by
  SKU as `variantFields`) and **categories and tags** (`term`,
  `saveTermFields()`, the Fields button in `TermsManager`, drawn on the term's
  page); their rules are `termKind`/`content`. A field with `filter`, `search`
  or `chat` (public fields only; the generator's Storefront tab) is a listing
  filter (`f.<name>` in the address, `listingFacets().fields`,
  `field-filters.ts`), part of keyword search (`commerce.field_search`, rebuilt
  by `refreshFieldSearch()` on every save and `refreshStoreFieldSearch()` when
  groups change; `matchingIds()` reads it), and a fact the chat agent may say
  (`chatDetails()`); public simple fields are also `additionalProperty` in the
  product's JSON-LD (`structuredProperties()`). A heading, rich text, image or
  button block can be **bound** to a field (`bind`, `src/lib/field-binding.ts`:
  `bindPage()` on product layouts, `bindForPlace()` on pages, only when the
  content has a binding). Field texts are in the store translation worklist
  (scope `fields`, `src/lib/field-translate.ts`) and the AI manager reads and
  fills them (`list_field_groups`, `get_fields`, `set_fields` and
  `create_field_group`, the last two gated). A new kind of thing with fields is
  an entry in `FIELD_ENTITIES`, `LOCATION_PARAMS`, `Facts` and `factsFor()`, a
  cleanup trigger, `clone_store()` and its own editor.
  Phase 3 (D120): **money** fields (`{ amountMinor, currency }`, only in a
  currency the store offers, `moneyCurrencies(store)`; shown converted to the
  market's currency at the store's rates by `convertMinor`, else in its own,
  never with a VAT label; never `chat`, never a structured-data property) and
  **flexible content** (`layouts`, each a named set of sub fields; rows are
  `{ id, layout, …cells }`, stored like a repeater's: use `rowFieldsOf()`,
  rows of a layout that is gone are dropped on save and skipped on read).
  The **store** (`entity 'store'`, id = the store's; edited at
  `/admin/{store}/fields/store`, shown by a `customField` block, a product
  part or a binding with `source: 'store'`, allowed in headers and footers only
  so) and **customers** and **orders** (`staffGroupProblem()`: groups only for
  those two, no rules, nothing public, no picture, gallery or file; never read
  on the shopper's side: `field-values-readers.scan.test.ts` lists the modules that
  may read `field_values` and fails for others; customer values go with
  the customer, `customerFieldExport()` is the export). A **field loop**
  (`fieldLoop` block, product part `loop`, `src/lib/field-loop.ts`) draws a
  repeater's rows as cards, a list, a grid or columns from slots (picture,
  title, text, link, badge) filled with the row's sub fields, never nested
  links. A content grid's `tileFields` (up to three plain fields) are read for
  all its items at once (`shownFieldsForItems()`, one batch, group rules
  honoured). A number or measurement field with `filter` is a range filter
  (`f.<name>.min`/`.max`, a measurement compared in its first unit only).

## Work (D122, D123, `docs/work.md`, module `work` switched on per store in the owner's Work settings, at the store OWNER's level

- Work (D122, D123, `docs/work.md`, module `work` switched on per store in the owner's Work settings, at the store OWNER's level:
  `/admin/account/income` (named Income, D952; `WORK_REDIRECTS` forwards `/admin/account/work…`) is the combined view over the
  account's stores (`src/server/work-owner.ts`, money per currency, never added across) and one store's are
  `/admin/account/income/s/{store}/…`; build every link with `workBase()` (`src/lib/work-paths.ts`), never by hand; one running
  timer per person across stores): clients, assignments and tasks, time entries and timers, invoices and credit notes, ported from Kaizen Life's Work
  area. Tables are `commerce.work_*` (`db/schema.ts`), all with `store_id` and composite keys; money is integer minor units, hours
  integer minutes, invoice quantities hundredths of an hour: the maths is only in `src/lib/work-calc.ts` (BigInt, no floats), VAT
  in `work-vat.ts`, dates in the store's time zone in `work-dates.ts`, input schemas shared with the browser in `work-input.ts`.
  Servers: `src/server/work.ts` (clients, assignments, tasks), `work-time.ts` (entries, timers), `work-invoices.ts` (drafts,
  lines, issue, credit, payments, document data), `work-settings.ts`, `work-overview.ts`; refusals of the SQL rules are
  `work_*.reason` codes mapped to plain messages by `work-errors.ts` (`workGuard()`); actions are in `.../work/actions.ts`,
  `invoice-actions.ts`, `settings-actions.ts`, each behind `requireMember` and the module switch, owner-only for settings, credit
  notes and deletes. **An invoice is issued only by `commerce.issue_work_invoice()`** (gap-free number from series `work_invoice`,
  readiness checks, frozen snapshot; the server never computes an issued amount itself) and afterwards is immutable, corrected by
  `credit_work_invoice()` (the one exception is `imported = true`, WP15: history from Kaizen Life with its own number in
  `legacy_number`, shown as the `document_number` label, no series number, made only under `commerce.work_importing`: by
  `scripts/import-life-work.mjs`'s SQL, the Tripletex import (D494), or `recordIssuedElsewhere()` (D499: a draft recorded as an
  invoice sent before from elsewhere, with its own number and days, the draft deleted; refused with time logged on it), never
  emailed; deleted or merged only through `deleteImportedInvoice()`/`mergeImportedInvoice()`, D501: owners, nothing hanging on it,
  its entry in the books reversed first); payments are append-only and set the status by trigger, which also writes the payment
  and invoice events (never write them again in code); a loss (D500, `work_invoice_losses`, owners only through
  `markInvoiceLost()`) is append-only the same way, never more than is outstanding, and makes the invoice `lost` when payments,
  credit notes and losses cover it (a reversal takes one back in full; never delete or edit one). Tasks and time keep their draft
  invoice line in step in the same transaction (`work-draft-sync.ts`). Documents are drawn from the snapshot by
  `InvoiceDocumentView` (print routes under the `(print)` route group, no admin chrome); the customer-facing texts are
  hand-written in `work-invoice-text.ts` and need review before real use. Sending and exports (`work-emails.ts`:
  `sendInvoiceEmail()` idempotent by key, the hosted page `/s/{store}/{market}/account/invoice/{token}` from
  `work_invoices.public_token`, CSVs in `work-exports.ts`); recurring invoices (`work-recurring.ts`, `prepareDueRecurringWork()`
  in the five-minute cron: drafts within 40 days, a deleted draft's period is skipped for good, auto-issue off by default and an
  email failure never undoes an issued invoice); reports (`work-reports.ts`: per currency, a fixed fee counts once in the period
  it is invoiced) and `workAttention()` feeding the control center. A client can be filled in from Brønnøysundregistrene's open
  register (D124: `src/lib/brreg.ts`, `src/server/brreg.ts`, `BrregLookup` on the client form and on a shop's company accounts
  (`CompanyFields`); a number or a name, only that is sent, nothing is saved from the lookup). Work's screens follow the account's
  language (D312 A10, the `work` catalogue, `workWords()` on the server); the invoice documents' words stay in
  `work-invoice-text.ts`.

## Work: an invoice's title, a client's discount (D947, `setDraftTitle()`, `InvoiceTitle`, `switchUnit()`)

- An invoice's title (`work_invoices.title`) is written only by `createDraftInvoice()` and `setDraftTitle()` (the draft's heading,
  `InvoiceTitle`), never by the editor's autosave, and is frozen with the issued invoice by the whole-row trigger. A client's
  `default_discount_bp` is only the starting discount of a line that becomes units in the editor (`switchUnit()`); the server never
  applies it, so time's lines and a fixed fee's line take none.

## Expenses (D953, `src/lib/expenses.ts`, `src/server/expenses.ts`, `/admin/account/expenses`)

- Expenses sit beside Income at the store OWNER's level (`EXPENSES_ROOT`; one store's are `/admin/account/expenses/s/{store}/…`,
  built only by `expensesBase()` in `src/lib/expense-paths.ts`; pages call `requirePermission(slug, "owner")`, actions
  run through `storeAction()` with the key `owner`). An amount is what left the bank, VAT included, in the store's book currency (else its main currency).
- A bank line going out (`bank_lines.amount_minor < 0`) is sorted in this order, only by `sortPayments()`: the owner's own row in
  `commerce.expenses` (`bank_line_id`, one per line), then an owner rule in `expense_rules` (the longest whole-word match), then a
  regular cost it is a charge of (`chargeOf()`); anything else is To sort. A rule sorts every line it matches, past and future,
  without writing rows. An AI guess (`suggestExpenseCategories()`, feature `expense_sorting`, at most `SUGGEST_AT_MOST` groups, the
  prompt in `src/lib/expense-suggestions.ts` with `UNTRUSTED_TEXT`) is kept as a rule with `by = 'ai'` that never replaces the
  owner's and sorts nothing until the owner accepts it (`acceptSuggestions()` turns it into an owner rule). `not_expense` keeps a
  line out of the totals (a transfer, a loan paid out).
- An expense added by hand has no bank line; tying it to one (`tieToExpense()`) moves it onto that line so it is never counted
  twice. Removing a bank line removes its own row (cascade).
- Regular costs are `commerce.recurring_costs` (the register Books reads: `kind` is the expense category, and Books reads only
  the purchase kinds); `recurringState()` and `likelySubscriptions()` take any row with the charge fields (`Chargeable`).
- A budget is `expense_budgets`: one row per store, year and category with twelve months of minor units; a row of zeros is
  deleted. `makeExpenseBudget()` writes it from `budgetFromHistory()` (regular costs at their months plus the usual spending of the
  12 whole months before this one, rounded up to whole tens) in one transaction and replaces the categories it makes (Make it
  again says so); a category it does not make keeps the owner's amounts.
- The forecast is only `forecastOf()`: spent so far, plus regular charges still due in the period (one already late counts from
  today), plus the usual spending per day of the last 90 days (at least 30) for the days left. All maths is in `src/lib/expenses.ts`
  in integer minor units; the model never states an amount.
- Expenses never post to the books; every write is audited (`expenses.*`). The words are the `expenses` catalogue.

## Expenses in another currency and Same as before (D1009, `src/lib/expense-currency.ts`, `src/server/expense-rates.ts`)

- An expense added by hand may be paid in another currency (`PAID_CURRENCIES`: one `money.ts` counts in that is the euro or has an ECB
  rate). Its amount stays the store currency's, converted only by `inStoreCurrency()`: the ECB reference rates of D161
  (`commerce.ecb_reference_rates`) of the expense's day or the last day before it they were published, at most `RATE_DAYS_BACK` back, both
  currencies from one ECB day (`crossRateOf()`), the maths only in `convertPaid()` (BigInt, one rounding half up). What was paid, its currency,
  the cross rate and the ECB day are kept on the row (`paid_minor`, `paid_currency`, `paid_rate`, `rate_on`: all four or none, check
  `expenses_paid`). A day the daily job has not kept is asked of the ECB within the store's allowance (`takeEcbSlot()`) and stored as the job
  stores it, append-only. A day to come has no rate and is refused. The rate is the ECB's, not the bank's: the screen says so.
- The AI manager's `add_expense` takes the same `currency` and converts only through `inStoreCurrency()`; the amounts and rate it reports are
  `formatMoney()`'s and the row's, never the model's.
- *Same as before* is only `quickPayees()`: the payees of expenses added by hand (never the bank's, never *Not an expense*), most often
  first, each filling in last time's category and currency in the browser; the amount is always written anew.

## The budget by its items, month by month, and what is left (D1011, `src/lib/budget-left.ts`)

- The budget page shows what each item adds up to and the categories month by month (`budgetByMonth()`, from `expense_budgets` alone).
- *Add a category* asks only for the category (`?add=`, nothing stored): it opens in the list with its first item's form and is kept
  once that item is saved, its budget the items' sum, so it asks no amount of its own. *Remove category* sits on the category's own
  line, never beside *Add an item*, and asks first (`ConfirmButton`): its items go with it and it cannot be undone. A category made from
  last year without items keeps its amount per month until it gets one.
- *Left of the budget* in Expenses is only `budgetLeft()`: each budgeted category's budget for the period against what was spent (never
  the forecast, never *Not an expense*), its items' against the expenses that count on them (`itemOfExpense()`: the item of the expense's
  category whose name who was paid carries as whole words, the longest when two match), the rest *Other*; a month's view adds the year's
  total from the year's view. Nothing is stored for it.
- The overview's categories show their budget items under them with what each spent and what is left for the period, from the same
  `budgetLeft()` (read only when the store keeps a budget).
- The overview's categories say what is left of their budget for the period, or how far over it they are, as their items do; a
  category's budget stands beside its forecast.
- The overview's Budget tile says what is left of the whole year's budget, or how far over it the year is, in a month's view too
  (`budgetLeft()` for the year: a month's view reads the year's expenses once more).

## Money left, bills and heads-ups (D954, `src/lib/money-left.ts`, `src/lib/expense-heads-ups.ts`, `src/lib/platform-costs.ts`)

- Money left is only `moneyIn()` and `moneyLeftOf()`: the period's bank lines paid in (the store's currency), less what Expenses
  counts as spent. A payment in answering a payment out sorted `not_expense` (`ownTransfers()`: the same amount, at most
  `SAME_PAYMENT_DAYS` apart, each once) is no income by itself; the owner marks a loan or deposit *Not income* (`markNotIncome()`,
  a row in `commerce.not_income`, audited). Income's invoices and shop sales are never set against payments out.
- The forecast takes a supplier's bill unpaid in the open books (`billsDue()`, the expenses' currency, with a due day) from its due
  day (overdue from today), unless a payment of its exact amount since it was issued is sorted, or it is a regular expense's charge
  (same category, days apart, within `BILL_IS_REGULAR_SHARE`). A bank line the books matched to a bill (`paidBill`) is left out of
  the usual spending.
- Home's heads-ups (`expenseAttention()`, kind `expenses`) are read only for stores the account owns that keep a budget this year or
  a running regular expense (`keeps_expenses` in Home's store query, no query of its own), the module loaded with `import()` so the
  admin's layouts carry none of Expenses; a store that fails is logged and left out. Never in the staff briefing.
- Plans → Analytics sets the live sales of `platformSalesView()` against the Expenses of the store `platformBooks()` names
  (`platformCostsView()`), in that store's currency only.

## Changing Expenses and bank files without Books (D956, `src/server/expenses.ts`, `importExpenseStatement()` in `src/server/bank-statements.ts`)

- An expense added by hand changes whole only through `changeExpense()` (a row with no `bank_line_id`); a bank payment's category
  and note through `sortLine()` or `changeExpenseCategory()`; the bank's amount, day and payee are never the form's.
- A category's budget may be made of `commerce.expense_budget_items`; the items write that category's `expense_budgets.months` in
  the same transaction (`saveBudgetItem()`, `removeBudgetItem()`, maths only in `itemMonths()`), so readers read `expense_budgets`
  alone. `saveExpenseBudget()` and `makeExpenseBudget()` never overwrite a category that has items; the last item gone, the row is.
- `removeRegular()` deletes a regular expense (nothing references `recurring_costs`); *End it* is for one that stopped.
- A bank file uploaded in Expenses without open books is kept with `book_id` and `ledger_account` null (checks
  `bank_statements_book_account`, `bank_lines_book_account`), each line once per store (`bank_lines_bookless_key`), never matched or
  posted (`bank_lines_bookless`). Every Books read selects by book. Books' import of the same file takes those rows over (same
  `line_key`), so sorts stay. With open books the upload is Books' import.

## Receipts and vendors in Expenses (D957, `src/lib/expense-receipts.ts`, `src/lib/vendor-bills.ts`, `src/server/vendor-bills.ts`)

- A receipt is a document of the books' inbox (D504), mailed to the store's books address or fetched from a vendor; Expenses reads the
  waiting ones only through `expenseReceipts()` and places them only with `placeReceipts()`: the one added as an expense is that expense's,
  the rest go to the bank payment `inboxMatches()` gives them (words, never amounts, within `INBOX_DAYS`). Its file is opened only by the
  owner's route (`receipts/[documentId]`, `readInboxDocument()`), with the Books route's headers.
- An expense is added from a receipt only by `addExpenseFromReceipt()`: in the store's currency as it left the bank (the vendor's total is
  shown, never converted or copied), the receipt locked and tied (`books_inbox.expense_id`, one per expense) in the same transaction,
  audited. Set aside is Books' `dismissInboxDocument()`.
- A vendor is connected only by `connectVendor()`: the key tried with the vendor first, kept in `commerce.expense_connections` encrypted
  with the secret box (`secret_encrypted`, rotated with the others; only `secret_hint` is shown), audited without it. A connection is
  read only by `syncConnection()`: the dispatcher's `vendorBills` (`syncVendorBills()`, ten due a run, each part reported) or *Fetch now*.
  Vercel's invoices come in with their PDF (checked as a PDF by its first bytes, no larger than a voucher), once per `external_id`, a
  mailed copy of the same file becoming the fetched one; at most `INVOICES_PER_RUN` a run.
- A vendor's spend is what it charged so far in its own currency (`vercelSpendOf()`, `anthropicSpendOf()`, summed in millionths and
  rounded once), and what the period likely comes to only `projectedMinor()`. It is shown as *Bills on the way*, never added to the
  forecast or a total in the store's currency. A vendor's answer becomes a problem only by `problemOfStatus()`; no amount comes from a model.

## Categories and tags (D50, `src/lib/taxonomy.ts`, `src/server/taxonomy.ts`)

- Categories and tags (D50, `src/lib/taxonomy.ts`, `src/server/taxonomy.ts`):
  `commerce.terms` per owner (`store_id`, null for Kaizen) and kind of
  content (`page`, `article`, `product`); categories nest, tags are flat.
  Pages carry theirs in their content (`categories`, `tags`); products in
  `product_terms`. `TermsManager` and `TermPicker`
  (`src/components/admin/terms.tsx`) manage and choose them; changes
  `updateTag(termsTag(scope))`. Menus link to them by address (D52), to
  `/s/{store}/{market}/category|tag/{slug}` and Kaizen's `/category|tag/{slug}`.
  A store's product category or tag has its own page (wave 6 unit A, D319, `docs/wave-6-catalogue.md` 3): a description, a picture and its
  name and description in the other languages (`terms.texts`, read only through `termTextFor()`/`termsIn()` in `src/lib/term-texts.ts`: the
  language's own, else the main language's; a new place that shows a term's name to a shopper names it so), checked on the server by
  `checkedPage()`, in the translation worklist (`termUnit()`'s `page`); and the owner's order of its products (`product_terms.position`,
  written only by `setTermOrder()`, read through `manualPlace()`: `listGridProducts()` sort `manual`, the listing's `featured` with
  `orderTerm`). `saveProduct()` writes only the product terms it adds or removes, so a place survives a save; a term's picture is in
  `mediaUses()`, `rewriteAddresses()` and the store copy's picture step.
  A collection filled by rules (A2) is a term with `terms.rules` (`termRulesSchema`, `src/lib/term-rules.ts`), whose products are worked out
  when read by the one evaluator `commerce.product_matches_rules()`, never `product_terms` rows (triggers refuse them): every reader of a
  term's products asks `inTerms()` (`src/server/product-conditions.ts`) or the evaluator, campaigns and codes reach it through
  `termsOfProducts()`, a product or page is placed only in a term `scopedTermIds()` gives (never one filled by rules), and rules are saved
  only through `checkedRules()` (`src/server/term-rules.ts`: the store's own ids, never a term filled by rules). A new condition is a case
  in `conditionSchema`, `describeCondition()`, `newCondition()`, `TermRulesFields`, the SQL evaluator and the AI manager's
  `update_category` (`src/server/category-tools.ts`), with a test.

## Customer groups and company accounts (D108, `src/lib/customer-tiers.ts`, `src/server/customer-tiers.ts`, `src/server/companies.ts`)

- Customer groups and company accounts (D108, `src/lib/customer-tiers.ts`,
  `src/server/customer-tiers.ts`, `src/server/companies.ts`): a group is a
  fixed percentage (`customer_tiers`, `customers.tier_id`); a company
  (`customer_companies`, `customers.company_id`/`company_role`) has a group and
  the share of it its employees get. A customer's discount is always read from
  their membership by `memberDiscountFor()`, never copied, so leaving stops it
  at once. It comes off what is bought once, before any code: `cartSummary()`
  and `placeOrder()` both use `memberLineOff()`, and the order keeps its part
  (`member_discount_minor`, `member_label`, `member_percent`); a new kind of
  price or line that discounts must keep the two together
  (`checkout-kinds.int.test.ts`). Draw an order's discount row with
  `discountNote()`. Invitations and sign-in links keep only a hash of their
  token and act from a page with a button, never from opening the link;
  accepting goes through `acceptInvite()` only. Customer routes for these live
  under `/account/…`, as a new top-level `/s/{store}/{market}/{word}` would
  reserve a page address.

## Company facts from Brønnøysund (D891, `src/lib/register-facts.ts`, `src/server/register-facts.ts`, `RegisterFactsCard`)

- **Company facts from Brønnøysund (D891)**: a Norwegian organisation number we hold (a business customer's, a store's own business's, a
  visiting company's) is described from the open Enhetsregisteret and Regnskapsregisteret, kept once in `commerce.register_companies`, whose
  only writer is `src/server/register-facts.ts` (only the number is sent, to `data.brreg.no`). A sole trader keeps only that it is one, never a
  name, place, figure or flag (the table's check holds it). A page of one company asks when the row is missing or older than `REFRESH_DAYS`
  (`registerFactsNow()`, `PAGE_TIMEOUT_MS`); a list reads rows only (`registerFacts()`). The daily `watchRegister()` fills, follows the feed and
  tells a store once (`sendCompanyFlagAlert()`, the `payment_overdue` recipients) when a company it sells to on payment terms is newly
  flagged; the Home's `companies_flagged` and the platform's `business_flagged` read `red_flag`/`flagged_at`, joined by `orgNumberSql()`.
  A store's alert and Home item need Sell to businesses on (`feature_on(…, 'business')`, `businessIds`): a shop-only Home never reads companies.

## B2B in depth (wave 6 unit C, D321, `docs/wave-6-catalogue.md` C.4 to C.6)

- **B2B in depth (wave 6 unit C, D321, `docs/wave-6-catalogue.md` C.4 to C.6)**: what a buyer pays is only `commerce.buyer_price()` (their
  lists: their group's, their company's and its group's; the lowest below the market price), joined into the cart's and checkout's own price
  reads under `LIST_PRICED` (goods and appointments bought once) and read by the buy part through `listPricesFor()`; a list-priced line takes no
  group percentage on top and is shown as *Your price*, never a reduction; lists are written only by `src/server/price-lists.ts`. A list marked
  exclusive hides its scope's products: `OFFERED` leaves them out of every read made for everyone, and a read made per request for a known buyer
  (the cart, checkout, *Your catalogue*) asks `offeredTo(customer)`; a change to a list refreshes `catalogTag`. Company locations and who buys
  at them are written only by `src/server/company-locations.ts`; `placeOrder()` checks the location and PO number (`buyerFacts()`) and decides
  an approval only by `needsApproval()`; a waiting order starts no payment and is decided only by `decideOrder()`, paid by
  `startApprovedPayment()` and cancelled by `expireApprovals()`; an order keeps its location, PO number and approval as placed (the database),
  and the PO number reaches the invoice only through `documents_po_number()` and `buildInvoiceSnapshot()` alike.

## Bundles (wave 6 unit D, D322, `docs/wave-6-catalogue.md` D.1 to D.6)

- **Bundles (wave 6 unit D, D322, `docs/wave-6-catalogue.md` D.1 to D.6)**: a product of kind `bundle` has one variant made of goods variants
  (`bundle_components`: a quantity each, the bundle's VAT category, at most 20; rules at commit by `commerce.bundle_problem()` when components or the
  bundle's own VAT category change; a change to a component is never refused, it makes the bundle unbuyable until put right), priced as its own or
  as its components' prices less a percentage, written only by the database through `set_price()` (`refresh_bundle_prices()`, at commit), and in
  stock only as far as its components allow, inside `variant_availability` (never on backorder; a level of a bundle's own is refused). A product
  never becomes or stops being a bundle. `placeOrder()` holds a bundle line's components (`bundleComponentsOf()`), `insertOrderLine()` writes
  them frozen (`order_line_components`), `draw_order_stock()` draws them and `planRestock()` puts them back (`expandBundleItems()`, the event's
  `restockedBundles` for the line's count); an order with a bundle is not changed (`editBlock()`'s `bundle`). A bundle is goods everywhere a shopper
  buys (cart, campaigns, codes, price lists, wishlists, WordPress) but never a free gift, a weekly box, a draft's or an exchange's line. A new place
  that reads a line's stock asks the components; a new place that shows an order line shows `components` (`componentsText()`). A product priced on
  request (D431) is a part only of a bundle with a price of its own (D433): `componentProblems()` refuses it in a computed bundle and `saveProduct()`
  refuses ticking *Price on request* on a part of one (naming the bundles, `computedBundlesHolding()`), the editor marks such a part while the bundle
  is computed (`ComponentFacts.priceOnRequest`), and the database refuses both at commit (`bundle_components_on_request`, `products_bundle_on_request`,
  `bundle_on_request_problem()`): the one change to a component that is refused, since a computed bundle would show and charge its list price. A new
  writer of `bundle_pricing` or `price_on_request` goes through `saveProduct()`.
- **Sold only together (D1078)**: a bundle's `bundle_together` keeps each product in it from being bought alone while the bundle is active.
  `commerce.buying_dates()` answers it, for a bundle through its parts too: ask that gate, never the column (`docs/rules/storefront.md`).

## Quantity rules (wave 6 unit E1, D323, `docs/wave-6-catalogue.md` E.1, `src/lib/quantity-rules.ts`)

- **Quantity rules (wave 6 unit E1, D323, `docs/wave-6-catalogue.md` E.1, `src/lib/quantity-rules.ts`)**: a variant of goods or a bundle has a
  minimum, an optional maximum and a step (`product_variants.min_quantity`, `max_quantity`, `quantity_step`, whole steps by check), read only through
  `ruleOf()`/`ruleForKind()` (any other kind is `PLAIN_RULE`); a line holds at most `lineMax()` (its maximum, else twenty steps from the minimum,
  20 for the plain rule, never above `MAX_ORDER_QUANTITY`). Adding is `nextQuantity()` (the minimum, then whole steps), setting a quantity
  `quantityProblem()` refuses is refused (`changeLine()`'s `quantity`), a line the rule no longer allows has status `quantity` and blocks checkout,
  and `placeOrder()` refuses it (`quantity`); the WordPress quote and hand-over fit lines with `fitQuantity()`. A new way to put goods in a cart
  asks the rule the same way; drafts, order changes, exchanges and a subscription's later changes are staff's or the subscriber's and are not held to it.
  The shopper's chooser (D430, `QuantityStepper`, `src/lib/quantity-stepper.ts`) steps and puts right a typed number by the same rule
  (`stepUp()`, `stepDown()`, `snapQuantity()`), on the product page (where `pickerFor()` offers it: goods and bundles whose rule leaves a
  choice, as the store's `quantity_picker` or the layout's buy part says) and on each cart line; the server still holds what it is sent to the rule.
  Price breaks (E2, `src/lib/price-breaks.ts`, `src/server/price-breaks.ts`): a product's `price_breaks` (from N units in one line, a percentage off or
  a unit price per market, one variant or every variant, at most 10) price a line only through `commerce.line_price()` (the lowest of the market
  price, the breaks the quantity reaches and the buyer's list offers; `buyer_price()` at one unit), read by `getCart()`, `orderLineRows()`, the
  product page's table (`priceBreaksFor()`) and the WordPress quote, so they agree; a break is the price at that quantity, never a reduction
  (no reference, no "save"), and a line it prices takes the group's percentage as any line does. A new place that prices a cart line by its
  quantity asks `line_price()`; a new money read here needs a euro scenario.
  A price list's own breaks and rules (E3, per variant: `price_list_breaks`, `price_list_quantity_rules`, written only by `setListBreaks()`/
  `setListRules()` in `src/server/price-lists.ts`) reach its buyers through `line_price()` and `commerce.quantity_rule()` (the buyer's lists'
  rule, the most open, else the variant's); every reader of a buyer's rule (the cart, the add, checkout, *Your catalogue*, the product page's
  `buyerRulesFor()`) asks it, and a reader with no buyer (the WordPress cart) takes the variant's own.

## Selling to businesses (D63, `src/lib/b2b.ts`, `src/server/b2b.ts`)

- Selling to businesses (D63, `src/lib/b2b.ts`, `src/server/b2b.ts`): stores
  sell to `consumers`, `businesses` or `both` (`stores.audience`). Prices are
  always kept with VAT and charged with it, except a reverse-charge order
  (D157, `vatTreatment()`); businesses see them without it. Draw
  prices with `<Price>`/`VatAmount` (the catalogue's `PriceView` carries
  `vat`), never `formatMoney` of a price alone in the storefront; server-rendered
  per-request pages use `getBuyer()` and `shownAmount()`. In stores selling to
  both, the shopper's kind is the `buyer_{storeId}` cookie, marked on
  `<html data-buyer>` by the layout's first script; show things to one kind
  with `for-business`/`for-private` (`audienceClass()` for products). The
  cart refuses business-only products to private buyers and `placeOrder`
  needs the company (`companyRequired()`).

## Bookings (D65, `docs/bookings.md`)

- Bookings (D65, `docs/bookings.md`): a module stores switch on under
  Features (`stores.modules`, `store.bookingsOn`, `stores.time_zone`).
  Appointments are products of `kind` `appointment` whose variants are
  delivered as `service` (no stock, shipping or files; withdrawal
  `dated_service`), with `appointment_settings` and the staff who do them
  (`product_resources` → `booking_resources`, each with `OpeningHours` and a
  capacity; `src/server/bookings.ts`). Free times come from
  `slotsOn()` (`src/lib/booking-slots.ts`, pure, in the store's time zone);
  a time is only ever taken through `commerce.hold_booking()`, which checks
  capacity with buffers under a lock; bookings follow their order's status
  (trigger `orders_bookings_follow`; paid after its hold ran out, a time is
  kept only if still free, else `booking.lost`). Shoppers choose a time on
  the product page (`AppointmentPicker`, weeks from `appointmentSlots()` in
  `src/server/appointments.ts`, per request); a cart line then carries
  `starts_at` and an optional `resource_id`, always quantity 1, and must be
  a time the page would offer (`freeResourcesAt()`; the `bookable` SQL keeps
  goods without a time and appointments with one). `placeOrder` holds each
  time with `holdAppointment()` (the chosen person, or the first free) and
  undoes the whole order as `slot_taken` if one is gone. Order lines find
  their time through `bookings.order_line_id` (`OrderView` lines' `booking`);
  show times with `formatBookingTime()` in the store's time zone. Emails
  about bookings carry a calendar file (`src/lib/ics.ts`, one uid per
  booking so a cancellation replaces it; `attachments` on `sendEmail`): the
  confirmation, staff notices (`sendBookingStaffNotices`, from
  `applySession`), reminders (`stores.booking_reminder_hours`,
  `sendDueBookingReminders()` in the five-minute cron, claimed through
  `bookings.reminded_at`) and cancellations. A cancelled order gives up its
  times; the store cancels one from the week calendar (`cancelBooking()`,
  layout in `src/lib/booking-calendar.ts`) and refunds from the order.
  Stays and rentals (D67) are products of `kind` `stay` or `rental`, booked
  by whole nights or days over `booking_resources` of kind `unit` or `item`
  (no hours; `appointment_settings` holds check-in/out times and the
  shortest and longest). Their rules are pure in `src/lib/booking-ranges.ts`
  (`rangeSpan()`: a stay ends on check-out N days later, a rental on its last
  day), the server side is `src/server/ranges.ts` (`rangeDates()`,
  `freeUnits()`, `holdRange()`); the cart line's quantity is the nights
  or days and `starts_at` the check-in, so prices and VAT need nothing new.
  A rental's variant is rented by `day`, `half_day` or `hour`
  (`product_variants.rental_period`, D69): `periodSpan()`/`periodProblem()`
  say what a start and quantity take, `rentalTimes()` offers a day's halves
  and hours, and capacity is counted at the busiest moment (`peakBusy()`,
  `commerce.resource_peak()`). Pass the line's period wherever a span is
  worked out (`checkRange()`, `holdRange()`, `rangeEndsAt()`).
  Stays and rentals are priced by `bookingPrice()` (D70,
  `src/lib/booking-prices.ts`): each night's or day's price changed by the
  product's `booking_seasons`, plus `appointment_settings.booking_fee`; the
  date picker works out its total with the same function. Show a season's
  name with `seasonName()` (its `names` by locale, else `name`).
  In the cart and orders such a booking is quantity 1 at its whole price;
  its nights, days or hours are `booking.count` (the cart line's own
  `quantity` column; the order line's `booked_count`), never the line's
  quantity. Anything comparing a cart with its order uses them.
  Show any booking with `bookingWhen()` (`src/lib/booking-text.ts`); stays
  and rentals are cancelled, never moved.
  Blocks (D68, `commerce.resource_blocks`) close a whole resource: set by
  the store, or read from other sites' iCal calendars (`calendar_feeds`,
  `syncDueFeeds()` in the five-minute cron, `src/server/calendar-sync.ts`).
  Anything that decides whether a resource is free counts them: `busyOn()`
  in code, `commerce.resource_blocked()` in SQL. A room's or item's own
  calendar is published at `/api/calendar/{calendar_token}.ics`, whole days
  marked only Booked or Blocked.
  How an appointment is paid (D66, `src/lib/pay-later.ts`): `now`,
  `deposit` or `venue` in `appointment_settings`; `venuePart()` gives each
  line's share for the venue, the same in the cart and `placeOrder`.
  Orders keep their full total, with `balance_minor` for the venue
  (`markBalancePaid()` in `order-admin.ts`); Stripe is sent only what is due
  now (`PlacedOrder.dueNowMinor`, line by line, no coupon or invoice), and
  refunds count only Stripe's payments. An order with nothing due online is
  confirmed by `confirmAtVenue()` with the shopper's contact details and a
  `venue` payment whose reference opens its order page. Shoppers cancel or
  move their own bookings until `cancel_hours` before (`selfServiceOpen()`)
  from the order page or My account (`OwnBookings`, `BookingChanges`,
  `src/server/booking-changes.ts`, access by the page's key or ownership):
  cancelling refunds what Stripe took for it and cancels an order left with
  nothing; moving goes through `commerce.move_booking()` (locked, raises
  `bookings.sequence`, which calendar files carry). Staff mark past
  bookings as no-shows from the calendar (`markNoShow()` in
  `src/server/no-show.ts`, `bookings.no_show_at`), charging the fee off
  session to the card saved with the deposit only when they tick it.

## Demo products

- Demo products: the template store has a clearly labelled demo product
  (`Demo: …`) of every kind, and new stores are copied with them
  (`clone_store()`). A new kind of product gets one in the same change: a
  function adding it to a store (as `commerce.add_demo_appointment()`,
  with whatever it needs to be bought, such as staff), called by the
  migration for production's template and by `supabase/seed.sql`, a picture
  in `public/demo/`, and `clone_store()` copying its new tables and columns.
- Treated as demo in the admin (D941): a product still exactly as the store got it (`isUntouchedDemo()` in
  `src/server/demo-content.ts`: marked when the store was made, not changed since) is labelled *Demo* on Products and Inventory and
  raises no stock warning: not sold out or in need of stock on Products (`product-list.ts`), not low or out on Inventory
  (`STATUS_WHERE`, `rowStates()`), not on Home's stock count (`controlCenter()`), the staff summary or the low-stock email
  (`pendingCrossings()`). A new read that warns about stock leaves them out with the same predicate, so Home's count keeps matching
  Inventory's. Never by the `demo-` handle alone (`isDemoProduct()`, the setup wizard's own count and button): a product the owner
  edited, or one in a store made before the marks, is theirs and warns. Products counts them (`adminProductCounts().demo`) and offers
  one step: the quick form while the owner has no product, *Remove the demo products* after (`removeDemoAction`, asked first by
  `ConfirmButton`, which also keeps the form code out of the list's first scripts; `archiveDemoProducts(member, true)`: archived,
  never deleted, by whoever may change products). `quick-product.int.test.ts`.

## Purchase options for one variant (D911, `selling_plans.variant_id`, `plansFor()`/`lowestPlanPrice()` in `src/lib/subscriptions.ts`)

- **Purchase options for one variant (D911)**: an option is for every variant (`variant_id` null) or for one of its own product's variants
  (`selling_plans_variant_of_product()`), so monthly and yearly are variants with their own prices, each with its own option. A price never
  lives on an option: prices change only through `commerce.set_price`, and the option keeps only its discount, trial, fee and commitment.
  Every reader that pairs an option with a variant applies the same test, `variant_id is null or variant_id = v.id`: adding to the cart,
  the cart's and checkout's joins (a line whose option is not for its variant is not `plan_ok`) and `swapChoices()`; the product page
  offers `plansFor()` the chosen variant (`PurchaseOptions` inside `VariantChoice`). Never widen an option to every variant when its variant
  is gone: the editor names it by SKU and the save throws on an unknown one. A new copy of a store's rows that copies `selling_plans`
  maps `variant_id` the way it maps the variant (`clone_store()`/`duplicate_store()` wrap their `_rows` originals for this).

## Plans (D912, `products.kind = 'plan'`, `check_plan_product()`, `PLAN_OFFERED`, `src/lib/store-plans.ts`, `src/server/store-plans.ts`, `choosePlan()`)

- **Plans (D912)**: a plan is access sold only by subscription, its variants its billing periods (D911), each a service, held so by
  `check_plan_product()` and made so on save by `asKind()`; it may go on sale without a picture. What it includes is its description, one
  thing per line (`includedLines()`). It has no page and no place in any list: `OFFERED` leaves it out, so a new reader made for everyone
  that asks `OFFERED` needs nothing more, and one that does not (an owner's tool listing addresses, a redirect, an email) leaves out
  `kind = 'plan'` itself. Only the pricing table's reader asks `PLAN_OFFERED` (`selling-readers.scan.test.ts`). The cart and checkout sell a
  plan through `offeredTo()`; a cart holds one plan, one of it (`choosePlan()`, `ONE_RULE`). A plan renews every month or every year, as its
  pricing table shows it. Its `/p/` address leads to the page with the Plans component (`planPricingPath()`). Linking a plan to the app it
  gives access in is step 2 of D912 (not built): build it there, never as a store setting of its own.
- **Changing a running plan (D921, `src/server/plan-changes.ts`)**: to another plan or period of its family (`planChoices()`, `sameFamily()`),
  at once and prorated by Stripe (`always_invoice`, `error_if_incomplete`), or to a free plan as a cancellation at the period's end. The
  prorated invoice is an order (`recordPlanChange()`), a credit spent at renewal is that renewal's discount (`renewSubscription()`), and a
  paid plan starting ends the subscriber's free one (`endFreePlansOf()`). A new way to change a plan (staff, the Admin API, an app) calls
  `changePlan()`, never Stripe itself.
- **Access in the store's own app (D922):** a plan may name the store's own app; its rules are in `docs/rules/admin/integrations.md`, "The
  store's own app". A plan change queues `access.changed`, or `access.granted`/`access.ended` where the plans' apps differ.
- **A plan's Billing card (D912, the owner's report of 27 November 2026)**: a plan in the usual shape (its active variants a period each,
  every month or every year at its own price, no discount, one option at most) is edited as Monthly and Yearly with a price each
  (`billingOf()`/`withBilling()` in `src/lib/plan-billing.ts`); its variants and purchase options are under Customise. A period switched
  off keeps its variant, switched off, and switched on is that variant again. Editing a product's options never rebuilds its variants for a
  rename: an option's name renames its variants' keys, and a value retyped keeps its variant (`renamedOptions()`), so SKUs, prices and the
  purchase options that name them stay; a purchase option whose variant is gone says "Choose a variant" in its list.
- **A pricing table of one product's plans (D914)**: plans are grouped by product category, never by a grouping of their own: the Plans
  component's `categoryId` shows the plans in that category or one under it (`plansOfCategory()` over `StorePlan.categoryIds`, which
  `getStorePlans()` fills with each plan's categories and every one above them); none shows every plan. The builder offers the choice only
  where a category holds a plan (`planGroups()`).
- **A variant sent without its id (D914)**: `saveVariants()` keeps, by its SKU, a variant of the same product that the save does not name by id,
  so an editor's stale copy or variants made again never insert a second of a SKU the product already has. A new place that writes variants
  goes through `saveProduct()` and keeps this.

## Free prices, orders and subscriptions (D913, `commerce.zero_shows_free()`, `confirmFree()`, `activate_free_subscription()`)

- **Free (D913)**: a price of nothing says Free where `commerce.zero_shows_free()` says so (product, then tags, then categories' nearest, then
  Settings > Products; the amount wins a disagreement). A new reader that draws a product's own price at 0 selects it and passes the word to
  `VatAmount`'s `free`; a total, a line's VAT or a reference never says Free. An order with nothing due at all (`cartSummary().nothingDue`: no
  total, no venue part or duties, no subscription that charges later) is confirmed by `confirmFree()` with a `free` payment (amount 0, the order
  page's key: every provider list that opens an order page names `free`) and needs no provider. A subscription renewing at nothing is provider
  `none` (`subscriptions_free`): switched on by `activate_free_subscription()` when its order is paid, never sent to Stripe (`openPaymentSession()`
  drops it), ended at once by `endFreeSubscription()`, skipped by charge reminders. A free trial of a paid one is not free: Stripe takes the card.

## Buy now past the cart page (D915, `commerce.skips_cart()`, `startDirect()`, `checkoutConsents()`)

- **Chosen at four levels**: the product, then its tags, then its categories' nearest, then Settings > Checkout (`stores.skip_cart`, off by
  default; the cart wins a disagreement). A product that skips shows Buy now, and a pricing table's plan that skips says its terms under Choose
  plan. A basket goes past the cart only when every product in it skips (`cartSkips()`), and never when the cart must ask something first
  (`startDirect()`: payments off or Mollie's, nothing due, a company, terms or rules, questions, signing in first, a delivery's postal code).
- **The press is the agreement** (the owner's choice, 27 November 2026): what the cart would tick (a download's withdrawal, a subscription's
  renewals at their price, trial and commitment) is said beside the button in the cart's own words (`checkoutConsents()`, the one writer of
  them), sent with the press (`agreed`), and checked against the basket: a sentence the basket asks and the button did not say shows the cart.
  A new consent the cart asks goes in `checkoutConsents()`, so both say it alike.

## Course sales and a workspace's paid courses (D1008, `src/server/course-selling.ts`, `docs/courses.md` 11)

- **Who sells**: `courseSaleOff()`: a store with its shop, a country and `products:write`; a workspace with Courses' own key, as it has no
  products. Kaizena Flow's academy sells plans. Course sales opens for `canSeeCourseSales()`: Courses' keys in a workspace, the orders'
  keys too in a store, as its sales are its orders.
- **A workspace sells passes only**: the database takes a workspace's order while its Courses feature is on (`course_site_orders`), and
  `offeredTo()` offers it nothing but passes: the cart is the gate, no trigger on order lines. Its cart is never seen: Buy keeps the one pass in it
  (`keepOnlyLine()`), pays on Stripe's own page (`startCheckout()` with `leaveTo`, whatever the checkout's look) and comes back to the
  course when the buyer leaves or payment cannot start. Its checkout, cart and product pages stay a 404.
- **Payments**: a workspace that teaches has *Settings → Payments* without Mollie and the wallets; `notOpenYet()` never holds a workspace.
  A course says it cannot be bought yet while payments are off, in a store too.
- **A refund** from Course sales is the whole of what is left of an order that holds only passes (`refundCourseSale()`: `refundOrder()`,
  then `sendRefunded()`); it ends the pass. A store's order that holds goods too is refunded on its order's page.

## Subscription boxes (D102, named so in every text shoppers and staff read; `src/lib/standing-orders.ts`, `src/server/standing-orders.ts`,…

- Subscription boxes (D102, named so in every text shoppers and staff read; `src/lib/standing-orders.ts`, `src/server/standing-orders.ts`,
  `/s/{store}/{market}/deliveries`, `/admin/{store}/deliveries`): a module
  (`deliveries`). A shopper's standing list (`standing_orders`, lines in
  `standing_order_lines`) on a store's delivery day (`delivery_schedules`)
  becomes that delivery's order at the cutoff (`prepareDueDeliveries()` in the
  five-minute cron, `standing_deliveries` once per list and day), always
  through `placeOrder()` from a cart of its own; a change after a cutoff first
  makes that delivery (`prepareDueFor()`). The order waits for payment until
  sent: Mark sent calls `chargeDelivery()` (the card saved in Stripe's setup
  mode, off session) and only a paid order is marked sent; a refusal emails a
  pay link (`startDeliveryPayment()`), and `applySession()` neither cancels a
  delivery's order nor changes its address. Rounds and cutoffs come from
  `nextRound()`/`currentRound()` in the store's time zone.
