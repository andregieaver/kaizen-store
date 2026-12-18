# Rules: The admin's frame, accounts, security and the platform

Part of the admin's rules (`docs/rules/admin/README.md`), moved verbatim from `docs/rules/admin.md` on 31 October 2026 (PSI CODE-05).
CLAUDE.md names this file in its map; find a rule by searching for the path, component or table you change.

## The admin's three levels (D107, `docs/admin-navigation.md`)

- The admin's three levels (D107, `docs/admin-navigation.md`): platform
  (`/admin/platform`), the store owner's control center (`/admin`,
  `/admin/stores`, `/admin/account/…`) and a store (`/admin/{store}`), all in
  one shell, `AdminFrame`: the level switcher and account menu in the header
  (`LevelSwitcher`, `AdminAccountMenu`; the account menu is a disclosure, its
  panel plain links and controls, never `role="menu"`, `a11y.spec.ts`), the level's daily sections as `tabs`,
  the rest as sidebar `groups`. The top bar's right side holds three things (D938): the page finder,
  the AI manager, the account menu; a new control goes elsewhere, a level's own link (*View store*) beside its name. In a store the switcher's menu ends, for its owner, with *Rename this store*: Settings → Company with the name field open and focused (`?rename=1`; the row is *Store name and business* and shows the name). A level's
  layout supplies only those; a new
  page goes in exactly one level's tabs or groups and in `ADMIN_PAGES`. The
  platform's sections (D144) are one structure, `PLATFORM_SECTIONS` in `src/lib/platform-nav.ts` (D877, shaped as `STORE_SECTIONS`:
  key, label, icon, start, hub, intro, area, groups of items each naming its area); its tabs with their counts, sidebars, pages of cards
  and permission areas are derived from it (`platformNav()`, `platformNavAreas()`), so the layout lists none by hand. A new platform page
  goes in one section's items, under an item's or a section's address, or in Home's (`PLATFORM_HOME_PATHS`), and in `ADMIN_PAGES`;
  `platform-nav.test.ts` fails on a page folder in none. The shell takes them as `areas` (`NavArea`) with `wide`. The store (D147) and the owner's level are built the same way: `src/lib/store-nav.ts` (a new store page goes in one
  section's items, or Home's, and in `ADMIN_PAGES` (D881); Marketing, Website and Settings open on a page of their own) and
  `src/lib/owner-nav.ts`; pages use the whole width, so no `max-w-*xl` on a page's root. The owner's overview is `controlCenter()`
  (`src/server/control-center.ts`, pure
  parts in `src/lib/control-center.ts`: one statement for the stores, then one wave with one statement per key set, 16 statements in
  2 waves for one store, held in `control-center.int.test.ts`); the platform's is `platformOverview()`.
  What needs attention is one source (ecosystem plan E2.1, D713): every item of `attentionFor()` has a kind (`ATTENTION_KINDS`),
  and the queues E2.1 added (disputes, the AI manager's decisions, leads, the day's activities, blog comments) are counted per store in
  SQL in `src/server/attention.ts`, which `controlCenter()` calls with the member's gates and the briefing reads through
  `storeAttention()` (the team's view, in every admin language). A new queue that waits on people is counted there, gated by the key of
  the page that acts on it, given a kind and words in `home`'s `attention`, and so reaches Home and the briefing at once.
  Owner pages go under `/admin/account/…`, never a new `/admin/{word}`, which
  would take a store address. A layout's auth check does not stop its page
  streaming: every page checks for itself.
- One store, one level (D938): a person with one store and nowhere else to go (`onlyStore()`,
  `src/lib/one-store.ts`) has no control center, no switcher and no Home tab at the owner's level. Whatever offers the control
  center asks that rule (`hasControlCenter()`, `ControlCenterLink`), never `stores.length === 1`: it forgets workspaces, hostings
  and the team.
- The menu is built by `storeNav()` once per shell render; `permissionOfPath()` is memoised by path and access,
  never by anything of the member.
- `docs/admin-navigation.md`'s tables of each level's tabs and every page are written from the three nav files (D885,
  `src/lib/admin-navigation.ts`): after changing a menu, run `pnpm nav:write` and commit the doc with the change;
  `src/lib/admin-navigation.test.ts` fails in CI while they differ (`pnpm nav:check` locally). Never edit between its
  `nav:generated` markers; the words around them are kept by hand.

## A page every store needs sits where every store has it (D1026, `src/lib/store-nav.ts`)

- A page that is not about selling never hides with the shop because of the section it sits in: Emails and Custom fields are under
  Settings → Tools, as the platform's Emails is under its Settings, and Overview and Live are every store's (a website's show its visitors,
  enquiries and sign-ups). A section with no page left for the store is not drawn (`storeSections()`).

## Say where you are: the section above the title, one link marked (code review 2.2, D873, `src/lib/nav-current.ts`)

- A page passes no `eyebrow` to `PageHeader`: its section's word is drawn from the address (`SectionEyebrow`, the label of the tab the
  rail marks, from the tabs and sidebars `AdminFrame` hands down in `NavHereProvider`, in the menu's own words). None on Home's pages,
  where the title or the way back says that word, in a sample header (`as="p"`) or outside the frame; a page's own `eyebrow` wins, `false` for none.
  A level's Home tab carries `home`. A server component is never told its address: no `headers()` read for it.
- Each list of the menu (the tabs and rail, a section's sidebar, the phone menu's sections and, apart, its pages) marks one link, the one
  whose address the page is deepest inside (`currentIndex()`, the rule of `sectionOf()`); a page shows the sidebar of the section it is
  deepest inside (`placeIndex()`). No special case per page: `store-admin-nav.test.ts` walks every address of the three levels (menus and
  `ADMIN_PAGES`) and fails on a second mark. The platform's tabs and sidebars are `platformTabs()` and `platformAreas()`, from `PLATFORM_SECTIONS`.
- A menu's group heading is `text-eyebrow text-muted uppercase`; a count beside a link is read out in the shell's words
  (`frame.waiting`), never fixed English.
- The level switcher keeps the page when switching store: its link asks the other store's Home (`?keep=`, `switchHref()`), which opens
  that page when it is in the admin map with no record in its address, is not Home's, and is offered to the person there (`keptPage()`),
  else redirects to itself.
- The kit's index brings every piece into a client bundle that imports it: a client part, and any file one reaches by static import,
  takes the pieces from their files (`@/components/admin/ui/button`, `./ui/card`), the boundaries and the pages before sign-in too; only
  server code imports the index, and no route outside the signed-in admin and the builder's sandbox reaches it (`ui.test.ts` holds both).

## The phone's menu: a section pressed shows its pages (D940, `AreaMenu` in `src/components/admin/store-admin-nav.tsx`)

- The menu's sections are a grid, four to a row, every one in view. Never a row that scrolls sideways: Settings was out of sight.
- A section with pages of its own shows them when pressed and the menu stays open (the owner, 6 December 2026); it is followed as a link
  only when its pages are the ones shown, or it has none. Its pages are found by its own address (`placeIndex(tab.href)`), at all three levels.
- A section's first page that is none of its sidebar's (Marketing, Website, Settings) leads its pages in the menu, by the section's name.
- Settings' page of cards has no sidebar beside it, a store's and the platform's: the cards are the map. Other sections keep theirs.
- A row of tabs or filters never scrolls sideways without a sign of it: wrap it (the Support inbox's tabs), or show what is cut.

## One source for a page's name: the admin map takes it from the menu (code review 1.19, D881, `src/lib/page-names.test.ts`)

- An `ADMIN_PAGES` entry never names its section: its `group` is the section whose tab the frame marks on its address (`sectionOf()`,
  `platformSectionOf()`, `ownerSectionOf()`), Home for Home's pages, and a page in the menu carries the menu's word as `navLabel`
  (its sidebar item's label, or the tab that opens it). A page's title is the menu's word; a fuller title stays only where
  `page-names.test.ts` lists it with its reason (`FULLER_TITLES`). Renaming a page is renaming its menu item: the map, the AI and the
  docs follow. A new page in a sidebar needs no group or label of its own in the map.
- Whatever names a page to a person or to the AI says the menu's word: `pageName()` in English, `pageNameIn()` in the account's
  language (for a page in the menu its title in `pages.nb.ts` is the menu's Norwegian word, `admin-pages-nb.test.ts`). The page
  finder, the AI manager's map (`adminMapText()`, in the menu's order), its page tools and first suggestion, Kaizena Flow support's
  page links, the docs guide and the docs' *In the admin* line (section › page) read them, never `title` alone.
- The tests: every menu page's word, section and title, the frame's mark on every map page equal to its group, each platform group
  one of its tabs (`page-names.test.ts`); the rendered tabs and the word above the title equal the group at all three levels
  (`store-admin-nav.test.ts`, `section-eyebrow.test.ts`).

## The admin's look (D149, D217–D232, `src/app/admin/admin.css`, `docs/admin-style.md`)

- The admin's look (D149, D217–D232, `src/app/admin/admin.css`, `docs/admin-style.md`): admin pages are written in the colour
  roles (`bg-card`, `bg-sunken`, `bg-canvas`, `border-line`, `border-edge`, `text-ink`, `text-ink-2`, `text-muted`, `divide-line`,
  `bg-brand text-brand-ink` for the main action, `bg-inverse text-inverse-ink`, `bg-{signal}-soft`/`-solid`, `text-{signal}-text`,
  `border-{signal}-line` with signals `positive`, `warning`, `danger`, `neutral`, `insight`), never the older names
  (`bg-background`, `bg-surface`, `border-border`, `bg-foreground`, which `admin.css` still maps for what draws a store's look)
  and never a fixed palette colour (D224, `admin-type.scan.test.ts`), so they follow the scheme, in light and dark, for free. The
  main action is a `bg-brand text-brand-ink` pill (lifts on hover); a field is an `input`/`select`/`textarea` (brand ring on
  focus, whatever its border class); a form that works sets `aria-busy` on itself (`ActionForm` does) and its disabled submit
  button shows a spinner; a loading placeholder is `animate-pulse rounded-lg bg-background` (it sweeps). Everything that restyles
  an element carries `:not(:is([data-theme-canvas], [data-theme-preview]) *)`, so a store's page previewed in the admin keeps the
  store's look, and every motion has a `prefers-reduced-motion` stop (`admin-css.test.ts` holds the scoping). Its successor is
  designed in `docs/admin-style.md` (colour schemes as roles, `meadow` first, and named layouts, `rail` first). Step 1 is built
  (D217): a scheme is `src/app/admin/schemes/{id}.css` setting every role of `ADMIN_ROLES` (`src/lib/admin-schemes.ts`) in light
  and dark, imported by the admin's root layout before `admin.css`, which reads roles only (never a colour; the old token names
  map onto roles) and `admin-schemes.test.ts` holds each scheme to `CONTRAST_RULES`; new admin code may use the role names
  (`bg-canvas`, `bg-card`, `bg-sunken`, `text-ink`, `text-ink-2`, `border-edge`, `bg-brand text-brand-ink`,
  `bg-{signal}-soft text-{signal}-text`). A new role goes in `ADMIN_ROLES`, every scheme and the `@theme`. Step 2 (D218): the
  admin's components are `src/components/admin/ui/` (`Button`/`ButtonLink`, `Chip`, `TrendChip`, `CountBadge`, `Card`, `KpiTile`,
  `ShareBar`, `ScoreBar`, `InsightPanel`, `List`/`ListRow`, `PageHeader`) with the type scale and shapes as Tailwind names
  (`text-display`, `text-title`, `text-body-strong`, `text-caption`, `text-eyebrow`, `rounded-card`, `rounded-pill`, …); a new
  admin page uses them, and they stay in the roles only (`ui.test.ts`). Step 3 (D219): layouts are `ADMIN_LAYOUTS`
  (`src/lib/admin-layouts.ts`, `classic` and `rail`) chosen per level by `LEVEL_LAYOUTS` and drawn by `AdminFrame`'s `layout`,
  which renders only a layout's regions; a store's admin, the platform (`platformTabs()`) and the owner's level (`ownerTabs()`)
  are `rail` (`AdminRail`: the sections as icon tiles, Settings or Account at the foot by `foot`; D220), hosting `classic`; a new
  level's sections are its tabs, which the rail draws. Step 5 (D221): the schemes are `meadow` (default) and `indigo`, chosen per
  account on Your account (`SchemeField`, `accounts.admin_scheme`, `kaizen_admin_scheme` in the browser, `adminSchemeScript()`
  before paint, `AdminSchemeSync`); a new scheme is a file, an `ADMIN_SCHEMES` entry, an import in the admin's root layout and the
  `accounts_admin_scheme` check widened in a migration. Pages are moving to the components (D223): the admin uses no
  `font-semibold`/`font-bold`, a page's title is `text-display text-ink` (better: `PageHeader`), a section's card `rounded-card`,
  buttons pills (every `button`, `Link` and `a`, D231), section titles `text-title text-ink`, figures `text-metric`, labels
  `text-eyebrow`, boxes within a card `rounded-panel` and a white box on the canvas a card (`CARD_CLASS`, D232)
  (`admin-type.scan.test.ts`; the builder's stand-ins, the theme editor's preview, store previews, packing slips and print routes
  keep their own look); `Stat`/`Attention`/`Section` in `overview-parts.tsx` are drawn with the components. A signed-in page is
  titled by `PageHeader` (`back`, `title`, `status`, `meta` for facts, `description` for a sentence, `actions`; D225, the scan
  test refuses a page's own `h1`) and a section is a `Card` (`title`, `description`, `aside` for its action; D226: a box named
  another way keeps its element with `CARD_CLASS`, never `rounded-card border border-line bg-card`); a list of records (things you
  open, a few facts each, nothing edited or compared down a column) is a `List` in a `Card` with `ListRow`, `RowLead`, `RowFact`,
  `RowActions`, a `Chip` for status and `RowAmount` (D227), and a table stays for figures compared, rows edited or selected, a
  document's lines and values to copy. A page before a person is let in (sign-in, two-step, forgotten password, OAuth consent) is
  drawn by `FocusFrame` (the `focus` layout, D228: Kaizen's mark and one card, `FocusHeading` where the title depends on what the
  page finds), never a `main` or `h1` of its own. A signed-in page that is one task on its own is drawn in `focus` within its
  level by `AdminFrame`'s `focus` (D229: addresses as a pattern, a way back, a title; no rail, sidebar, menu or actions), as the
  store's setup wizard is. A tool with columns of its own (a page editor, the media library, a support inbox) is drawn in
  `workspace` by the level's `fullWidth` pattern (D230: the rail narrowed to 64 px, no sidebar, the whole width), or
  `workspaceLinks` when its section's pages must stay in reach (the inbox: they become links in the top bar, `AreaLinks`). The
  scheme preview page is `/admin/account/appearance` (D222, `SchemePreview`): a scheme's file also styles
  `[data-scheme-preview="{id}"]` (and `[data-preview-mode="dark"]`), so look at a new scheme there before offering it. A new link
  in the admin's frame or a list row is an `AdminLink`, not `next/link`'s `Link`; a raw `Link` there is fetched on sight and
  breaks `e2e/signed-in/prefetch.spec.ts`.

## The admin's links say what they may fetch ahead (bloat review step 2.6)

An admin link is an `AdminLink` (`src/components/admin/ui/link.tsx`: on top of `PolicyLink`, fetched on intent unless a policy is given),
and a new file may not import `next/link` (the ratchet count `directLinks` only falls). The table of policies is in `docs/performance.md`
under *What the router fetches ahead*.

## The admin kit: fields, empty states, confirms, pagers and searches (code review 1.12, D818, `src/components/admin/ui`)

- A field is `Field` (label, hint and the problem under it, tied by `aria-describedby`/`aria-invalid`; `required` marks it) around
  `TextInput`, `Select` or `TextArea` (`fieldClass()` for a box drawn another way); an empty list is `EmptyState` (title, a line, one next
  step); a list's pages are `Pager` (by number or by cursor, links that work without script) and its search `ListSearch` (a GET form,
  `keep` for the list's other values, `tools` in the bar, `aside` beside it).
- A list shows a hundred a page by number (`LIST_PAGE_SIZE`, `listPage()`, `listOffset()` in `src/lib/list-page.ts`; code review 1.13, D834): its read
  counts what its filters find in the same statement and ends its order on a unique key, the page draws `Pager` with the query's other values, so
  a list that holds more than it shows says "100 of 150", and a page past the last opens the first. Only a list whose rows keep arriving pages by
  cursor (Orders). Its search is `ListSearch`, its views and filters in the same form; a bulk *choose all* says whether it means this page or every
  match on all pages. Customers, Products, Invoices, Returns, Pages, Articles and the platform's Stores and Customers do.
- An empty screen or list, at all three levels, is `EmptyState` (code review 2.9, D845): its title says what is missing in plain words, a
  line says what goes here only where it helps, and `action` holds one next step, a `ButtonLink` (usually the page's own *make the first*,
  else an import, a setting or the page where it is made). Where the header or a form beside it already holds that step, the box has no
  action: two links of one name confuse people and tests. A search or filter that matched nothing has its own title ("No product matches
  …") and *Clear filters* (`KIT_WORDS[lang].empty.clearFilters`, handed to a client part) back to the list without its query, unless the search bar already has that way back.
  Inside a card or a dialog it is `compact`; a phone's plain line is kept with `className` (`max-sm:border-0 max-sm:p-0 …`). A person with
  no store gets who to ask and *Start a store* (the control center, `/admin/stores`). The ratchet's `adminFiles.emptyBlocks` (a centred box
  with `p-6`+, a thin dashed box with muted words, a card holding only a word of nothing) is none but those named in the test (drop targets, and the page finder, kept out of every admin route's first scripts),
  and `adminFiles.emptyLines` (a word of nothing alone in a bare line) only falls.
- Anything that asks first is `ConfirmButton`: the admin's `Modal` with the action's own words (the question's first sentence its title,
  the confirm word, *Cancel* focused), then its `action`, or its form submitted with it as the submitter; `ask={false}` where nothing needs
  asking, `cancel` where *Cancel* would read as the action's own. Never `window.confirm`.
- All but `ConfirmButton` hold no state, so server pages and client parts draw them; its dialog loads on the first hover, focus or press.
  Their words are the server area `kit` handed as props, and `common.form.cancel`. Import `ConfirmButton` from `ui/confirm-button`: the
  kit's index is reached by every route's server code, the storefront's included, so it names no client part but the link (`ui.test.ts`).
- The ratchet (`src/server/ratchet.scan.test.ts`) lists hand-written field boxes and pill links per file (`adminFiles`) and counts the
  files calling `confirm(` (`confirmFiles`) in `src/app/admin`, the platform's and the owner's pages included, and `src/components/admin`;
  none may rise. `docs/admin-style.md` 5.10 has the look.

## Basic and Advanced views (D454, D884, `src/lib/admin-view.ts`, `docs/audits/admin-usability-2026-11.md`)

- Basic and Advanced views (D454, `src/lib/admin-view.ts`, `docs/audits/admin-usability-2026-11.md`): every level of the admin (a store, the platform and the owner's level, D884) lists each section's everyday pages in **Basic**, the default for every account, and every page in
  **Advanced**. The choice is the account's, one for every level (`accounts.admin_view`, saved by `adminViewAction()` from the switch in
  the account menu, `AdminViewRow`, and on Your account: never in the top bar, D938) and is held for the page by `AdminViewProvider` in each level's layout, from the
  account the layout already reads (no new `cookies()` or `headers()` read), so the sidebar (`StoreSidebar`, `AreaLinks`), the phone's
  menu and the pages of cards that follow it (`HubCards`) change at once without a reload. A page is in Basic when its item says
  `basic: true` (`StoreItem`, `PlatformItem`, `OwnerItem`) or it is where its section's tab leads (`advancedIn()`, the one rule of the
  three levels). Basic hides links, never pages: an address, Home, the setup checklist or the AI manager still open any page, and its
  sidebar then shows it (`shownIn()`). While Basic is on, each sidebar's foot and each page of cards that follows the view say it once, in one line
  (D938): how many pages Advanced adds here, which is the press that shows them (`BasicViewHint`, a button, no paragraph); no Home says
  it and nothing else explains the view. A Settings page of cards lists every setting in either view (D597; the platform's too). A new page chooses:
  `basic: true` only for what most people at that level use every week (`store-nav.test.ts`, `platform-nav.test.ts` and
  `owner-nav.test.ts` keep Basic under half the pages, at most 12 a section, some in every sidebar, and list each section's by name). A
  sidebar of many pages is in groups under headings, as a store's: the platform's Settings in six (Site, Money and tax, AI, Apps and
  connections, Privacy and law, Running the platform) and the owner's Account in three (Personal, Billing and usage, Apps and themes); a
  new page goes in the group a person would look in, and a new heading needs its Norwegian (`admin-nav-words.test.ts`). Every page in a
  sidebar or on a page of cards, at all three levels, has an `icon` that `NavIcon` draws (the test refuses a name the set lacks; a new icon
  is a key in `nav-icons.tsx`, lucide at the sections' stroke). The rail shows its sections' names on screens `RAIL_NAMES_WIDE` and wider
  until the person narrows it, which is kept. A narrow rail's tile names itself under the pointer or the keyboard, drawn on the body
  above everything (the sticky rail is a layer of its own, and the builder's sidebar covered a name drawn in it); Escape hides it
  (`e2e/signed-in/admin-rail.spec.ts`).

## Guide: the admin shown around a little at a time (D909, `src/lib/guide.ts`, `src/server/guide.ts`, `src/components/admin/guide`)

- Guide shows a person around each level's admin where they already are, a little at a time, at a store's level, the platform's and the
  owner's control center (`level` `owner`, its places from `ownerGuidePlaces()`: the tabs `ownerWho()` gives the person); a sandbox store
  has none. Its rules are pure in `src/lib/guide.ts` and read the same in the browser
  and on the server: three ways to speak up, loudest first, each with a budget. A **spotlight** dims the page around one place: only the
  welcome on Home, at most one a day (`SPOTLIGHT_GAP_MS`), in the device's own steps and shape (D1029: a phone's bottom bar
  stands for the rail); a step whose part is not on the screen is skipped. A **beacon** is a dot after a section's page title (or beside a part marked `data-guide-beacon="{key}"`) on the
  first visits to a core section (`STORE_CORE_PLACES`, `PLATFORM_CORE_PLACES`; every section in Hands-on), whose card opens only when
  pressed, and fades after `BEACON_FADES_AFTER` visits not pressed. A **hint** is a `GuideSlot name="hint"` in an empty page's `EmptyState` (`after`):
  part of the page, in no budget, gone once the page fills. "Later" twice and that kind stops (`LATER_STOPS_AFTER`). With no level chosen
  it is Balanced for `AUTO_QUIET_DAYS` and Quiet after. Never while the person types, holds unsaved work (`asker()` of the leave guard),
  has just arrived, has another dialog open, or is where the frame draws no rail or a narrow one (the setup wizard, the workspace tools) or on a
  page that asks for quiet (`data-guide-quiet`: Home of a store not open yet, whose one job is the way to opening, D937).
- A level's places come from its menu as the frame draws it (`guidePlacesFromNav()`: each section's tab, sidebar prefixes and everyday
  pages), so a new section is a place with no change here; its line is in the `guide` area's `places` by the section's key, else the
  menu's intro (`storeGuidePlaces()`, `platformGuidePlaces()` in `src/server/guide-places.ts`, the store layout's rule of what a member may
  open). Guide's words are a server area (`GUIDE_WORDS[lang]`), sent by its route.
- The record is one row of `commerce.guide_progress` per person and level (`store_id`, null for the platform; null with `level` `owner`
  for the control center), written only by
  `recordGuide()`, events checked by `guideEventOf()` and read back through `guideProgressOf()`; the person's choice
  (`accounts.guide_level`, null for automatic, and `accounts.guide_off`) follows them to every level. Everything goes through Guide's route
  (`/api/guide`: GET reads the record, places and words and marks found the screen's place; POST takes an event or the choice),
  never a server action, which Next queues with the router's own moves and the signed-in specs count. The layout renders `GuideProvider`
  with one prop, the level (all a screen's first scripts and document carry of Guide; an empty page's hint is a `GuideSlot`, server
  markup); the runtime (`guide-runtime.tsx`) is a chunk loaded once the screen is drawn, adds its own items to the rail's foot and beside
  the phone menu's Your account (each Guide's name alone: no count and no dot, D938; how far the person is, is said in the panel), and
  fills the hint slots by portal, and
  what it shows (`guide-layer.tsx`) a chunk loaded only when something is shown. Guide's own looks (a shadow, a width, a layer) are styles,
  not classes, so it adds nothing to the stylesheet store pages share (`e2e/performance.spec.ts`). `e2e/signed-in/prefetch.spec.ts` names
  the route's one read.
  Everything Guide did not say is in its panel (the rail's foot, the phone's menu), one press away.

## Dates in the admin (code review 1.14, D786, `src/lib/admin-date.ts`)

- An instant (a `timestamptz`) is shown with `adminDate(zone, at, style, lang)`: the store's zone on a store's screens (`adminDate(store, …)`),
  each row's own store where a screen spans stores (the control center's latest orders, the platform's lists of stores, an account's
  stores), and `PLATFORM_TIME_ZONE` for Kaizena Flow's own figures and records and an account's own. Styles: `day`, `long`, `short`,
  `dayMonth`, `dayTime`, `time`, `iso`.
- A calendar day (a `date` column, or a `YYYY-MM-DD` already worked out in its zone) is shown with `adminDay(day, style, lang)` and never
  moved; `adminDate` shows a bare day as that day too.
- Norway-only features whose days the law or the partner sets (Tripletex, Fiken, Kaizena Flow's own books) use `NORWAY_TIME_ZONE`.
- A store's today for a field or a file name is `todayIn(store.timeZone)` (`src/lib/work-dates.ts`); a typed `datetime-local` is read on
  the store's clock (`storeLocalTime()`, `src/server/discounts.ts`) and written back with `wallClock()`.
- Admin code writes no zone and cuts no date from a UTC string: `src/lib/admin-dates.scan.test.ts`.

## `/admin` has its own root layout

- `/admin` has its own root layout. People sign in with email and password, or
  with a Supabase magic link (`/admin/sign-in` → email → `/auth/callback` or
  `/auth/confirm`); only accounts (`commerce.accounts`) that belong to a store
  or run the platform are admitted (`admit()` in `src/server/sign-in.ts`), and
  every reply is the same whether or not the email has access. A password is
  set or changed at `/admin/account`; `/admin/forgot-password` emails a link
  that signs in and lands there (`next`, checked by `safeNext()`). Password
  rules are in `src/lib/password.ts`.
  There is no proxy: `getAccount()` verifies the session on each request,
  `SessionKeeper` refreshes tokens in the browser (it uses Supabase's auth client alone, `src/lib/supabase/auth-client.ts`, loaded with import() once the page is idle, at most 2 s after it; uploads load the full client on the press through `uploadToSignedUrl()`, `src/lib/supabase/signed-upload.ts`; no admin client module imports the full client statically, bloat review steps 0.9 and 2.31, `admin-bundle.scan.test.ts`), and `SessionRecovery`
  handles an expired token.
- The root layout's first script, in `<head>` before any of Next's, sets the colours, the rail and the language on `<html>` and adds the
  leave guard's Back listener (D787).
- An early press is kept (D991, `EarlyPresses`, the first thing in `<body>`; on a store, each part with a box draws it:
  `docs/rules/storefront.md`): a checkbox or radio pressed before React has its part changes in the page but React 19 never hears
  it, so a small first script keeps such a press from React and the replay presses the box again once React can take it
  (`e2e/signed-in/early-press.spec.ts`). A form sent that early (`onSubmit`, no `action` or `method`) is kept too and sent once React
  has it, never by the browser with its answers in the address (D1006). An admin screen's box needs nothing of its own for this; never answer a lost early press in
  one component.

## `/admin` lists the account's stores; `/admin/{store}/…` is one store

- `/admin` lists the account's stores; `/admin/{store}/…` is one store. Pages
  and server actions call `requirePermission(storeSlug, key)` (D158; it 404s for stores the
  account is not a member of and for a member whose role lacks the key), never a bare
  `requireMember()`. Actions take the store slug as a bound first
  argument. Owners manage staff and payment keys. Changes are written to
  `commerce.audit_log` with the store id.

## Sign-up and setup (`docs/platform.md`)

- Sign-up and setup (`docs/platform.md`): `/sign-up` stores an access request,
  asked for in three steps of one form (D456, `SignUpWizard`: the store, its
  look, the person; a new field goes in its step, and the page still works
  without scripts);
  platform admins approve at `/admin/platform`, which calls
  `commerce.approve_access_request()` (account + `clone_store()` + decision in
  one transaction) and emails a sign-in link. The owner of a store that is not
  open yet lands on its Home (D937), also from the control center's address when
  it is their only place (as it does once the store is open, D938): Home shows the way to opening, with
  one press into the wizard (`/admin/{store}/setup/{step}`), and nothing to
  oversee; *Leave setup* comes back to it. Home never sends an owner into the
  wizard (only a store the Dream Factory is building opens on its run). The
  wizard's last step opens the store and then says so: the address, *View your
  store*, *Go to Home*, and only what is left to do; Home's title then says the
  store is open until its first sale. Progress is derived from data
  in `src/server/setup.ts`, never stored separately.
- One path from sign-up to the first sale (D939, `setupPath()` in `src/lib/setup-path.ts`, read by `setupPathOf()`): the wizard's
  steps, opening the store (the milestone in the middle), then delivery prices, real payments and the plan. A step has one name
  (`pathStepName()`, the `setup` catalogue) and one rule for done wherever it is shown: Home before the store opens and after, the
  wizard's ticks and where it resumes (`wizardDone()`, `wizardResume()`), its *Still to do*, Home's next step and setup card. Never
  a second list of setup steps for a person or a rule of its own for done: add the step to the path (the AI manager's
  `setupStatus()`, `src/lib/setup-tools.ts`, is the model's list of what its tools can do). `opening.spec.ts`.

## A list with nothing in it leads to the next real step (D941)

- A list that has never held anything shows its one next step and none of the tools for a full list: no filters, search, sort,
  saved views or count of nothing. *Never held anything* is read from the data, not from the filter: a filtered list that finds
  nothing keeps its tools and says nothing matches.
- Orders (`OrderListView`, `first`): with no order at all (`toSendSummary().anyOrder`, in the statement the page already ran) the
  step is *Place a test order* in the store when checkout is on with test payments, *Switch on checkout* when it is off, and *Make a
  draft order* only for a store taking real payments. Customers with nobody (the unfiltered list's `total` is 0; never
  `customerCounts()`, which counts buyers, so someone who signed up and has not bought keeps the tools:
  `e2e/signed-in/list-pages.spec.ts`) hides its chips, search and sort. The analytics overview with nothing sold now or in the
  period before (`noSales()`) drops the comparisons and the empty product list, and offers a test order first. Marketing and Support
  already lead on.
- A new list page follows it: its empty state names the step that makes its first row, as a button, and the tools appear with the
  first row. `e2e/signed-in/first-product.spec.ts`.

## `src/server/*.int.test.ts` are integration tests against a real database (`pnpm test:int`, after `scripts/db-setup.mjs --seed`); CI runs them

- `src/server/*.int.test.ts` are integration tests against a real database
  (`pnpm test:int`, after `scripts/db-setup.mjs --seed`); CI runs them. Pass
  inputs through the same validation the app uses.

## Forms use `ActionForm` or `QuietActionForm`, which answer where the form is (code review 1.15, D829)

- A form bound to a server action is `ActionForm` (`src/components/admin/action-form.tsx`) when its action answers in words, or
  `QuietActionForm` (`quiet-action-form.tsx`) when it answers by what it does (removes, moves, switches or connects, then refreshes the
  page or goes elsewhere). Both call the action from a transition, so a refusal keeps what was typed, and post without JavaScript.
  Server actions that change a store call `updateTag()` for its store and catalogue tags.
- A refusal that names its fields (`fields`, `formProblems()`) shows each problem under its field (after its hint; at the foot of the
  kit's `Field`), the field `aria-invalid` and described by it, the first brought into view and focused; the rest are listed at the
  form's foot. *Saved* is `common.form.saved` unless the action or `successMessage` says more, and it goes on the first edit after it.
- While it works the form is `aria-busy`, takes no second submission and marks the pressed button `data-submitting` (`admin.css` spins
  it, so a server page's `Button` needs no state); `SubmitButton` and `ConfirmButton` read the work from `FormWorkContext`, as React's
  `useFormStatus` does not see an action the form calls itself.
- A form to an address (a search, a filter, a file to download) says its `method` or has a string action. The ratchet lists per file
  the forms still bound to an action by hand (`adminFiles.rawActionForms`): those left hold the answer in their own `useActionState` or
  transition, each named with why in `src/server/ratchet.scan.test.ts`, and a new one is not added.

## Unsaved work: one leave guard, and drafts kept in the browser (code review 1.16, D787)

- An editor that holds changes until Save asks before they are left with `useLeaveGuard(dirty)` (`src/components/admin/leave-guard.tsx`,
  listeners in `leave-listeners.ts`, decisions in `src/lib/leave-guard.ts`), never a `beforeunload` listener or `window.confirm` of
  its own. It covers the browser's own leaving (`beforeunload`), a click on any link in the admin (a capture-phase click listener on
  the window, before Next's link) and Back and Forward (the Navigation API's `navigate` event, cancelled before anything moves; else
  a `popstate` listener the admin's first script adds before the router's, `leavePopScript()`, as a window's listeners run in the
  order added), and asks in the
  admin's dialog (`leave-dialogs.tsx`, loaded once the editor is dirty). Draw its `dialog`; an editor's own `router.push` goes through
  `leave(go)`; a link that says it leaves without saving carries `data-leave-anyway`. An editor that saves by itself passes `links`
  (only a failed save asks).
- The page builder and the product editor also keep their unsaved changes in `localStorage` (`useBrowserDraft`,
  `src/lib/browser-draft.ts`): per owner and page, or store and product, written a moment after each change, offered back with
  *Restore unsaved changes* only onto the saved version they were made from (a page's `updatedAt`; a product's stamp without its stock,
  `src/lib/product-draft.ts`, and a restore takes the stock as it is now), removed by a save, by *Leave without saving*, after two
  weeks and at sign-out. Every read and write is tried. The other six editors keep no draft: menus, content types and field groups are
  short work; content entries may hold people's details, kept out of the browser; invoice drafts save themselves and hold a client's;
  the AI page studio's page is kept by the server.
- *Saved* gives way to *Not saved* (or the editor's word for it) on the first change, wherever an editor shows a save state.

## Server actions run through `storeAction()` / `platformAction()` (code review 1.4, `src/server/store-action.ts`): guard, language, one logged failure as a plain line

- A server action runs through `storeAction({ store, key, action, answer }, handler)` (or, on the platform,
  `platformAction({ area, access, action, answer }, handler)`; `src/server/store-action.ts`, code review 1.4): the key is checked
  (a member without it gets *You do not have access to this.* in their language, never a 404), the handler runs in the person's
  language, and anything it throws that nobody planned for is logged once (`action.failed`, the action's name and the store) and
  answered with a plain line in the form, never Next's error page; `redirect()`, `notFound()` and `refresh()` pass through.
  `answer` turns a message into the action's own result shape. The orders, returns and books actions use it; other `actions.ts`
  files move onto it when touched; the ratchet holds the number of files still off the wrapper
  (`adminRepeats.unwrappedActionFiles`).

- The action refreshes; a client part does not. An action that changes what the route shows calls `refresh()` (or `redirect()`),
  and its answer already carries the route drawn again, so the client never calls `router.refresh()` after it (that draws every
  layout and the page a second time). `router.refresh()` stays only where no action refreshed: a poll, a fetch to a route handler,
  an action that by design does not refresh. `src/components/admin/router-refresh.scan.test.ts` holds the count per file, which
  may only fall.

## Plans and billing (`src/server/billing.ts`, decision D18)

- Plans and billing (`src/server/billing.ts`, decision D18): `plans` and
  `plan_prices` (never edited in place: a new amount is a new row) are
  copied to Stripe by `syncPlans(mode)`, which records Stripe ids in
  `stripe_sync`. Platform → Plans → *Sync to Stripe* (`syncPlansAction()`) runs it and `syncExtensions(mode)` in every mode with keys, so
  one press after new live keys puts the whole price list in Stripe before the first owner pays (the page allows 300 seconds).
  The VAT on what Kaizena Flow bills a store is `billingTaxRates()` alone (D924): 25 % MVA in Norway, else a 0 % *VAT reverse charge*
  rate that prints on the invoice; a subscription takes them as its `default_tax_rates` and `changeItems()` gives an added item them too.
  Plan Checkout goes through `planCheckout()`, which asks for the buyer's VAT number (optional, never `customer_update`, which would
  rename the store's own Stripe account) and opens without the field if Stripe refuses it (`billing.tax_id_collection_refused`).
  `assignPlan()` creates a `send_invoice` subscription on
  Kaizen's account with the store's connected account as `customer_account`;
  `applySubscription()` (from actions and `/api/stripe/billing/{mode}`) keeps
  `store_billing` current. Checkout takes `storeFeeBps()`: the store's own
  fee, else its plan's while on it, else `platform_settings.sale_fee_bps`.
  The platform admin lives under `/admin/platform` (requests, stores, plans,
  Stripe). Owners choose and change plans at `/admin/{store}/billing`
  (`choosePlan()`: Stripe Checkout for the first plan, an instant prorated
  change after; `completePlanCheckout()` records it on return), and create
  more stores at `/admin/stores` (`createStoreForOwner()`, decision D19).

## The platform's Stores list (code review 2.10, D847, `src/lib/platform-stores.ts`, `storeBillingPage()` in `src/server/billing.ts`)

- Platform → Stores lists only stores, closed ones too (D171), a hundred a page with the count (D834). Its search matches the
  store's name or address, an owner's name or email (not other members) and its domains (`store_domains`, pending or active, and
  live `domain_registrations`), case-insensitively, `%`, `_` and `\` as typed. The store's state (open, suspended, closed) is the
  search form's chips with their counts (`storeListFacts()`); the plan (or *No plan*) and the subscription (trial, paying,
  overdue, ending, cancelled, read from `store_plans`) are under *Filters* in the same form, so each keeps the others and the
  pager keeps them all. `storeListFilter()` is the one parser of its address. A search that finds nothing says so in its words,
  and *Show every store* beside the bar is the way back. The page builder sandbox's funnel is beside its switch on Access requests.
  The AI manager's tool and the account's billing page read every store through `listStoreBilling()`.

## Demo stores (D1045, `stores.demo`, `setStoreDemo()` in `src/server/store-demo.ts`)

- A store a platform admin marks as a demo (Platform → Stores → the store, *Demo store*; audited `platform.store_demo_set`) is an
  owner's store that is no real business. Only an owner's store can be one (`stores_demo_kind`: never a template, a theme's starter, a
  sandbox or Kaizena Flow's own, which are left out already). It is not a theme's demo store (a starter, D175, D273). Its own dashboard
  shows its figures as always; the platform's figures leave it out wherever the owners' stores are counted or summed (the platform home,
  the briefing and the TV board: `platformSnapshot()`, `tv-platform.ts`'s `OWNERS`, `plan-analytics.ts`, `platform-channels.ts`,
  `platform-ad-conversions.ts`, `platformOverview()`), and so does an owner's total across their stores and its lists of what to send and
  what runs low (`totalSales()`, the account home). Its plan, billing, limits, usage and support are unchanged. The AI manager reads a
  demo on `list_stores`' and `get_store`'s rows (`DEMO_NOTE`) and, inside a demo store, a line of its prompt; the platform's prompt is
  unchanged. A new reader that counts or sums owners' stores for the platform adds `or s.demo` to its real-store condition.

## Accounts that own stores (D748, `docs/extensions.md`)

- **Accounts (E1)**: plans, billing and paid extensions belong to the account that owns a store, `commerce.organisations` (steps E1 to E11;
  E1 to E6 built). `stores.organisation_id` is set by the database at commit (`commerce.place_store()`): Kaizena Flow's own stores in the
  one `platform` organisation, every other in its creator's (`commerce.account_organisation()`, named after the store, never a person). No
  code writes it by hand; screens say "account", never "organisation". `src/db/organisations.test.ts` holds the rules.
- **The catalogue (E2, `src/lib/extensions.ts`, `src/server/extensions.ts`, Platform → Plans → Extensions)**: ids are fixed in
  `EXTENSION_IDS`; words, sizes, prices, bundles and grants are rows, a price never changed in place (`replacePrices()`). An account's
  standing is `extensionState()`: the platform always; every account until `platform_settings.extensions_launched_at`; then its plan's
  grants (the account's plan once billed through it, else its stores'), then its own `organisation_extensions` row. The store read carries
  the facts, read against the clock (`storeExtensionsOn()`).
- **The gates (E3)**: an extension's page, item or tool carries `extension`; its pages call `requireExtension()`, its actions and routes
  pass the extension to `checkPermission()`, `requirePermission()` or `storeAction()` (`extension-gates.scan.test.ts`); a job asks
  `commerce.extension_on()`; a writer of extension rows, grants or the launch date calls `refreshExtensionFacts()`. Deals elsewhere are
  `dealsOn(store)`, never `featureOn(store, "sales")`; `store.workOn` includes the Work extension; a desk without its extension is `off`.
- **Billed through the account (E4)**: an account with a row in `commerce.organisation_billing` has one plan, subscription and trial for
  all its stores; one without is billed store by store (`store_billing`). A store's plan, price, status, trial and fee are read from the
  view `commerce.store_plans`, never from either table alone (a budgeted job that already holds the store's row writes the view's rule out
  beside it, as `house-customers.ts` does); revenue counts one line per subscription; limits are the account's plan against its stores'
  use together. A store billed through its account refuses its own plan actions (`ACCOUNT_BILLED`). The account's subscription is
  `src/server/account-billing.ts` (`applyAccountSubscription()` alone writes the account's row and bought extensions from Stripe; metadata
  `kaizen_organisation_id` routes the webhook there). The move to one plan is `moveAccount()` (`src/server/account-move.ts`) alone, under
  `accountLock()`; it alone sets `commerce.billing_move`, which the plan's history and events skip.
- **Trials, markers and read-only (E5)**: a trial starts only through `startExtensionTrial()` (the owner, once per account per extension).
  An absent extension's pages show its marker; one in its grace period or read-only opens them under the store frame's banner, matched by
  `EXTENSION_PATHS` (one list, which `extension-gates.scan.test.ts` reads too); its writes still refuse. Account → Extensions adds or ends
  one through `setAccountExtension()`.
- **The launch (E5)**: `launchExtensions()` (`src/server/extension-launch.ts`) alone sets `extensions_launched_at`, once: every account
  moved or given its row (later ones by `organisation_billed_after_launch`), and a 60-day trial of each extension an account's
  records show it uses (`USED`) and its plan lacks. After it no account is billed store by store: a trial goes on the account's row
  (`writeTrial()`), the platform's plan buttons on a store act on its account, and `daily.extension-trials` emails at 30, 14 and 3 days.
- **The cheapest way (E6)**: an account buys `accountCover()`'s answer, never a list made elsewhere: each extension once, never one
  the plan includes, a founding price only while offered or kept.

## Complimentary accounts (D1046, `commerce.organisation_complimentary()`, `src/db/complimentary-accounts.test.ts`)

An account one of whose owners is an owner of the platform (`accounts.platform_admin`; never Kaizena Flow's own, which is `platform`)
needs no plan and no subscription, with nothing written: the rule follows the role.

- `commerce.store_plans` puts its stores on the largest active plan (the last by `position`) as `active` with no price, mode,
  subscription, period, discount or trial, and says so (`complimentary`): its limits and fee are that plan's, and nothing counts it as
  paid (the Stores list's *paying* leaves it out). Its own billing row is kept, unread there, so a subscription from before can be ended.
- `extensionState()` gives it every extension (source `complimentary`, after the platform's, before any plan or row), at its largest size
  in `accountSizeSql()`; `commerce.extension_on()` agrees, and `extraLines()` bills nothing beyond.
- No trial is written for it and none ends it (`writeTrial()`, `settleTrials()`). Its plan and purchase actions refuse (`COMPLIMENTARY`,
  `COMPLIMENTARY_ACCOUNT`); its screens say *Complimentary* and offer nothing to buy.
- `platform-team.ts` reads the accounts a person owns again after a change to their place on the team (`refreshExtensionFacts()`,
  `forgetLimits()`).

## Use beyond the allowances (D880, D748 E11, `src/lib/extras.ts`, `src/server/extras.ts`, `src/server/extras-billing.ts`)

- **Use beyond the allowances (E11, D880)**: AI-handled conversations and
  Work's and Deals' people beyond what the account's size includes are added as one line each to its renewal invoice while Stripe holds it
  as a draft (`billInvoiceExtras()` on `invoice.created`), each line's `organisation_extra_charges` row written first. Only what the
  account pays for counts. The owner's cap (`extras_cap_minor`, Account → Billing) is never billed past, and at it a new support
  conversation goes to people (`aiRoomFor()`). Prices beyond are `extension_extra_prices`, set on Platform → Plans → Extensions.

## A standalone account's workspace (D748 E7, `commerce.make_workspace()`, `src/server/workspace.scan.test.ts`)

- A workspace is the store row that holds an extensions-only account's data (`stores.workspace`), made only by `commerce.make_workspace()`,
  one per account, never marked or unmarked after. It is no store: every place that lists a person's stores, counts them against
  `stores_owned` or serves a storefront names `workspace` and leaves it out (the scan's list says which; a new one joins it). Its jobs
  run and its emails send as any store's: never add it to `store_is_active()` or `email.ts`'s holds.
- Its admin shows only its extensions, the people, a few settings and the AI manager (part three): `memberCan()` refuses orders,
  products, the website and bookings there (`allowedInWorkspace()`), the nav offers an extension's pages and those marked `workspace`,
  and it starts with `sales` and Work on, never the shop. A new page a workspace needs is marked in `store-nav.ts`.
- `/admin` sends a person with only a workspace there; its owner owns the account (`ownerWho()`), opens its first store from Add to
  your account with the plan's trial, and the platform's counts name workspaces apart.

## Free trials and their end (D420, `src/server/store-trial.ts`)

- **Free trials and their end (D420, `src/server/store-trial.ts`)**: self-serve sign-up, a request a person approves (`approveAccessRequest()`
  with an admin: the Requests page or the AI manager, D924) and every Dream Factory run give a store
  `TRIAL_DAYS` (14) days (`grantTrial()`, once a store: a store that had a trial or is on a plan keeps what it has; after the extensions'
  launch, on its account's row). On the trial the owner
  may look, change and open the store without a plan; a plan chosen before the end is free until then. When it ends with no plan
  (Stripe's status not trialing, active or past due), the dispatcher's `trials` job (`settleTrials()`) makes an open store private through
  `pauseAfterTrial()` in `src/server/private-mode.ts` (the only writer of `private_mode`) and keeps `store_billing.trial_paused_at`; while it
  is set the owner cannot make the store public (`trial_ended`) and opening is refused (`TRIAL_OVER`), and the store's admin says why with
  a link to the Plan page. Once a plan starts the job makes it public again (`reopenAfterPlan()`), and only a store it made private. A store
  template or demo store is never touched.

## Usage and limits (D314, `docs/capacity.md`; the cells of phase 5 are a proposal in `docs/cells.md`)

- **Usage and limits (D314, `docs/capacity.md`; the cells of phase 5 are a proposal in `docs/cells.md`)**: what each store used per UTC
  day and metric (`USAGE_METRICS` in `src/lib/usage-metrics.ts`) is `commerce.store_usage_daily`, written only by `measureDay()`
  (`src/server/usage-meter.ts`, the daily `/api/cron/usage`) and, for requests and server errors, by Vercel's log drain
  (`/api/usage/drain`, `src/lib/usage-drain.ts`, `src/server/usage-traffic.ts`), which keeps no IP address, user agent, path or query;
  a metric no source wrote is *not measured*, never zero (bandwidth today). The counts behind gauges and checks are written once in
  `src/server/usage-sql.ts`. A limit (`LIMITS` in `src/lib/limits.ts`; numbers are only rows of `plan_limits` and `limit_overrides`,
  written only by `src/server/limits-admin.ts`) is the store's override, else its plan's while on it (`ON_PLAN_STATUSES`), else the
  platform default (`plan_id` null), else unlimited, read only through `storeLimits()`/`limitFor()`/`ownerLimitFor()` (a one-minute
  memo; a writer calls `forgetLimits()`); templates and demo stores are never limited. Hard limits refuse only a person's costly action
  through `checkLimit()`/`checkOwnerStores()`/`storageRefusal()` with `limitRefusal()`'s words: uploads, a new product, an invitation,
  a domain, another store, a broadcast or automation past the month's marketing emails, and AI on Kaizena Flow's key (`aiFor()` gives
  no AI); the platform's own copies (templates, themes, demo content, store copies, Compress) are never refused, transactional and
  legal emails are never limited, and traffic is a soft limit that only warns: never take a storefront offline for it. A new costly
  action that a plan should limit is a key in `LIMITS` (and the checks of both tables, by `sqlList()`), its count in `usage-sql.ts`, a
  check at its writer with a test in `limits-enforce.int.test.ts`, and words in the `capacity` catalogue. The read replica
  (`replicaDb()`, `setBasedReplica()`, off without `READ_DATABASE_URL`) is only for the modules `replica-readers.scan.test.ts` lists:
  never a read after a write, a cache refill, checkout, stock, payments or tax reports. Budgets on costly public endpoints are
  `takeBudget()` (`src/server/request-budget.ts`), never on a page load, the cart, checkout, payment or a webhook.
  The scheduler is watched from outside by `/api/cron/watchdog` (Vercel's one cron, every 15 minutes: it emails the platform's admins when
  the dispatcher's ledger row is over 15 minutes old), and the status page's jobs check fails on a late watcher or a late daily job
  (`jobsCheck()`, `src/lib/cron-health.ts`); pg_cron's SQL jobs are kept as `pgcron.*` (`src/server/pg-cron-jobs.ts`).
  The screen also shows the day's difference of the stored daily reading of production and eight flags (`src/lib/platform-flags.ts`, read
  from the stored rows by `src/server/platform-flags.ts`, never from a statistics view); the two written exception lists live in that
  file with a reason per entry, at most five and three; and a flag is also a line in the platform's morning briefing (`database_flag`).
  The page's *Style text owners add* card is a reading taken on demand (`?reading=styles`, `styleReading()` in `src/server/style-reading.ts`,
  pure parts in `src/lib/style-reading.ts`): one statement, no page document leaves the database; its lines (10 KB median, 20 KB a store,
  half of pages with motion) are in `docs/performance.md`.
  Each server instance stores its cold start once in `commerce.instance_starts` (`src/lib/instance-start.ts`, `src/server/instance-start.ts`,
  step 1.16: kind, times, memory, bytes of translated text; nothing of the request), kept 30 days by the daily job; the screen's *Cold
  starts* card (`#cold-starts`) shows cold starts a day with the median and the 95th percentile by kind.

## The parity tracker (D154, `docs/parity/README.md`, `docs/parity-plan.md`)

- The parity tracker (D154, `docs/parity/README.md`, `docs/parity-plan.md`): the gap to Shopify is `docs/parity/rows/*.json`, and
  `docs/shopify-parity.md`'s tables are generated from it (`pnpm parity:write`; never edit between the `parity:generated`
  markers). A row is Full only with existing evidence files and a test (or `untested: true`, counted as debt), a rating change
  needs a `history` entry, a claim about Shopify is `fetched: true` only when the page was read (with its date), and a new Shopify
  feature is one row, never repeated in two domains. A finished feature updates its rows in the same change and runs
  `pnpm parity:write`; `pnpm parity:check` and `src/lib/parity.test.ts` hold it. Waves start from
  `.claude/workflows/parity-wave.js`.

## Accessibility (D158)

- **Accessibility (D158)**: `pageIssues()` (`src/lib/page-a11y.ts`) is the one checker (it reads the colours the site's and the
  page's CSS give class names, `classColours()`, so a caller passes `siteCss`, D390); text over a solid gradient is held to each
  of its colours under its overlay (`contrast`, blocking) and text over a picture or a video to the darkest and lightest the
  picture could be under its overlay (`text_on_picture`, a warning only, PSI ACC-04: a picture's colours are not known to it);
  `savePage()` re-runs it and publishing with a blocking issue needs `acknowledgedIssues` and writes `page.published_with_issues`.
  The statement (`src/lib/a11y-statement.ts`) never says "conforms" without an audit entry; `ENFORCEMENT_BODIES` entries carry
  `verified`. CI: `e2e/a11y.spec.ts` (axe, tags up to `wcag22aa`, fails on serious and critical; signed-out admin pages only); the
  Stripe form and signed-in admin are checked by hand. An audit is the company's, never counted by code.

## Staff security (D158)

- **Staff security (D158)**: `getAccount()` is the *assured* account (null for an enrolled `aal1` session and for a platform admin
  without `aal2`); `getSessionAccount()` is for the sign-in and two-step pages only. Enrolment is read from the signed `aal` claim
  or a server-side `getUser()` for `aal1`, **never the cookie's `user`**; `accounts.two_step_since` is a display mirror. Recovery
  codes are `account_recovery_codes` (HMAC, single use, ten per set); using one deletes the account's factors with
  `SUPABASE_SECRET_KEY`. A try is reserved under a per-account advisory lock before a code is checked (`reserveAttempt()`).
  `ADMIN_TWO_STEP=off` is the break-glass. Password sign-in has the admin's own limit per email (PSI SEC-02,
  `src/server/sign-in-limit.ts`: `SIGN_IN_TRIES` wrong tries per `SIGN_IN_WINDOW_MINUTES`, `chat_usage` rows with no store keyed
  by a keyed hash of the address, never the address; every address counted alike so the answer never says which have access).
  Two-step pages live under `/admin/sign-in/two-step` and `/admin/account`.

## A person's own name and email (D836, `src/server/email-change.ts`)

- Your account changes the person's own name (`changeOwnName()`, `cleanName()`: 1 to 120 characters) and, one step away at
  `/admin/account/email`, their email. Nothing else writes `accounts.name` or `accounts.email` after an account is made (and the account's
  erasure); a platform admin corrects a name with `correctName()` (the stores area) and never sets an address.
- An email moves only by `confirmEmailChange()`, the button of the page the link opens (`/admin/account/email/confirm`, outside the gate):
  asked with `requestEmailChange()` (the second step where the account has one, a sign-in from the last ten minutes, `freshness()`) or sent
  by an owner of the platform with `sendEmailChangeFor()` after their own fresh sign-in. The change waits in `commerce.account_email_changes`
  (one per account, a SHA-256 of the token, 24 hours); the token is in no log; Supabase Auth's email is set last in the same transaction, and
  its refusal rolls the change back. The old address is told when it is asked and when it is done.
- The person's customer of Kaizena Flow's own store follows a new name or address only while it still matches the account; a store owner
  never renames a member (the account is theirs across stores). Every step is `auditAccount()` with the field `{ changed: true }`, never a
  name or an address as a value. A new reader of a person's address reads `accounts.email`; a new copy of it is kept in step here.

## Permissions (D158)

- **Permissions (D158)**: every store admin page, action, route and helper asks `requirePermission(slug, key)`, `checkPermission`,
  `requireOwnerRole`, `requireAnyPermission`/`checkAnyPermission` or `requirePageTypeAccess`/`checkPageTypeAccess`
  (`src/server/permissions.ts`, names in `src/lib/permission-guards.ts`); Work's screens ask `settings:*`; nothing else compares
  `role` with `"owner"` or calls `requireMember`/`getMembership` (`permissions.scan.test.ts`, against
  `permissions.baseline.json`). A page's area is its own, written on its nav item (D851, code review 1.17): every `StoreItem`
  names its `area` (Team `staff`, Billing `billing`, Books `books`; Forms names `/forms/responses` the customers' in `within`), a
  page of cards is its section's, and `areaOfPath()` reads `STORE_NAV_AREAS` by the longest address, so a deep page or an action has
  its item's area. The section an item is listed in decides nothing: moving it moves it in the menu only (the scan test moves each
  item and finds every key unchanged); a page that changes area changes its item's `area` in the same change. A guard writes its key
  by hand as a copy of its path's (`permissionOfPath()` of its folder), which the scan test holds it to. Owner-only pages need `owner`;
  `staff:write` and `billing:write` are owner-held. Roles are `store_roles` made by
  `ensureStoreRoles()`; a custom-role member has the enum `admin` and a `role_id`. A new page: one nav item with its `area`,
  `ADMIN_PAGES`, a guard with that area's key. A new owner tool: a row in `TOOL_PERMISSIONS`. Collaborators are members with `kind = 'collaborator'` and
  `expires_at`: any reader of `commerce.store_members` ignores an expired one (`store-members-expiry.test.ts`), and Home and the
  control center show only the figures a member's role may read (`StoreFigures.hides`).

## The platform's team and its roles (C1, D471, D510, `src/lib/platform-access.ts`, `src/server/platform-team.ts`)

- **The platform's team and its roles (C1, D471, D510, `src/lib/platform-access.ts`, `src/server/platform-team.ts`)**: an owner of the
  platform is `accounts.platform_admin` (everything, as before roles); the other roles (`support`, `content`, `finance`, `read_only`) are
  `accounts.platform_role`, never held with `platform_admin`. Every role reads every platform page (`requirePlatformReader()`); a role
  changes only its own area (`ROLE_WRITES`: support the desk, the chat assistant and store requests; content the website and themes; finance
  the plans, discounts, referrals, reminders and the books). Settings, the team, the AI manager and drastic store actions (suspend, close,
  limits, two-step resets) stay `requirePlatformAdmin()`. A platform action or route asks `requirePlatform(area)`, its area written in code
  for the folder it sits in, never read from the request's address (a server action can be posted to any page's); a server module asks
  `platformCan(account, area, access)`, never `account.platformAdmin` for something a role may do; `platform-access.scan.test.ts` holds the
  areas of `requirePlatform()` and `platformCan()` to their folders and keeps `requirePlatformReader()` out of anything that changes something.
  A folder's area is its page's own (D851): `platformAreaOfPath()` reads the `area` each sidebar item names (`PlatformItem`) and, for a
  section's own page (a hub, or Themes, Stores, Customers and Access requests) and its `also` (the docs folder), the section's `area`
  (`platformNavAreas()`, D877), by the longest address, never the tab or list a page sits in; Home is `home`, the AI manager (Home's)
  and an address in none the owners' (`settings`). Everyone on the team is held at
  two-step sign-in. Only an owner changes the team (`addPlatformAdmin()`, `setPlatformRole()`, `removePlatformAdmin()`), never their own
  place, and the platform keeps an owner; a member is an admin of Kaizena Flow's own store in the store role of their work
  (`HOUSE_ROLE_TEMPLATE`), set in the same transaction, never its owner (`store_members_house()`).
- **Told when added (D907)**: `addPlatformAdmin()` and a store's `inviteStaff()` send `teamInviteEmail()` (`platform.team_invite`,
  `staff.team_invite`) after the addition is saved, best effort: who added them, to what, as which role, and the sign-in page with `next` set
  to where they work (Legal reviews for a lawyer).

## Legal reviews and the Legal role (D892, `src/lib/legal-reviews.ts`, `src/server/legal-reviews.ts`, `/admin/legal`)

- **Legal reviews and the Legal role (D892)**: drafts an outside lawyer reads (`LEGAL_REVIEWS`, each a file under `docs/` named by a
  literal in `TEXTS` and traced into its route in `next.config.ts`) and the views written on each point (`platform_legal_views`, one record
  per view, never edited; the newest shows). `legal` is a team role kept in `accounts.platform_role` (`TEAM_ROLES`) but never a platform
  role: `platformRoleOf()` answers null for it, so no platform guard opens; it holds no seat in Kaizena Flow's store (`setPlatformRole()`
  closes one); it is held at two-step sign-in (`assuranceFor()`). Legal reviews checks `mayReadLegalReviews()` itself (owners and lawyers,
  never the other roles), and a view is posted to a route handler, same-site only, audited without its text. A view changes no code: the
  owner moves the draft's rows, and the code follows the rows.

## The platform's figures, targets and morning briefing (C2, D513, `src/lib/platform-briefing.ts`, `src/server/platform-briefing.ts`)

- **The platform's figures, targets and morning briefing (C2, D513, `src/lib/platform-briefing.ts`, `src/server/platform-briefing.ts`)**:
  the platform home's month (recurring revenue and how it moved, paying and trying stores, sales against last month to the same day,
  sign-ups today) is only `platformSnapshot()`, live payments only, in Oslo's day. A target is a month's (`platform_targets`: recurring
  revenue and sales in a currency, paying and new stores as counts), set only by `savePlatformTarget()` (the plans area: an owner or the
  finance role), its progress only `targetProgress()`. What the figures raise is only `platformAlertsFor()`, worked out in code, never a
  model's. The briefing is off until turned on (offered once on the home), daily or weekly at seven in Oslo, and goes only from
  `sendPlatformBriefing()` (the dispatcher's `platformBriefing` job), claimed in `platform_settings.briefing_last_period` first so a period
  goes once, to the owners and the finance role, each in their language.
  It also says when a kind of admin screen with 100 loads or more is not 'good' on largest paint or interaction time (`adminSpeedAlerts()`).
  The home and the briefing (`platformSnapshot(now, { house: true })`, nothing else) carry what Kaizena Flow's own site raises (E5.2,
  D757): its store's `page-frustration`, `page-slow` and `domain-problem` by the store's own rules (`signalAlertsFor()` over
  `signalSnapshotFor()`), with kaizenaflow.com itself among its domains from `platform_settings.domain_watch` (written only by
  `watchDomains()`), as `house_signal` alerts in each admin language (`houseSignalAlerts()`), linked to the store's page that fixes each,
  or for kaizenaflow.com to the status page. The home's attention counts the platform's open questions (`questionsOpen`, in the figures'
  one statement) for those who read support.


## Where Kaizena Flow's owners come from (C2, D522, `src/lib/platform-channels.ts`, `src/server/platform-channels.ts`)

- **Where Kaizena Flow's owners come from (C2, D522, `src/lib/platform-channels.ts`, `src/server/platform-channels.ts`)**: a request for a
  store keeps its first touch only through `signupFirstTouch()` (the house store's first-touch cookie, which exists only with statistics
  consent, classified by the stores' `classifyChannel()`), in `access_requests.first_channel`, `first_source` and `first_campaign`, never a
  visit or a click id. Plans → Analytics reads owners by the month their store was made with what they paid only from `platform_sales`
  (live, plans, net of VAT and of credit notes) through `platformOwnerCohorts()`, and channels against spend through `platformChannels()`;
  `commerce.platform_marketing_spend` is written only by `savePlatformSpend()` and `removePlatformSpend()`, for the plans area (D510). Never a
  demo store, a template, a sandbox or Kaizena Flow's own.

## Kaizena Flow's own TV board (D1017, `docs/analytics.md` TV board, `src/server/tv-platform.ts`, `/admin/platform/plans/tv`)

- **Kaizena Flow's own TV board (D1017, `docs/analytics.md` TV board, `src/server/tv-platform.ts`, `/admin/platform/plans/tv`)**: the board's
  figures are only `platformBoardFigures()`, one read for the platform remembered `TV_REFRESH_MS`, live payments only, by Oslo's day, its
  definitions those of `docs/analytics.md`. Nothing on it names a person or a store: amounts, counts, countries, plans and channels only. A
  TV of the platform is a `tv_screens` row with `platform` and no store (checks `tv_screens_one_board`, `tv_screens_connected`), connected,
  changed and disconnected only through `connectScreen()`, `updateScreen()` and `disconnectScreen()` with a platform owner, for the plans
  area's `write` (an owner or the finance role), each try a `tv_connect` with no store; audited `platform.tv_*`. A team member's own view
  (`?platform=1`) needs the plans area's `read` and writes no row. A link to the board (D1020) works as a store's does, made by
  `makeLink()` with the platform owner for the same `write`.

## Kaizena Flow's sign-ups and paid plans as ad conversions (C2, D523, `src/lib/platform-ad-conversions.ts`, `src/server/platform-ad-conversions.ts`)

- **Kaizena Flow's sign-ups and paid plans as ad conversions (C2, D523, `src/lib/platform-ad-conversions.ts`, `src/server/platform-ad-conversions.ts`)**:
  a request keeps `access_requests.ad_consent_at` and `ad_signals` only through `signupAdSignals()` (the house store's consent cookie
  allowing marketing, asked with marketing among its choices; the ad platforms' own cookies, each id by its shape), never otherwise, and the
  database refuses ids without consent. `commerce.platform_ad_conversions` is written only by `src/server/platform-ad-conversions.ts`: a
  sign-up within 7 days, and the first live plan its store paid within 7 days of paying and 90 of the request, once per connection of
  Kaizena Flow's store that is on (its Ads and conversions page, D303, the only place they are connected), sent with the store's
  `adRequest()` builders to the platform's own host only; an email leaves only as a SHA-256 hash at the *Enhanced* level, never raw. The
  consent and the ids leave the request after 90 days (`prunePlatformAdSignals()`, daily) and with the person (erasure, retention). A new
  platform event that becomes a conversion goes through the same consent and table, never around them.

## Timed plan prices (C5, D524, `src/lib/plan-campaigns.ts`, `src/server/platform-discounts.ts`)

- **Timed plan prices (C5, D524, `src/lib/plan-campaigns.ts`, `src/server/platform-discounts.ts`)**: a campaign is a row of
  `commerce.platform_discount_codes` with `campaign_name`, `starts_at`, `expires_at`, `plan_ids` (every plan when empty) and, as any code,
  `intervals` (D927: monthly or yearly plans only, empty both), written only by the discount service, which makes its code (never typed), refuses unknown
  plans rather than widening the campaign, and refuses a second campaign whose time and plans meet an active one's. Its coupon reaches a
  plan only through `waitingDiscount()` in `src/server/billing.ts`, for a new plan chosen while it runs and only when the owner saved no
  code of their own (theirs wins); a typed campaign code works only while it runs. What visitors see comes from `getPublicPlans()`
  (`PublicPlans.campaign`, never the code; read again within the hour a campaign starts or ends) and the owner's Billing page; prices
  under it are worked out only by `campaignPrice()`. A change to a discount refreshes `PLANS_TAG`.

## Audit log (D158)

- **Audit log (D158)**: `audit()` keeps its signature and takes an optional `{ area, target, changes }`; `auditChange()` writes allowlisted diffs (`ALLOWED_FIELDS`), never secrets; a new action needs an area in `AUDIT_AREAS` (a scan test). The log is append-only, deletable only after 24 months by `pruneAuditLog()` (`commerce.guard_audit_log()`); `/admin/{store}/activity` shows an owner everything and others their readable areas; the CSV is owners'.

## Personal data (D162, `docs/wave-1g-gdpr.md`)

- **Personal data (D162, `docs/wave-1g-gdpr.md`)**: every table that can hold a person's data is in `PERSONAL_DATA`
  (`src/lib/personal-data.ts`) with how it links to them, the export section that carries it and what erasure does (`delete`,
  `anonymise`, `restrict`, `keep`), or in `NOT_PERSONAL` with a reason; `src/db/privacy.test.ts` fails for a table with
  `customer_id`, `email`, `phone`, `address`, `*_name` or postal-code columns, a foreign key to a shopper anchor, or a free-text
  or payload column that is in neither, and a new kind of `sendEmail()` must be in `EMAIL_KINDS`. A new table of shopper data
  therefore needs a register entry, an export section in `exportCustomerData()`, an erasure step in `eraseSubject()`, a retention
  rule if it grows, and a `COPY_RULES` decision. The export (`src/server/privacy-export.ts`) is one JSON file by `store_id`, never
  emailed, amounts in the order's own currency; staff need `customers:write` (a POST, same site), the shopper a fresh sign-in
  (`customer_sessions.verified_at`, 10 minutes) and at most `EXPORTS_PER_HOUR`; both are audit-logged with ids and counts and
  never an email or a name. `resolveSubject()` gives a shopper only the account's own proven email: never match emails, forms,
  codes or carts by an address a person typed. Erasure (`src/server/privacy-erasure.ts`) never deletes an order (D141): a sale is
  restricted (`orders.restricted_at`, `customer_id` null) and anonymised by `commerce.anonymise_order()` when the seller's
  country's period ends (`commerce.retention_rules`, read only through `retentionRule()`, written only by `set_retention_rule()`);
  unpaid orders are cancelled through `cancel_unpaid_order()` after `closeSession()` and then anonymised; every query that matches
  orders to a person by email adds `restricted_at is null` (`restricted-orders.scan.test.ts`), and `sendEmail()` refuses an email
  for a restricted or anonymised order; late writers (`saveCustomer()`, `updateOrderContact()`) skip an anonymised order. The
  anonymising SQL functions contain no `DELETE`; deletions are application code (`runRetention()` in the daily cron,
  `src/server/retention.ts`). The one-month request clock is `privacyDeadline()`. Consumer wording is `src/lib/privacy-text.ts`
  (hand-written nb, sv, da, en, needs legal review, never in `i18n.ts`). An audit entry for any of this never holds personal data.

## A store's record of processing (D1034, `src/lib/store-processing.ts`, `src/server/store-processing.ts`, `/admin/{store}/privacy/record`)

- **A store's record of processing (D1034, `src/lib/store-processing.ts`, `src/server/store-processing.ts`,
  `/admin/{store}/privacy/record`)**: for its shoppers' and visitors' data the store is the controller and Kaizena Flow its processor (the
  DPA), so each store has a record as Kaizena Flow has its own (`/admin/platform/processing`). It is never written by hand: `storeRecord()`
  takes `processingRecord(PERSONAL_DATA)`, keeps the purposes with `controller: "store"` that the store uses (`storeUsesPurpose()`: orders,
  withdrawals, accounts and programmes with the shop, accounts with courses too, business customers with Sell to businesses or Projects,
  sales with Deals, recordings where the store may record; every other purpose is every store's) and gives each kind of its data the
  period in the store's country (`stores.country` in its business details) from the schedule as the platform keeps it, read through the
  one door (`retentionRules()`, then `periodFor()` and `ruleFor()`). A new purpose that only some stores have gets its condition in
  `NEEDS`; a new store purpose without one is every store's. The page says who is responsible (the store's business details, its data
  protection officer, D763, Kaizena Flow under the DPA) and is printed or saved as PDF from the browser (`PrintArea`, as the platform's
  record now is). It is under Privacy requests (a link there, not a menu item) for `customers:read`. The purposes and bases are the
  platform register's English proposals for the lawyer, as on the platform's record; their Norwegian wording waits for that review.

## Closing a store (D171, `docs/store-closure.md`)

- **Closing a store (D171, `docs/store-closure.md`)**: `stores.status` is `active`, `suspended` or `closed`; the steps are the
  database's (`stores_status_rules()`), and a store that is not open takes no order (`orders_store_open()`, even a renewal) and is
  a 404 on the storefront. Nothing is deleted (orders, invoices and the audit log cannot be, almost no foreign key cascades): a
  closed store stays for its members, and `memberCan()` is the one place that limits every role there to `orders`, `customers`,
  `analytics`, `billing:read`, `staff:read` and the owner's key (`allowedWhenNotOpen()`), so a new key a closed store may use is
  added to that list on purpose. The owner closes from `/admin/{store}/settings/close` (`closeStore()`: a sign-in from the last
  ten minutes, `signedInRecently()`; the address typed in; blocked by paid unsent goods, subscriptions and weekly deliveries,
  `closureBlockers()`), reopens for 30 days (`ownerMayReopen()`); the platform suspends, closes (forced) and reopens at
  `/admin/platform/stores/{store}`. Closing ends the plan at period end *first*, cancels orders waiting for payment, releases the
  domains and emails the owners (`store.status`). A new job that emails shoppers, calls a model or syncs something per store skips
  a store that is not open with `commerce.store_is_active()`. Counts of what is open are only `storeObligations()`.

## Store features (D178, `docs/store-features.md`, `src/lib/store-features.ts`, `src/server/store-features.ts`, `/admin/{store}/settings/features`)

- **Store features (D178, `docs/store-features.md`, `src/lib/store-features.ts`, `src/server/store-features.ts`,
  `/admin/{store}/settings/features`)**: a master switch for the online shop (`shop`; off, the store is a website) and a switch
  per feature (the ids are `FEATURE_IDS` in `src/lib/store-features.ts`). `stores.features` holds what the owner keeps on; what is
  *on* is only `featureOn(store, id)` (kept, with everything in its `needs`; SQL `commerce.feature_on()`), so a feature's switch is
  remembered while the shop is off; never test
  `store.features.includes()` for "on". `store.bookingsOn`/`deliveriesOn` are derived from it. Bookings and
  subscription boxes are switched in `stores.features` alone; `stores.modules` holds only `work` (the twin for older code was
  removed in bloat review step 0.37), and `stores_features_sync()` only keeps the features list distinct and sorted. Only owners switch, through
  `setFeature()` (needs enforced, `featureBlockers()` refuse where customers would be hit, `featureWarnings()` need `confirmed`,
  audited `store.feature`); nothing is deleted, history and shoppers' after-sale links stay. Off means hidden in the admin (a
  `feature` on its `STORE_SECTIONS` item and `ADMIN_PAGES` entry, held equal by `store-nav.test.ts`;
  `requireFeature(member, feature)` from `components/admin/feature-off.tsx` after a gated page's permission check; `TOOL_FEATURES`
  for AI manager tools, refused in `runOwnerTool()` and listed per store over MCP), and, from later steps, in the storefront and
  refused by the server. A new feature is an id in `FEATURE_IDS` and an entry in `STORE_FEATURES` (needs transitively complete),
  the `stores_features` check and `commerce.feature_needs()` in a migration, a backfill for stores that use it, its counts in
  `FeatureFacts`/`featureFacts()` with its blockers, warnings and `featureInUse()`, and `feature` tags on its pages and tools. The
  Selling group (step 3, `docs/store-features.md` 4c): a product is offered to shoppers only while its kind's feature is on (an
  appointment Appointments, a stay or rental Stays and rentals, one sold only as a subscription Subscriptions), asked only through
  `OFFERED` (`commerce.kind_offered()`, `kindOffered()`), and a purchase option only through `plansOffered()`
  (`selling-readers.scan.test.ts`); a booking's times only while its feature is on (`loadOffer()`, `loadRange()`), a resource's
  changes and calendars by its kind's feature (`resourceFeatureOn()`); `saveProduct()` refuses making a product of a kind that is
  off and keeps purchase options as stored while Subscriptions is off; a shop component that serves shoppers' links to what they
  already have is `afterSale` (still drawn, left out of the palette). Never read `stores.modules` for bookings or boxes: ask the
  feature. Hiding a feature's parts (step 2, `docs/store-features.md` 4a): admin parts ask `featureOn()` and show
  `FeatureOffNote`, storefront routes resolve with `resolveFeatureShop()` (404 while off), builder parts carry a `feature` tag
  (`STORE_PARTS`/`STORE_PIECES`, `SITE_PART_FEATURES`, `PRODUCT_PART_FEATURES`, read by `partFeatureOn()`: not drawn, not in the
  palette, "Switched off" on the canvas), and a `KNOWN_COOKIES` entry may carry `feature`. The Customers group (4b): who a store
  sells to is only `effectiveAudience()` (`store.audience`; the owner's choice is `chosenAudience`, edited on the Company page)
  and `commerce.store_audience()`/`STORE_AUDIENCE` in SQL (`audience-readers.scan.test.ts`): with `business` off the store sells
  to consumers; a product for one kind of buyer is offered only where the store sells to that kind
  (`OFFERED`/`commerce.product_offered()` on every shopper-facing product read, the cart and `placeOrder()`); switching it off
  clears open carts' company and VAT number. The bonus program works when the feature and `bonus_settings.enabled` are on
  (`commerce.bonus_program_on()`, `BonusProgram.on`); expiry pauses while it is off (`bonus_settings.paused_at`, `bonus_resume()`
  moves the dates that passed). The referral program works when its feature, its switch and the bonus program are on
  (`affiliate_program_on()`); an order attributed while it was on is still rewarded when paid. The Countries and languages group
  (step 4, 4d): the store's own country is `homeMarket(store)` (`store.markets[0]`, SQL `commerce.home_market()`); `store.markets`
  is the countries *offered* (`offeredMarkets()`: its own alone with `countries` off), `keptMarkets` every active one,
  `allMarkets` every one it had; `store.localization` follows `languages` and `currencies` (`languageChoice`/`currencyChoice`,
  `languageChoices()`, `marketChoices()`; `locales` in use, `keptLocales` all kept, `rates` every kept currency's, for history). A
  save writes only what its editor shows and keeps the rest (hidden countries' prices, fees and amounts, hidden languages' texts):
  a new per-country or per-language save does the same. Storefront pages resolve with `resolveShop()` and, finding none, call
  `marketMoved()` (308 to `movedMarketSlug()`; a page that streams calls `pageShopOrMoved()` before its `<Suspense>`); after-sale
  routes use `resolveAfterSaleShop()` (a new after-sale route too), pay and change links stay strict; carts, `placeOrder()` and
  drafts ask `commerce.market_offered()`; WordPress uses `offeredMarketIn()`, page parts `marketIn()`. Website mode (step 5, 4e):
  with `shop` off nothing is offered (`OFFERED` asks `feature_on(store, 'shop')`; the database refuses new orders,
  `orders.shop_off`), the shop's pages call `sellingPageOr404()` (the 404 or a manual redirect) and its actions and routes resolve
  with `resolveSellingShop()`, and the admin's selling pages carry `feature: "shop"`; the pages of what was sold
  (`AFTER_SALE_ADMIN_PATHS`) ask `requireShopOrAfterSale()`, and the withdrawal link and the checkout's legal pages
  (`LEGAL_ROLE_NEEDS`, `legalRoleNeeded()`) stay while `afterSaleOf()` (`src/server/after-sale.ts`, judged by `lineEligibility()`)
  says an order can still be withdrawn from or a return is open; a new selling page, action or route does the same, and a new
  place that draws products, a cart or a price asks the shop. Onboarding (step 6, 4f): the setup wizard asks "What will you sell?"
  first; answers become features only through `featuresForAnswers()` (`src/lib/onboarding.ts`) and `setFeatures()` (a whole set,
  with `setFeature()`'s rules, used by the wizard and store templates' pages), the answer is known from a `store.features_chosen`
  activity entry, and the wizard's steps are `setupStepsFor(features)` (`src/lib/setup-steps.ts`: a new step that needs a feature
  says so in `stepApplies()`); the AI manager's `list_features` and `set_feature` (gated, warnings kept with the approval as
  `approved_warnings`) switch as the page does.

## Live drills (D406, `docs/consolidation.md`, `src/lib/live-drills.ts`, `src/server/live-drills.ts`)

- **Live drills (D406, `docs/consolidation.md`, `src/lib/live-drills.ts`, `src/server/live-drills.ts`)**: the platform runs a
  test-mode store's money paths for real (`commerce.live_drills`, requested by `requestDrills()`, run only by `runLiveDrills()` in
  the five-minute dispatcher) through the screens' own functions, only on orders paid on a test account to `DRILL_EMAIL_DOMAIN`; a
  new drill is a kind in `DRILL_KINDS` with its words and a case in `runOne()`, and never touches a payment `testPayment()` does
  not call a test. Whether a payment was a test is `testPayment()` (`src/server/payment-mode-sql.ts`): a Stripe payment's
  `test_mode` is always false (closing a store and switching off selling abroad still ask the flag, counting test orders as
  obligations on the safe side). Kaizena Flow's Stripe endpoints follow the site's address (`keepStripeWebhooksCurrent()`).
- **Drill stores delete themselves (D936)**: a store the Dream Factory drill makes is written to `commerce.drill_stores` and purged
  `DRILL_OWNER_DAYS` later by `purgeDrillStores()` (in `runLiveDrills()`): `commerce.purge_drill_store()` deletes its rows, the store
  and its test account, the mail to that address, its cache counts and the drill's result naming it, then its Auth user and Storage
  folders go and its test-mode Stripe accounts are closed (`stripe_account_ids`, never live). It is the only way a drill store is
  deleted; one with an order, a live Stripe account or a lasting member is kept for a person. A new drill that makes a store writes
  `drill_stores` too. A new guard that keeps rows for ever asks `commerce.sandbox_purging()` in its `WHEN`, so both purges pass it.

## Self-serve sign-up (wave 9 unit F, D359, `src/server/self-signup.ts`)

- **Self-serve sign-up (wave 9 unit F, D359, `src/server/self-signup.ts`)**: while `platform_settings.self_serve_signup` is on (written only by
  `setSelfServe()`), a sign-up is counted by `takeSignupSlot()` (keyed hashes only), kept by `createAccessRequest()` and marked `self_serve`
  with a link kept as its hash; a store is made only by `confirmSelfSignup()` from the press on `/sign-up/confirm/{token}` (never by opening
  the link), through `approveAccessRequest(null, …)`, and starts `store_billing.trial_ends_at`, which `choosePlan()` passes to Stripe as
  `trial_end` (`trialEndFor()`). A new way to make a store without an admin goes through the same path and audits `store.self_signup`.
- **For extensions (D748 E7)**: `/sign-up/extensions` keeps what was ticked on the request (`wants_store`, `extensions`, `country`); a request
  without a store is approved into a workspace by the same `approveAccessRequest()` (`commerce.approve_workspace_request()`), and every
  approval starts the ticked trials (`startChosenTrials()`). A workspace never gets a store's own trial.
- **Its bundles and upsells (D859)**: the page's `ExtensionPicker` lists the bundles above the extensions, priced in the chosen country's
  currency (`signUpCurrency()`); a chosen bundle is sent as `bundle` and `requestExtensions()` adds every part it holds, those not sold on
  their own too. `bundleUpsell()` (pure) decides what is chosen, offered or proposed: a bundle holding everything chosen for no more is
  chosen and said, and only offered once taken off; one for at most `extension_upsell_percent` % more is proposed only for a part usable
  now (a part that needs a store counts only with *Also open an online store* ticked), and never once taken off. Its words are
  `signUpWorkspaceText(lang).picker`, kept out of the storefront's messages. The page is prerendered: every read it makes is cached
  (`getPublicExtensions()`, `publicUpsellPercent()`, under `EXTENSIONS_TAG`) or inside its `<Suspense>`; a plain read breaks the build,
  so build it (`pnpm build`) after changing what it reads.
- **A plan's code through sign-up (D934, `src/server/plan-claim.ts`)**: `/sign-up?code=` puts the code in the form (`PlanCodeKeeper`);
  `createAccessRequest()` keeps it in `access_requests.plan_discount_id` only through `usablePlanCode()` (typed, on, not expired; never a
  campaign's), dropping any other without a word; `approveAccessRequest()` saves it on the new store's `store_billing` through
  `keepRequestPlanCode()`, only while still offered, never over a saved code nor for a store billed by its account, audited
  (`billing.discount_applied`, `from: sign-up`) and best effort. A new way to make a store from a request calls it too.

## Notices of illegal content (D411, `docs/dsa.md`, `src/lib/content-reports.ts`, `src/server/content-reports.ts`, `src/server/content-moderation.ts`)

- **Notices of illegal content (D411, `docs/dsa.md`, `src/lib/content-reports.ts`, `src/server/content-reports.ts`, `src/server/content-moderation.ts`)**: the DSA's notice
  mechanism for content on stores. The public form is `/report` (`ReportRoute`), linked from every footer by `ReportContentLink`; a new
  footer keeps it. `commerce.content_reports` is written only by `src/server/content-reports.ts`; a platform admin decides each notice at
  `/admin/platform/reports` with a reason, and the sender is told (art. 16(5)); the store's owners get the statement of reasons when content
  was restricted (art. 17), never the sender's name. An AI reads and drafts (part 2, `src/server/content-moderation.ts`, prompts in
  `src/lib/content-moderation.ts`) and checks new and changed listings (source `screening`, switch `platform_settings.content_screening`),
  but never decides, restricts or emails a store or a sender by itself; when it took part `ai_used` is set and the emails say so. Its answer
  is kept only in the checked shape of `AiReading` and drawn as text; a new kind of AI action on content keeps a person deciding.

## The status page (wave 9 unit G, D360, `src/lib/status.ts`, `src/server/status.ts`)

- **The status page (wave 9 unit G, D360, `src/lib/status.ts`, `src/server/status.ts`)**: `/status` and `/no/status` read only
  `statusOverview()` (cached under `STATUS_TAG`); checks are written only by `runStatusChecks()` (the five-minute dispatcher), one row per part
  of `STATUS_COMPONENTS` its probe could measure (a probe with nothing to measure returns null: *Not measured*, never up), incidents and
  updates only by `postIncident()`/`updateIncident()`, subscribers only by that module. A new part is an id in `STATUS_COMPONENTS` (and the
  tables' checks), a probe in `PROBES` and its words in the `status` catalogue of both platform languages; a missing check is never drawn as passed. The `ai` part (PSI AST-10)
  is `testAi()` on the platform's own text model, asked once a day and an hour after a failed check (`aiCheckDue()`), never every five
  minutes: each check is a paid call. A failed one stands for `AI_RETRY_MINUTES` in its objective (95 %).

## The incident log (D895, `docs/audits/incident-autopilot-2026-11.md`, `src/lib/incidents.ts`, `src/server/incidents.ts`)

- **The incident log (D895, `docs/audits/incident-autopilot-2026-11.md`, `src/lib/incidents.ts`, `src/server/incidents.ts`)**: one log of
  the platform's errors, warnings and enhancements, worked by Claude Code sessions on the owner's subscription (never API billing).
  `platform_incidents` and its events are written only by `src/server/incidents.ts` (`logIncident()`: one row per `fingerprint`, a
  repeat counted, a fixed problem reopened, never throws; `moveIncident()`, `decideIncident()`, `addIdea()`). The moves are
  `INCIDENT_MOVES`, held by the trigger `platform_incidents_move`: **a proposal is never claimed before the owner's Approve**; the owner's
  own idea starts approved. Facts and evidence are ids and counts. The dispatcher's `incidents` job (`incident-jobs.ts`) opens no
  transaction when idle: it releases expired claims, closes quiet fixes, sends a due wake (`autopilot-wake.ts`), and once a day from seven
  in Oslo sends the summary email and morning push, prunes, and on Mondays runs the reading of how owners use the admin
  (`admin-behaviour.ts`: counts the platform already keeps, `checkReading()` keeps only proposals citing the figures). The page
  `/admin/platform/incidents` posts to `incidents/act` (no server action). The session reaches the log only through the platform API's
  `incidents` scope (`incident-api.ts`) and follows `docs/runbooks/incident-autopilot.md`. Sources inside the app (`alertFailingJob()`,
  `runWatchdog()`, `runStatusChecks()`, and the log drain's runtime errors, `drain-errors.ts`) name a fingerprint with `fingerprintOf()`,
  never a person's data. The drain links each entry to the stores its addresses name (`platform_incident_stores`), and a
  store's owner sees those of the last 14 days on the store's home in plain words (`store-incidents.ts`), never a message. Small nightly
  proposals may be approved automatically only under the owner's rule (`autoApproveDue()`, off by default, `size` and `sensitive` from
  the proposal). Admin heatmaps and recordings
  are built locked (`admin-signals.ts`): the switch opens only once a Legal account has answered every question of the review `admin-use`
  and the owner confirms the signed assessment; only a store's owner is asked, about their own use; each choice is a kept row. Heatmaps (`admin-heat.ts`, `/api/admin-use/heat`) keep
  daily totals per screen key, only for screens on `admin-screens.ts`'s allow-list, reusing the storefront heatmaps' engine.
  Recordings (`admin-recordings.ts`, `/api/admin-use/rec`, bucket `admin-recordings`) run the stores' recorder in its admin form and keep
  only what `admin-replay-scrub.ts` leaves: no word, label or address. A new attribute there must describe layout, never text.
  Platform → Admin use (`admin-use.ts`) shows them to Kaizena Flow's team (`settings` read): figures in code, the stores' player on the
  page, each viewing written to the activity log before any event is sent.

## The installable admin and push (wave 9 unit H, D361, `src/lib/admin-sw.ts`, `src/lib/push.ts`, `src/server/push.ts`)

- **The installable admin and push (wave 9 unit H, D361, `src/lib/admin-sw.ts`, `src/lib/push.ts`, `src/server/push.ts`)**: the
  service worker is Since D672 `sendPlatformPush()` pages the platform admins: each endpoint any of them turned on once, whichever
  store it was for, urgency high, only for what must reach a person at once (a challenge store's stall, with the day's first email
  in `sendChallengeStallAlerts()`); the outside heartbeat `/api/health/cron` answers 503 when a scheduled route is late
  (`cronHeartbeat()`), counts only.
  only `adminServiceWorker()` at `/admin/sw.js` (scoped to `/admin/`): it caches the offline page and the icon, and (D946, `src/lib/admin-offline.ts`) copies of the pages of `KEPT_ADMIN_PATH` only
  (a store's Home, orders, products, customers, invoices; the platform's Home, customers, stores), kept only when the page carries the
  account's mark (`offlineMark()`), forgotten when the mark changes, on sign-in and after 7 days, at most 50, with the public `product-media` and
  `avatars` pictures they show (`keptPicturePattern()`, never another bucket); a new kept area is added
  there with its test, never an account's own pages or settings. Offline a page shows its copy with the offline line and sends no form.
  It opens only admin addresses on its own site. A device's push subscription is written only by `src/server/push.ts`, for a member with
  `orders:read`, on a push service's host (`isPushEndpoint()`; the server POSTs there); a push carries no customer's data. A new notification
  is a sender there that reads the membership again before each device and removes a device gone (404, 410). The phone app's devices
  (D919, `commerce.push_devices`, also written only there) get every notification through `pushToStore()` and `sendPlatformPush()`, sent
  by `src/server/native-push.ts`: a new sender never reads `push_subscriptions` alone. The manifest's scope holds its start page (`/admin`,
  D920: else the browser drops it and the installed admin claims the whole site). *Install the app* is in the account menu and on Your
  account (D920, amended): the menu fetches its item when it opens (`InstallMenuItem`), and `NativeApp` keeps the browser's offer
  (`install-offer.ts`), so the frame carries one line and the document nothing. Both follow Kaizen Life's rule: shown only while the
  browser offers the install or in Safari on an iPhone or iPad, hidden once the admin is installed on the device.

## The phone app (D908, `docs/mobile-app.md`, `capacitor.config.ts`, `src/lib/native-app.ts`)

- **The phone app (D908)** is a Capacitor shell that loads the deployed admin, so the admin's code is the app's: a web deploy reaches it
  and a native build is needed only for the shell's own files (`capacitor.config.ts`, `capacitor-www/`, `android/`, `ios/`). The server
  tells the app by the word `KaizenaFlowApp` in the user agent (`isNativeAppAgent()`), the page by Capacitor's bridge (`NativeApp`).
  The browser never loads the app's code: `NativeApp` takes `src/lib/native-app-bridge.ts` with `import()`, and nothing else imports
  `@capacitor/*`. A sign-in through another site comes back to the app at `kaizenaflow://auth/callback` (`signInReturnUrl()`); the app
  opens only the addresses `nativeOpenPath()` allows, and only `/auth/confirm` is an app link (`APP_LINK_PATHS`). A web view saves no
  file: a download is an `<a download>`, which the app hands to the share sheet. The iPhone app is held to its own domains
  (`limitsNavigationsToAppBoundDomains`, `WKAppBoundDomains`: the site and `localhost`; a test build's host joins them, at most 10) so its
  web view runs the admin's service worker (D946); Android keeps `resolveServiceWorkerRequests` on, so Capacitor's bridge reaches pages
  the worker answers.

## Sign in with Google (wave 10 unit L, D375, `src/lib/google-sign-in.ts`, `src/server/google-sign-in.ts`)

- **Sign in with Google (wave 10 unit L, D375, `src/lib/google-sign-in.ts`, `src/server/google-sign-in.ts`)**: customers sign in with Google
  only through Kaizena Flow's own client on the platform's host (`/api/auth/google/start`, `/callback`) and a one-time hand-over on the store's
  host (`/api/shop/google/enter`); only an account the store already has, by Google's verified email (`checkIdToken()`), signs in, and nothing
  of the Google account is kept. Google's endpoints are constants, never configuration; a new provider follows the same shape.

## Leaving (wave 10 unit P, D377)

- **Leaving (wave 10 unit P, D377)**: an owner's or staff member's own account is erased only by `eraseOwnAccount()`
  (`src/server/account-erasure.ts`): the row is made anonymous in place (never deleted, many tables name it), what is only theirs is deleted,
  and it is refused for a platform admin, a store's last current owner, a host or a domain's holder; a new table of an account's own data
  (keyed by `account_id`) gets a line there and a register entry. The whole store as one file is only `storeExport()`
  (`src/server/store-export.ts`): a new store-owned table of site or settings goes in `STORE_EXPORT_TABLES`, and a secret column is named so
  `SECRET_COLUMN` leaves it out (a column naming a person, `PERSON_COLUMN`); any other store table is left out with its reason in
  `STORE_EXPORT_LEFT_OUT` (`src/lib/store-export-scope.ts`), and `store-export.scan.test.ts` fails on a table in neither.

## Content packs (D257, `docs/theme-showcase-phase-1.md` step 2)

- **Content packs (D257, `docs/theme-showcase-phase-1.md` step 2)**: demo stores per trade written as data (`CONTENT_PACKS`,
  `src/lib/content-packs.ts`; change one by raising its `version`), each a store template (D175) marked by
  `store_starters.pack_key` at `/s/pack-{key}`, written by `syncContentPacks()` (`src/server/content-packs.ts`) and nothing else:
  English only, the template's products archived, the pack's categories, its products through `saveProduct()` (never SQL: prices
  go through the editor's save with their entry), menus, and its pages (`packHomePage()` as the front page, `packAboutPage()`,
  `packProductsPage()`, in the core section styles) through `savePage()`. Pictures are `makeNextPackPicture()` only, one at a time
  (Kaizena Flow's picture model, feature `content_pack`, `packPicturePrompt()`: no words, logos or faces; a photograph marked
  `people` shows invented models' faces, `PEOPLE_RULES`, D282; every other shows no people, `PICTURE_RULES`, D283), placed before
  `pack_pictures` records them, and made by the job (D271: *Make the pictures* only asks, `askForPackPictures()`;
  `runPackPictures()` from `/api/cron/pack-pictures` every minute and `after()` the press, in the asker's name, one per pack and
  two packs at once, held by `picture_claimed_until`, stopping after `PICTURE_TRIES` failures with `picture_problem`), never by a
  page waiting for each; `publishStarter()` refuses a pack with pictures to make (`picturesMissing()`). A new pack is a key in
  `PACK_KEYS` with its data, free of claims (`content-packs.test.ts`).

## Hosts (D71, `src/server/hosts.ts`)

- Hosts (D71, `src/server/hosts.ts`): a store lists stays and rentals for
  outside hosts (`commerce.hosts`, added by owners at `/admin/{store}/hosts`
  with a commission). Hosts are never store members: store pages keep
  `requireMember()`, and the host area `/admin/hosting/{store}` uses
  `requireHost()` and shows only the host's listings (`products.host_id`),
  rooms and items (`booking_resources.host_id`) and their bookings
  (`listBookings(..., hostId)`). Host actions check the resource is the
  host's (`hostOwnsResource()`). Shared panels such as `ResourceCalendar`
  take their actions as props (`CalendarActions`, and `ConnectActions` for
  `StripeConnect`). A host not VAT registered sells without VAT (trigger
  `products_host_vat`). Paying hosts (`src/server/host-payments.ts`): an
  order is for one seller (`orders.host_id`; `placeOrder` refuses a mix as
  `host_mix`); `startCheckout` charges a host's order on the host's account
  (`hostCheckoutAccount()`) with Kaizen's fee plus `commissionOf()` as the
  application fee; `applySession` records the commission
  (`recordHostCommission()`; a no-show fee's through
  `recordNoShowCommission()` from `markNoShow()`), one per payment, sent by
  `payHostCommissions()` (also from the five-minute cron) and reduced by
  `reverseHostCommission()` after a refund of that payment.
  Queries joining a payment's `provider_account` to its store and mode use
  `commerce.connected_accounts` (stores' and hosts' accounts), never
  `stripe_accounts` alone.
  DAC7 (`src/server/dac7.ts`, `src/lib/dac7.ts`): hosts give their tax
  details (`host_tax_details`) and homes' addresses in their area; the
  store's report (`dac7Report()`, `/admin/{store}/hosts/dac7`, CSV for
  owners only) counts orders by the quarter of their `order.paid` event in
  the store's time zone. Text for spreadsheets goes through `toCsv()`.

## Profile pictures (D97, `src/server/avatars.ts`, `src/lib/avatar.ts`, `src/lib/gravatar.ts`)

- Profile pictures (D97, `src/server/avatars.ts`, `src/lib/avatar.ts`,
  `src/lib/gravatar.ts`): accounts and customers have `avatar_path` in the
  public `avatars` bucket, set with `AvatarPicker`. Draw anyone with
  `<Avatar avatar={avatarFor(person)} />`: their picture, else their
  Gravatar through the signed `/api/gravatar/{hash}` proxy (never link to
  Gravatar from a page), else their initials.

## Secrets in the database (Kaizen's webhook secrets, old per-store keys) are encrypted with `SETTINGS_ENCRYPTION_KEY` (`src/lib/secret-box.ts`) and…

- Secrets in the database (Kaizen's webhook secrets, old per-store keys) are
  encrypted with `SETTINGS_ENCRYPTION_KEY` (`src/lib/secret-box.ts`) and never
  sent to the browser.
