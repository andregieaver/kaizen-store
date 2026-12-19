# The platform has what stores have

The owner, 6 November 2026: *anything developed for store owners or stores must be developed for the platform and the main store as
well.* Kaizena Flow's own site and store are run from the platform admin (`/admin/platform`); its rows are `store_id is null` or
`platform_*` tables. The rule is in `CLAUDE.md` (Conventions). This file is its list: what a store's admin has, and whether the
platform has it. Tick a row (move it to *Built for both*) in the change that brings it.

**How the gap closes:** [`platform-parity-plan.md`](platform-parity-plan.md) (chosen 6 November 2026, D466; steps 1 to 5 built: Kaizena Flow's store exists, its owners and applicants are its customers (D467), and it serves kaizenaflow.com (D484, on)):
Kaizena Flow's site and its customers move into a store of its own, which gets every store page for a website by itself (*Store*, with
the plan's step), and the platform console gets what is about running the business (*Console*, C1 to C6).

Read page by page on 6 November 2026: every page in a store's sections (`src/lib/store-nav.ts`) against the platform's
(`src/lib/platform-nav.ts`), the tables behind each and the server code that reads them.

## Missing or partial on the platform, and it applies

5 rows (the TV board, D1014, built for both by D1017; read again 9 November 2026, after the site switch, D484; Kaizena Flow's money in the books and its payouts, D508, D509; the team's roles, D510; the home's figures, targets and briefing, D513; its own endpoints and *Add to Slack*, D515; workflows on its events, D516; its own API, D518; its owners by the month they joined and by channel, D522; sign-ups and first paid plans as ad conversions, D523; timed plan prices, D524;
Kaizena Flow's own site's alerts on the home and in the briefing, D757).

### Website

Nothing left: kaizenaflow.com is served from Kaizena Flow's store since the switch (D484, on in production), so every page of a store's
Website section is the site's (see *Built for both*).

| Store page | Kaizena Flow today | Comes by |
|---|---|---|
| A showroom added by the AI manager (D1066) | Pages without a store (`store_id is null`) hang a chosen store's works, added in the builder only | A `store` argument for the platform's `edit_page`, if wanted |

### Marketing

Nothing left: Kaizena Flow's sign-ups and paid plans go to the ad platforms as conversions (D523), its plans have timed prices (D524),
and a button on its site claims a plan's code through sign-up (D934; see *Built for both*).

### Analytics

| Store page | Kaizena Flow today | Comes by |
|---|---|---|
| Reports | None | Console, C2 (later) |

### Customers

| Store page | Kaizena Flow today | Comes by |
|---|---|---|
| Custom fields | On Kaizena Flow's customers through its store (D467); none on stores themselves | Console (fields on stores) |

### Settings

| Store page | Kaizena Flow today | Comes by |
|---|---|---|
| E-invoices (EHF, D463) | Kaizena Flow's plan invoices are Stripe's and go by email; from 1 January 2027 an owner's business registered in ELMA is owed EHF, which needs Kaizena Flow's own documents sent through B1's sender. The sender is connected (Recommand, D1042) and sends for Kaizena Flow's business once it is registered there; the plan invoices' EHF copies are its next step | Console, C3, with the books |
| The language a visitor sees first (D479) | Kaizena Flow's site suggests a visitor's language and never sends them to it (D312); no choice of rule. The switcher's look (by name, code or flag, side by side, one under another or a list, by screen size) is built for both | Console: the same rule on `platform_settings`, read by the proxy at `/` (next of D479) |

### Home

Nothing left: the platform home shows this month's revenue and sales, what needs a look and the targets, and sends the morning briefing
(D513; see *Built for both*).

## Built for both

| Feature | Store | Platform |
|---|---|---|
| Pages, blog (one), content types, media, menus, headers, footers, fonts, design | Website | Website (a twin: `platform_theme_installs`, `platform_page_roles`) |
| Templates, themes | Website, Design | Themes, Templates |
| A theme's style guide and its tokens to download (D976) | Website → Design, *Style guide* | Website → Design, *Style guide* (the site's live theme) |
| The builder's precision tools (D977): Measure, Alt's distances, the arrow keys, choosing several to align, the page's weight in Checks | Website → the page builder | Kaizena Flow's page builder |
| Layers (D978): the page as a tree to choose, move, name and hide its parts | Website → the page builder, *Layers* | Kaizena Flow's page builder, *Layers* |
| Copy, cut and paste parts (D980): Ctrl or ⌘ + C, X, V, D, Delete and Esc on the canvas, *Copy* and *Paste after it* in a part's menu | Website → the page builder | Kaizena Flow's page builder |
| Edit together (D982): Shift + click parts of one kind, *Edit together*, and each change in the first's settings is made to them all | Website → the page builder | Kaizena Flow's page builder |
| Snapping and smart guides (D983): with Measure on, a part dragged by its move handle snaps to the edges and middles around it | Website → the page builder | Kaizena Flow's page builder |
| A spacing scale (D984): None and XS to XXL for the space inside a part, above and below it, and between a row's columns | Website → the page builder, a part's *Spacing* | Kaizena Flow's page builder, a part's *Spacing* |
| A scroll scrubber (D985): a slider under the Motion tab's scroll sample shows the effect at any moment, on the canvas too with Preview motion on | Website → the page builder, a part's *Motion* | Kaizena Flow's page builder, a part's *Motion* |
| A locked layout (D986): a page whose layout is locked is edited in its words, pictures and links only by who may not lock it; the server holds every save to it | Website → a page's settings, *Who may change it* (`settings:write` locks) | Kaizena Flow's page settings, *Who may change it* (the platform's owners lock) |
| Editing a page together (D987): who else has the page open, and a save over a newer version refused with the way to load it or save over it | Website → any page in the builder | Kaizena Flow's own pages in the builder (`/admin/platform/pages`) |
| Editing a page together, live (D989): faces, each person's open part outlined and held for them, changes streamed as made, undo of one's own | Website → any page in the builder | Kaizena Flow's own pages in the builder (`/admin/platform/pages`) |
| Comments on a page (D975): the team's in the page builder, a client's through the page's preview link | Website → the page builder, *Share* | Kaizena Flow's page builder: the team's; a client's on its store's pages (D484), as its own pages (no store) have no preview links yet |
| A day live on a TV, paired by its code or opened from a link, in five looks (D1014, D1017, D1020, D1023) | Analytics › TV board: sales, buying steps, orders, list and campaigns; without a shop, visitors, leads, deals or courses | Plans › TV board: plan sales against the target, visit to paying store, plans, list and sign-ups by channel; also the house store's Analytics › TV board |
| Canva in the media library: *Edit in Canva*, *Import from Canva* (D898; a person's own Canva, used in every library they work in) | Website → Media, Integrations → Canva | Website → Media, Account → Connected apps |
| *Edit in Canva* on picture fields (D898 C2): the page builder's, and a product's photos (Kaizena Flow sells plans: no product editor) | The page builder, Products → a product | Kaizena Flow's page builder |
| *Send to my store* from Figma (D898 F1, F2): a frame as a draft page, its pictures in the library | Account → Connect Figma, then the page builder | Kaizena Flow's site is its house store's: its owner connects the plugin to that store |
| A look from a Figma file (D898 F3): its colours, typefaces and text styles as a look in the theme library, never live | Figma, *Send colours and type*, then Design settings → Themes | Kaizena Flow's site runs from its house store: the look is in that store's theme library |
| The AI manager and autopilot | AI manager | Settings → AI manager |
| AI settings: the provider and models, and how long AI manager conversations are kept (D391; Kaizena Flow's own since D945, and it has more than a store: the pause, web search, prices, the eval) | Settings → AI | AI |
| Locked content (D974, D979, D988, D990, D992, D993, `docs/locked-content.md`): a page or article locked past a line, open to who gives their email (a customer of the site's store; on Kaizena Flow's, of its house store or the admin), to members with a plan or a company's, a few free a month, or by a gift link; its results; the AI manager's lock | The page builder → *Who may read it*; Pages and Articles; the AI manager | Kaizena Flow's, the same (it sells no pages; a plan counts a team) |
| Guide (D909): the welcome spotlight, beacons on a section's first visits, hints in empty pages, and the Guide panel | The rail's foot, the phone's menu | The same, with the platform's sections as its places |
| Support desk and chat assistant | Support | Support (a store's handoff requests do not apply: Kaizena Flow's AI never acts on a store, `docs/support.md` 2.8) |
| Speed | Analytics → Speed | Usage and limits → speed (`own_speed_samples`) |
| SEO, cookies, Google reviews, emails, languages | Settings | Settings |
| The language switcher's look by screen size (D479) | Header and footer, *Languages* | Header and footer, *Languages* |
| Legal pages | Settings → Legal pages | Pages → *Write the legal pages* (terms, privacy, DPA, D408) |
| Social posts (D870 C1b) | Marketing → Social posts, from a product, a page or a topic | Kaizena Flow's store, Marketing → Social posts: from a page of kaizenaflow.com or a topic (it sells no products) |
| Facebook Page figures (D870 S1.2b) | Marketing → Social posts, the Facebook card | Kaizena Flow's store, Marketing → Social posts, the same card (its own Page) |
| Payments | Settings → Payments (Stripe Connect) | Settings → Stripe (Stripe Billing) |
| A part shown by a cart left for some hours (D932: *Cart untouched (hours)*, at least or at most so many hours) | The page builder, Display | kaizenaflow.com is its house store's pages, which offer it; the platform's own pages (`KAIZEN_FACTS`) have no cart, so they do not |
| A part shown by a first visit (D933: *First visit*, yes or no, under preference consent) | The page builder, Display | Kaizena Flow's own pages (`KAIZEN_FACTS`) with their own cookie and consent; kaizenaflow.com, its house store's pages, as every store |
| A button that claims a discount code (D932, D934) | The page builder, a button's *Discount*: one of the store's codes, put on the cart | A plan's code (Plans → Discounts), in the house store's builder and the platform's own: `/sign-up?code=` carries it through sign-up, the request keeps it, and the new store has it saved for its first plan (D934) |
| Referrals and affiliates | Affiliates | Plans → Referrals (creators: referrers with a commission) |
| Abandoned checkout reminders | Cart reminders | Plans → Reminders |
| Discount codes | Discounts | Plans → Discounts |
| Activity log | Activity | Settings → Activity log |
| Apps and AI assistants (D439, D441) | Settings → Apps and API | Settings → AI assistants and apps, App listings |
| Zapier, Make and Slack (D41, D101; the platform's D465) | Integrations | Settings → Integrations: Kaizena Flow's own events (a store requested, made or opened, a plan started, changed, cancelled or not paid, a notice of illegal content) |
| Own endpoints and *Add to Slack* (D354, D101; the platform's D515) | Integrations | Settings → Integrations: Kaizena Flow's events, signed, to its own endpoints; its Slack channel picked in Slack |
| Customers' cohorts and lifetime value, channels and cost per customer (D152; the platform's D522) | Analytics → Customers, Marketing | Plans → Analytics: owners by the month they joined with what they paid for plans; new owners by the channel of their first visit against the spend entered, with the cost per store made and per paying owner |
| Ads and conversions: server-side conversion events (D303; the platform's D523) | Marketing → Ads and conversions | Kaizena Flow's store's tags and conversions on kaizenaflow.com's pages (D484); a sign-up made with marketing consent and the first plan its store paid sent as conversions through the platforms connected to Kaizena Flow's store, counted on Plans → Analytics (D523) |
| A form's enquiries and email sign-ups as ad conversions (D1027) | Marketing → Ads and conversions | Kaizena Flow's store: the forms on kaizenaflow.com's pages send on its own connections, beside its sign-ups and plans (D523) |
| Campaigns: a timed price without a code (D114; the platform's D524) | Sales → Campaigns | Platform → Discounts, *New campaign*: a percentage or an amount off for the first payment, some months or always, on chosen plans, from a start to an end, one at a time; taken off a plan chosen while it runs without a code and shown on the plans pages and owners' Billing (D524) |
| The Admin API (D355; the platform's D518) | Settings → Apps and API | Settings → Integrations → API: a read-only API of its stores, plans, requests and figures for its own tools |
| The AI tunes prices (D309, D605; the platform's D854) | The autopilot changes product prices under its catalogue level, within its largest price change and lowest margin | Plans → AI and prices: off, suggests (each waits for a yes) or on its own within a range of the price a person last set, for plan, extension and bundle prices; every change kept with its reasons |
| Workflows (D356; the platform's D516) | Settings → Workflows | Settings → Workflows, on Kaizena Flow's events: email its owners, post in its Slack, send to its endpoint. The site's own events (a form sent, a page published) are its store's |
| Customers, with leads, notes, tags, timeline, import and export | Customers | Kaizena Flow's store (D466, D467): every owner and applicant, linked from Platform → Customers |
| The subscriber list, segments, broadcasts, email automations (D295 to D298) | Marketing | Kaizena Flow's store: its own pages' newsletter keeps who asks (D467); the platform's tags (plan, trial, overdue) for segments |
| Deals (D464) | Customers → Deals | Kaizena Flow's store: a Sign-ups pipeline, a deal per application, won when its plan is paid (D467) |
| Projects and checklists (D903, D904) | Projects | Kaizena Flow's store, as its customers and deals are (D466, D467): its team's projects and checklists, the AI manager's Projects tools and the pairs with its deals and support; Settings → *Projects* in the platform admin opens them there (`docs/projects.md` P7.1) |
| Courses (D995) | Courses | Kaizena Flow's store, serving kaizenaflow.com's `/courses` (D484): the academy's courses, learners, locks and *Students* (D998), written, read aloud, as slides and presented, in its sitemap and llms.txt (D1000-D1004), with sections, timed lessons, quizzes and certificates (D1015-D1019); Website → *Courses* in the platform admin opens them (`docs/courses.md` 5). Paid courses stay store-only: Kaizena Flow sells plans through Stripe, not passes (D998) |
| Privacy requests (D162) | Customers → Privacy requests | Kaizena Flow's store, its erasure blanking the person's applications too (D467) |
| A store's record of processing, with how long each kind is kept in its country (D1034) | Customers → Privacy requests → *Record of processing* | Platform → Record of processing (Kaizena Flow's own as controller, both printed or saved as PDF), and Kaizena Flow's store's own record as any store's |
| Subscriptions analytics (for Kaizena Flow: its plans) | Analytics → Subscriptions | Plans → Analytics (D470): monthly revenue, paying, late, trying and leaving stores, each plan, how revenue moved, and the way from asking to paying |
| Blogs (several, with authors) and their comments | Website → Blogs | Kaizena Flow's store, serving kaizenaflow.com (D484) |
| Redirects and the 404 report | Website → Redirects | Kaizena Flow's store: the site's missing addresses are recorded and can be sent on (D484) |
| Staging, and translating the whole site | Website | Kaizena Flow's store (D484) |
| A/B tests of pages | Marketing → A/B tests | Kaizena Flow's store, on the site's pages (D484), with sign-ups to Kaizena Flow as a goal only it has (D712) |
| The autopilot tests its page changes first (E4.1, D729) | Autopilot → Settings, *Test my page changes first* | Kaizena Flow's store's autopilot, on the site's pages (D484), by the same path, tested on its sign-ups per visit and only once page speed was watched too (E5.3, D757); Kaizena Flow's own Autopilot lists those tests and leads to the switch, and both can aim a goal at sign-ups per visit; a website store, its enquiries per visit (D1032) |
| Traffic and visits | Analytics → Traffic | Kaizena Flow's store: visits on kaizenaflow.com are counted (D484) |
| Which companies visited (D890) and Find companies (D893) | Analytics → Companies, Analytics → Settings; Customers → Find companies: the paid Company insight extension (D1031), its lookups through Kaizena Flow's Leadfeeder connection | Kaizena Flow's store: the companies whose networks visited kaizenaflow.com, and Find companies (built platform first, opened to stores by D1031) |
| The market check (D900 M1 to M3, D905) | Analytics → Markets: countries side by side, findings by code and their SWOT, *Make a plan*; rivals the owner adds, watched, their offers, sites' changes, service prices, search places and speed | Kaizena Flow's store, the same page: visits, searches and names by country, no orders or prices (it sells plans); rivals and their sites (D905). Sign-ups by country (M1b) parked; other platforms' prices beside its plans (M4) |
| Company facts from Brønnøysund and the bankruptcy watch (D891) | Customers → Companies → a company: the register's card, a Home item and an email when a company on payment terms is flagged | Stores → a store: its own business's card; the home and the morning briefing say when stores' businesses are flagged |
| Heatmaps and recordings of visits (D656) | Analytics → Heatmaps, Recordings; Analytics → Settings | Kaizena Flow's store: kaizenaflow.com is served from it (`site_from_store` on, read 16 November 2026), so its heatmaps and recordings are the site's; recordings run there while the platform's hold is closed for other stores. Usage and limits shows each store's count and holds the switch; platform admins never watch a store's recordings |
| The data protection officer (D763) | Your account (for all the account's stores); Settings → Company (a store's own) | Platform → Pages, beside the legal pages: the platform account's officer, named on Kaizena Flow's privacy notice |
| Company details, private mode, the accessibility statement | Settings | Kaizena Flow's store (D466, D484; private mode stays off while the store serves the site) |
| Finance and VAT (D161, D496) | Analytics → Finance, VAT; Settings → Books | Plans → Analytics: what Kaizena Flow sold by month with its VAT (D507), posted into the books of the business behind it with codes 3 and 52 (D508), so in that business's VAT return and accounts, Stripe's fees with each payout |
| Accounting (our ledger; Tripletex and Fiken compare with it) | Settings → Books | Plans → Analytics, *In the books* (D508): Kaizena Flow's sales, credit notes and Stripe payouts posted into the books the platform names (Human Web's) |
| Payouts (D290) | Analytics → Payouts | Plans → Analytics, *Payouts* (D509): Kaizena Flow's own Stripe payouts, live and test apart, each with Stripe's fees, the sales it carried line by line and whether it adds up; posted to the books (D508) |
| Expenses: bank payments by category, a budget by month and year (of items if wished), regular costs, bills, a forecast and money left; a bank's file read without Books (D953, D954, D956) | Your account → Expenses, for each store the account owns, and its heads-ups on Home | The store whose books hold Kaizena Flow's money (D508, Human Web's): its Expenses sorts, budgets and forecasts Kaizena Flow's costs, and Plans → Analytics sets them against Kaizena Flow's sales month by month (D954) |
| Expenses: receipts on their payments, forwarded to the books address or fetched from Vercel, and Vercel's and the Claude API's spend so far (D957) | Your account → Expenses → Receipts, for each store the account owns | The store whose books hold Kaizena Flow's money (D508): its Receipts connects Kaizena Flow's own Vercel team and Anthropic Admin key, and its books address takes Supabase's and claude.ai's invoices by email |
| Team, roles and permissions (D158) | Settings → Team; a page's area named on its nav item (D851) | Settings → Team (D471, D510): owners, and Support, Content, Finance and Read-only, each reading everything and changing its own part, and working in Kaizena Flow's store in the same role; a page's area named on its nav entry, never its tab (D851) |
| A person's own name and email (D836) | Your account (everyone in a store) | Your account (everyone on the platform's team); Platform → Customers corrects a person's name and sends a link to their new address, never setting it |
| Alerts from the site's own pages and domain (E4.2, D729; the platform's D757) | Home, Analytics → Overview, the briefing | Platform home and briefing: Kaizena Flow's store's visitors stuck, a page turned slow and a domain, by the store's own rules, with kaizenaflow.com itself watched daily (`platform_settings.domain_watch`) |
| Home and Overview: revenue, a comparison, alerts and the briefing (D348) | Home, Analytics → Overview | Platform home (D513): this month's recurring revenue and how it moved, paying and trying stores, sales against last month to the same day, sign-ups today, what the figures raise in the attention list, and the morning briefing by email (daily or weekly, to owners and finance) |
| A website's Overview: visitors, enquiries and sign-ups, and where they came from (D1026) | Analytics → Overview, with the shop off | Kaizena Flow's store: its Analytics → Overview, as every website's |
| A website's Marketing: ad spend against visitors and enquiries, what an enquiry costs per channel (D1027), and the way from visit to a won customer with what one costs (D1033) | Analytics → Marketing, with the shop off | Kaizena Flow's store: its Analytics → Marketing, as every website's; the platform admin's cost per new owner from its own spend (C2, D522) and its funnel from sign-up to paying on Plans analytics |
| A website's search of its pages and articles (D1027) | `/search` and the Search component, with the shop on or off: a shop's pages below its products | Kaizena Flow's store: kaizenaflow.com's `/search` and the Search component find its pages and articles, as every website's |
| Targets (Analytics settings) | Analytics → Settings | Plans → Analytics, *Targets* (D513): a month's recurring revenue, sales, paying and new stores, their progress on the home and in the briefing |
| Live (sign-ups today) | Analytics → Live | Kaizena Flow's store: its Analytics → Live, as every website's (D1026): visitors now and today, sign-ups and enquiries today and today's landing pages; the platform home for who asked for a store and opened one today (D513) |
| A list's search, views and filters, a hundred a page (D834; the platform's D847) | Customers, Products: one search bar, its views and filters in the same form, *Next 100* | Customers; Stores: by store, owner or domain, the store's state, plan and subscription, the pager keeping them |
| Basic and Advanced views, and a long sidebar in groups (D454; the platform's D884) | Every section's sidebar; the switch in the account menu and Your account (D938) | Every platform sidebar's everyday pages in Basic (24 of 57), Settings in six groups, the same switch, one choice per person across the levels; the owner's Account in three groups with its Basic |
| Where you are: the section above a page's title, one link marked in each list of the menu (D873) | Every page with a page header; the rail, sidebars and phone menu | The same frame: every platform page in a section (Plans, Support, Settings…), and the owner's level (Stores, Income, Expenses, Account) |
| The frame says less (D938): a top bar of three (the page finder, the AI manager with its microphone, the account menu), Basic view said in one line, Guide one item on the rail | Every store page | The same frame: Kaizena Flow's admin and the owner's level. *One store, one level* stays the store owner's: everyone in the platform's admin is on the team, so always has a second place |

## Store-only: cannot apply to Kaizena Flow

Kaizena Flow sells plans, premium themes and domains through Stripe Billing (D18, D35), not goods: it has no catalogue, stock, carts,
parcels or returns. So these stay store-only: products, inventory, orders, draft orders, deliveries, returns, the store's invoices and
credit notes, gift cards, reviews of products, price lists, customer groups and company accounts, wishlists, bookings, hosts,
subscription boxes, recommendations, product layouts, product feeds, the bonus program, creators, drop shipping and its suppliers (D550), the Ship goods switch (D1025: nothing to send), product passports (D554), marketplace channels such as eBay (D555), the Christmas calendar block (D928: a product behind each door, its day price a campaign),
a page sold one by one (D981: its lock sells a hidden product through Buy now; Kaizena Flow's own pages take the email and members keys), the first product's quick form, the *Demo* label and an empty Orders list's test order (D941: no products, stock, demo catalogue or checkout of goods), the Dream Factory, and a store's
setup, moving in, closing and billing (the platform is what bills). Analytics of products and inventory follow
them. Its own domain is set in Vercel (D240), not on a Domains page. Features and Countries are not store-only: Kaizena Flow's store
has both, as every store does, and a website's Overview, Live, Emails and Custom fields are its too (D1026).
