# Kaizena Flow's site map (9 December 2026)

The plan for making kaizenaflow.com one coherent body of pages in the front page's ink look, asked for by the owner on 9 December 2026:
review every published page (gaps, too much or irrelevant information, internal links, the header menu), rewrite the copy, replace the
pictures, give every page the front page's design with a touch of its own, then publish them all at once. Part 1 is this map; Part 2 makes
the pages as drafts (several at once, from the kit `ink.ts`); Part 3 publishes them with the new menu, footer and redirects.

What it rests on: the text of all 47 published pages, read on 9 December by six reviewers in parallel (their notes, with every claim to
check, stay in the session's scratchpad), the 10 unpublished drafts in the house store, and an inventory of what the product does today
(`docs/platform.md`, `docs/rules/`). The owner's decisions (9 December): legal pages get the design only; pages may merge or go when their
old address redirects; pictures are product screens drawn in the page (`appPreview`, as on the front page); only what the product does
today is said, checked against the code, and competitor claims that cannot be verified are dropped; reviews in batches.

## What we found

- **Thin doors, rich rooms.** The pages the menu sends people to are often the thinnest: *Move your store* (61 words) does not link to its two
  good guides, *Compare* (105 words) links to none of the six comparisons, *Domains* is a heading and a button that does nothing, *Ecosystem*
  (202 words) links to none of its parts. *Try the page builder*, the strongest invitation on the site, has no way in.
- **Gaps.** Shipped and sought, never or barely described: analytics and reports; orders, shipping, returns and payments; email marketing
  (and SMS); the social media manager; Work and Books; customers and CRM (the `/crm` page describes none of it); gift cards and reviews;
  trust (roles, two-step sign-in, the activity log, data in Dublin).
- **Repeats.** About us, Mission Statement and Investors tell the same story; the AI manager's pitch is on Home, Ecosystem and Store Manager;
  the ten selling and marketing pages share one template, half of each comparison is the same 753 words, bookings and appointments share
  a block word for word, refer-a-friend is on three pages.
- **Wrong or out of date.** *Point of Sale* describes a product that does not exist; drop shipping is labelled *coming* though it is built;
  *Get started fast*, Investors and the terms say *private beta* while sign-up makes a store at once, free for 14 days; Pricing's offer ends
  31 December; `/store-manager` links to `/dream-factory`, which is a 404; `/components` (gibberish) is live; four names for the AI.
- **The menu.** One *Explore* mega menu whose groups do not fit (*Sell anywhere* holds one page, *Marketing & Analytics* has no analytics
  page and holds Customer Care); six published pages are in no menu; *Switch* and *Move your store* open the same page. The footer has no
  Pricing, no Terms, Privacy or data processing agreement, no contact and no full address.
- **Live problem, fixed on the way.** The pricing page's comparison said *Not included* in all 348 cells: the plan comparison has 87
  features and 4 plans but no ticks (Platform, Plans, Features). The table is now left out until a plan includes something (`81d932e`).

## The header

`Product` (one mega menu) · `Pricing` · `Switch` · `Company` · `Docs` · button **Get started** (`/sign-up`)

| Product: Sell | Product: Build | Product: Grow | Product: Run |
|---|---|---|---|
| Online store `/selling-products` | Page builder `/page-builder` | Email marketing `/email-automation` | Support desk `/support-desk` |
| Subscriptions `/selling-subscriptions` | Themes `/themes` | Social media `/social-media` (new) | Customers and CRM `/crm` |
| Stays and rentals `/selling-bookings` | Integrations `/integrations` | Campaigns and ads `/campaigns` | Deals and contracts `/deals` |
| Appointments `/selling-appointments` | Custom extensions `/custom-extensions` | Discounts and offers `/discounts` | Projects `/projects` |
| Online courses `/online-courses` (new, shown once published) | | Loyalty and referrals `/bonus-program` | Work and Books `/work` |
| Drop shipping `/selling-drop-shipping` | | Affiliates `/affiliate-program` | Orders, payments and shipping `/orders-and-shipping` (new) |
| B2B and wholesale `/b2b-b2c` | | Analytics `/analytics` (new) | |
| Selling across Europe `/languages-and-currencies` | | | |

Beside the columns, one card: **The AI manager** (`/store-manager`): *It works across every part you have. You decide how far.* Under them,
one line: *New here? How to get started* (`/get-started-fast`) and *Try the builder, no account needed* (`/admin/try`).

`Switch`: Move your store `/move-your-store`, Move from Shopify, Move from WooCommerce, Compare platforms `/compare`.
`Company`: About Kaizena Flow `/about-us`, Investors `/investors`, The 100 Days Challenge `/the-100-days-challenge`.
`Docs`: docs.kaizenaflow.com. The columns are the front page's eight parts (Online store, Website, Support desk, Email automation, Social
media, Deals and contracts, Projects, Work) put where a shop owner looks for them: what you sell, what you build, how you grow, how you run.

## The pages

Rewrite: new copy and design, address kept. Merge: its content moves into the page named, its address redirects there. New: a page for a gap.
Draft: an unpublished page in the house store, made again in ink. Design only: the wording stays (legal).

| Page | Address | What happens | Its job, and its one signature touch |
|---|---|---|---|
| Home | `/` | Draft exists | Already in ink; its parts now link to the new pages (support desk, email, social media, deals, projects, work). |
| The AI manager | `/store-manager` | Rewrite, about 600 words | How it works and how the owner stays in charge (the three levels, what always waits, the AI a plan includes). Touch: a side panel plays one scripted exchange to an Approve card, with a level switch beside it. |
| Online store | `/selling-products` | Rewrite; gift cards and reviews join | Products, variants, stock in several places, digital downloads, gift cards, reviews. Touch: one product window that switches between hardback (stock by place, a shipping quote) and e-book (a download link). |
| Subscriptions | `/selling-subscriptions` | Rewrite | Boxes, selling plans, skip and pause, access to your own app. Touch: a box timeline: the list fills, the cutoff runs down, it becomes an order. |
| Stays and rentals | `/selling-bookings` | Rewrite; renamed | Nights, seasons, cleaning fees, the calendar shared with Airbnb. Touch: a month calendar for one cabin, seasons tinting the nights. |
| Appointments | `/selling-appointments` | Rewrite; shares one payments block with stays | Staff, services, deposits, classes. Touch: a salon's day in two columns, a slot held while the customer pays, then booked. |
| Online courses | `/online-courses` | New, draft (15 December 2026, C4.3; C5 on 16 December) | Courses sold on their own, on a course site with no store: lessons, a free preview, free, for an email or paid on Stripe, learners' progress, *Students* and *Course sales*, read aloud, the AI manager; sections, lessons that open over time, quizzes and a certificate at the end. Touch: three students' rings filling to how far each has come. Leads to `/sign-up/extensions?with=courses`. |
| Showroom | `/showroom` | New, draft (19 December 2026, S3, D1063) | A store's products hung as works in a 3D gallery room on its site: the label that sells, real sizes, the room's look, a sticker on a sold work, buying dates, auctions with open or hidden bidding. Touch: a live showroom of the Flow Demo store's works on the stage. Leads to `/sign-up`; *Already on Flow?* to Account → Extensions. |
| Drop shipping | `/selling-drop-shipping` | Rewrite as built, short | What works today (suppliers, packing slips, tracking) and the AI manager's part, which is built (`list_supplier_orders`, `answer_supplier_order`). Touch: one order's journey from shop to supplier to a *Shipped* email. |
| B2B and wholesale | `/b2b-b2c` | Rewrite; renamed | Price lists, VAT-free business prices, pay by invoice. Touch: a Private and Business switch that flips the page's prices and *Pay now* to *Pay in 30 days*. |
| Selling across Europe | `/languages-and-currencies` | Rewrite, halved; renamed | Markets, languages, currencies, VAT with OSS and IOSS, EU rules, data in Dublin. Touch: one product card that changes language, price, VAT line and payment marks by country. |
| Page builder | `/page-builder` | Rewrite; *Try the page builder* joins | Building by dragging, every screen size, blog and forms, AI that builds, and the free try as its main action. Touch: a drawn editor that drops a block and flips phone and computer, then *Open the real one*. |
| Scroll motion | `/page-builder/scroll-motion` | New, draft (12 December 2026, the owner's ask) | Every scroll effect the builder has, each part doing what it is named: the scroll path's seven ways in, five waypoints and five ways out (D961), the nine fixed effects beside a headline that stays in view, the four background effects, and an end on layers with depth. Touch: the chorus, four words as large as the screen allows, each on a scroll path of its own. Linked from nowhere yet. |
| Themes | `/themes` (`themes`, a platform row) | Rewrite around the Themes component | Themes in one click, your content kept. Touch: one storefront re-dressed theme by theme, its words unchanged. |
| A theme's page | `/themes/{theme}` (`theme`, a platform row) | Design | The template drawn for every theme; its components stay, the words and frame become ink. |
| Integrations | `/integrations` | Rewrite as a grouped directory | Payments, shipping, accounting, marketing, AI assistants, Zapier, webhooks and the API, each labelled native or through Zapier. Touch: one event, *Order paid*, travelling to a Slack message, an invoice and a label. |
| Custom extensions | `/custom-extensions` | Rewrite, trimmed | What a custom build is, how it is made and tested, what it costs. Touch: a request card moving from *Described* to *Live in your admin*. |
| Email marketing | `/email-automation` | Draft, made again; email from Campaigns joins | Newsletters and flows written from your own products, SMS. Touch: a flow whose steps light as one customer passes through. |
| Social media | `/social-media` | New | Posts and pictures made from the products, published on the owner's yes. Touch: a week of posts drafted from three products, waiting for a yes. |
| Campaigns and ads | `/campaigns` | Rewrite; offers to Discounts, email out | Timed sales, ad feeds, results. A seasonal card for the Christmas calendar. Touch: a sale's timeline: badges appear and go on time. |
| Christmas calendar | `/christmas-calendar` | Draft, made again | 24 doors, a day price each, nothing early. Linked from Campaigns, not the menu. |
| Discounts and offers | `/discounts` | Rewrite; campaigns' offers join | Codes, automatic offers, stacking, the 30-day price rule (said once). Touch: a cart where codes stack and a clashing one steps aside. |
| Loyalty and referrals | `/bonus-program` | Rewrite; refer-a-friend joins | Credits, levels, referrals in credits. Touch: a customer's wallet whose level bar fills as the cart does. |
| Affiliates | `/affiliate-program` | Rewrite, creators only | Creators' links, their dashboard, payouts; the buyer stays private. Touch: a creator's dashboard with the buyer column empty by design. |
| Analytics | `/analytics` | New | Overview, live, reports, profit, cohorts, heatmaps and recordings, A/B tests, the morning briefing. Touch: the morning briefing's numbers arriving one by one. |
| Support desk | `/support-desk` | Draft, made again; Customer Care joins | Email and chat in one inbox, AI answers from your facts, a person takes over. Touch: a chat where the AI answers, then hands over on *refund*. |
| Customers and CRM | `/crm` | Rewrite; Customer Accounts joins | Shopper accounts, the customer list, timeline, segments, leads. Touch: one customer's timeline drawn down the page as you scroll. |
| Deals and contracts | `/deals` | Draft, made again; Deals & Contracts joins | Pipelines, quotes, contracts signed online. Touch: a deal card that slides to *Won* and unfolds into its contract. |
| Projects | `/projects` | Draft, made again | Checklists, projects and routines; a won deal starts one. Touch: a checklist that ticks itself as the team works. |
| Work and Books | `/work` | Draft, made again; Books joins | Time and timers, client invoices, EHF, the Norwegian ledger. Touch: a running timer that becomes an invoice line. |
| Orders, payments and shipping | `/orders-and-shipping` | New | Orders, editing, pick lists, returns and exchanges, carriers and tracking, Stripe and Mollie, capture later. Touch: one order's life in a single window. |
| Get started | `/get-started-fast` | Rewrite; Domains and the Dream Factory join | Three ways in: build it yourself, let the AI build the first version, or have it moved; your own domain; 14 days free. Touch: three roads that end in one *Your store is ready* screen. |
| Move your store | `/move-your-store` | Rewrite as the hub | What moves, what keeps running, the free move for any platform, links to both guides. Touch: the old shop keeps taking orders while products and customers stream across. |
| Move from Shopify | `/move-your-store/move-from-shopify` | Rewrite, trimmed | The three steps, what moves, the 14 days of catch-up. Touch: the three steps lighting in turn as the counts fill. |
| Move from WooCommerce | `/move-your-store/move-from-woocommerce` | Rewrite, trimmed | Keep WordPress or move everything. Touch: a switch that redraws the site: blog stays, shop moves, or all moves. |
| Compare platforms | `/compare` | Rewrite as the hub | Why Flow, data in the EU, the AI's limits, the method; a card per comparison; one short EU table. |
| Flow or Shopify, WooCommerce, Wix, Squarespace | `/compare/{name}` | Rewrite to one template, 450 to 600 words | *Choose Flow if*, *choose X if*; three differences; 8 to 10 rows from the competitor's own docs, ties and wins included, dated; moving; Flow's price. Touch: a receipt torn into the ink: what you would add to X for the EU rules, and *With Kaizena Flow: included*. |
| About Kaizena Flow | `/about-us` | Rewrite; Mission Statement joins | KaizenaLabs, why Kaizen, the three beliefs, the team of people and AI. Touch: an *Always improving* strip counting this week's changes. |
| Investors | `/investors` | Rewrite, trimmed | The pitch and the ask, without repeating About. Touch: one engine, many products: Flow, Life and the next. |
| The 100 Days Challenge | `/the-100-days-challenge` | Rewrite the top half | The offer, dates, who pays, the rules; the FAQ kept. Touch: *You* and *AI* side by side over a grid of 100 days. |
| Pricing | `/pricing` | Rewrite | Four plans, 14 days free, the fee per sale, the AI a plan includes, extensions; the comparison once ticked. Touch: a sales slider that shows which plan costs least for your sales, worked out in code. |
| Terms, Privacy, Data processing agreement | `/terms`, `/privacy`, `/data-processing-agreement` | Design only | Wording unchanged; a contents rail with numbered sections. The agreement's sub-processors on a map of the EU. |
| Imprint | `/imprint` | Draft, design only | Published once its phone number is filled in (or the line removed). |

**Redirects** (Part 3, `commerce.redirects`): `/mission-statement` to `/about-us`; `/ecosystem` to `/#what-flow-does`; `/customer-care` to
`/support-desk`; `/customer-accounts` to `/crm`; `/deals-contracts` to `/deals`; `/ecommerce-platform` to `/pricing`; `/point-of-sale` to
`/`; `/domains` to `/get-started-fast#domains`; `/dream-factory` to `/get-started-fast`; `/try-the-page-builder` to `/page-builder`;
`/components` to `/`; `/kaizen-vs-{shopify,woocommerce,wix,squarespace}` to `/compare/{name}`; `/kaizen-vs-bigcommerce` and
`/kaizen-vs-shopware` to `/compare`; `/theme-store` and `/theme-page` to `/themes`. Not published: the draft `privacy-statement` (the live Privacy notice stays).

From 56 rows (47 published, 9 drafts) to 45 pages, 3 of them new (and 4 comparisons at new addresses), and 15 redirects, 17 with the two stray theme copies.

## Links between pages

- Every product page: the main action *Get Started with Flow* (`/sign-up`); one text link under it to the closest way to try or see it;
  a *Works with* line naming two or three parts it makes smarter (the octopus's pairs), each linked; one line on what the AI manager does
  there, linked to `/store-manager`; the end links to `/pricing`.
- Hubs link down to every child (Home to the parts, Compare to each comparison, Move to both guides, Get started to the builder's try,
  Themes, Move and Pricing); every child links back up once.
- A comparison links to Pricing and to the feature pages it names; Shopify and WooCommerce to their move guide; Wix and Squarespace to the
  builder's try.
- No link to a page that is not live; no `#` links; a link's words say where it goes.

## The footer, which is the site map

No page of its own for a site map (the owner asked, 9 December): search engines read the XML sitemap the platform writes from the
published pages (`/sitemap.xml`, both languages), and people find a page through the menu, the links between pages and the footer.
So the footer lists **every page**, grouped as the menu is, which also gives every page the second way in that WCAG 2.4.5 (*Multiple
ways*) asks for. **Sell:** Online store, Subscriptions, Stays and rentals, Appointments, Online courses, Drop shipping, B2B and wholesale, Selling
across Europe. **Build:** Page builder, Themes, Integrations, Custom extensions, The AI manager. **Grow:** Email marketing, Social media, Campaigns
and ads, Discounts and offers, Loyalty and referrals, Affiliates, Analytics. **Run:** Support desk, Customers and CRM, Deals and contracts,
Projects, Work and Books, Orders, payments and shipping. **Switch:** Get started, Move your store, Move from Shopify, Move from
WooCommerce, Compare platforms, Flow or Shopify, WooCommerce, Wix, Squarespace. **Company:** About Kaizena Flow, Investors, The 100 Days
Challenge, Pricing, Documentation, one support address, Report illegal content. **Legal row:** Terms, Privacy, Data processing agreement,
Imprint, Cookies; KaizenaLabs, org. 915429777, the full address; one language switch. The Christmas calendar is seasonal: linked from
Campaigns only.

**The XML sitemap at publish:** it listed `/theme-page`, `/theme-store` and `/components` before the switch; since it (9 December 2026, checked live) it lists the 42 pages and sign-up in both languages, and none of the merged addresses. `/themes` and `/themes/{theme}` are drawn
from the platform's own rows (`commerce.platform_page_roles`, edited from Admin, Themes); the house store's `theme-store` and `theme-page`
are stray copies at their own addresses, unpublished and redirected to `/themes` with the merged pages, so the sitemap keeps only the pages above.

## The words

Kaizena Flow at first mention and Flow after; *the AI manager* everywhere (Norwegian *KI-sjefen*, as on the front page); *store* (never
*shop* for the owner's own); sentence case; one claim per line and its source beside it in the generator; no *private beta*; *14 days
free*; Norwegian beside every English line, as the front page does.

## Part 2: how the pages are made, several at once

- Each page has a generator in this folder, built from the kit (`ink.ts`: the palette, headings, words, actions, windows, ids, both
  languages and the look's CSS) and checked by `checkPage()` (the editor's save, the page checker, the claims filter), as `home.test.ts` is.
- Six batches, each made by its own agent at the same time, each fact checked against the code: **A** Sell (7 pages), **B** Build and Get
  started (6), **C** Grow (8), **D** Run (6), **E** Switch and Compare (8), **F** Company, Pricing and legal (8). Each batch is drawn in a
  local build with the site's theme and screenshotted at 1440 and 390 px before it is saved as drafts, and the screenshots go to the owner.
- Every page carries the look's CSS (`INK_CSS`), so each draft previewed as it would look. At Part 3 the theme and the site CSS turned ink
  (the header and footer are ink on every page), the menu and footer switched, the redirects went in and every draft was published together.

**Part 3 was done on 9 December 2026** at the owner's *Yes, publish it* (`README.md`, *The switch*).

## Open for the owner

- Which plan includes which feature (Platform, Plans, Features): the pricing comparison returns once it is ticked.
- The imprint's phone number, and the address's postcode and city for the footer. Until the imprint is published, the footer leaves its
  link out (a link to a page that is not live); `chrome.test.ts` adds it back with one line.
- One support address: `support@kaizenaflow.com` (footer) or `support@kaizenalabs.com` (legal pages, Investors).
- Pricing's introductory offer ends 31 December: renewed, or gone from the new page.
- *Free move* (Move your store) is the live page's promise and stays: still offered, and who does the work?
- A custom build (Custom extensions): what it costs and how long it takes, so the page can say so.
- Integrations marked *Coming* stay on the Integrations page with that label: keep them, or show only what works today?
- The 100 Days Challenge has no public Day 1 (the plan says Monday 4 January 2027 if the gate passes): the page gives no date until then.
- About's "63 new versions in seven days" is the week of 2 to 8 December 2026, dated on the page: refresh it at publishing, or keep it dated.
- The comparisons' evidence was read on 4 and 5 November 2026: read again before the comparisons are published?
- Wording kept as it was, with slips the owner may want to fix: the imprint's Norwegian VAT line ends in two full stops and its *Register*
  heading has no Norwegian; the challenge's questions still say *AI store manager* and *krone*.
- Scroll motion (`/page-builder/scroll-motion`): motion is its subject, so its parts move as the page scrolls throughout, where the ink
  look moves only a page's hero and windows (site-design.md 0.3). Publish it as it is? And link it from Page builder, the menu or the footer?
- Social posting (Social media): the platform has Facebook's app keys but none for Instagram's own login, Pinterest, TikTok, LinkedIn or
  Canva, and other stores' Meta accounts need Meta's App Review. Until those are in, the page marks posting to the channels *on the way*.
- An owners' guide on social media in the docs portal, for the page to link to (it links to the AI manager's page meanwhile).
- Showroom (`/showroom`, D1063): publish it when you like; add it to the menu's *Sell* column and the footer if wanted (`chrome.test.ts`).
- Online courses (`/online-courses`): its read aloud, slides and presenter work once the Azure Speech key is in production's settings,
  so publish it after that. Then publish the footer's draft, which links to it (15 December 2026); the menu shows its link by itself.
