# Kaizena Life's site map (9 December 2026)

The plan for kaizenalife.com, asked for by the owner on 9 December 2026. It uses the method that remade kaizenaflow.com
(`docs/site-pages/site-map.md`): review every published page (its copy, pictures, menu and intent), rewrite the copy from what the app
does today, and give every page Kaizena Flow's ink look, with the same fonts. Part 1 is this map. Part 2 makes the pages as drafts in
the store *Kaizena Life* (`066b3dce-44cb-42cd-a828-319341212c27`), English first. Part 3 publishes them all at once, at the owner's yes,
with the new menu, footer and redirects.

**What it rests on:**
- The text of all 33 published pages, the header, footer and menus, read live and from the database on 9 December.
- An inventory of what the app does today, read from the Kaizena Life source (`lifesaver-app`): routes, feature gates, plans,
  integrations, languages and the strings on each screen.
- Both reviews stay in the session's scratchpad, with every claim and its evidence.

**The owner's decisions (9 December):**
- Defaults as for Flow: legal pages get the design only; pages may merge or go when their old address redirects; pictures are the
  app's own screens drawn in the page (`appPreview`); only what the app does today is said, checked against its code.
- The main action is **Start free**: sign up for the Free plan in the app. Plus and Pro are shown on the pricing page.
- English first, then Norwegian, Danish, Swedish and German.
- Articles get the design only.

## What we found

- **The site sells what nobody can get.**
  - The video avatar is on Home, Features, every use case and Pricing. In the app only platform admins have it, and its vendor was
    stopped on 30 November.
  - The Running Analyzer (an orphan page and a priced add-on), Nutrition, health documents and Longevity are also admin-only.
  - Invoices and clients are sold on the founders' page but moved to Kaizena Flow.
  - "On iPhone and Android" and "keeps working offline" overstate it. The phone apps are built but not published, and offline the app
    shows one page.
  - Six of the eight wearables on Integrations connect but bring no data (Oura, Garmin, Polar, Fitbit), or have no code at all (Apple
    Health, Samsung Health).
- **Pricing says nothing about what you buy.** The plan cards are a name and a price. Pro is described nowhere, and in the app it unlocks
  exactly what Plus does. Features' comparison table has no Pro column, sells two add-ons that cannot be bought, and is typed by hand
  while claiming to be "kept perfectly in sync". The Free button runs a 0 € checkout instead of a sign-up.
- **Strong things nobody is told.**
  - Families: the hallway wall display with a kids' PIN, challenge lists, and wish lists shared by link.
  - The shopping list: barcode prices, receipt reading, a budget, insights and the Sunday recap.
  - The contacts CRM; the Podcast Studio, free.
  - The assistant's approval step (when it works on its own, or after reading an email or a web page, it asks before it sends, posts, spends or deletes), its memory you can read and turn off,
    and its morning briefing.
  - Kaizena Flow and Life working together: one sign-in, and the two assistants handing each other tasks.
  - The 14-day trial of everything with no card. The app gives it, five pages promise it, and Pricing never says it.
- **Repeats and contradictions.**
  - Two family pages with different claims; two pricing pages; empty duplicates of the privacy policy and the terms.
  - Five use-case pages share one template and claim things the others call "on the roadmap".
  - Prices in dollars beside euros and kroner.
- **Trust.**
  - About shows nine AI-made portraits as staff (COO, CFO, CTO), with titles and X accounts, never labelled as AI.
  - Every use case ends with an unattributed testimonial; "Most popular" sits on Plus; the drawn screens carry made-up percentages.
  - The seller's name differs in the footer (Human Web André Giæver), the privacy policy (HumanWeb AS) and About (KaizenaLabs).
- **A webshop's leftovers.**
  - The phone bar offers *My account* (the store's shopper sign-in) and *Cart*, and no Sign in or Start free.
  - A wishlist, an empty products page headed in Norwegian, a subscription-box page that is a 404.
  - "Online store delivering in International" as the description of nine pages.
- **Broken on every page** (platform bugs, fixed in Flow's code on the way): the language switch's *Norsk bokmål* from the English and
  Swedish sites, and *NOK*, answer 404 (`/xi-nb`, `/xi-nok`, `/se-nb`, `/se-nok`), and the sitemap lists 90 of those addresses. The 404
  page's home button sends everyone to `/no`. The withdrawal form speaks of goods.

## The header

`Features` (one mega menu) · `For families` · `Pricing` · `Blog` · `About` · language · `Sign in` · button **Start free** (`/sign-up`)

| Features: Your day | Features: Home | Features: You | Features: Made for |
|---|---|---|---|
| Today and calendar `/today` (new) | For families `/families` | Training `/training` (new, Plus) | Families `/families` |
| Tasks and projects `/tasks-and-projects` (new) | Shopping list `/shopping-list` (new) | Contacts `/contacts` (new) | Founders and freelancers `/use-cases/the-entrepreneur` |
| | Money `/money` (new, Plus) | Community `/community` (new) | Organisers `/use-cases/the-organiser` |
| | | Podcast Studio `/studio` (new) | All use cases `/use-cases` |

- **Beside the columns,** one card: **The assistant** (`/assistant`), *It works across everything you keep here, and you decide what it
  may do on its own.*
- **Under them,** one line: *Integrations* (`/integrations`) and *See every feature* (`/features`).
- **The columns** follow the app's own menu (Today, Calendar, Planning, Life, Health, Cash Flow), put where a person looks: what fills
  your day, what runs your home, what is yours.

**On a phone:** logo, menu and **Start free**. The bottom bar becomes Home, Features, Pricing, Sign in. *My account* and *Cart* go: the
cart appears only after choosing a paid plan, and "account" on this site means the app.

## The pages

**What happens to a page:**
- *Rewrite*: new copy and design, address kept.
- *Merge*: its content moves into the page named, and its address redirects there.
- *New*: a page for a gap.
- *Design only*: the wording stays (legal).

| Page | Address | What happens | Its job, and its one signature touch |
|---|---|---|---|
| Home | `/` | Rewrite | What Kaizena Life is in one look (your day, your family, your money, an assistant that acts on your yes), and Start free. Touch: the Today board, where a quick-add line (*spent 450 on lunch*) files itself into the right place as you watch. |
| Features | `/features` | Rewrite as the hub | Every part in one tour, each linking down; the plan table moves to Pricing, made from the plans. Touch: the app's own menu as a rail; choosing a row redraws the window beside it. |
| The assistant | `/assistant` | New | What it does across the app, how you stay in charge (sends, posts, spending and deletions wait for your yes; memory you can read, edit and turn off), voice, personas, the morning briefing, calls and texts only to approved numbers. Touch: a request that runs to an Approve card. |
| Today and calendar | `/today` | New | The Today board and its briefing; the calendar's day, week and month with its layers; plan the week (clashes, pickups nobody has taken), sick day, leave-by times, calendar feeds. Touch: a week where *Plan the week* lights the clash and the open pickup. |
| Tasks and projects | `/tasks-and-projects` | New | Tasks, projects (board, list, calendar and Gantt), checklists and routines, reminders, notes with transcription. Touch: a packing checklist that ticks down and resets for the next trip. |
| For families | `/families` | Rewrite; *The Family* joins | The shared calendar in everyone's colour, children without phones, invites, the wall display, challenges, wish lists; the shopping list linked down. Touch: the hallway screen, the week in large type and a child's PIN pad. |
| Shopping list | `/shopping-list` | New | One live list for the household, *probably running out* and *often bought*, barcode prices at Norwegian chains, receipt reading, a monthly budget, insights and the Sunday recap. Touch: the total adding up as items move to the basket. |
| Money | `/money` | New, Plus | Income, expenses, savings, debt and budget, a three-month forecast, receipts scanned in. Entries are yours: there is no bank connection, and the page says so. Touch: the forecast bending as a repeating cost is added. |
| Training | `/training` | New, Plus; *The Biohacker* joins | The plan builder, Strava's runs against the plan, race predictions, momentum, missed sessions skipped. Touch: a plan week whose sessions tick as Strava's runs arrive. |
| Contacts | `/contacts` | New | Your people in one place: import from your phone or a spreadsheet, a timeline, follow-ups, companies, a drafted message and a company brief. Touch: a contact's timeline ending in a follow-up due today, its message drafted. |
| Community | `/community` | New; *The Community* joins | Groups, events, a feed and direct messages; the AI personas in it labelled as AI. Touch: a group's event card filling with who is coming. |
| Podcast Studio | `/studio` | New | From your notes, PDFs or a topic to an episode with an AI co-host, guests in a room, recorded and ready to download; in every plan. Touch: three sources becoming an outline, then a waveform. |
| Integrations | `/integrations` | Rewrite as a grouped directory | What brings data today: Google (Calendar, Gmail, Drive, Photos for the wall), Strava, COROS, Spotify, YouTube, X, LinkedIn, Meta, Kaizena Flow, calendar feeds. Wearables that connect without data stay off until they bring it. Touch: one dinner travelling from Google Calendar to Today and the family wall. |
| Use cases | `/use-cases` | Rewrite as the hub | Families, founders and freelancers, organisers, clubs (Community), runners (Training): a card each, linked. |
| Founders and freelancers | `/use-cases/the-entrepreneur` | Rewrite | Your life and your business side by side with Kaizena Flow: one sign-in, the store's work on your Today, the two assistants handing each other tasks. Touch: a Work card on Today with the store's orders waiting. |
| Organisers | `/use-cases/the-organiser` | Rewrite | Events as projects with Gantt and dependencies, reusable checklists, suppliers in Contacts, reminders. Touch: last event's run-of-show copied into the next one. |
| Pricing | `/plans` | Rewrite; `/pricing` joins | Free and Plus (Pro: open below), 14 days of everything with no card, what each plan includes (ticked from the plans themselves), prices with VAT from the store, cancelling, questions. Free's button signs up; it never runs a checkout. Touch: tick the parts you would use and the page shows which plan covers them. |
| About | `/about` | Rewrite | Who makes it (the founder, the company, Oslo), why Kaizen, how it is built by people and AI, each AI agent named as AI, how to reach us. Touch: *a little better every day*, this week's improvements counted from the app's history. |
| Support | `/support` | Rewrite | Getting started, changing or cancelling a plan bought here, deleting your account, how to reach us and when we answer. |
| Blog | `/blog` | Design | The list drawn by the platform in the ink theme; the 23 articles get the design only. |
| Page not found | `/page-not-found` (the store's 404 page) | Rewrite | Its button sent everyone to `/no`, the Norwegian store; now to `/`, which each market writes as its own front page, with four pages one step away (`page-not-found.test.ts`). |
| Privacy, Terms, Accessibility, Deleting your account | `/privacy`, `/terms`, `/accessibility`, `/account-deletion` | Design only | Wording unchanged; a contents rail with numbered sections. *Deleting your account* gets a way in, from the footer and Support. |

**Redirects** (Part 3, the store's redirects):
- `/pricing` to `/plans`; `/privacy-policy` to `/privacy`; `/terms-and-conditions` to `/terms`; `/products` to `/plans`.
- `/use-cases/the-family` to `/families`; `/use-cases/the-biohacker` to `/training`; `/use-cases/the-community` to `/community`.
- `/running-analyzer` to `/training`, until the Running Analyzer is sold. Its page is the site's most honest and stays as a draft for
  that day.

**Also set in Part 3:**
- The store's own search description in each language (`stores.seo`): without one, every page without its own says *online store
  delivering in International*, the platform's words for a shop.
- The 404 page's draft over its row (`9548c052-0385-4cbb-8365-47973065ad14`), which stays the store's *not found* page.
- The phone's bottom bar (D949): a menu *Kaizena Life phone bar* with Home, Features (sparkle), Pricing (price tag) and Sign in,
  chosen under Header and footer, in place of the standard bar's My account and cart (the store sells no goods).

**Taken off:**
- The template's leftovers: `custom-header`, `custom-footer`, the A/B variant `ab-684cef43-b`, the subscription-box page.
- The wishlist, turned off for the store.
- The store's header and footer menus point at the new ones, so the template's menu (with its link to google.com) is no one's.

From 33 published pages to 24, 11 of them new, and 8 redirects.

## Links between pages

- **Every feature page:**
  - The main action **Start free** (`/sign-up`), with one text link under it to the closest page.
  - A *Works with* line naming two or three parts it makes better, each linked. These are the octopus's pairs: the shopping list with
    the family and money; training with Today; contacts with the assistant; the calendar with the family.
  - One line on what the assistant does there, linked to `/assistant`.
  - The plan it needs (*In every plan* or *In Plus*), linked to `/plans`.
- **Hubs and children:** hubs link down to every child (Home to the parts, Features to every page, Use cases to each case), and every
  child links back up once.
- **Founders and freelancers** links to kaizenaflow.com once, the only link that leaves the site besides the app.
- **No link** to a page that is not live, no `#` links, and a link's words say where it goes.

## The footer, which is the site map

As on kaizenaflow.com, there is no site map page. The footer lists **every page**, grouped as the menu is, which is the second way in
that WCAG 2.4.5 asks for.

- **Your day:** Today and calendar, Tasks and projects, The assistant.
- **Home:** For families, Shopping list, Money.
- **You:** Training, Contacts, Community, Podcast Studio, Integrations.
- **Made for:** Founders and freelancers, Organisers, All use cases, Every feature.
- **Company:** About, Blog, Support, Pricing, Sign in, and Kaizena Flow (*for your business*).
- **Legal row:** Privacy, Terms, Accessibility, Deleting your account, Cookies, Withdraw from a contract, Report illegal content; the
  seller's name, number and address (open below); one language switch.

## The words

- *Kaizena Life* at first mention, *the app* after it. *The assistant* (Norwegian *assistenten*): the app's default persona is called
  Kaizena Agent, and the page names it once.
- British English (the site's English is en-GB).
- *Start free*; *14 days of everything, no card*; prices with VAT, read from the store.
- *In Plus* beside a part that needs it.
- *Calm* at most once a page, and none of *premium*, *the deliberate few* or *command center*.
- No testimonial, no *Most popular*, no number that was not measured.

## Pictures

- **The app's own screens,** drawn in the page from its real layout and words (`messages/en/*.json`): Today's sections, the calendar's
  layers, the shopping list's groups, Money's tabs, the assistant's approval card.
- **Amounts** in euro on the English and German pages and in kroner on the Norwegian, Danish and Swedish ones.
- **Share images:** each page's share image is its own first window, not the white card every page shares now.
- **Integrations** by name, not by coloured letters.

## Part 2: how the pages are made

- **The kit:** each page has a generator in `docs/life-pages`, built from the Flow kit (`docs/site-pages/ink.ts`: the palette, Mona Sans,
  the windows and the checks).
  - Life's own part adds five languages: English is written first, and every other language is a translation file beside it, checked
    to have every line.
  - Indigo stays the assistant's colour and Saffron what waits for your yes, as on Flow.
- **Batches,** each made by its own agent and each fact checked against the app's code:
  - **A:** Home, Features, The assistant, Pricing.
  - **B:** Today and calendar, Tasks and projects, Integrations.
  - **C:** For families, Shopping list, Money.
  - **D:** Training, Contacts, Community, Podcast Studio.
  - **E:** Use cases, Founders and freelancers, Organisers, About, Support.
  - **F:** the legal pages' design, the header, footer, menu, the ink theme and the site CSS.
- **Checking:** each batch is drawn in a local build with the site's theme and screenshotted at 1440 and 390 px, and the screenshots go
  to the owner.
- **Saving:** drafts in English first. The translations follow once the English is approved.
- **Part 3:** publishes everything together, as Flow's switch did: one statement, the old pages kept in their history.

## Decided by the owner (9 December, after the map)

- **Pro:** the pricing page shows Free and Plus only until Pro adds something. Pro stays in the store's catalogue, off the page.
- **About's team:** each AI agent is labelled as an AI agent, with what it does, beside the founder. Their X accounts are linked only if
  they exist.
- **The seller:** Human Web André Giæver, org. 915429777, Ekebergveien 255b, Oslo, everywhere the site names one.
  `support@kaizenalife.com` replaces the personal address in the footer.
- **Danish and German:** added as languages of the International market, in euro. The Denmark and Germany markets stay off.

## Answered by the owner (10 December)

- **Legal wording:** yes, the corrected wording is drafted as separate drafts of the three pages for the owner to check; the switch
  leaves them as they are.
- **Barcode prices:** kept as drafted for now: the pages leave Kassalapp's prices out and say *prices as you shop*.
- **Gmail and Drive:** kept on the pages.
- **The phone apps:** yes, *works in your browser and on your phone's home screen* until they are in the App Store and Google Play.

## The switch (Part 3, `switch.py`)

- The drafts are saved over their rows with `docs/site-pages/save-page.py --store 066b3dce-44cb-42cd-a828-319341212c27` (the nine new
  pages unpublished), so nothing changes on the site until the switch.
- `switch.py PLAN.json OUTDIR` writes `check.sql` (read only: every column true) and `switch.sql` (one statement, all or none):
  the 20 pages, the header and the footer published; *pricing*, *privacy-policy*, *terms-and-conditions*, the three old use cases,
  *running-analyzer*, *custom-header* and *custom-footer* taken off (drafts kept); seven redirects; the two menus written over with
  their ids kept and chosen as the header's and footer's; the phone bar's menu made and chosen; the ink theme, the site CSS and the
  store's search description (Home's); the wishlist heart off in the store's own product layout (*Custom Product Template*).
- `/products` to `/plans` is left out: a redirect is looked up only where a request would be a 404, and `/products` is a working page.
- Rehearsed on the local copy in one transaction, rolled back (10 December): every guard true, 22 published, 9 off, 7 redirects.
- Every literal in `switch.sql` (the menus, the bar, the theme, the CSS, the description) is held in a variable whose md5 is checked
  before any write, so a slip in copying the statement aborts it whole. A test slip ("calender") aborted locally with nothing written.
- Applied in production on 10 December after the owner's yes: 22 published, 9 taken off, 7 redirects, the store switched. The
  store's cache tags (`tags.txt`) were then refreshed; every page answers 200 with its new heading, each old address lands on its
  new page, and the phone bar shows on phones.
- The switch took *privacy-policy* and *terms-and-conditions* off while the store's privacy and terms roles still pointed at them,
  so the checkout had no terms link for about 50 minutes (no orders then). The roles were moved to *privacy* and *terms* the same
  morning, with an audit row each; `unpublishPage()` should refuse a page that holds a legal role (a suggested task).

## The legal wording (`legal/`, `legal.test.ts`)

- `legal/privacy.md`, `legal/terms.md` and `legal/accessibility.md` are the corrected wording, read against the app's and the
  platform's code; `legal/evidence.md` holds the evidence and, under "For the owner to decide", every open question.
- `legal.test.ts` turns each file into a page (the notice, the heading and a contents rail beside the sections) and tests it: no
  checker errors, no prices, only known links, one notice and every `[[Check: …]]` counted.
- Saved on 10 December as drafts over the live *privacy*, *terms* and *accessibility* rows, which stay published as they were. The
  builder will not publish them while the notice or a Check is left: each Check shows in Saffron for the owner to settle.

## Was open for the owner

1. **Legal wording** (design only, as decided; drafted on 10 December, see above):
   - The privacy policy still names HeyGen, RevenueCat, the old site's trackers and a website chat, and not Kaizena Flow as the site's
     processor.
   - The terms have no seller, no right of withdrawal and no renewal terms.
   - The accessibility statement describes the old site.
   - Should the corrected wording be drafted as separate drafts for you to check?
2. **Barcode prices** come from Kassalapp on its hobby plan, whose terms say no commercial use. Until that is settled, the pages leave them
   out and say *prices as you shop*, which the shopper types.
3. **Gmail and Drive** use access Google must verify. The pages name them, since they work today; if Google limits who can connect, the
   Integrations page says so.
4. **The phone apps:** the pages say *works in your browser and on your phone's home screen* until they are in the App Store and Google
   Play.
