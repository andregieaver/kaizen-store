# Generators of Kaizena Flow's own pages

Every page of kaizenaflow.com is made by code kept here, so a page can be made again when the product moves on. Since 9 December 2026 they
are all made in the *ink* look from one kit, and saved as drafts for the owner to publish together (`site-map.md`: the pages, the menu,
the footer, the redirects and what is open for the owner; `site-map.html` draws it).

## The pages

House store rows (`commerce.house_store()`, Kaizena Flow's own store) unless named *platform*: the theme store's two role pages stay on
the platform's rows (`store_id` null, `commerce.platform_page_roles`), edited at Admin → Themes. *New* rows have never been published.

| Group | Address | Generator | Row |
|---|---|---|---|
| Sell | `/selling-products` | `selling-products.test.ts` | `4accd6d8-a3fc-41f6-9019-95f834328267` |
| Sell | `/selling-subscriptions` | `selling-subscriptions.test.ts` | `ea9e6279-b3fd-4c58-ab60-d3216dc28279` |
| Sell | `/selling-bookings` | `selling-bookings.test.ts` | `1be8ba8f-2cc3-484f-94f4-3ba433ae4da4` |
| Sell | `/selling-appointments` | `selling-appointments.test.ts` | `48814ad0-1a1f-4849-abde-f0c41efed9ac` |
| Sell | `/online-courses` | `online-courses.test.ts` | `d882ae76-dea2-47af-a437-ee2aec8622b4` (new) |
| Sell | `/showroom` | `showroom.test.ts` | `a59f2c3b-b65b-41d1-8add-d7a2a3cbdc09` (new) |
| Sell | `/selling-drop-shipping` | `selling-drop-shipping.test.ts` | `0d5d488f-bc63-4dc4-8704-b022ece35c4d` |
| Sell | `/b2b-b2c` | `b2b-b2c.test.ts` | `3e6af650-057e-4542-9eeb-7766f467fd70` |
| Sell | `/languages-and-currencies` | `languages-and-currencies.test.ts` | `77b0e9f4-f8f8-42bb-b787-634ce8a18c3d` |
| Build | `/page-builder` | `page-builder.test.ts` | `2208192a-4bf9-41e4-b3f1-9064031b29d7` |
| Build | `/page-builder/scroll-motion` | `scroll-motion.test.ts` | `41d8e95d-b73a-4000-9f32-a90c3d5279cf` (new) |
| Build | `/themes` (`theme-store`) | `themes.test.ts` | `4756504e-5297-4858-a38c-d9267b66e0db` (platform) |
| Build | a theme's page (`theme-page`) | `theme-page.test.ts` | `ff052ec7-c8e7-41e0-be47-06e8cf3024f4` (platform) |
| Build | `/integrations` | `integrations.test.ts` | `af3c795e-8e68-4c12-a166-5eca5037b194` |
| Build | `/custom-extensions` | `custom-extensions.test.ts` | `efe8105b-5f3d-4b81-8d84-1fe4aef9814e` |
| Build | `/get-started-fast` | `get-started-fast.test.ts` | `e07d2f59-f290-4d19-898c-37728960d55e` |
| AI | `/store-manager` | `store-manager.test.ts` | `c66d312c-72d4-4681-8810-fe9c988f61f5` |
| Grow | `/email-automation` | `email-automation.test.ts` | `abd30949-ef48-4b8d-9d39-78067241e3f3` (new) |
| Grow | `/social-media` | `social-media.test.ts` | `6c2b2498-691e-4bb6-b4c0-287bd362be5d` (new) |
| Grow | `/campaigns` | `campaigns.test.ts` | `99f33cad-adc6-4b10-8fc1-73fbaff4feb7` |
| Grow | `/christmas-calendar` | `christmas-calendar.test.ts` | `e838d098-67f2-4e1e-a60a-3fd9e3bff92b` (new) |
| Grow | `/discounts` | `discounts.test.ts` | `d832121a-c69b-4308-8a1c-9cfbe4109573` |
| Grow | `/bonus-program` | `bonus-program.test.ts` | `e0dcf98f-3e24-41d4-8605-e0ec615577aa` |
| Grow | `/affiliate-program` | `affiliate-program.test.ts` | `0d0d0e63-83c7-4659-ac6f-0d8b2157d755` |
| Grow | `/analytics` | `analytics.test.ts` | `bf75cf32-3fab-49a7-bfba-20bbf61155ce` (new) |
| Run | `/orders-and-shipping` | `orders-and-shipping.test.ts` | `8b8613d8-a32d-429a-b766-b574ff0420b3` (new) |
| Run | `/support-desk` | `support-desk.test.ts` | `194e74a0-39f9-428a-b57d-ac90f5ed464d` (new) |
| Run | `/crm` | `crm.test.ts` | `77ccb5f7-1d2f-4a34-b984-7ffa6c9cbcb4` |
| Run | `/deals` | `deals.test.ts` | `c1ad81a3-1d53-4a1a-a8d1-b69d7a1f1f1b` (new) |
| Run | `/projects` | `projects.test.ts` | `fa016e02-6bf6-463d-b3f0-47ed756411c1` (new) |
| Run | `/work` | `work.test.ts` | `7232b055-590c-4997-93a0-e219f47088cb` (new) |
| Switch | `/move-your-store` | `move-your-store.test.ts` | `c08b0523-ca00-4c5c-867c-6d53938c0743` |
| Switch | `/move-your-store/move-from-shopify` | `move-from-shopify.test.ts` | `f796bb10-3885-4b61-95fc-459c7de7167a` |
| Switch | `/move-your-store/move-from-woocommerce` | `move-from-woocommerce.test.ts` | `c7301b6b-8396-4ff4-bb3c-bd7903e991aa` |
| Compare | `/compare` | `compare.test.ts` | `1f248e15-018b-48b3-9073-ad55634ff39d` |
| Compare | `/compare/shopify` | `compare-platform.test.ts` | `16b89a6e-8471-4e2c-8ad8-9bd46d6ddeed` (new) |
| Compare | `/compare/woocommerce` | `compare-platform.test.ts` | `a0f6160e-4ad7-4c82-8003-6e329341e2dc` (new) |
| Compare | `/compare/wix` | `compare-platform.test.ts` | `00b02ab1-f886-4938-a118-a56406d283f1` (new) |
| Compare | `/compare/squarespace` | `compare-platform.test.ts` | `3ab090e3-bbdc-47c3-b246-7bf623bda12e` (new) |
| Company | `/` (`home`) | `home.test.ts` | `fa20cec5-2711-4f2a-a24e-93d417fd154b` |
| Company | `/pricing` | `pricing.test.ts` | `c316a377-2d64-4712-9b48-76ea24b3820d` |
| Company | `/about-us` | `about-us.test.ts` | `34a6024b-5bfd-49d2-873f-8d0ef78a012f` |
| Company | `/investors` | `investors.test.ts` | `a4ec2279-6f0f-443c-a2fc-bb315ee76044` |
| Company | `/the-100-days-challenge` | `the-100-days-challenge.test.ts` | `f0786d8f-a6de-46b6-b529-dfb6ee477d4c` |
| Legal | `/terms` | `legal.test.ts` | `c8fc28f5-2df3-4c34-b5c4-daad6c9796b8` |
| Legal | `/privacy` | `legal.test.ts` | `760ae3ce-e63c-48a7-9614-7849a539d748` |
| Legal | `/data-processing-agreement` | `legal.test.ts` | `722fe3e2-3cb3-405a-8664-739ca145603a` |
| Legal | `/imprint` | `legal.test.ts` | `99be4d6a-fa8a-4d36-9c55-0961cbb47a27` (unpublished, design only) |
| Site | the header (`custom-header`) | `chrome.test.ts` | `a0baeeab-c965-4124-acb5-8637ce45c309` (type `header`) |
| Site | the footer (`custom-footer`) | `chrome.test.ts` | `606825da-0673-46c4-a85b-1e01225b3093` (type `footer`) |
| Site | the main menu | `chrome.test.ts` | `68c9d569-7903-405e-9ce9-efacaa869ff0` in `commerce.menus` (the store's header menu since the switch) |

`legal.test.ts` changes the look only: it reads each page as it was from a copy outside the repository (`SOURCE` in the file) and proves
every word and translation unchanged, and its tests skip without that copy. Three generators were removed when their pages merged
(`mission-statement.test.ts` into About, `try-the-page-builder.test.ts` into the page builder, `standalone-products.test.ts` split into one
generator per page); they are in git history, last in commit `35cabd378`.

`chrome.test.ts` builds what every page shares: the menu (the site map's groups, a five-column Product panel), the header (the menu, the
logo, sign-in and Start your store, over ink), the footer (every page of the site map, six columns on a computer and two to a line on a
tablet and a phone, the legal line and the newsletter popup), the site's CSS (`site.css`, which replaces the store's custom CSS at the switch)
and the ink theme (`inkTheme()`, the store's theme with ink in both modes). The header and footer were saved as drafts on 9 December 2026
and the menu made; the switch published them with the pages and pointed the store at the menu.

## The switch

**Done on 9 December 2026, at the owner's yes** (Part 3 of the brief): 46 published, 18 taken off, 19 redirects, the ink theme, the site CSS
and the menu, in one statement; the 86 admin entries say *Claude: the site switch the owner approved*. The cache tags were refreshed and every
page, old address and the sitemap checked live. Two redirects to the front page answered with an empty address on the store's own host,
and `/#what-flow-does` with one the browser read against the old address: `locationIn()` now writes every address from the root.

Everything went live together: `switch-plan.ts` names the 44 rows published (every page of
the site map, the header and the footer) with the theme store's two platform pages, the 18 merged pages taken off the site (their drafts
stay) and the 19 redirects from their addresses. `switch.test.ts` checks it (each redirect as the redirect editor would, no page going
live that links to a page that will not be, the site CSS as the CSS editor would save it) and writes the plan; `switch.py` writes from it:

```bash
pnpm exec vitest run --config docs/site-pages/vitest.config.mts docs/site-pages
python3 docs/site-pages/switch.py OUTDIR --theme MD5 --css MD5 --menu-now ID            # check.sql: reads, changes nothing
python3 docs/site-pages/switch.py OUTDIR --theme MD5 --css MD5 --menu-now ID --new-theme MD5   # switch.sql and tags.txt
```

`check.sql` proves every draft in production is what the generators build (each page file's md5), the store is as read, the menu is there
and no old address redirects yet; it returns the theme's md5 after the switch. `switch.sql` is one DO block, all of it or none: it keeps
what is live now as a published version of any page with no version holding it, publishes as the editor's Publish does (a published
version and an entry each), takes the merged pages off as Unpublish does, adds the redirects, and gives the store the ink theme (its
colours, mode and heading font; the rest kept), the site CSS (the old kept in `css_versions`) and the new menu, each with the admin's entry.
Then the cache tags in `tags.txt` are refreshed (Vercel, invalidate by tags). Rehearsed on 9 December on a local copy, rolled back.

To go back: any page from its history (the version kept at the switch); the merged pages republished from their drafts and their
redirects deleted at Website, Redirects; the theme's four values as `THEME_NOW` in `chrome.test.ts` has them; the CSS from its history;
the header menu back to *Main menu*.

## The kit

- `ink.ts`: the palette (Ink, Paper, Mist, Stone, Seam, Indigo, Saffron), headings, words, actions, windows, `inkPage(key)` (ids from a
  hash of the page's key and their place, so a build is the same every time) and `bilingual()`, which builds the page twice and makes the
  Norwegian its `nb-NO` translation.
- `ink-rows.ts`: the row recipes every page uses (`inkSite(key)`: hero, a window of the product, the stage, a list beside a headline that
  stays in view, the band of facts, questions, works with, the end) and `inkCss(...)`, the look's CSS each draft carries until Part 3 moves
  it into the site's theme.
- `ink-check.ts`: `inkChecks()`, the two tests every page runs (the editor's save, the page checker, the claims filter in both languages,
  the SEO lengths, the same build twice, the CSS under 8,000 characters).
- `sell-parts.ts`, `batch-b-kit.ts`, `switch-parts.ts`, `compare-data.ts`: parts a group of pages shares. `parts.ts` keeps the sand recipes and
  `checkPage()`, which the ink checks call.

## Running one

```bash
pnpm exec vitest run --config docs/site-pages/vitest.config.mts docs/site-pages/<page>.test.ts
```

Each generator builds its page, checks it as the editor's save does (`pageInput`, then the page checker `pageIssues()` with the platform's
theme and text styles) and runs the claims filter (`findClaims()`) over its words in both languages; the test fails on a blocking issue or a
claim. It writes `{page}.page.json` and `{page}.check.json` to the system's temporary folder (`kaizena-site-pages`), never into the repository.

## Saving one

As `docs/site-design.md` section 9 says, a page is saved as a **draft** over its row, as the editor's save does (`draft`,
`updated_at`/`updated_by`, a `saved` version in `commerce.page_versions`, a `store.page_saved` entry, `platform.page_saved` for a platform
row). **The live page is unchanged until the owner publishes it.** `save-page.py` writes the SQL in steps small enough to send through the
Supabase tool, each applied only to what the step before left:

```bash
python3 docs/site-pages/save-page.py /tmp/kaizena-site-pages/<page>.page.json OUTDIR --row ID --updated "<updated_at>" --prev <md5 of draft::text> --by "Claude: what this is"
python3 docs/site-pages/save-page.py /tmp/kaizena-site-pages/<page>.page.json OUTDIR --new --by "..."        # a page with no row yet
python3 docs/site-pages/save-page.py ... --platform --row ID ...                                             # a platform row (the theme store's)
python3 docs/site-pages/save-page.py ... --row ID --updated "..." --prev MD5 --from OLD.json --by "..."       # only what changed
python3 docs/site-pages/save-page.py ... --type header --row ID --updated "..." --prev MD5 --by "..."           # the header (or footer)
```

`--from` takes the draft production has, built by the generator as it was (check out the generator from the commit that saved it, run it,
keep its `.page.json`): the tool checks its md5 is `--prev`, lists what changed as `[kind, path, value]` edits and folds them over the draft
in one statement, so a small change is sent small. A block added early renumbers the ids after it (ids are a hash of the page and the place),
which makes the list longer but still shorter than the page.

Read `updated_at` and the draft's md5 from production just before. The first step changes the row only as last read; every later step only
the draft the step before left, by its md5; the last writes the version and the entry only if the whole draft's md5 is the checked JSON's.
A step that returns no row or false means the row changed meanwhile: read it again and start over. The md5 is worked out by a local
Postgres (`psql` on localhost), as production works it out.

## History

### Store Manager, 5 November 2026

The owner asked to recreate `/store-manager` "as you've done with the other pages", focused on what the AI Store Manager does for a store
owner. The live page (22 October) was a copy of *About us*. The draft has twelve rows in the shape of the feature pages the owner published
that day (Customer Care, Campaigns, Discounts): the hero, *Ask anything / Tell it what to do / Leave it running*, five feature rows (figures,
building, marketing, the daily work, the autopilot), *You stay in charge* (the three levels and what always waits), *Your way* (⌘K, voice,
memory, skills, notices, Claude and ChatGPT through the owner MCP), the Dream Factory, research and brand, six questions and the main
action. Every line is something built, its source beside it in the generator: `docs/rules/admin/ai.md`, the decisions (D94, D103 to D105,
D308 to D311, D328 to D331, D346, D350, D418, D437, D439) and the tools of `src/lib/owner-tools.ts`. No issues and no claims found.

Before publishing: look at it on a phone and in dark mode in the builder; screenshots of the AI manager's panel, an approval card and the
Autopilot page would make the feature rows better (none were added: the owner's feature pages of 5 November have no pictures either).
**Published by the owner on 5 November 2026 at 17:33.**

### Languages and Currencies, 5 November 2026

The owner asked for an updated `/languages-and-currencies` "to promote what Kaizena Flow is capable of internationally". The live page
(22 October) was a placeholder: a copy of *About us* under a *Localize* heading. The draft has eleven rows: the hero (*Sell Across Europe
From One Store*), *Speak / Show / Take* (languages, currencies, payments), six feature rows (languages, currencies, VAT, EU rules, shipping and
customs, country by country), three highlighted cards (the AI Store Manager adding a country, B2B abroad, data kept in Dublin), six
questions and the main action. Its sources are beside each row in the generator: `docs/rules/storefront.md` (D109, D110, D335, D338, D342,
D343), `docs/rules/admin/commerce.md` (D153, D157 to D161, D291, the carriers) and production's own tables read that day: 27 languages in
`commerce.platform_languages` and 28 countries (the EU's 27 and Norway) in `commerce.countries`. No issues and no claims found.

**Held back on purpose:** the shop's own words (buttons, checkout, emails) are written by hand in Norwegian, Swedish, Danish and English, and
`commerce.ui_translations` was empty in production on 5 November, so in the other 23 languages a shopper sees them in English until a
platform admin presses *Translate and review* at Platform → Languages (the nightly job then keeps them filled). The page therefore says *27 languages* of
the owner's own words (products, pages, menus, articles) and names the four the shop comes in. Once the other languages are translated, the
hero, the first card and the question *Which languages can my shop speak?* can say the whole shop speaks all 27. Vipps (through Mollie, live
payments not yet open) is not named.

### Investors and Mission Statement, 7 November 2026

The owner asked for an Investors page, "an elevator pitch to investors in the Kaizena Flow project or other projects that come out of
KaizenaLabs", and a Mission Statement "with mockup content based of what's written on the about us page". The footer already linked
`/investors` and `/mision-statement` (misspelt), both 404.

- **Investors** (nine rows): the hero (*Invest in AI That Runs Businesses*) with *Talk to Us*, a mail to `support@kaizenalabs.com` (the store's
  contact address; the owner may want an address of its own for investors), the pitch as three cards (the problem, our answer, why now),
  what is built, how Flow makes money (plans and a fee per sale, falling on bigger plans, yearly cheaper, premium themes; no amounts, which
  the claims filter keeps out and `/pricing` holds), the lab, its three projects (Flow, Life, what comes next), the ask, six questions and the
  end. **No figure is claimed** that the repository or production does not show: no revenue, users, round, amount or valuation; the page
  says those are shared in a meeting. *The ask* is the owner's to sharpen once there is a round to name.
- **Mission Statement** (seven rows): the mission in About us's own words (*enhance the capabilities and livelihood of everyone*), three
  beliefs, Kaizena Flow and Kaizen Life (About us's descriptions), the team, the name and the home, where we are headed, and the end linking
  `/investors`.
- Both pass the editor's checks with no issues and no claims; looked at on a local build with the site's theme, its CSS's classes and text
  styles, at 1440 and 390 px, nothing wider than a phone. English only, as the other generated pages: the Norwegian is the owner's to add with
  the builder's translation.
- **The footer:** both footers (the store's and the platform's own, which platform routes such as sign-up draw) were saved as drafts with the
  one link corrected to `/mission-statement`; the live footers keep the old link until the owner publishes them.

### The four product pages, 20 November 2026

D748 E7 part four (`docs/extensions.md` 7): a page for each extension sold on its own, made by one generator in the feature pages' shape
(6.11): the hero, three cards, two or three feature rows, questions and the end, each main action *Start Your Free Trial* to
`/sign-up/extensions?with={id}` and the end's link to `/pricing`. Every line is built; the sources and what is held back are beside each
page in the generator (no WhatsApp or text messages on the desk, no open tracking and no own sending domain without a store, Norwegian books
only, no card payment of an invoice, a simple electronic signature and not BankID). No issues and no claims found. Saved as new drafts of
Kaizena Flow's own store (`published` null, a `saved` version, a `store.page_saved` entry), each guarded by the md5 of the checked JSON.

The same day the owner chose to open the sign-up without email automation sold on its own, so the Email Automation draft was changed in
place (its two buttons *Get Started with Flow* to `/sign-up`, and the hero's line *Add it to your Kaizena Flow store*), as the generator
now makes it. **Before publishing:** the sign-up the other three lead to is open (`STANDALONE_SIGNUP_OPEN`). Look at each on a phone and in
dark mode; screenshots of the inbox, a flow, a Work invoice and the deals board would make the feature rows better. They belong in the
*Explore* menu's *Run your business* group (the owner's to approve).

### Projects, 26 November 2026

D904, `docs/projects.md` P8.2: Projects became an extension sold on its own, so it has its product page like the four above, made by the same
generator (`PROJECTS` in `standalone-products.test.ts`): the hero (*Your Team's Work, Done*), three cards (checklists, projects, routines), two
feature rows (Advanced lists and their fields; All tasks, filters, costs and the countdown), four questions and the one after a trial, and
the end, each main action *Start Your Free Trial* to `/sign-up/extensions?with=projects`. Every line is built (its sources are beside the
page in the generator); held back: reminders by email or push, attachments, a task tied to a customer and the AI manager's project tools,
none built yet. No issues and no claims found. Saved as a new draft of Kaizena Flow's own store (`published` null, a `saved` version, a
`store.page_saved` entry), its stored draft's md5 the checked JSON's (`16bc5ebc6c77ee3050285e6247dc07ac`).

**Before publishing:** looked at in a local build in the site's own look, at desktop and phone width; nothing overflows. The sign-up it
leads to ticks Projects (the catalogue's `standalone`, so the picker and Add to your account offer it with no change). It belongs in the
*Explore* menu's *Run your business* group beside the other four (the owner's to approve). When the pairs of P8.3 are built, the generator
gains a row for them and the draft is saved again.

### Christmas Calendar, 3 December 2026

The owner asked to see the Christmas calendar (D928) live and for a page about it on kaizenaflow.com "following the same design
scheme as other pages". The draft has eight rows in the feature pages' shape (6.11): the hero (*A Little Magic Behind Every
Door*), *Pick / Price / Publish*, three feature rows (the magic, no peeking, day prices), three highlighted cards (four looks, for
everyone, see it live), seven questions and the main action. Every line is built; its source is beside it in the generator (D928,
`src/lib/advent.ts`, `src/server/advent.ts`, the calendar's words). No issues and no claims found. Saved as a new draft of Kaizena
Flow's own store (`published` null, a `saved` version, a `store.page_saved` entry), its stored draft's md5 the checked JSON's
(`152508cf46fed42ba36d120bcee63fe4`).

**The live calendar it links to:** the demo shop's page *Julekalender* (`/no/julekalender`, page
`e2aeda1a-ccb8-42fb-903c-74594b79a805`, published, in no menu), made the same day with 21 day prices as campaigns (*Christmas
calendar, door N*) and three greeting doors. Door 3 first held the demo lamp, which is kept sold out for the back-in-stock tests,
so doors 3 and 4 swapped products (the tote bag today, the lamp tomorrow). The demo shop has no English market, so the card says
the calendar is in Norwegian.

**Before publishing:** looked at in a local build with the site's theme, CSS and text styles, at desktop and phone width; nothing
is wider than a phone. Screenshots of the calendar (the doors, an opened door's reveal, a phone) would make the feature rows
better: none were added, as the owner's feature pages have none. It belongs in the *Explore* menu's *Marketing & Analytics* group
(the owner's to approve). After Christmas the demo calendar says it is over; the card can then go, or point to next year's.

### Front page, 8 December 2026

The owner asked to look at the front page's copy and layout ("the choice/use of colors, the way it represents Kaizena Flow") and to make
it again "to better fit the product, ecosystem and vision", as a draft. The live page (1 December) framed Flow as a shop builder
(*Create - Scale - Succeed*, a shopping bag), never showed the parts beyond the shop or the octopus that joins them (D904), mixed five
colours with sand that stays sand in dark mode, and claimed what is not built (*any language*, *any currency*, *any system*,
*Scale infinitely*, *24/7*).

The draft has six rows in the front page's own palette (`docs/site-design.md` 3.1): the hero (*One platform for your whole business, and an
AI manager to run it*) beside an app preview of the AI manager's morning briefing; the eight parts, each working alone, linked only to
pages that are live; the octopus band, the page's one bold moment, a diagram in an HTML component whose arms draw out once as it comes into
view (never with reduced motion; the site's own Montserrat and Inter by relative address) and three pairs that are built (P8.3a, b, d);
*You decide how much it does*, the three levels and what always waits (D309); Europe in four facts; the way in. Every line's source is
beside it in the generator. No issues and no claims found, in either language.

**Norwegian:** the page is built twice with the same ids and the Norwegian becomes its `nb-NO` translation (87 texts; only *Kaizena Flow*
and *Work* stay as they are), kept whole by the save's `cleanTranslations`. The product's own Norwegian words are used (KI,
Kundestøtte, Avtaler og kontrakter, Spør meg først); the AI manager is *KI-sjefen*, short for the site's *KI-butikksjefen*, since it runs
more than the shop (the owner's to change). An HTML component is not translated, so the diagram's script shows its Norwegian labels when
the page's address ends in `/no` (a frame made from `srcdoc` has the page's address as its base).

**Saved** as the draft over the live row, as the editor's save does (`draft`, `updated_at`/`updated_by`, a `saved` version, a
`store.page_saved` entry). It went in four steps, because one statement of the whole page was too long to send safely: each step applied
only to the draft the step before left (by its md5), the first only to the row as last read (`updated_at`), and the last only if the whole
draft's md5 was the checked JSON's (`06f6f1fd633ca559e8bb2fd43dd00143`); it then wrote the version and the entry. Tried first on a local
copy. The live page is unchanged until the owner publishes it.

**Before publishing:** looked at in a local build with the site's theme, CSS, header, footer and fonts, at 1440 and 390 px, in dark mode
and in Norwegian; all text meets 4.5:1. To decide: the parts' cards can link to `/support-desk`, `/email-automation`, `/work`, `/deals` and
`/projects` once those drafts are published.

**Dark, the same evening.** The owner found the light draft's colours "a bit dull and corporate" and asked for "something a bit more
engaging and unique, yet trustworthy and professional", dark. The rows and words are the same; the colours are now deep water at night
(`docs/site-design.md` 3.1): a deep indigo made from lux-purple, aqua for the AI manager's light, amber for the owner's own (the button,
what waits for a yes), three still glows that each end on the page's colour so the rows meet without a seam. The page's own CSS darkens
the theme's colours under it (the header, the bottom bar, the menu, the app previews), paints the buttons amber over the site CSS's ink
and hides the footer's brown and sand, on this page only. The diagram's frame now keeps its element's colour scheme (`normal`), or the
browser paints it opaque. The ids are now made from a hash of their place, so building the page twice gives the same JSON and the next
save changes only what changed. Saved the same way, in four guarded steps (the first only over the light draft, `06f6f1fd…`, as last
read), to `844836f1ea539c93abbe9ed5cde8c8cd`, with a `saved` version and its entry; the light draft stays one version back.

**Ink, the same night.** The owner found the dark draft "could be more modern, less how we in the nineties pictured how beyond 2000
would be" and asked for research into how sleek, exciting pages are made in 2026. What the research found (Figma's
[web design trends](https://www.figma.com/resource-library/web-design-trends/), Muzli's
[landing page trends 2026](https://store.muz.li/articles/landing-page-design-trends-2026), SaaSFrame's
[SaaS landing page trends](https://www.saasframe.io/blog/10-saas-landing-page-trends-for-2026-with-real-examples), Webflow's
[web design trends 2026](https://webflow.com/blog/web-design-trends-2026), and the product sites they cite): what dates a page is saturated
navy, neon glow, glowing orbs, pill nodes, everything centred and a geometric display face; what reads as now is a nearly neutral black,
very large tight headlines that carry the page, the real product shown crisp and unlit, one crafted, textured element instead of effects
everywhere, hairlines rather than cards, and one orchestrated moment of motion. The rows and words stay; the look is now ink
(`docs/site-design.md` 3.1): Ink `#0c0d12` with no glow, Mona Sans headlines at 76 and 40 to 56 px, each a sentence and a quieter
continuation (`kf-quiet`), the hero left-aligned, the parts and facts on hairlines, and one crafted thing: a panel of floating ink
(suminagashi) under the briefing, an SVG drawn by the generator and kept in the page's CSS as a `data:` address. The briefing gained the
week's orders as bars; the octopus is now fine lines, its arms drawing out once and then one pulsing at a time while it is in view. Indigo
is the AI manager's, Saffron the owner's yes. No issues and no claims, in either language; axe finds nothing on the page (the shared
footer's logo link has no name: the owner's footer). Saved the same way, in four guarded steps (the first only over the dark draft,
`844836f1…`, as last read; the third built the new draft in the statement and wrote it only if its md5 was the checked one), to
`8b75976d3ae10727921d664f61ea8623`, with a `saved` version and its entry; the dark and light drafts stay one and two versions back.

**Its own worst critic, 9 December.** Asked to be my own worst critic, and to build what the page lacked along the way, I found the ink
draft let down by its build, not its colours: the headlines ran to two sentences each, the product sat below the first screen, three rows
in a row were the same hairline list, the levels were described rather than shown, Europe looked like the parts, the marbled panel was a
cream block that outshouted the page and was drawn in page CSS, and none of the builder's own motion was used. Four components were built
for it, each for every store and the platform alike (`docs/rules/admin/website.md`): tabs and accordion sections that hold components as an
FAQ's answers do (D208, now *panels*); tabs that move on by themselves, pausing on hover and focus and stopping on a choice; a column that
stays in view while its row scrolls; and the *Marbled ink* gradient, lines of ink dropped on water and stirred, worked out in code with the
mathematics of marbling (`src/lib/marble.ts`). The page now has short two-tone headlines with the rest under them, the hero beside its
lead so the window shows on the first screen, the window on a still radial backdrop (the marbled lines were tried there first; the owner
found them too much behind it), the parts beside a headline that stays in view,
the three levels as self-playing tabs each holding a chat of that level at work, Europe as a raised band with its facts side by side, and
motion from the builder's library (*Blur and rise*, *Fade up*, *Settle with scroll*). No issues and no claims in either language. The draft
in production stays the ink page until this code is live: a page saved with the new components before then would not pass the live schema.

### Scroll motion, 12 December 2026

The owner asked for a show page of every scroll motion effect, "spectacular", that also moves in the builder. Its subject is motion, so
its parts move throughout: the chorus (four words as large as the screen allows, each on a scroll path of its own), the path's seven ways
in, five waypoints and five ways out (D961), the nine fixed effects beside a headline that stays in view, the four background effects,
questions and the end. The drawn window of the Motion tab lists the settings the part beside it uses, not ticked tasks. Every line is
built (the builder has each effect it names), and the Norwegian is its `nb-NO` translation, built from the same ids.

**Saved** as a new draft of Kaizena Flow's own store (`published` null, a `saved` version, a `store.page_saved` entry), once production
ran the scroll paths (c759da7): five guarded steps, each only over the draft the step before left, the last only if the whole draft's md5
was the checked JSON's (`08d45366c38772f61357cd91d2630427`). **Before publishing:** looked at in a local build at desktop and phone width
(nothing wider than a phone) and in the builder's canvas with Preview motion on. It is linked from nowhere yet: the page builder's page
could point to it (the owner's to approve).

### Online courses, 15 December 2026

C4.3 of `docs/courses.md`: Courses is sold on its own since C4.1 (D1005) and sells from a workspace since C4.2 (D1008), so it has its product
page, made in ink like Projects: the hero (*Teach what you know. Sell it as a course.*), the window of a published course with its students,
lessons and sales, a list of what a course is made of, a band on learners and sales, *Works with* (subscriptions, the page builder's locks,
the AI manager), four questions and the end, each main action to `/sign-up/extensions?with=courses`. Its touch: as the window comes into
view, the three students' rings fill one after the other (a registered custom property, `--kf-ring`; without motion each ring stands at its
value). Every line is built (its sources are beside each row in the generator); held back: members-only courses in a workspace, the course
site's own domain and look, the sitemap and search (a store's site), sections, drip, quizzes and certificates, and prices. A sale in the
window shows no price: the claims filter refuses one.

**Saved**, once C4.2 was live (fb191ad), as a new draft of Kaizena Flow's own store (`published` null, a `saved` version, a
`store.page_saved` entry) in three guarded steps, the last only if the whole draft's md5 was the checked JSON's (`dbb406e8eaa55d6b331bac3dd4e7710b`).
Its Norwegian says *KI*, as the site's other pages do. **Before publishing:** looked at
in a local build at desktop and phone width, with the rings filling; the sign-up it leads to ticks Courses. Read aloud, slides and the
presenter work once the Azure Speech key is in production's settings, so it is published after that.

**Menu and footer** (the owner's *Yes*, the same day): `chrome.test.ts` puts *Online courses* (*Nettkurs*) after Appointments in the
*Sell* column of both. The menu row was written in one guarded step, only over the 43 items it held (md5 `b4c4fd102e6b2c7eadacef787744a420`,
the generator's before the change), now 44 (`b56f8f0f7e3b12315798d1eaddb13e1b`), with the `store.menu_updated` entry the admin writes,
and the store's cache tag refreshed; the menu leaves the link out until the page is published (D54). The footer's links are text, which
nothing hides, so its new draft (`abec8805820c92bee8cf17d3fcec6c6b`, a `saved` version and a `store.footer_saved` entry) was saved over
the published one (`481d7e43aec6408081fe8ff3d6dcbdcc`) and **is published after the page**. `switch-plan.ts` lists the page in
`AFTER_SWITCH`, so the switch's check counts the footer's link as live.
