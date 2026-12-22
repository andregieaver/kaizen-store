# Rules: Data in and out, APIs and integrations

Part of the admin's rules (`docs/rules/admin/README.md`), moved verbatim from `docs/rules/admin.md` on 31 October 2026 (PSI CODE-05).
CLAUDE.md names this file in its map; find a rule by searching for the path, component or table you change.

## Data in and out (wave 2, D165, `docs/wave-2-data.md`)

- **Data in and out (wave 2, D165, `docs/wave-2-data.md`)**: imports and exports are `commerce.data_jobs`
  (`src/server/data-jobs.ts`; run in ticks by `after()`, the open page's tick route and the five-minute cron, each claim with an
  expiry; files are in the private `imports` and `exports` buckets, written only by the server through `DataStorage` in
  `src/server/data-job-store.ts`, deleted after 7 days by `pruneDataJobs()`, which lists the job's folder `{store}/{job}/` instead
  of trusting the row and sweeps folders no row names). Every CSV is written and read only by `src/lib/csv.ts` (`writeCsv()`,
  OWASP's formula characters escaped; amounts by `amountCell()` from integer minor units, never `decimalAmount()`, which is the
  D161 files'; Excel (Nordic) is a dialect); never join cells by hand (`csv-writers.scan.test.ts`). A product import goes only through
  `getProductForEdit()` and `saveProduct()` (`product-import-writers.scan.test.ts`), after the picture fetches and the term creation,
  reading the store again immediately before saving; it never deletes, never changes a handle, never imports a compare-at price,
  never turns `Vendor` into a manufacturer or `Charge tax` into the exempt VAT category, and fetches pictures only through
  `safeFetch()`. A product's `price_on_request` and its words around the price (`price_words`, `price_prefix[:locale]`,
  `price_suffix[:locale]`, D434) are read as the editor's own: each word checked by `priceWordProblem()`, a blank flag or choice
  and an absent column keeping the product's; a new product-level column follows the same rule (absent keeps, compared in
  `canonical()`, a finding code with its `FIX_FOR`). `saveProduct()` takes an optional `StockMode`, so an import or a bulk edit
  never writes back a stock it read before a sale was paid (the bulk 'adjust' is relative). A bulk action does the same and
  records before and after in `bulk_edit_items` for the undo; one audit entry per batch or job, never per product. Order and
  customer files are owner-only (`requireOwnerRole`), minimal by default, mark copied (`C-`), host and Stripe test-mode
  (`test_payment`) orders, carry no personal field of an erased person's order, never a secret or token (canary tests), are never
  emailed, and an erasure deletes only the ready files that can hold the person (`removePersonalExports()` with an `ExportScope`);
  the end of a date range is the store's next local midnight (the date plus one, never an interval on a timestamptz); the customer
  file's `marketing_consent` is `not_recorded` until wave 5 records consent. Main-currency columns are indicative and blank
  without a rate; a new money read here needs a euro scenario in `checkout-kinds.int.test.ts`. Every analytics table is in
  `ANALYTICS_TABLES` with a CSV button (`analytics-export-views.scan.test.ts` fails for a table with none); its figures come from the
  page's own loaders, and the VAT, OSS and IOSS tables keep D161's files. New tables are `never` in `COPY_RULES`.

## The WordPress plugin (D169, `docs/wordpress-plugin.md`, `wordpress-plugin/kaizen-store/`, `public/downloads/kaizen-store-wordpress.zip`)

- **The WordPress plugin (D169, `docs/wordpress-plugin.md`, `wordpress-plugin/kaizen-store/`,
  `public/downloads/kaizen-store-wordpress.zip`)**: a site is connected by an owner's approval at
  `/admin/account/wordpress/connect` (`readApproval()` in `src/lib/wordpress.ts`: https only, the return address on the site's own
  origin) and a one-time code swapped for a token with a verifier (`exchangeCode()`); tokens and codes are kept only as hashes in
  `commerce.wordpress_connections`, written only by `src/server/wordpress.ts`. `/api/wordpress/v1/*` is read-only and starts with
  `asPlugin()`/`asPluginForStore()` (`src/server/wordpress-route.ts`: token, rate limit, the account's membership looked up on
  every call, a store that is not theirs is a plain 404); a view of products is `viewQuery` through `listGridProducts()` (the
  grid's own read) and its prices are written by `wordpressPrice()` from `<Price>`'s rules, so the plugin never works out a price,
  a VAT label, a reduction or a unit price. A view with nothing chosen shows nothing, never everything. Nothing private (orders,
  customers, settings) is ever served there, and a new route reads only what a shopper can see. The zip is built by
  `node scripts/build-wordpress-plugin.mjs` to the same bytes every time, and `src/lib/wordpress-plugin.scan.test.ts` fails when it is
  not the plugin as it is: change the plugin, rebuild, commit both. **Product page and cart (D170)**: a cart held on the site is
  priced by `quoteCart()` (`src/server/wordpress-shop.ts`, live price, stock and words, a subtotal and nothing else) and handed
  over by `createHandoffCart()` (`src/server/cart-handoff.ts`): the same checks as adding in the store (`sellableQuantity()`),
  goods and downloads only (`cartableReason()` in `src/lib/wordpress-cart.ts`), never a cart when nothing can be bought, a link
  kept as a hash (`carts.handoff_hash`) that `/s/{store}/{market}/cart/resume` opens once to set the cart cookie; a new kind of
  product that needs more than a variant (a time, a plan, a choice) is not cartable until the store's own page can be bypassed for
  it, and anything that changes how the store prices a cart gets a case in `wordpress.int.test.ts`, which holds the quote to the
  cart the store shows. The plugin registers its scripts at `init` (block themes draw content before they queue scripts), and
  `node scripts/build-wordpress-plugin.mjs` is run after any change to it.

## Events to an owner's own endpoints (wave 9 unit A, D354, `src/lib/webhook-signature.ts`, `src/server/webhook-endpoints.ts`)

- **Events to an owner's own endpoints (wave 9 unit A, D354, `src/lib/webhook-signature.ts`, `src/server/webhook-endpoints.ts`)**: an
  endpoint is `commerce.webhook_endpoints` (owners only, up to `ENDPOINTS_MAX`, written only by `webhook-endpoints.ts`: the address through
  `checkEndpointUrl()` and `hostProblem()`, address and secret encrypted, the secret shown once), queued by `commerce.queue_integration_event()`
  as a delivery of provider `webhook` with its `endpoint_id`, and sent only by `deliverDue()` through `postSigned()` (`safeFetch()`, no
  redirect) with `signWebhook()`'s headers and `endpointPayload()`'s versioned body (`PAYLOAD_VERSION`; a change to a shape raises it). A new
  topic is an id in `EVENTS` (in `ENDPOINT_ONLY` unless the services get it too), a trigger that calls `queue_integration_event()` where it
  happens, its case in `subjectData()` and its words in the `notifications` catalogues; never send an endpoint's payload a way of its own.
  Each topic's `data` is typed in `WEBHOOK_TOPICS` (D438, `src/lib/webhook-topics.ts`): a builder returns its `WebhookSubject<…>` and
  `subjectData()` checks what it built against the topic's schema, logging a drift (`webhooks.payload_shape`, paths only) and never holding a
  delivery back; within `PAYLOAD_VERSION` 1 a payload only gains fields. A new topic or subject also gets its schema there, its subject made
  in `webhook-topics.int.test.ts`, and the contract's next version (*API contracts*, under the Admin API). Every event the three queues are
  given (`queue_integration_event()`, `queue_store_event()`, `queue_platform_event()`) is also kept in the event log `commerce.events`
  (ecosystem plan E3.1, D718: `commerce.log_event()`, in the same transaction, whoever subscribes, once per transaction, store, event and
  subject; ids only; append-only, pruned after `EVENT_KEEP_DAYS` by `daily.events`). A new engine reads it with a cursor of its own
  (`readEventsAfter()`/`advanceCursor()` or `consumeEvents()`, `src/server/event-log.ts`): in `(tx, id)` order and only below the oldest
  transaction still running, so an event that commits late is never skipped; a claim keeps two runners of one reader apart. The events of
  E3.2 (deals, the email list, support conversations ended or rated, a review published, `checkout.abandoned` from the cart reminders job
  once a cart, Work's clients and invoices) are endpoint topics and workflow triggers; imports send none (`commerce.deal_importing`, the
  `shopify`/`woocommerce` sources, `imported_from`). So are those of E5.1 (D757), each queued by a trigger where its row changes:
  `activity.created`/`activity.done` (`commerce.activities`; Pipedrive's activities send none, under the same flag), `lead.dismissed`/
  `lead.deal_made` (a new decision in `commerce.lead_decisions`: a lead has no row of its own, its requests' events mark its arrival) and
  `domain.failing`/`domain.recovered` (a connected domain's last known answer from the domain watch, `checks.watch.known`, which the database
  keeps through answers the watch could not read, so a turn is one event). Since D902, D901 P29 the deals', activities' and leads' topics go to
  Zapier and Make as well (`ENDPOINT_ONLY` no longer holds them) and are the Deals extension's (`TOPIC_EXTENSIONS`); Slack gets the four
  deal topics as `dealMessage()` and never an activity's or a lead's (`NOT_TO_SLACK`, `serviceEventsOf()`, `isServiceEventOf()`, which the
  provider page and `saveIntegration()` use): a new service topic Slack has no message for goes in `NOT_TO_SLACK`. Projects' six events (D903 P5.2,
  `projectData()`, `taskData()`) are queued the same way and never sent to Slack or an app; `docs/projects.md` P5.2 has them.

## The Admin API (wave 9 unit B, D355, `src/lib/admin-api.ts`, `src/server/api-tokens.ts`, `src/server/admin-api.ts`)

- **The Admin API (wave 9 unit B, D355, `src/lib/admin-api.ts`, `src/server/api-tokens.ts`, `src/server/admin-api.ts`)**: tokens are
  `commerce.api_tokens` (owners, Settings → Apps and API; a hash only, shown once), written only by `api-tokens.ts`; a call is
  `/api/admin/v1/{resource}` with a Bearer token read by `apiCaller()` (the maker's membership read again, owners only), routed by
  `routeOf()` with the one scope each route needs (`grants()`), budgeted by `takeBudget()` (`api`), and answered by `runApiRoute()` through the
  screens' own functions only, each change audited `integration.api_{what}` with the token's name. `routeOf()` and `API_ROUTES` are made
  from `ADMIN_API` (D438, `src/lib/admin-api-routes.ts`), the one description of every operation. A new route is an entry there (method,
  path, name, scope, words, the zod of its parameters, query, body and answer, its errors), a case in `answerRoute()` over the screen's
  function that reads its body with `readBody()` (never a raw body: the API says what is wrong before the screen's own checks) and builds
  its answer as `AdminAnswer<name>`, and a call in `admin-api.int.test.ts`, which parses every answer with its schema and fails until every
  operation's was parsed; then the contract's next version (*API contracts*, under the Admin API). A gated effect (publishing, a live product, a refund,
  an email a person decides) is refused as `gated`, never run, unless the token holds the power scope for it (D440: `products:publish`),
  which is checked in the handler (`holds()`) on top of the route's own scope.
  **What a scope allows (D440 review):** the twelve scopes of D355 (`SCOPES_BEFORE_D440`) allow what they did then and never more, so an
  operation that existed keeps its scope and every new write gets a scope no older token holds (`products:manage`, `orders:manage`,
  `customers:manage`, `content:write`, or a power); a new read may sit under its area's read scope. What an owner tool asks the owner's
  yes for (`gate` `public`, `send` or `spend` in `OWNER_TOOLS`) is a power (`API_POWERS`: `products:publish`, `orders:send`,
  `orders:refund`, `customers:email`, `discounts:publish`, `gift_cards:write`, `content:publish`, `webhooks:write`), offered on the token
  screen under *Customise*; `admin-api-routes.scan.test.ts` holds the registry to both. Every scope of an area reads it (`grants()`). Each
  scope's words say what it allows: the token screen's (`scopeWords`, every language) and the contract's (`SCOPE_TEXT`). Powers
  are the Admin API's only: no OAuth level grants one, and before `kfa_` tokens reach this API (unit D) each power must be checked against
  the person's permission at every call.
  **Its breadth (wave 14 unit C, D440, `docs/wave-14-developer-platform.md` C1 to C4):** each slice's entries live in their own file
  (`src/lib/admin-api-catalogue.ts`, …) spread into `ADMIN_API`, written with `admin-api-shapes.ts`, and their handlers in the server file of
  the same name over `admin-api-kit.ts` (`ok()`, `fail()`, `readBody()`, `paging()` with `cursorAt()` and `sinceWhere()`, `record()`). Every
  entry names the staff `permission` (D158) its screen asks and, where it has one, the store `feature` (D178): the route refuses a missing
  permission as `forbidden` (`memberCan()`: a store that is not open keeps, as the admin does, only `orders:*`, `customers:*`,
  `analytics:*`, `support:read`, `billing:read`, `staff:read` and `owner`, so its products, discounts, website and settings are refused
  read or changed) and a feature off as `feature_off`, before the handler runs. A list of the store's records takes `?updated_after=` over
  the row's own change time (an order's is `ORDER_UPDATED`, its timeline's latest entry); the short lists of one thing do not (stock
  locations, a product's gallery, an order's refunds and notes, content types, webhook endpoints and deliveries). Every list pages under a
  cursor exact to the microsecond, keyed by what makes a row one (a stock level by variant and location). An `Idempotency-Key` stands for
  the method, the whole path and the body (`claimIdempotencyKey()`). Pictures come only through `POST /media/uploads` (a row of
  `commerce.api_uploads`, written only by `src/server/api-uploads.ts`, and a one-time signed address in the private `api-uploads` bucket,
  picture types only up to `UPLOAD_MAX_BYTES`, the bucket's own limit) and `POST /media`, which checks the file from its bytes (at most
  `UPLOAD_MAX_PIXELS`, read before it is decoded), shrinks it as the admin's browser does (`shrinkPicture()`), counts it against storage
  and keeps it with `storePicture()`; a product's gallery, categories and tags change only through `updateProductTool()`. `inventory.updated` waits for the next whole minute (`queue_integration_event()`), so a variant's moves in
  that minute are one delivery built as the stock is then. Orders (C2, `admin-api-orders.ts`): a draft changes only through the editor's own
  state (`formFromDraft()`, the API's change laid over it, `inputFromForm()`, `saveDraft()` against its version), is sent only by
  `sendDraft()` and a request declined only by `declineQuote()`; money goes back only through `refundOrder()` with the power `orders:refund`
  (a store credit's code is never answered); an unpaid order is cancelled only by `cancelUnpaidByStaff()` (its payment pages closed first);
  a return moves only through the returns page's steps; notes and tags through `addOrderNote()` and `changeOrderTags()`. The orders' topics are
  queued by triggers where they happen (`order.created` on insert, `order.updated` on `edited_at`, `fulfilment.*` on shipments and
  `shipment_tracking`, `refund.created` for money or store credit that went through, `return.updated` on a status, `quote.requested` and
  `draft.sent` on `draft_orders`, `contract.sent`, `contract.signed` and `contract.declined` on a contract's status, D695 step 4), copied
  history never. A contract's payload (`contractData()`) names its signers and their role and dates, never an email, a reason for declining
  or the words; erasure blanks every delivery about the person's contracts, a signed one's too (`eraseDeliveries()`). Customers and marketing (C3, `admin-api-customers.ts`): a customer changes only through
  `createCustomer()`/`updateCustomer()` (the form's whole state from `staffFormValues()` with the change laid over it), a discount code only
  through `saveDiscount()` with its stored form (what it reaches and who may use it stay the admin's), a gift card only through
  `issueGiftCard()` and `deactivateGiftCard()` with the power `gift_cards:write`, a subscription only through `changeSubscription()` as staff
  (with the subscriber's email); a segment is answered with how many it holds, never who, and a subscription never with its manage link.
  Something shown once (a gift card's code, a draft's pay link, a webhook secret, an upload address) is answered once and never kept for a
  replay: the handler gives `ApiAnswer.replay` without it, and only that is kept under the `Idempotency-Key`. A customer's email (what they
  sign in with) changes only with the power `customers:email`. `customer.erased` is queued by `eraseSubject()` in its own transaction with
  the account's id alone, and its payload is built without reading anything; in the same transaction every delivery about the person (their
  account, orders, subscriptions, drafts and reviews) loses its payload and is marked `erased_at`, a waiting one is not sent, and
  `resendDelivery()` never sends one again. Content, the store and operations (C4,
  `admin-api-content.ts`): a page or article is written only through `savePage()` (a draft; publishing with the power `content:publish`, its
  checker's blocking issues acknowledged by id; a draft carrying `globalEdits` is refused, as global parts change every page using them; a
  new address of a page never published that moves published pages under it takes `content:publish`), an entry only through
  `saveEntry()`/`publishEntry()` (a published entry's new address takes `content:publish`), an endpoint only through the
  Integrations page's writers with the power `webhooks:write` (its secret answered once, its address never), a saved report run only by
  `runReport()`, and the product file only through the Data page's own steps with the storage named for each call (`jobDeps()`); order and
  customer files stay in the admin (owner-only, personal data). An import by a token without `products:publish` is checked with
  `draftsOnly` (the plan refuses a product it would publish, archive, bring back or change on the site, `product.on_site`, in the check and
  again in the apply's fresh plan; a job's options are fixed once checked) and counts them (`dry.onShop`): its apply is refused as `gated`
  and the job cancelled when the count is not 0, or when the job was not checked drafts only. Settings are read, never written, over the API.

- **API contracts (wave 14 unit A, D438, `src/lib/admin-api-routes.ts`, `src/lib/webhook-topics.ts`, `src/lib/mcp-catalogue.ts`, `src/lib/api-contract.ts`)**, for this API, the storefront API, the webhooks and the MCP servers:
  what outside callers rely on is described once, in code, and everything published is generated from it: the Admin API's operations
  (`ADMIN_API`) and the storefront's routes (`STOREFRONT_ROUTES`) as OpenAPI 3.1 (`adminOpenApi()`, `storefrontOpenApi()`, `jsonSchemaOf()`
  over `z.toJSONSchema()`), the webhook topics (`WEBHOOK_TOPICS`, `webhookCatalogue()`, also the Admin API document's `webhooks`), the owner
  MCP's tools (`mcpTools()`, `mcpCatalogue()`) and the shopping agents' (`UCP_TOOLS`, `ucpCatalogue()`). They are served public, cached an
  hour and with no store's data at `/api/admin/v1/openapi.json`, `/api/storefront/v1/openapi.json`, `/api/webhooks/v1/topics.json`,
  `/api/mcp/catalogue.json` and `/api/ucp/catalogue.json`; never write a reference page or a list of routes, topics or tools by hand. A tool's
  title and MCP annotations are worked out beside it (`toolTitle()`, `toolAnnotations()`), never by changing its description or input (that
  would move the eval's `toolsVersion()`): a new owner tool that only reads but needs a permission not named `:read` goes in
  `OWNER_KEY_READS`, one that reaches a service or people outside in `OPEN_WORLD` (`mcp-catalogue.test.ts` asks). Within a major version
  nothing a caller relies on is renamed or removed, and a request is never made to send a new field; answers and payloads may gain fields.
  **Adding a route, a topic or a tool** is, in order: its entry (`ADMIN_API`, `STOREFRONT_ROUTES`, `WEBHOOK_TOPICS` with its subject's
  schema, or the tool in `OWNER_TOOLS`) with its zod; its handler or builder typed by it (`AdminAnswer<…>`, `WebhookSubject<…>`) and its
  test parsing what it answers; then `WRITE_API_CONTRACT=1 pnpm exec vitest run src/lib/api-contract.test.ts`, which records the new hash and
  surface in `src/data/api-contract.json` and `src/data/api-contract-surface.json` as the next `1.<n>` (the next major when something breaks);
  then the version's entry at the top of `content/docs/developers/changelog.md` (`## 1.<n> — YYYY-MM-DD`, what changed for callers). The
  contract test fails until all of it is done, and fails a removed path or field within the major version.


## Headers, footers, menus and looks over the Admin API (D917, `src/server/admin-api-content.ts`, `src/server/theme-installs.ts`)

- `/pages` holds a store's pages, headers and footers: `type` on create and list, and get, update and publish find a row's own type
  (`siteTypeOf()`). Each saves through `savePage()` with its type, so a header holds the site's parts as the builder offers them and a page
  none. A publish over the API refreshes what the builder's does (`tagsAfterPublish()`).
- A menu is written only through `saveStoreMenu()`. It is not drafted: a change to one visitors see (the standard header's or footer's, or
  named in a published page, header or footer, `menuOnSite()`) takes `content:publish`, else `gated`.
- A look is made only by `addOwnLook()` from theme settings checked by `checkStoreTheme()`, with its own CSS, header and footer
  (`LookParts`: only the store's own headers and footers, published or not; the live look's where none is given). It is changed only by
  `saveInstallLook()` while it is not live (the live one is a `conflict`: it changes in Design settings), and made live only by
  `switchToInstall()` with `content:publish`, the power `make_theme_live` asks the owner's yes for. A premium theme not bought is refused,
  `designTags()` are refreshed, and the answer names a header or footer of the look that is not published.
- An article's `first_published_at` is checked before the draft is saved (`dateRefusal()`: not in the future; an article on the site
  keeps one, and changing it there takes `content:publish`). It is written after the save, and publishing keeps it.
- Store-only: Kaizena Flow's own API is read-only (D518), and its site is written in its admin.

## Kaizena Flow's own API (D518, `src/lib/platform-api.ts`, `src/server/platform-api-tokens.ts`, `src/server/platform-api.ts`)

- **Kaizena Flow's own API (D518, `src/lib/platform-api.ts`, `src/server/platform-api-tokens.ts`, `src/server/platform-api.ts`)**: the
  Admin API's twin for the platform's own tools, read only. Its tokens are `commerce.platform_api_tokens` (`kfp_`, a hash only, shown once),
  written only by `platform-api-tokens.ts` for a platform owner (the settings area, D510); a call is `GET /api/platform/v1/{resource}` read by
  `platformApiCaller()` (the maker read again: still an owner of the platform, the account active), routed by `platformRouteOf()` with the one
  scope each needs, budgeted by `takeBudget()` (`api`, no store) and answered by `runPlatformApiRoute()`. It never writes; a write is a new
  decision. The one exception is the scope `incidents` (D895): the incident log only, at `/api/platform/v1/incidents/…`
  (`src/lib/incident-api.ts`, `src/server/incident-api.ts`), for the autopilot's Claude Code session; its writes go through
  `src/server/incidents.ts`, so the log's moves and the owner's Approve hold there too. A store it lists is an owner's only (never a demo store, a template, a sandbox or the house store). It is not part of the
  stores' API contract.
## Kaizena Flow's authorization server and the open owner MCP (wave 14 unit B, D439, `src/lib/oauth.ts`, `src/server/oauth.ts`, `src/server/oauth-clients.ts`)

- **Kaizena Flow's authorization server and the open owner MCP (wave 14 unit B, D439, `src/lib/oauth.ts`, `src/server/oauth.ts`, `src/server/oauth-clients.ts`)**:
  Kaizena Flow is an OAuth 2.1 authorization server (RFC 8414 metadata at `/.well-known/oauth-authorization-server`, issuer `siteUrl()`;
  the owner MCP's protected resource metadata at `/.well-known/oauth-protected-resource` and `…/api/mcp` names it alone since D525). Clients are `commerce.oauth_clients`, written only by `oauth-clients.ts`: a Client ID Metadata Document is
  fetched only through `safeFetch()` (HTTPS, 5 seconds, 64 KB, no redirect), checked by `readClientMetadata()` and kept for its cache
  headers, at most a day; RFC 7591 registration (`/api/oauth/register`) is public only, HTTPS or loopback redirects by `application_type`,
  ten an hour from an address (`oauth_register`, failing closed); a redirect URI matches exactly but a loopback's port (`redirectMatches()`),
  and a request whose client or redirect URI does not check out is shown on the page, never sent anywhere. Grants and tokens are
  `commerce.oauth_grants` and `oauth_tokens`, written only by `oauth.ts`: CSPRNG strings kept only as SHA-256 and found by it; a code lives 60
  seconds, is used once, with PKCE S256 and its redirect URI; an access token (`kfa_`) lives an hour and is bound to its grant's resource
  (`OAUTH_RESOURCES`, read only with `oauthAccess(token, resource)`); a refresh token (`kfr_`) is rotated at every use, and a code or refresh
  token used twice ends its family; RFC 7009 revocation, *Disconnect* (Account → Connected apps and assistants) and an owner's *Cut off*
  (Settings → Apps and API) end it at once; a blocked client's grants end. The consent screen is `/admin/oauth/authorize` (`/oauth/authorize`
  sends the request there unchanged), never framed (`oauthRouteHeaders()`); its action reads the request again, offers only stores where the
  person holds something (one that requires two-step only at `aal2`, which the grant keeps) and makes the scopes with `grantScopes()` (the
  level's, narrowed by *Choose permissions*, never more than held); every decision is audited (`oauth.approved` per store, `oauth.denied`).
  A token's power is its grant's scopes ∩ the person's role **now**: the MCP reads the membership with `passMembership()` and caps it with
  `limit` (`PermissionHolder.limit`, which `can()` and so `memberCan()` and every tool's own check honour); a tool whose scope the grant lacks
  is a 403 with one `insufficient_scope` challenge (`scopesMissing()`, `toolScope()`), and `tools/list` lists only what the grant and the
  role allow. Under *Read and propose changes* every tool that is not read-only is kept for a yes (`ApprovalCategory` `change`); kept calls
  land in the client's conversation (`clientConversation()`, "From Claude"), named on the approval and in the notice, and only for a person
  who can open the AI manager. A turn an outside assistant asked for (`TurnInput.outside`, Kaizen Life's too) offers only
  `OUTSIDE_MANAGER_TOOLS` and no custom app (no memories, no referrals), never decides a kept change in words and learns nothing; a client
  of ours asks only in its own conversation (never the owner's admin one, which only Kaizen Life may go on in), and its outside approvals
  carry their grant and expire with it. A client's name is shown and passed on only through `safeClientName()`, and names that could pass
  for Kaizena Flow are refused. A wrong authorization request goes back only to a client Kaizena Flow vouches for (`sendsErrorsBack()`).
  A store's or the site's budget counts an ask only within the caller's own (`budgetRoom()`); the token endpoint is counted per client.
  MCP calls are held to `memberCan()`. Its prompt names the assistant (`managerPrompt()`'s `outside`, quoted by `assistantName()`, which
  cleans it with `safeClientName()`), and the manager's prompt version covers that drawing. Every MCP call, refused ones too, is audited
  (`integration.mcp_call`, `via: "mcp"` and the client) and budgeted (`takeMcpBudget()`: 120 a minute a grant, 1,200 a store), batches at
  most ten, bodies at most 100 KB. A new owner tool needs nothing here beyond its permission key; a new resource (the Admin API, unit D) is an
  entry of `OAUTH_RESOURCES` and of `oauth_grants_resource`, and its door reads tokens with `oauthAccess()`. Never log or audit a token, code
  or secret.

## The store's own app (D922, D923, `src/lib/access.ts`, `src/lib/access-handoff.ts`, `src/server/store-apps.ts`, `src/server/app-handoff.ts`)

- **What it is:** an app of the owner's own that a plan gives access in (`store_apps`, at most 5). *Connect your own app* under a plan
  (owners only, `OwnAppCard`) makes the app, its endpoint (`webhook_endpoints.store_app_id`, topics `access.*` and `purchase.*`) and a token with
  `access:read` alone (listed with the store's tokens), links the plan (`plan_apps`), and shows the signing secret and the token once.
  The endpoint is not the owner's: `webhook-endpoints.ts`, workflows and *Send a test* read only endpoints with neither `app_grant_id`
  nor `store_app_id`. Removing the app revokes its token and takes its endpoint and links; subscriptions keep `app_ref`.
- **Access** is `accessOf()` of the subscription, never its raw state: `active` and `ending` give it, `pending`, `payment_due`, `paused`
  and `ended` do not. A subscription whose plan is no longer linked to the app is `ended` there, with `plan: null`.
- **Events** come only from the database (`commerce.queue_access_event()` and its triggers, migration `access_events`) and go only to the
  endpoints of the apps linked to the subscription's plan; each is built at send time for that endpoint's app (`accessForEndpoint()`), so
  an app never sees another app's reference. Never add `access.*` to `EVENTS`: an owner's endpoint, a service or a workflow is never sent one.
- **Purchases (D923):** any product can be linked (`linkProduct()`; under a product that is not a plan the card shows only when the store
  has an app). An order's one-off lines of a linked product (never a line on a selling plan) send `purchase.paid` when the order becomes
  paid and `purchase.refunded` when a refund of money or store credit succeeds, queued by the database (`commerce.queue_purchase_event()`,
  migration `purchase_events`) to the linked apps' endpoints only, and built at send time for the endpoint's app (`purchaseForEndpoint()`:
  its lines, its reference, `refunded` so far). Never add `purchase.*` to `EVENTS`.
- **The API:** `access.list` and `access.get` answer only for the app whose `token_id` the caller is, and only its linked plans; any other
  token gets an empty list or 404.
- **The hand-off:** `/from-app` (`src/app/s/[store]/[market]/(shop)/from-app/route.ts`) checks `?app=&ref=&ts=&sig=` against the app's
  secret (`checkedHandoff()`, ten minutes), keeps it sealed in the browser for a day (`rememberHandoff()`), sends a user with a running
  paid plan of the app to their subscription's page unless `to` is a product's page (`handoffOpensProduct()`, D923), and anyone else to
  `to`, a path of the store only. *Choose plan* and adding to the cart mark the cart (`markCartForApp()`); `placeOrder()` copies the
  reference to every order and to the subscription, only while the app exists.
- **The app's paths** on the store's own hosts go to the app's address with the same path and query, 307 (`appAddressOf()`, read from
  `storeFactsOf()`); never `/`, `/api/…` or `/_next`. After a market (`/no/sign-up`, as a market's page writes a link to `/sign-up`) they
  go there too, the market taken off.
- **Tests:** `src/lib/access.test.ts`, `src/server/store-apps.int.test.ts` (access and purchases), the access operations in
  `admin-api.int.test.ts`, and every topic's payload in `webhook-topics.int.test.ts`.

## The storefront API (wave 9 unit I, D362, `src/lib/storefront-api.ts`, `src/server/storefront-api.ts`, `src/server/storefront-route.ts`)

- **The storefront API (wave 9 unit I, D362, `src/lib/storefront-api.ts`, `src/server/storefront-api.ts`, `src/server/storefront-route.ts`)**:
  `/api/storefront/v1/{store}/…` answers only through `asStorefront()` (the store's own token, `storefrontProblem()`, the `storefront`
  budget) and only from the storefront's own reads (`viewOf()`, `productPageOf()`, `termsOf()`, `quoteCart()`, `handoffCart()`); tokens are
  written only by that module. A new route reads only what a visitor of the token's market sees, never prices or stocks a thing itself, and
  places no order. A cart kept through the API (D398) is a real cart (`carts.source = 'api'`) found only by its key's hash, changed only by
  `src/server/api-carts.ts` through the store's own line checks, read through `quoteCart()`, and handed to checkout by the one-time link that
  clears its key; a new route is an entry of `STOREFRONT_ROUTES` with its words, its query, body and answer as zod and its refusals (D438),
  which the OpenAPI document (`storefrontOpenApi()`) is made from, its `route.ts` under `src/app/api/storefront/v1/[store]`
  (`api-routes.scan.test.ts` holds the files and the entries together), its answer parsed with `asPublished()` in
  `storefront-api.int.test.ts`, and the contract's next version (*API contracts*, under the Admin API).

## Workflows (wave 9 unit C, D356, `src/lib/workflows.ts`, `src/server/workflows.ts`)

- **Workflows (wave 9 unit C, D356, `src/lib/workflows.ts`, `src/server/workflows.ts`)**: a workflow is `commerce.workflows`, written only by
  `workflows.ts` (saved off; on only once *Test* ran the version saved); its runs are made by the database's `queue_integration_event()` (once
  per workflow, event and transaction, capped at `RUNS_PER_HOUR`) and by `queueScheduledRuns()`, and run only by `runWorkflows()` in the
  integrations job, reading the event as `subjectData()` builds it. A new action is a kind in `ACTION_KINDS` with its schema, `actionsFor()`,
  its case in `act()` through its screen's function, words in the `notifications` catalogues and a test; it never emails a customer, refunds
  or spends, and never makes an event a workflow waits for. A new trigger is an event of `EVENTS` (unit A) with its fields in `WORKFLOW_FIELDS`.
  Kaizena Flow's own workflows (C4 step 3, D516) are `commerce.platform_workflows` and `platform_workflow_runs`, written only by
  `platform-workflows.ts` (a platform owner's, the settings area) and queued by `queue_platform_event()`; their triggers, fields and actions are
  `PLATFORM_WORKFLOWS` (`src/lib/platform-workflows.ts`), the kit the shared editor (`scope="platform"`) and `workflowProblems()` take, and
  they read the event as `platformPayload()` builds it. A new platform event is a trigger there with its fields.
  Order rules are folded into workflows (ecosystem plan E3.3, D718): `order.paid` has the rules' facts as fields (`PAID_ORDER_FIELDS`, read by
  `ruleFacts()` in `workflowData()` only for a run whose conditions name one, the tags as of the run's time so workflows never chain) and the
  action `hold_order` (`holdOrder()`, `held_by_rule` holding the workflow's id); a store's rules are moved by `moveRulesToWorkflows()`
  (`src/lib/rules-to-workflows.ts` writes each as its workflow, with the rule's id; one needing *any* of several conditions stays a rule), and
  the order-rules engine queues a moved rule's workflow (`queueMovedRuns()`) for an event it had not handled, so nothing stops. The AI manager's
  `draft_workflow` keeps its schema as it was (`draftWorkflowInputSchema`) until its release step records the eval with the new fields and the
  hold. Settings → Automatic (`src/lib/automatic.ts`, `src/server/automatic.ts`) lists what runs by itself and, in order, what follows a paid
  order: a new engine that acts by itself adds its lines there.

## Moving in from another shop (wave 11 unit E, D384, `src/lib/product-csv-woocommerce.ts`, `src/lib/order-history.ts`,…

- **Moving in from another shop (wave 11 unit E, D384, `src/lib/product-csv-woocommerce.ts`, `src/lib/order-history.ts`,
  `src/server/order-history-import.ts`)**: WooCommerce's product export is read by `readWooCommerce()` into the product import's
  neutral rows, so it is planned and saved only as any product file is (D165); a product the import makes leaves a manual redirect
  from `oldProductAddress()` through `addRedirects()` in the starter's name read again (`ImportOptions.redirects`), so a new
  source shop's file is a reader, a format in `FileFormat` and the `data_jobs_format` check, and its old address there. Shopify's
  order export is the job kind `order_history_import` (the owner's), each order written only by `insertHistoryOrder()` in
  `order-insert.ts` as a copied order (`C-{name}`, `copied_from` a key of the store and the name), tied to a customer only by an
  email the store already has; nothing pays, emails, invoices or counts it, so a reader that skips copied orders needs nothing
  more. Moving from Shopify and the other platforms is planned in `docs/moving-from-*.md` (D445 to D451); a mover's writes go
  through these same writers, never its own, and the old shop's links are checked by D445 step 1 (`docs/rules/admin/website.md`,
  Redirects).

## Moving from Shopify (D445, `docs/moving-from-shopify.md`, `src/lib/old-shop.ts`, `src/lib/shopify.ts`, `src/server/shopify-connect.ts`)

- **Moving from Shopify (D445, `docs/moving-from-shopify.md`, `src/lib/old-shop.ts`, `src/lib/shopify.ts`,
  `src/server/shopify-connect.ts`)**: built in the plan's steps (section 17 says which). Step 1, the old shop's links, is a rule
  of Redirects (`docs/rules/admin/website.md`). Step 2 connects Kaizena Flow's own Shopify app (`shopify/shopify.app.toml`,
  `shopifyEnv()`; off without `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`) at Settings → Moving in, the owner's alone: read
  scopes only (`SHOPIFY_SCOPES`, never a `write_`, the file and the code kept equal by `shopify.test.ts`), Shopify's authorization
  code grant with `expiring=1`, its callback checked for the sealed state (store, account, shop), Shopify's HMAC and an anchored
  `myshopify.com` name before the code is spent, the tokens encrypted in `commerce.shop_moves` (written only by
  `shopify-connect.ts`, `never` in `COPY_RULES`, `secret` in the store's file), refreshed under the row's lock (`shopifyAccess()`;
  a refused refresh or a 401 disconnects), and every call to Shopify built only from a name `isMyshopify()` passed. A later step
  reads Shopify only through `shopifyGraphql()`. Step 4's copy (`src/server/shopify-copy.ts`) writes no table but
  `shop_moves.copy`: each feed becomes Shopify's own export file (`src/lib/shopify-copy.ts`) and goes through its import's
  register, check and apply, never a writer of its own; a new feed is a bulk query, a file its import reads back (tested by
  reading the file with the import's own reader in `shopify-copy.test.ts`) and a row of `STEPS`. Where no import exists (pages,
  blog posts, menus) a feed goes to that table's own writer (`savePage()`, `saveBlog()`, `saveStoreMenu()`), never SQL of its own,
  leaves an address or name already taken alone, and turns HTML into rich text only through `htmlToRichText()`
  (`src/lib/html-rich-text.ts`), whose output `cleanRichText()` always takes. The shop's settings (countries, shipping, discount
  codes, look; `src/server/shopify-settings-copy.ts`) go only through `setMarkets()`, `saveShippingSettings()`, `saveDiscount()`
  and `design_look`: a country is only ever added, a rate or code of the store's own is never overwritten, every copied code is
  saved switched off and the look never made live, and what ours cannot say as Shopify did is counted, never bent to fit. *Who
  makes your products?* (step 6, `src/server/shopify-makers.ts`) never takes a vendor as the manufacturer without the owner's
  press, keeps a company only through `chooseOperator()`, and changes products only through the bulk editor (`manufacturer`, then
  `status`), so every change has its undo. Move day (step 7a, `src/server/shopify-move.ts`) writes only `shop_moves.move`; each
  step goes through its owner's writer (the copy's imports through `startCatchUp()`, `fixOldShop()`, `setPrivateMode()`), is safe
  to repeat and runs under the move's lease; a scheduled move runs only as the owner who chose it, checked again by
  `passMembership()` each time, and a new step is a case of `MOVE_STEPS` and of `advanceMove()`. The address (step 7b,
  `src/server/shopify-address.ts`) writes no domain itself: it goes through `addStoreDomain()`, `connectOwnedDomain()` (only where
  `storeRegistration()` or `storeZone()` says the domain is the store's), `checkStoreDomain()` and `setPrimaryDomain()`, and never
  touches Shopify; a new DNS host is a pattern in `dnsHostOf()` and a sentence in the catalogues. The 14 days after (step 7c) read
  Shopify only through the catch-up (`startCatchUp()` with customers and orders), at most once a day while `watchDue()`, and only
  show what to press; closing Shopify is always the owner's own act there. Whatever a move makes is written down in
  `commerce.shop_move_items` (`recordMoveItems()`, never an address) as it is made, so a new thing a move makes is a kind there
  and a line in `undoCopy()`; *Undo this copy* (`src/server/shopify-undo.ts`) takes back only those, through each thing's writer,
  only before the first real order, and never emails anyone; a copied order goes only through `commerce.delete_copied_order()`.
  Step 3's report (`src/server/shopify-report.ts`) keeps nothing it reads and shows a figure Shopify did not give as unknown,
  never as 0; a new figure is a field of one of its query groups and of `shopReport()`, with its case in `shopify-report.test.ts`.
  Shopify's webhooks (`/api/shopify/webhooks`) answer 401 without its HMAC over the raw body; `app/uninstalled` drops the tokens,
  `shop/redact` deletes the rows; a new topic is a case in `handleShopifyWebhook()` and in the app's file. Moving from WooCommerce
  (D446, `docs/moving-from-woocommerce.md` 17) is the same engine: a WooCommerce shop is a `shop_moves` row with `source`
  `woocommerce`, connected only by WooCommerce's own read-only key (`wc-auth`, `scope=read`; a key that can write is refused)
  posted to `/api/woocommerce/callback` with a note sealed here, checked again by `passMembership()`; every call to the owner's
  site goes through `safeFetch()` over HTTPS, the key only to the site's own origin (`wooGet()`). A store has one connected shop
  at a time, and the copy works from whichever it is (`copySource()`); a WooCommerce feed is a converter in
  `src/lib/woocommerce-copy.ts` to the lines `fileOfFeed()` already reads, tested by reading its file back with the import's own
  reader, and a case of `readWoo()`, never a writer of its own. Moved reviews go only through `importReviews()` as `import`
  reviews, never as a buyer's: a review is a verified purchase only when it is of an order line in this store. Our WordPress
  plugin's mover (`class-kaizen-store-mover.php`) only reads, through `GET` routes that refuse any call not signed with its secret
  within five minutes (`moverSignature()` and the PHP `verify()` held equal by a test that runs the PHP); its secret goes only to
  the Kaizena Flow address the plugin is set up with, never to one from a link, and is kept here only encrypted
  (`shop_moves.mover_secret`, written only by `woocommerce-connect.ts`). A new thing it reads is a route there, a reader in
  `src/lib/woocommerce-mover.ts` and a part of the copy that goes through the table's own writer. Yoast's and Rank Math's fields
  are all kept: the words shoppers saw as the SEO title and description, and every field as written in the custom field group
  `seo-from-wordpress` (`SEO_FIELDS`); a new field is a key in the plugin's `POST_FIELDS`/`TERM_FIELDS` and an entry of
  `SEO_FIELDS`.

## Tripletex (D453, `docs/tripletex.md`, `src/lib/tripletex*.ts`, `src/server/tripletex.ts`, `src/server/tripletex-client.ts`, `src/server/tripletex-sync.ts`)

- **Tripletex (D453, `docs/tripletex.md`, `src/lib/tripletex*.ts`, `src/server/tripletex.ts`, `src/server/tripletex-client.ts`, `src/server/tripletex-sync.ts`)**: being built
  (`docs/tripletex.md` says what is). A store connects with the one token its owner pastes, read only by
  `readPastedToken()`: its kind (`tlxr_` the company's own API token, else an employee token used with Kaizena Flow's consumer token,
  `tripletexConsumerToken()`, an environment variable) and its environment (`test-`) come from the token, never from a choice. Tripletex is
  called only through `openSession()` and its session (`src/server/tripletex-client.ts`): one of the two addresses in `TRIPLETEX_BASE`, a
  path that is a constant of the code, a timeout, no redirect, no cache; an answer is JSON or a `TripletexFailure` (`classifyFailure()`),
  never a thrown error; a session token lives for one run and is never kept, logged or returned. `commerce.tripletex_connections` is
  written only by `src/server/tripletex.ts` (the owner's alone: connect, Start, Pause, settings, Disconnect, each audited
  `integration.tripletex_*` without the token); its token is encrypted and decrypted only by `tripletexCredential()`; one Tripletex
  company belongs to one store. Where things are booked is `TripletexSettings` (account and VAT code numbers, resolved to ids per run),
  chosen by `planSetup()` from the company's own chart and held by `checkSettings()` to what Tripletex takes, so a refusal is shown on the
  settings page before anything is sent; the owner is asked only about buckets the store's own documents use (`neededKeys()`). A
  document becomes a voucher only through `voucherBody()` (`src/lib/tripletex-map.ts`): the receivable on its customer, one posting per
  line (a shop credit note per VAT bucket), postings that sum to zero, amounts only through `decimalOf()`, Kaizena Flow's number as the
  receivable's invoice number and in `externalVoucherNumber()`; a shopper never becomes a customer in Tripletex (`shop_customers`), and a
  Work consumer is a name and a country. `commerce.tripletex_sync` is one row per object and company, kept on disconnect, never copied;
  a voucher is never sent without its external number, which is looked up before any retry. `commerce.tripletex_sync` is written only
  by `src/server/tripletex-sync.ts` and Disconnect, which marks what waited skipped (the dispatcher's `tripletex` job, `syncDueTripletex()`, never throws; `retryTripletex()` for Try
  again, which keeps one try counted so the next send looks the voucher up first): it sweeps documents issued since `sync_from`, claims
  with `for update skip locked` and an expiring claim, makes a customer card only for a document that can be booked, and classifies every
  failure (the ladder for Tripletex's own trouble, a rate limit waited out, a refused token pausing the store, anything else waiting for
  a person with a stable `error_key`); it never redates a voucher and never changes or deletes one. Every owner-facing failure is a sentence of
  the `notifications` catalogue's `integrations.tripletex` (`failures` keyed as `FAILURE_WORDS`, `blocks` as `BLOCK_WORDS`, `connectProblems`,
  `startProblems`), read through `failureWords()`; the server answers codes, never sentences, and never Tripletex's raw answer but a clipped
  validation message shown as what Tripletex said. A booked shop document's stored PDF is attached by `attachPdfs()` only, read through
  `readPdf()` (never Chromium), never touching its voucher on a refusal. What needs a person is `tripletexAttention()`, told by the store
  checkup (`accounting`, `accounting_token`) and the staff alert `accounting` (`sendAccountingAlert()`, once a day per store and recipient),
  never by a channel of its own. A document's own page shows it through `TripletexDocumentsPanel`. A voucher deleted in Tripletex is found
  only by Check (`checkTripletexDocument()`, read-only) and is never booked again but by the owner's Post again (`postTripletexAgain()`, the
  next external number). The page (`/admin/{store}/integrations/tripletex`, owners act, `settings:read` sees) is
  Homer's: one paste, then only the questions Tripletex would refuse (`checkTripletexSettings()` before Start), then Start; the card
  speaks only when something needs the owner; every account, code, the start day and the switches are under Customise. Invoices made in
  Tripletex come into Work only through `importTripletexInvoices()` (D494, owners, audited), planned
  by `planTripletexInvoices()`: as imported invoices in a transaction that says it is importing, never numbered from the store's series,
  never sent back; posted to the books only when issued in their days (D498); one already here (by Tripletex's number, or Life's unnumbered one for the same client and amount within a
  week, or within two months with as many lines) is never doubled, and one here twice is kept once (D495: Life's copy takes the number,
  the import's copy is taken back, only while importing and only when nothing hangs on it); a found client is only filled where empty;
  every client is linked to its Tripletex card by `adoptTripletexCustomers()`; only the ticked invoices of a period, previewed first
  (D1044). Tests run against `fakeTripletex()`
  (`src/server/tripletex-test-support.ts`), which must answer as Tripletex's spec does and never refuses a repeated external number;
  nothing in CI calls Tripletex.

## Fiken (D460, `docs/fiken.md`, `src/lib/fiken*.ts`, `src/server/fiken.ts`, `src/server/fiken-client.ts`, `src/server/fiken-sync.ts`)

- **Fiken (D460, `docs/fiken.md`, `src/lib/fiken*.ts`, `src/server/fiken.ts`, `src/server/fiken-client.ts`, `src/server/fiken-sync.ts`)**: Tripletex's
  engine with Fiken's own way in. What both share is shared, never copied: documents are read only through `src/lib/accounting-docs.ts` and
  `src/server/accounting-documents.ts`, a store's system and what needs a person there through `src/server/accounting.ts`, and the alert is
  `sendAccountingAlert(…, system)`; a third system goes through the same. A store keeps its books in one system: Fiken and Tripletex each refuse
  to connect while the other is. Fiken is connected only through OAuth2 with PKCE (never a pasted token: Fiken's terms forbid personal API
  tokens in a third-party app): `startFikenConnect()` seals the nonce, store, account and verifier into the state cookie, and
  `finishFikenConnect()` checks it and the owner signed in now before the code is spent. `commerce.fiken_connections` is written only by
  `src/server/fiken.ts` (the owner's alone, each change audited `integration.fiken_*` without a token); its tokens are decrypted only by
  `fikenAccess()`, which refreshes under the row's lock and stops the connection on a refused refresh; Disconnect revokes the grant at Fiken.
  Fiken is called only through `fikenApi()` (`src/server/fiken-client.ts`): `FIKEN_API` and a path that is a constant of the code or Fiken's
  own ids, a timeout, no redirect, no cache, one call at a time a quarter of a second apart; an answer is JSON with its `Location`, or a
  `FikenFailure` (`classifyFikenFailure()`). A document becomes a sale only through `saleBody()` (`src/lib/fiken-map.ts`): Annet salg,
  `external_invoice`, its own number as `saleNumber`, each line's net and VAT as the document charged them, a credit note's lines negative;
  a sale is never made without first asking Fiken for one with its number (`sameSale()` adopts it, another waits as `number_taken`).
  `commerce.fiken_sync` is written only by `src/server/fiken-sync.ts` and Disconnect, on the rules of `tripletex_sync`. Every owner-facing word
  is the server-only area `fiken` (`failures` keyed as `FIKEN_FAILURE_WORDS`, `blocks` as `FIKEN_BLOCK_WORDS`), never Fiken's raw answer but
  its words clipped and shown as what Fiken said. Tests run against `fakeFiken()` (`src/server/fiken-test-support.ts`), which answers as
  Fiken's spec does and never refuses a repeated sale number; nothing in CI calls Fiken.

## Changing the business behind a store (B8, D473, `src/lib/business-change.ts`, `src/server/business-change.ts`)

- **Changing the business behind a store (B8, D473, `src/lib/business-change.ts`, `src/server/business-change.ts`)**: a change of the legal
  business behind a store (`commerce.store_business_changes`) is planned only by the store's owner, one at a time, for a day after today,
  through `planBusinessChange()`, and takes effect only in `commerce.apply_business_change()`: the store's legal name, number, address, its
  VAT registration and Work's, and the series' prefixes in one transaction, keeping what was before and where each series stood. Every
  issuer calls it before it numbers anything, so nothing is issued on the day under the old business; a new issuer of documents calls it
  too. A sales series' prefix changes after numbers are issued only there (`sales_series_guard()`); numbers are never reset or skipped.
  Never write the store's legal identity from a date by hand: plan a change. Its checklist is `businessChecklist()`, drawn from the store
  (`businessChecklistFacts()`); a step the owner does elsewhere is ticked (`tickBusinessStep()`), never assumed.

## E-invoices through Peppol (D463, B1 of `docs/own-books-and-sales.md`, `src/lib/peppol.ts`, `src/lib/work-einvoice.ts`, `src/server/einvoice-sending.ts`)

- **E-invoices through Peppol (D463, B1 of `docs/own-books-and-sales.md`, `src/lib/peppol.ts`, `src/lib/work-einvoice.ts`, `src/server/einvoice-sending.ts`)**: a sales document to a business goes to it as EN 16931 UBL (Peppol BIS Billing 3.0, EHF in Norway) where the buyer
  receives it on the Peppol network. A shop's documents are D403's (`invoiceUbl()`, `creditNoteUbl()`), Work's `workDocumentUbl()` from the
  issued document only (its lines as they rounded, its VAT groups; reverse charge without the client's VAT number, outside scope beside VAT
  and totals that do not add up are refused, never sent). The buyer is a participant only by its country's scheme and organisation number
  (`participantOf()`: 0192 Norway with the check digit, 0007 Sweden, 0184 Denmark), and the network itself is asked (`receiverOf()`: the
  SML's NAPTR record at `base32(sha256(lowercase value))` per POLICY 7, then the SMP for the document type), an answer kept a day in
  `commerce.peppol_receivers`; a lookup that could not finish is not trusted and asked again. The dispatcher's `einvoices` job looks at each
  document issued to a business in the last two days once (never one issued before `EINVOICES_FROM`) and records its state in
  `commerce.einvoice_sends`: `not_valid` (with the reasons), `not_receiver`, `waiting` (receives, but no access point is connected: it went
  by email and is never sent later, so nothing reaches a buyer twice), or `pending`, then `sent`, `failed` (tried again with a growing wait,
  at most six times), `refused` or `delivered`. The access point is one adapter of `AccessPoint` (`src/server/access-point.ts`): Recommand
  (D1042, `src/server/recommand.ts`) once `RECOMMAND_API_KEY_ID` and `RECOMMAND_API_SECRET` are set. It sends only for a seller that is a
  verified company in Kaizena Flow's Recommand team, found by its organisation number (`sendsFor`); another seller's documents wait. The UBL
  goes unchanged, the row's id as the `Idempotency-Key`; a refusal keeps its rule codes, never its words; a refused key or an outage holds
  the run (nothing changed, the job reported failing). The row never holds the buyer: the document does. Each document shows its line
  (`einvoiceLines()`, `screens.einvoiceState`) on the order page and on a Work invoice, where the XML is also downloaded
  (`…/work/s/{store}/invoices/{id}/xml`, `…/credit-notes/{id}/xml`). Email is unchanged in this step.

## Kaizen Life (D95, `src/server/kaizen-life.ts`; the account link and Work summary D511, `docs/life-work-summary.md`; the assistants together D517, D519 and D521, `docs/assistants-together.md`)

- Kaizen Life (D95, `src/server/kaizen-life.ts`): each Supabase project is
  the other's OpenID Connect provider. "Sign in with Kaizen Life" (only with
  `KAIZEN_LIFE_SSO=on`) goes through `/auth/callback?via=kaizen-life` and
  `admitFromKaizenLife()`, which admits owners and platform admins only;
  apps asking to sign someone in with Kaizen Store land on
  `/admin/oauth/consent` (owners only). Sign-in shares identity, never
  store data. Kaizen Life's assistant reaches the owner's stores (D96) only
  over the account link's `tool` door while the person lets the assistants work
  together (D517, below): every owner tool with a `store` argument, as
  `callMcpTool()` answers it for `callerOfLink()`, gated tools only kept
  (`keepForApproval()`, named "Kaizen Life asks: …") in the owner's Kaizen Life
  conversation (`kaizenLifeConversation()`), and `ask_store_assistant` runs a turn
  there with `fromKaizenLife` and `outside`. A new owner tool is served there too
  (manager and platform tools are not). The other way, the AI manager's
  `ask_kaizen_life` (`ASK_KAIZEN_LIFE`, not an owner tool) asks Life's `ask` door,
  never in turns Kaizen Life asked for. D96's OAuth bridge (Kaizen Life's Supabase
  tokens on `/api/mcp`, and the connection under Your account, its table
  `kaizen_life_links` dropped) is retired (D525): `/api/mcp` takes only Kaizena Flow's own
  tokens, and never takes another app's token again without a decision.
- Kaizen Life's account link and Work summary (D511, `docs/life-work-summary.md`, `src/server/kaizen-life-accounts.ts`,
  `src/server/kaizen-life-doors.ts`, `src/lib/kaizen-life-jwt.ts`, `src/lib/work-summary.ts`, `src/server/work-summary.ts`): Kaizen Life
  shows Work only for a person with accounts on both, linked. The link is `commerce.kaizen_life_accounts`, written only by
  `kaizen-life-accounts.ts` (one live link per account and per Life user, one row per pair, its pair fixed by a trigger; audited
  `account.kaizen_life_linked` and `_unlinked`). It is made by itself: by a sign-in with the other app (`identity`:
  `admitFromKaizenLife()` → `linkBySignIn()`, which also links a pair the person undid), or by the same email proved on both
  (`email`: `offerLinkByEmail()` after every sign-in through `admit()` and after a confirmed self-serve sign-up, never for an account
  ever linked; Kaizen Life's own `link` request names a user who verified the email there, and Flow links only an account that has
  signed in, `provedAccountByEmail()`). An undone pair is never linked again by email. Kaizen Life keeps a copy, written in the same
  call (`linkAndTell()` takes a link back when Life did not take its copy; Life's `link` asked again answers the link that stands).
  Linked, the person gets one email (`sendKaizenLifeLinkedEmail()`), *Kaizen Life ↗* in the account menu (`kaizenLifeAppUrl()`) and
  *Unlink* on Connected apps and assistants (`unlinkFromFlow()`, Life told; a failure never keeps the link). A link gives Kaizen Life
  the read-only Work summary and nothing else; signing in with Kaizen Life also admits a linked account whatever its role. The two
  servers talk only by requests signed with ES256 (`signLinkRequest()`/`checkLinkRequest()`: issuer, audience, the door's path, the
  body's SHA-256, 60 seconds, the `jti` taken once in `commerce.kaizen_life_jtis`), with the keys of `kaizenLifeLinkKeys()`
  (`KAIZEN_LIFE_LINK_PRIVATE_KEY`, Flow's own, and `KAIZEN_LIFE_LINK_PUBLIC_KEY`, Life's); without both nothing links and
  `/api/kaizen-life/v1/{link,unlink,status,work-summary}` refuse everything (budgets `life_link`, `life_summary`). Flow asks Life's
  `/api/kaizena-flow/v1/{lookup,link,unlink}` through `askLife()` (5 seconds, never a body in a log). The summary is
  `workSummaryOf()` over `workStoresFor()`, `getOwnerOverview()` and `getRunningTimer()`: data, not sentences, money per currency in
  integer minor units, a client named only on a line about one, and every link built with `workBase()` and passed through the one
  door from Life, `/admin/sign-in/kaizen-life?next=…` (`safeNext()`; straight through when signed in, to the second step when held,
  else Sign in with Kaizen Life with `next` kept). The same reader is the owner MCP's `work_summary` (scope `settings:read`, over the
  caller's stores only). A session that is gone keeps the page asked for on the way to sign in (`signInFor()` in `SessionRecovery`).
- The assistants together (D517, `docs/assistants-together.md`): while the person lets them, Kaizen Life's assistant and the AI manager
  ask each other over the account link instead of D96's two OAuth connections (which still serve anyone who has one, only while the
  switch is off). The switch is `kaizen_life_accounts.assistants_at`/`assistants_aal`, written only by `setAssistants()` (audited
  `account.kaizen_life_assistants_on`/`_off`); it is switched **on only in Flow** (`switchAssistantsFromFlow()`, Life's copy written in the
  same call, a switch on Life did not take put back off), at the session's assurance, and off in either app (Life's `assistants` door
  takes only `on: false`); unlinking switches it off and a check keeps it off on an undone link. Life asks through the `tool` door, which
  answers as `/api/mcp` answers Kaizen Life (`callerOfLink()`: the linked account's owned stores, a two-step store and a platform admin
  only at `aal2`, refused `two_step`; `callMcpTool()` with its approvals, audit and the person's `takeMcpBudget()`). The AI manager offers
  `ask_kaizen_life` while the switch is on (`assistantsOn()`, the platform's too) and asks Life's `ask` door (`askLifeAssistant()`, 90
  seconds), which runs Life's assistant in its narrow lane and never asks back. A new door, tool or lane for the assistants is decided
  in `docs/assistants-together.md` first.
- Tasks the assistants hand each other (D519, `docs/assistants-together.md` step 2, `src/lib/kaizen-life-handoffs.ts` pure,
  `src/server/kaizen-life-handoffs.ts`): `commerce.kaizen_life_handoffs`, written only there, one row per task under the sender's id
  (`to_life` or `from_life`; account, direction and task fixed by a trigger). Doors `handoff` (a task, answered 202 and run after the answer,
  or `cancel`) and `handoff-update` (a report), each way, budgeted `life_handoff` per Kaizen Life user, beside `HANDOFFS_PER_DAY`. The AI
  manager's `hand_to_kaizen_life`, `kaizen_life_tasks` and `cancel_kaizen_life_task` are not owner or manager tools (outside `toolsVersion()`,
  like `ask_kaizen_life`) and are offered only while the switch is on, in the person's own turns (never `fromKaizenLife`, `outside`,
  `scheduled` or the autopilot), so a task never hands one back. Kaizen Life's report is written into the conversation as
  `lifeReportMessage()` (marked `[From Kaizen Life]`, a link only to Kaizen Life's origin) with a `life_handoff` notice. A task from Kaizen
  Life runs as `callerOfLink()`'s owner in the store's "From Kaizen Life" conversation with `fromKaizenLife`, `outside` and `scheduled`
  (`runFromLife()`, claimed once); what it keeps waits for the yes, and `decideApproval()` settles it (`settleHandoffAfterApproval()`) once
  none waits. The dispatcher's `lifeHandoffs` job (`runKaizenLifeHandoffs()`) runs a task never started, ends one stopped, settles one whose
  changes were all answered, tells Kaizen Life what it has not heard (`REPORT_TRIES`), and gives up a task Kaizen Life never answered.
  An ended task is deleted with the AI manager's conversations (`pruneAssistantConversations()`, the store's or the rule's period) and by
  the account's erasure (`account-erasure.ts`); a new table of a person's words gets both.
- What the person sees of them (D521, `docs/assistants-together.md` step 3): *Between your assistants* on Connected apps and assistants
  (`recentHandoffsOf()`, both ways, `HANDOFF_SIGNAL` for the status chip, *Take back* through `cancelToLife()`), and in the AI manager's
  chat a report from Kaizen Life drawn as its own card (`lifeReportOf()` on `LIFE_REPORT_MARK`, never rated) and a note under an answer
  that handed a task over. Kaizen Life's report is another app's words: never write one without `lifeReportMessage()`, and never take a
  message that merely contains the mark further in for one. A new case in the eval for these reports waits for a recorded run (step 3).

## Duplicating a store (D129, `docs/store-copy.md`, `src/lib/store-copy.ts`, `src/lib/store-copy-rules.ts`, `src/server/store-copy.ts`,…

- Duplicating a store (D129, `docs/store-copy.md`, `src/lib/store-copy.ts`, `src/lib/store-copy-rules.ts`,
  `src/server/store-copy.ts`, `commerce.duplicate_store()`): the content step is one SQL transaction, pictures, customers and
  orders follow as a resumable job run from the five-minute cron. Every store-owned table is classified in `COPY_RULES` (settings,
  catalogue, pages, people, orders, derived, never) and a test fails when a table is missing, so a new store-owned table, secret
  or per-store identifier needs a decision there, in `duplicate_store()` if it is copied, and in the media rewriting if it holds
  file addresses. A copied order is history (`orders.copied_from`, number `C-…`): never add code that pays, refunds, ships,
  invoices, emails, reserves stock for or counts one in revenue; new readers of `orders` that add up money or act on orders skip
  `copied_from is not null`. Customers are copied without credentials or consents; never copy a Stripe account, payment
  credential, domain, integration, AI key, invoice series or Work data.

## Slack (D101, `src/lib/slack.ts`, `src/server/slack.ts`)

- Slack (D101, `src/lib/slack.ts`, `src/server/slack.ts`): a third
  integration (`store_integrations.provider` `slack`) with D41's events,
  queue and retries, sent as messages by `slackMessage()`: never shoppers'
  emails, phones or addresses, and everything they or staff wrote through
  `escapeSlack()`/`slackLink()`. Owners connect with "Add to Slack" (only
  the `incoming-webhook` scope, `SLACK_CLIENT_ID`/`_SECRET`, callback
  `/api/integrations/slack/callback`) or paste a webhook; Kaizen keeps no
  Slack token. A new event gets a message there too.

## Kaizena Flow's own integrations (D465, `docs/platform-parity.md`, `src/lib/platform-integrations.ts`, `src/server/platform-integrations.ts`)

- **Kaizena Flow's own integrations (D465, `docs/platform-parity.md`, `src/lib/platform-integrations.ts`, `src/server/platform-integrations.ts`)**: the platform's twin
  of a store's Zapier, Make and Slack (D41, D101), at Settings → Integrations (`/admin/platform/integrations`, platform admins only), for
  Kaizena Flow's own events (`PLATFORM_EVENTS`: `request.received`, `store.created`, `store.opened`, `plan.started`, `plan.changed`,
  `plan.cancelled`, `plan.payment_failed`, `report.received`). A connection is `commerce.platform_integrations` (one per service, the address
  checked by the stores' `checkWebhookUrl()` and kept encrypted) and each event `commerce.platform_integration_deliveries`, both written only
  by `platform-integrations.ts`. Every event is queued by the database where it happens (`commerce.queue_platform_event()` from triggers on
  `access_requests`, `stores`, `store_billing` and `content_reports`); `store.created` is a deferred constraint trigger that reads the store
  again at commit, so a demo store, a template or a sandbox flagged in the transaction that made it is never news, and a sandbox kept as a
  store (D457) is. `deliverPlatformDue()` sends them every minute in the integrations cron with the stores' `postToService()` and
  `RETRY_SECONDS`, and keeps them `PLATFORM_DELIVERY_KEEP_DAYS` (30). Zapier and Make get a request's name and email (the operator's own
  leads); Slack's message (`platformSlackMessage()`, everything escaped) names the person but never an email, and a notice gives its category
  and store, never its sender or words. Blanking a request (retention or the account's erasure) empties every delivery about it at once.
  The platform's own endpoints (C4, D515) are `commerce.platform_webhook_endpoints`, written only by `platform-endpoints.ts` (a platform
  owner's, the settings area); `queue_platform_event()` queues them as `provider = 'webhook'` deliveries with their `endpoint_id`, and
  `deliverPlatformDue()` sends those signed with the stores' `postSigned()`, never through `postToService()`. *Add to Slack* for the platform
  goes through the stores' Slack app with `PLATFORM_SLACK` in the cookie, and only `connectPlatformSlack()` keeps what Slack gives. A new
  platform event is an id in `PLATFORM_EVENTS`, a trigger that calls `queue_platform_event()`, its payload in `platformPayload()`, its message
  in `platformSlackMessage()`, its words in the `platform` catalogues (`integrations.events`, every language) and a case in
  `src/db/platform-integrations.test.ts`. Own endpoints (D354), *Add to Slack* and accounting are not on the platform yet
  (`docs/platform-parity.md`).

## Our own ledger (B2, D478, `src/lib/ledger.ts`, `src/server/ledger.ts`, `src/data/ledger/no-saft.json`)

- **Our own ledger (B2, D478, `src/lib/ledger.ts`, `src/server/ledger.ts`, `src/data/ledger/no-saft.json`)**: a book is one legal entity's
  (`commerce.ledger_books`, one open a store; a change of the business behind the store closes one and opens the next). Entries are written
  only by `commerce.ledger_post()`: balanced to the øre, on active accounts of their own book, within its days and after its lock (a book's
  first day moves only back, by the owner, through `openLedgerBookEarlier()`, D498: not while locked, past an earlier book, or once an
  opening balance stands; never forward, but once by a migration at the owner's word: Human Web's books start on 1 January 2027 with
  what was dated before deleted, D1043), numbered
  in their series and year without gaps, and posted once for what they were posted from (`source_kind`, `source_id`). Nothing posted is
  ever changed or deleted (the one exception is D1043's migration, which switched the rules off inside its own transaction): a mistake is
  put right by `commerce.ledger_reverse()`, once. Amounts are the book's currency's minor units, a
  debit positive. Norway's chart and VAT codes are Skatteetaten's published SAF-T files, kept as they are; an account reports as a standard
  account (or a sub-account of one). A document is posted where the store's Tripletex settings book it (`postingOfTripletex()`), so the
  books can be compared account by account. Never post around the function, and never post a document's amounts but through `entryOfDoc()`,
  a Work invoice's payment but through `entryOfPayment()` (the money where its method puts it, `PAYMENT_ACCOUNTS`, against the receivable;
  in another currency at the invoice's rate and the day's, the difference on 8060 or 8160), or a payment's reversal but through
  `entryOfPaymentReversal()`, which turns the payment's own entry; a shop's payment or refund through `entryOfPayment()` with its own source kind and
  account (`SHOP_PAYMENT_ACCOUNTS`, store credit 2900), and a payout only through `entryOfPayout()`. An entry typed by hand goes through `handEntryOf()` and `postHandEntry()` (the
  owner's, series `M` or `IB` only, audited); the books' screen reverses an entry only through `reverseLedgerEntry()`.

## The VAT return (B5, D496, `src/lib/vat-return.ts`, `src/server/vat-return.ts`)

- **The VAT return (B5, D496, `src/lib/vat-return.ts`, `src/server/vat-return.ts`)**: a term's return is only `vatReturnOf()` over the
  ledger's VAT by code for the term's days the book holds (`ourVatReturn()`); its lines follow Skatteetaten's form (a sale's base, rate and
  VAT; a sale without VAT its base at 0; a purchase only its deduction; a reverse charge its VAT due and, where deductible, the deduction).
  A book's terms are two months or a year (`ledger_books.vat_term`, the owner's word, audited `work.ledger_vat_term_set`); each term's due day is
  `vatTerm()`'s, a weekend moved to Monday. The XML is only `mvaMeldingXml()`, which writes exactly what was validated against Skatteetaten's
  schema (`src/data/vat-return/mva-melding-sample.xml`, a unit test holds them equal; change the XML only after validating it again).
  A lost receivable's VAT taken back (D500) is posted only by `entryOfInvoiceLoss()` (a deduction on code 1, 11 or 13, the rest on 7830) and
  reported only as a deduction line with `spesifikasjon` `tapPåKrav` (Skatteetaten's rule R038), never as a minus on the sales code.
  Tripletex's return for the same days is worked out from its postings by `theirVatRows()` (never counting its own VAT postings) and
  compared code by code; reading Tripletex never writes there. Nothing is filed: sending through Skatteetaten waits for the store's own
  sign-in with them.

## SAF-T Financial (B5, D497, `src/lib/saft.ts`, `src/server/saft.ts`)

- **SAF-T Financial (B5, D497, `src/lib/saft.ts`, `src/server/saft.ts`)**: a year of the open book as Skatteetaten's file is only
  `saftXml()`, which writes exactly what was validated against Skatteetaten's schemas v1.30 and v1.40 (`src/data/saft/saft-sample.xml`, a
  unit test holds them equal; change the file only after validating it again, `WRITE_SAFT_SAMPLE=1` writes the sample). Each account reports
  under the business statement's code `groupingOf()` gives (`NO_GROUPING_RANGES`, covering 1000 to 8999; a change there is an accountant's
  question, and the Books screen shows every account's code). Balances are `saftBalances()`'s (a profit and loss account starts each year at
  nought; an earlier year's uncarried result is on 2050), a customer's or supplier's `partyBalances()`'s; a line on 1500–1529 names its client
  (the shop's buyers as `NETTBUTIKK`), one on 2400–2459 its bill's supplier, a reversal by the entry it reverses. The file is for the books'
  organisation number, else the store's, and none is offered without one. A download is a route (`/settings/books/saft/[year]`), never a new
  page, and is audited (`work.ledger_saft_downloaded`).

## Bank statements in the books (B4, D486, `src/lib/bank-statement.ts`, `src/lib/xml-read.ts`, `src/server/bank-statements.ts`)

- **Bank statements in the books (B4, D486, `src/lib/bank-statement.ts`, `src/lib/xml-read.ts`, `src/server/bank-statements.ts`)**: the
  owner uploads the bank's statement on Settings → Books (owner only, at most 3 MB, the admin form's 4 MB request in mind): ISO 20022
  camt.053, or a netbank's CSV whose columns are found by their names (`CSV_COLUMNS`). A file is read whole or refused whole
  (`readStatement()`): never in part, never in another currency than the book's. XML is read only by `parseXml()`, which reads no DTD and
  expands no entity but XML's five and character references; never parse a file people upload with anything else. Only booked entries
  (`BOOK`) are read. A line is kept once per book and account (`commerce.bank_lines`, unique on its key: the bank's own reference, else what
  the line says and how many identical lines came before it in the file), so an upload twice or two statements that overlap add nothing.
  A line is matched to the books only by `matchBankLines()`: one to one, the same amount to the øre on the bank's account (1920), at most
  `MATCH_DAYS` apart, nearest first, an entry that stands (neither reversed nor a reversal; a line matched to an entry later reversed is released by `matchBankStatement()`, also
  when the books' screen reverses it); a database index keeps an entry matched once.
  Matching runs at upload and again after the ledger's job posts (`matchAllBankStatements()`). Nothing is posted from a bank line, and
  nothing is sent to the bank. Each upload is audited (`work.bank_statement_imported`, counts only). A line of money in pays a Work
  invoice or a shop's order on terms only through `payInvoiceFromBank()` (`src/server/bank-payments.ts`, D487): recorded by `recordPayment()`
  or `recordTermsPaidOutside()` (bank transfer) as paid on the bank's day, never more than is outstanding, posted at once (`postWorkPaymentNow()`, `postShopPaymentNow()`) and matched to its line, audited
  (`work.bank_payment_recorded`). Which invoice a line pays is `matchInvoices()` alone (`src/lib/bank-invoices.ts`): only a `certain` match
  (the invoice's printed number in the line, exactly what is outstanding, no other number) is recorded without the owner, and only when
  the owner uploads the statement; every other is offered on the Books screen for one press. Never record a payment from the ledger's job.
  A line is settled when it has an entry (`entry_id`) or paid something the books hold no entry for (`payment_ref`, D495: a payment before
  the books opened, in the opening balance; cleared when the books open earlier and hold its day, D498); every reader of what waits or what may be
  offered asks both. A line dated before the books opened never waits for an entry and is shown apart (*Before your books opened*); the
  bank's balance is compared only from a statement ending on or after the opening day.
  The bank's own fees and interest (D488) are posted only through `postBankOwnLine()`, which posts `entryOfBankOwnLine()` (`src/lib/bank-own-lines.ts`:
  7770, 8050 or 8150 against 1920, no VAT, source `bank_line`) for a line `bankOwnKind()` names, with the owner's press; any other cost from a
  bank line waits for its receipt (B3), never posted from the line alone. A purchase from a bank line is posted only through
  `postPurchaseFromBank()` (`src/server/purchases.ts`, D490): `entryOfPurchase()` (`src/lib/purchases.ts`: the kind's account, the VAT
  worked out in code, SAF-T's input codes, never VAT back on entertainment) with its receipt kept first as the entry's voucher
  (`commerce.ledger_vouchers`, the private `documents` bucket, type by the file's first bytes, never changed or deleted); nothing is posted
  without a place to keep it. A voucher is read only through `readVoucher()`, for a member who may read the books.
  A service bought from abroad (D502, *Bought abroad*) is posted only by `reverseChargeLines()`: what was paid, in kroner from the
  bank, is all cost, and 25 % of it VAT due (2704) and deducted (2714) on code 86 (entertainment: code 87, the VAT kept as cost); never
  as a domestic purchase with input VAT, and a bill from abroad the same against 2400 (`supplier_invoices.reverse_charge`).
  A receipt is read by a model only through `readReceipt()` (`src/server/receipt-reading.ts`, D491) with the prompt `receiptPrompt()`
  writes and the answer `parseReceiptReading()` reads: it only fills the form's choices for the owner to post, and nothing it read is
  posted (the amount is the bank's, the VAT worked out in code).
  A supplier's invoice (D492) is posted only through `addBill()` (`src/server/supplier-invoices.ts`: `entryOfBill()` against 2400, its file
  kept first as the voucher) and paid only through `payBillFromBank()` (`entryOfBillPayment()`: exactly its amount, against the bank);
  `commerce.supplier_invoices` changes only by its payment, once, and is never deleted.
  A bill is read by a model only through `readBill()` (`src/server/bill-reading.ts`, D493): a PDF's text framed by `billPrompt()` (cleaned
  line by line), a photo through `seeing()`, the answer read by `parseBillReading()` into the form's fields only, never posted by itself.

## Subscriptions (D503, `src/lib/recurring-costs.ts`, `src/server/recurring-costs.ts`, `RecurringCostsCard`)

- **Subscriptions (D503, `src/lib/recurring-costs.ts`, `src/server/recurring-costs.ts`, `RecurringCostsCard`)**: a store's
  subscriptions are `commerce.recurring_costs`, the owner's own register on Settings → Books, written only by `saveRecurringCost()` and
  `endRecurringCost()` (owners, audited); nothing in it is posted. A bank line is known as a subscription's charge only by `chargeOf()`
  (its words as whole words, on a day it ran, the nearest usual amount), and is then offered as a purchase with what it was and its VAT
  filled (bought abroad, D502), still posted only by `postPurchaseFromBank()` with its receipt. What the subscriptions cost and which are
  late is only `recurringState()`; the charges offered to add are only `likelySubscriptions()` (three months or more, about once a month,
  steady amounts, seen within six weeks), so a transfer made many times a month is never one. The register is never copied to another store.

## Receipts by email (D504, `src/lib/books-inbox.ts`, `src/server/books-inbox.ts`, `BooksInboxCard`)

- **Receipts by email (D504, `src/lib/books-inbox.ts`, `src/server/books-inbox.ts`, `BooksInboxCard`)**: a mail to a
  store's books address (`books-{key}@`, `booksAddressOf()`) is a received email of purpose `books`, read only by `booksOne()` in
  `support-inbound.ts` and kept only by `keepInboxAttachments()`: PDFs and pictures by their first bytes, no larger than a voucher, never a
  picture inline in the mail, once per store, at most `INBOX_PER_DAY`; mail failing DMARC keeps nothing. A document is read only through
  `readInboxDocument()` (the store's own, its path checked), offered to a bank line only by `inboxMatches()`, and becomes a voucher only as
  the receipt of `postPurchaseFromBank()`, then `markInboxUsed()`; nothing is posted from a mail alone. `commerce.books_inbox` changes
  once (used or set aside) and is never deleted; since D957 a waiting document may also be tied once to an expense, a mailed copy take on
  a fetched invoice's vendor facts once, and a column a foreign key clears go to null (the `books_inbox_fixed` trigger). Fetched invoices
  (`source = 'vercel'`) enter only through `src/server/vendor-bills.ts` (`docs/rules/admin/commerce.md`, Receipts and vendors in Expenses).

## Budget and forecast (D505, `src/lib/budget.ts`, `src/server/budget.ts`, `BudgetCard`)

- **Budget and forecast (D505, `src/lib/budget.ts`, `src/server/budget.ts`, `BudgetCard`)**: a book's
  budget is `commerce.ledger_budgets` (twelve amounts per result account and year, positive, as the profit and loss shows them), written
  only by `saveBudget()` (owners, audited; all nought removes it). What a year looks like is only `budgetView()`: actuals from the ledger by
  `actualRows()`, the forecast from the budget, else the register's subscriptions (`subscriptionMonths()`, the cost as the books post it),
  else the months so far; arithmetic in code, never in the page. Nothing in a budget is posted.

## The year-end (D506, `src/lib/year-end.ts`, `src/server/year-end.ts`, `YearEndCard`)

- **The year-end (D506, `src/lib/year-end.ts`, `src/server/year-end.ts`, `YearEndCard`)**: a year is
  closed only by `closeYear()` (owners, audited): once it is over and `readyToClose()` (nothing waiting, the year's bank lines in the books,
  the bank's balance on a statement covering its last day agreeing), its result goes to equity by `closingEntryOf()` (8960 against 2050 on
  31 December, the source `year_end/{year}`, posted once) and the book is locked through that day. It is reopened only by `reopenYear()`
  (the lock back to the year before, the closing entry reversed). The business specification is only `businessSpecOf()` over the year's
  trial balance and the SAF-T grouping codes (`groupingOf()`); a new code or category is a change to `no-grouping.json` and its sets there.

## Kaizena Flow's own money in the books (C3 step 2, D508, `src/lib/platform-books.ts`, `src/server/platform-books.ts`)

- **Kaizena Flow's own money in the books (C3 step 2, D508, `src/lib/platform-books.ts`, `src/server/platform-books.ts`)**: Kaizena
  Flow's money is posted only into the books of the store `platform_settings.books_store_id` names (one with open books, chosen by a
  platform admin with `setPlatformBooks()`, audited `platform.books_store_set`), and only by `postPlatformMoney()` (the dispatcher's
  `platformBooks` job and *Post now* on Plans → Analytics). Only live sales and payouts (D507's `platform_sales`, `platform_payouts`) are
  posted, never test ones, nor any dated before the book opened. Their entries are only those `entryOfPlatformSale()`,
  `entryOfPlatformCredit()` and `entryOfPlatformPayout()` make: a sale gross to the Stripe balance (1579) against 3000 and 2700 with code
  3 where it carried VAT, else 3200 with code 52, on its day in Oslo, in the book's currency (a sale in another currency waits until
  `settlePlatformSale()` has read what its balance transaction settled in the book's currency); its credited share turned on the day it is
  posted (a changed share reversed before the new one is posted, and none posted while that reversal fails); a payout as the bank and
  Stripe's fees (7770) against 1579, as a store's (D290). Each is posted once by its source (`platform_sale/{id}`,
  `platform_credit/{id}:{credited}`, `platform_payout/{id}`). Kaizena Flow's own payouts are read only by `readPlatformPayouts()`
  (`src/server/platform-payouts.ts`, D509), in each mode, a paid one's lines once (each tied to its sale by its payment intent, the
  payout's fee their sum); a payout is posted only once its lines are read and complete (a manual one at once), and whether it adds up is
  only `reconcilePlatformPayout()` (a store's `reconcilePayout()`, a sale where a store has an order).

## Accountants (B6, D512, `src/lib/books-clients.ts`, `src/server/books-clients.ts`, `ROLE_TEMPLATES.accountant`)

- **Accountants (B6, D512, `src/lib/books-clients.ts`, `src/server/books-clients.ts`, `ROLE_TEMPLATES.accountant`)**: the store's books are
  an area of their own (`books:read`, `books:write`; Settings → Books and every route under it), never Settings'. Reading them is every
  admin's by default (`ADMIN_DEFAULT`); changing them is the owner's and a role's that grants it (the Accountant's: `books:write` with
  orders, customers and analytics to read). Opening the books, opening them earlier and their opening balance stay the owner's. A lock is
  moved only by `lockLedgerThrough()` and the year-end's `setLock()`: one set by a member who keeps the books without owning the store
  (`locksAsAccountant()`) is held (`ledger_books.lock_held`), so the owner may lock further but never move it back, open it or reopen a
  year in it; only such a member does. An accountant's clients (Your account → Books, shown by `showsClients()`) are read only by
  `booksClients()`: counts and the VAT term to report (`vatToReport()`), never a document.

## The threshold watch (D514, `src/lib/turnover-watch.ts`, `src/server/turnover-watch.ts`, `TurnoverWatchCard`)

- **The threshold watch (D514, `src/lib/turnover-watch.ts`, `src/server/turnover-watch.ts`, `TurnoverWatchCard`)**: a store's turnover over
  twelve months is read only by `turnoverOf()` (the income accounts, class 3, net), and what is said about it only by `watchThresholds()`:
  the country pack's legal thresholds (`NO_THRESHOLDS`, an AS's only for `isLimitedCompany()`) and the owner's own
  (`commerce.turnover_thresholds`), near from `NEAR_SHARE` and passed (a legal one only in the month after). The home, the checkup's
  `turnover` finding and the Books card word it with `watchText()`; a threshold of one's own is added and taken away only through
  `addOwnThreshold()` and `removeOwnThreshold()`, by a member with `books:write`.

## eBay as a sales channel (D555, `src/lib/ebay.ts`, `src/server/ebay.ts`, `/admin/{store}/integrations/ebay`)

- **eBay as a sales channel (D555, `src/lib/ebay.ts`, `src/server/ebay.ts`, `/admin/{store}/integrations/ebay`)**: a marketplace
  connection is a row of `commerce.marketplace_connections`, written only by `src/server/ebay.ts` with every action the owner's
  (D41); its grant is encrypted with `SETTINGS_ENCRYPTION_KEY` and never leaves the module. Every call to eBay goes through
  `ebayCall()` with an injectable `fetch` (the tests' stand-in), and what is sent follows eBay's published OpenAPI documents
  (`src/lib/ebay.ts`). A listing's price is the store's own for a market in the marketplace's currency, its quantity the store's
  own stock; an eBay order draws stock from own locations with a stock context and is never a shop order (eBay takes the payment
  and gives the receipt). Another marketplace gets its own module beside it and its own `channel` value.

## A PIM: inRiver (D925, `docs/pim-inriver.md`, `src/lib/field-mapping.ts`, `src/lib/inriver.ts`, `src/server/inriver.ts`, `/admin/{store}/integrations/inriver`)

- **A PIM: inRiver (D925, `docs/pim-inriver.md`, `src/lib/field-mapping.ts`, `src/lib/inriver.ts`, `src/server/inriver.ts`,
  `/admin/{store}/integrations/inriver`)**: a store's connection is its one row of `commerce.pim_connections`, written only by
  `src/server/inriver.ts` with every action the owner's (D41, `storeAction()` with `owner`); the key is encrypted with
  `SETTINGS_ENCRYPTION_KEY` and decrypted only by `inriverCredential()`, never to a page, a log or the audit log. inRiver is called only
  through `src/server/inriver-client.ts`: a host matching `INRIVER_HOST_PATTERN` (the table's check holds the same), a path of
  `INRIVER_PATHS`, a timeout, no redirect, failures as classified values; it only reads, and a refused key pauses the connection. What is
  read becomes the mapping engine's neutral source (`src/lib/inriver.ts`); what is not confirmed about inRiver's API is one function there
  each, settled by spike S1. A mapping is proposed by code (`proposeMapping()`), never with a price, kept only after `checkMapping()`
  passes against the model and the store as they are, and a sync writes products only through the product import (D165, step 4), never a
  writer of its own; a store-owned field, a kept version, a language the source lacks or a value code cannot read leaves its column out
  (`MappedBatch`). The model's question for what code cannot place (`targetChoices()`, `parseModelAnswer()`) ships with its prompt's
  `UNTRUSTED_TEXT`, a version (`pim`) and an eval case (`pim-fields`); it is asked once per connection, and the proposal is kept as a
  draft in `setup`, so a page load never asks again. *Bring my products* (`src/server/inriver-copy.ts`, the only writer of
  `pim_connections.copy` and `commerce.pim_links`) writes no product itself: each batch is the import's own file, registered, checked and
  applied one at a time as the owner, new products as drafts, moved on by the page's ticks under a lease; a link records which store
  product each PIM product became, a product deleted in the store keeps its link with no product and is never brought back. The scheduled
  sync (`syncDueInriver()`, the dispatcher's `inriver`) runs only as the owner who connected it, checked each time, and gives the import
  only what changed (the link's content hash); a product that left the channel is marked `gone_at`, never deleted, and archived only at
  the owner's *Archive them*, through the import. *Keep my version* (`keepInriverField()`, `products:write`) is the per-product list in
  `pim_links.overrides`, part of the content hash; the SKU is never one of them. The copy registers a file only while no product import is
  open, and cancels a job whose apply was refused. Tested against
  `fakeInriver()`; nothing in CI calls inRiver. Store-only: Kaizena Flow has no catalogue a PIM feeds.

## Canva (D898, `docs/design-tools.md` C1, `src/lib/canva.ts`, `src/server/canva.ts`, `src/server/canva-route.ts`, `CanvaPanel`/`EditInCanva` in `src/components/admin/canva-media.tsx`)

- **Canva (D898, `docs/design-tools.md` C1, `src/lib/canva.ts`, `src/server/canva.ts`, `src/server/canva-route.ts`)**: a person's own Canva,
  not a store's (Canva's edit links work only for the Canva user who owns the design): `commerce.design_connections`, one per account and
  `provider`, written only by `canva.ts` (and deleted by `account-erasure.ts`), connected by anyone signed in (a plain form posted to `/api/integrations/canva/connect`, and `/disconnect`, never a server action, from a
  media library, a store's Integrations → Canva or Account → Connected apps) and used in a library only where the person may change its
  pictures (`website:write`, or a platform admin's `website` for Kaizena Flow's). Off without `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET`
  (`canvaApp()`, `canvaOffered()`). Connect is Canva's authorization code with PKCE (S256) and only `CANVA_SCOPES`; the state, the person and
  the `back` page (an admin path, `safeBack()`) travel sealed in `kaizen_canva` on `/api/integrations/canva` only, and the callback refuses
  unless the person signed in now is the one who pressed. Tokens are kept encrypted, never logged or audited, and refreshed only inside
  `canvaAccess()`'s transaction that locks the row (Canva's refresh tokens work once); a refusal keeps the row with its `problem` and the
  admin asks the person to connect again. Every call to Canva goes through `canvaCall()` with an injectable `fetch`. *Edit in Canva* reads
  the picture's own file by its row (never an address), sends it as a PNG asset, makes a design of its size (`designSize()`) and keeps
  `commerce.design_edits` with the correlation only as its SHA-256; the browser goes to the edit link with `correlation_state`. Canva's
  *Return* (`/api/integrations/canva/return`) is believed only through `readCanvaReturn()`: Ed25519 (`EdDSA`) against Canva's keys, our client
  id, type `rti`, not over, and Canva's user the one whose connection made the edit; the design is then brought back by the library
  (`bringBackFromCanva()`, the person's own edit only). Whatever comes from Canva (an edited copy or an import) is exported as PNG, read only
  from `isCanvaFile()` hosts, shrunk by `shrinkPicture()`, counted by `storageRefusal()` and kept by `storePicture()` as a **new** item with
  `made_by = 'canva'` (an edit names `edited_from`); the original is never overwritten. Thumbnails in *Import from Canva* go through
  `/api/integrations/canva/thumbnail`, which reads only addresses this server signed (`thumbnailAddress()`) from Canva's file hosts. Only
  what the person presses leaves: never a customer's data. A new tool is a `provider` in both tables' checks with its own module beside
  this one, through the same tables (`docs/design-tools.md` sections 3 and 4).
- **Picture fields (C2, `canva-field.tsx`, `canvaForField()`; how: `docs/design-tools.md`)**: the builder's (library route, `website:write`)
  and product photos (`/products/canva`, `products:write`, edit and bring only). The picture is found by address among the site's own
  rows, never fetched from it; `CANVA_BACK` shows nothing of the edit, it only names its id to this site's tabs. Words: the `canvaField` cut.
  A social post's picture (C3, `canva-posts.ts`, `/social/canva`, `marketing:write`) reopens the person's earlier design of the post, else
  sends its picture; brought back, the copy is the post's (`social_posts.picture_media_id`).

## Figma (D898 F1 to F3, `figma-plugin/`, `src/server/plugin-sign-in.ts`, `src/lib/figma-capture.ts`, `src/server/figma-import.ts`, `src/lib/figma-look.ts`)

- **Figma (D898 F1 and F2)**: the Kaizena Flow plugin signs in without a redirect: `/api/plugin/sign-in` and `/poll` (any origin, no
  cookie, budgets `plugin_sign_in` failing closed and `plugin_poll`) and the owner's approval at `/admin/account/plugin` (a plain form to
  `/api/plugin/approve`, `sameSite()`, the store's owner). `commerce.plugin_sign_ins` is written only by `plugin-sign-in.ts`: the plugin's
  secret only as its SHA-256, ten minutes, the token made by `makeApiToken()` (named *Figma plugin*, `PLUGIN_SCOPES`) kept encrypted until the
  plugin takes it once; signing in again revokes the person's earlier one. The plugin then calls the Admin API, which answers any origin
  (bearer tokens only): pictures through `media.upload` and `media.create`, the frame through `pages.import`, which only builds a draft
  (`importFigmaPage()`: the frame checked by `figmaFrame`, pictures only the store's own library images by id, typefaces by
  `installFamily()`, `buildReplica()` and the editor's `savePage()`); nothing is published. The file's colours and text styles go
  through `themes.import` (F3, `importFigmaLook()`): a look made only by `lookFromFigma()` (colours found by their names, both palettes
  through `designedTheme()`, `themeWarnings()` held to none) and kept only by `addOwnLook()` or, for the plugin's own look while it is
  not live, `saveInstallLook()`; nothing makes it live but the owner. The plugin's files are plain JavaScript with no build; its id
  comes from the owner's Figma account.
