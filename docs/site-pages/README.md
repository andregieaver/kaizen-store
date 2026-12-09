# Generators of Kaizena Flow's own pages

Pages of kaizenaflow.com made from `docs/site-design.md`'s recipes by code kept here, so a page can be made again when the product moves on.
The comparison pages have their own generator (`docs/comparison-evidence/pages/`, `docs/comparison-pages.md`).

| Page | Address | Generator | Row id |
|---|---|---|---|
| Store Manager | `/store-manager` | `store-manager.test.ts` | `6adcc040-3916-4a40-81b2-7e6cff781b40` |
| Languages and Currencies | `/languages-and-currencies` | `languages-and-currencies.test.ts` | `664ec8d9-171e-4c8f-bfe7-b66151da30f3` |
| Investors | `/investors` | `investors.test.ts` | `a4ec2279-6f0f-443c-a2fc-bb315ee76044` (Kaizena Flow's own store) |
| Mission Statement | `/mission-statement` | `mission-statement.test.ts` | `f3a4b3cd-35bf-4ed0-bcd7-84e96178eb91` (Kaizena Flow's own store) |
| Support Desk | `/support-desk` | `standalone-products.test.ts` | `194e74a0-39f9-428a-b57d-ac90f5ed464d` (Kaizena Flow's own store) |
| Email Automation | `/email-automation` | `standalone-products.test.ts` | `abd30949-ef48-4b8d-9d39-78067241e3f3` (Kaizena Flow's own store) |
| Work | `/work` | `standalone-products.test.ts` | `7232b055-590c-4997-93a0-e219f47088cb` (Kaizena Flow's own store) |
| Deals and Contracts | `/deals` | `standalone-products.test.ts` | `c1ad81a3-1d53-4a1a-a8d1-b69d7a1f1f1b` (Kaizena Flow's own store) |
| Projects | `/projects` | `standalone-products.test.ts` | `fa016e02-6bf6-463d-b3f0-47ed756411c1` (Kaizena Flow's own store) |
| Christmas Calendar | `/christmas-calendar` | `christmas-calendar.test.ts` | `e838d098-67f2-4e1e-a60a-3fd9e3bff92b` (own store) |
| Front page | `/` (`home`) | `home.test.ts` | `fa20cec5-2711-4f2a-a24e-93d417fd154b` (own store) |

`try-the-page-builder.test.ts` (*Try the page builder*, D457 S4) is here too, with its own parts and its notes in `docs/builder-sandbox.md`.

The parts the pages above are built from (the hero, three cards, feature rows, highlighted cards, questions, the end) and the check are
`parts.ts`, in the shape of the feature pages the owner published on 5 November 2026 (`docs/site-design.md` 6.11).

## Running one

```bash
pnpm exec vitest run --config docs/site-pages/vitest.config.mts
```

Each generator builds its page, checks it as the editor's save does (`pageInput`, then the page checker `pageIssues()` with the platform's
theme and text styles) and runs the claims filter (`findClaims()`) over its words; the test fails on a blocking issue or a claim. It writes
`{page}.page.json` and `{page}.check.json` to the system's temporary folder (`kaizena-site-pages`), never into the repository. Each run makes
new part ids.

## Saving one

**Where:** while kaizenaflow.com is served from Kaizena Flow's own store (D484, since 7 November 2026), its pages are that store's rows
(`store_id` the house store, `commerce.house_store()`): a new page is inserted there, with its `saved` version and a `store.page_saved` entry, as
`savePage()` does for a store. The platform's own rows (`store_id` null) no longer draw the site and refuse to save while the switch is on.

As `docs/site-design.md` section 9 says: the page is saved as a **draft** over its row, as the editor's save does for a live page (`draft`,
`updated_at`/`updated_by`, a `saved` version in `commerce.page_versions`, a `platform.page_saved` entry in the activity log), in one
statement guarded by the row's `updated_at`, so an edit made meanwhile is never overwritten, and by the md5 of `jsonb::text` the checked
JSON gives, so the stored draft is exactly the checked page. **The live page is unchanged until the owner publishes it** at Website → Pages.

## Store Manager, 5 November 2026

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

## Languages and Currencies, 5 November 2026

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

## Investors and Mission Statement, 7 November 2026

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

## The four product pages, 20 November 2026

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

## Projects, 26 November 2026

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

## Christmas Calendar, 3 December 2026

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

## Front page, 8 December 2026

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
