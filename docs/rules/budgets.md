# Rules: Budgets and checks

Numbers the repository holds, and the checks that hold them. A sentence about a budget, a check or how CI runs goes here, never in
CLAUDE.md: CLAUDE.md is loaded by every session and is held at its size (below). Step 1.1 of the bloat review
(docs/audits/bloat-review-2026-11.md) adds the table of every baseline file.

## Every budget

A number only falls. When a scan test fails it says which command to run.
A number rises only where its row says so, with a decision.

| Baseline file | Test that holds it | How to lower it | What it counts |
|---|---|---|---|
| src/server/ratchet.baseline.json | src/server/ratchet.scan.test.ts | node scripts/ratchet.mjs | unchecked reads, casts through unknown, switched-off any rules, writes by id without the store |
| src/server/ratchet.baseline.json, key adminRepeats | src/server/ratchet.scan.test.ts | node scripts/ratchet.mjs (--first accepts a rise, shown in the diff) | the admin's action files off the wrapper, tables, native selects (the kit's `Select` aside), literal Europe/Oslo and files calling confirm( (`confirmFiles`, .ts and .tsx in src/app/admin with the platform's and the owner's pages, and src/components/admin) |
| src/server/ratchet.baseline.json, key directLinks | src/server/ratchet.scan.test.ts | node scripts/ratchet.mjs (a file that no longer imports next/link leaves the list) | the files that import next/link directly; a link goes through PolicyLink or AdminLink (bloat review step 2.6), and a new file may not import it |
| src/server/ratchet.baseline.json, key adminFiles | src/server/ratchet.scan.test.ts | node scripts/ratchet.mjs lowers (a fall is a note); --first accepts a rise, shown in the diff | per file in src/app/admin and src/components/admin, the kit (src/components/admin/ui) aside: `rawFields`, a field's box written out by hand in place of `TextInput`/`Select`/`TextArea`; `pillLinks`, a link made a pill by hand in place of `ButtonLink`/`Chip` (code review 1.12, D818) |
| src/server/ratchet.baseline.json, keys adminFiles.emptyBlocks and adminFiles.emptyLines | src/server/ratchet.scan.test.ts | node scripts/ratchet.mjs lowers; a new emptyBlocks file needs its reason in the test | per admin file, the kit aside: `emptyBlocks`, a nothing-here box by hand in place of `EmptyState`, each kept one named in `KEPT_EMPTY_BLOCKS`; `emptyLines`, `{w.none}` alone in a bare line (code review 2.9, D845) |
| src/server/ratchet.baseline.json, key adminFiles.rawActionForms | src/server/ratchet.scan.test.ts | node scripts/ratchet.mjs lowers (a fall is a note); a new file also needs its reason in the test | per file in src/app/admin and src/components/admin, `ActionForm` and `QuietActionForm` aside: a `<form>` bound to an action by hand (an expression `action`, no `method`), each kept one named with why in `KEPT_ACTION_FORMS` (code review 1.15, D829) |
| src/lib/copies.baseline.json | src/lib/copies.scan.test.ts | node scripts/copies.mjs lowers; --write --reason "…" accepts a copy made on purpose | exact copies across and inside files, near copies, twin pairs (each with its reason), helpers identical in three files |
| src/server/unused.baseline.json | src/server/unused.scan.test.ts | node scripts/unused.mjs lowers; --write --first adds an export (shown in the diff); a reason is written by hand | exports nothing imports (by name), exports only tests use (by count, only falls), tests-only files, public files and API routes nothing names, each with its reason |
| src/lib/surface-budget.baseline.json | src/lib/surface-budget.scan.test.ts and the new-store case in src/db/commerce.test.ts | node scripts/surface-budget.mjs lowers; --raise D<n> raises, and only when decision D<n> has an 'Idle cost:' line | 14 surface counts, the hot tables' indexes and triggers, a new store's rows, the twins kept on purpose |
| src/lib/admin-strings.baseline.json | src/lib/admin-strings.scan.test.ts | UPDATE_ADMIN_STRINGS=1 pnpm exec vitest run src/lib/admin-strings.scan.test.ts | English written into admin markup, per file |
| src/lib/permissions.baseline.json | src/lib/permissions.scan.test.ts and src/lib/permissions.matrix.test.ts | never rewritten (the oracle from before roles; scripts/permission-baseline.mjs made it once) | what each admin entry point asked for before roles |
| src/lib/docs-budget.baseline.json | src/lib/docs-budget.scan.test.ts | node scripts/docs-ratchet.mjs | the written rules (see The written rules below) |
| none (the numbers in src/lib/showroom/photo-kinds.test.ts) | src/lib/showroom/photo-kinds.test.ts | plainer shader text, or a define in src/lib/showroom/photo-kinds.ts that leaves out what a room has not | words of the photoreal showroom's graphics programs with every function written out in each place it is called from: a visitor waits for them (D1080; under 21,300 for what the look comes on with, 47,300 for any program of a room and 50,000 where it has everything, 208,000 before) |
| none (MARBLE_BYTES in src/lib/marble.test.ts) | src/lib/marble.test.ts | a plainer composition in src/lib/marble.ts | the marbled background's path data, drawn into every page that uses it: under 26,000 bytes (23,063 when it was made) |
| none (ZOD_ALLOWED in src/components/admin/admin-bundle.scan.test.ts, each with the schema it runs) | src/components/admin/admin-bundle.scan.test.ts | a module is added by hand with the schema it runs, only for a screen that runs one in the browser | admin client modules that reach zod: a closed list (61 at step 2.46, 143 before); zod in the first scripts of 60 routes (132 before) |
| none (no list) | src/components/admin/ui/ui.scan.test.ts, `is imported by no module of the browser's` | none: the test names each file; it imports the pieces from their files | the browser's modules (a `"use client"` file and each file one reaches by static import) that import the admin kit's index: 0 (94 before, D873's follow-up) |
| none (ALLOWED_LEAVES in src/lib/admin-messages/imports.scan.test.ts, each with its reason) | src/lib/admin-messages/imports.scan.test.ts | a leaf is added by hand with its reason, only for a module that imports nothing but types and other leaves | a catalogue file's value imports: other catalogue files and the leaves only, 0 imports of code (36 in 14 files before step 2.50); the walk from it reaches no zod, component or server file |
| src/lib/message-keys.baseline.json | src/lib/message-keys.scan.test.ts | WRITE_MESSAGE_KEYS_BASELINE=1 pnpm exec vitest run src/lib/message-keys.scan.test.ts | interface keys that no code names and no matched table covers |
| none (KEPT, KEPT_ZONELESS and their ceilings, in src/lib/admin-dates.scan.test.ts) | src/lib/admin-dates.scan.test.ts | lower a count and its ceiling by hand once a case is gone (the test fails while a list is higher than the code) | admin code (src/app/admin, src/components/admin): a literal Europe/Oslo, 0; dates cut from a UTC string kept with a reason, 11 in 8 files (D786); dates formatted without a zone, 2 (browser only: Saved at, RestoreBar), from 42 (D812) |
| none (the three KEPT lists and CEILINGS in src/lib/dates.scan.test.ts) | src/lib/dates.scan.test.ts | lower a count and its ceiling by hand once a case is gone | code outside the admin: a literal Europe/Oslo, 15 lines in 10 files; UTC cuts in storefront and email code, 16 (keys, labelled UTC); dates formatted without a zone, 2 (browser only) (D796) |
| scripts/bundle-budget.baseline.json and src/lib/bundle-budget.test.ts | node scripts/bundle-budget.mjs (CI's e2e job, after the build) | node scripts/bundle-budget.mjs --write after pnpm build | first-load script bytes of every route, 15,000 bytes of room each, and the routes whose first scripts hold each of eight markers |
| none (no list) | src/server/queue-claims.scan.test.ts; src/server/queue-claims.int.test.ts runs each queue's own claim | pick the rows in a CTE and join it: `with due as materialized (select … limit n for update skip locked) update … from due` | selects that lock rows and stop at a limit where Postgres may run them again for each row, past the limit (`in (…)`, `any (…)`, `from (…)`, a join): 0 (18 before, 23 December 2026) |
| src/server/cron-entry-catches.scan.test.ts, `NORMAL_STATES` | the same file | take an entry off when its catch is gone (the test names it); a new one only with the owner's decision | catches in scheduled jobs' entry functions that neither report nor rethrow (0, D843), and cron routes' work after answering outside `trackedWork()` (0) |

The bundle budget needs a build, so it runs in CI, not in the list run before a push.
A route more than 15,000 bytes or 5% over its baseline (whichever is more), or a marker in more routes, fails. A new route, a removed one or one that fell is a
note: --write adds it or locks the gain in.
Two markers (the storefront language and the cookie purposes) are allowed to be in no chunk at all, since step 0.16 made them server-only; their count is 0 and the check fails if either returns to a client chunk's first scripts.
A route that must grow takes it on purpose with --write --accept, so the growth shows in the baseline's diff; say why in the commit.
| src/server/admin-statements.baseline.json | src/server/admin-statements.int.test.ts | UPDATE_BASELINE=1 pnpm vitest run --config vitest.integration.config.mts src/server/admin-statements.int.test.ts (it writes today's counts, so a rise is accepted deliberately, shown in the diff, with the reason in the commit message) | statements the admin's five screens send (store shell, store Home, orders list, products list, platform Home), counted by src/db/statement-count.ts |
| src/server/ratchet.baseline.json, key queryBudget | src/server/query-budget.int.test.ts (alone, on the fresh database: CI's integration shard 1, first) | UPDATE_BASELINE=1 pnpm vitest run --config vitest.integration.config.mts src/server/query-budget.int.test.ts (with FIRST=1 a rise is accepted, shown in the diff) | statements and rows read of each idle dispatcher job, the minute and daily routes and two cold frames, with 1 and 20 stores, and their growth |
| src/server/ratchet.baseline.json, key orderWrites | src/server/order-writes.int.test.ts | UPDATE_BASELINE=1 pnpm vitest run --config vitest.integration.config.mts src/server/order-writes.int.test.ts (with FIRST=1 a rise or a new table is accepted, shown in the diff) | statements, rows inserted and updated, and the tables written by one guest order of three lines and by one counted visit |
| src/server/ratchet.baseline.json, key shopJourney | src/server/shop-journey.int.test.ts | UPDATE_BASELINE=1 pnpm vitest run --config vitest.integration.config.mts src/server/shop-journey.int.test.ts (with FIRST=1 a new table or more growth is accepted, shown in the diff) | the tables each page of a shop-only store scans (eleven stops, frame to the admin's products list), their rows read (a note), and the rows eight stops read more with 19 other stores |
| scripts/render-modes.baseline.json | node scripts/render-modes.mjs (CI's e2e job, after the build) | node scripts/render-modes.mjs --write after pnpm build | compute, holes, platform-wide tags and revalidate of twelve routes, and the demo store's resume data |
| scripts/stylesheet-budgets.json | e2e/performance.spec.ts (CI's e2e job) and node scripts/stylesheet-budget.mjs (from the prerendered pages after the build: `pnpm budgets` and CI's e2e job before Playwright, incident 65d4c30e) | lower the figures by hand | stylesheet bytes, raw and Brotli, linked by the store home, Kaizena Flow's front page and the admin's sign-in: 116,500 and 17,400, 116,500 and 17,400 (the site's sheet since step 2.11, no motion.css: D1021), 248,500 and 34,000 |
| src/server/use-cache.baseline.json | src/server/use-cache.scan.test.ts | WRITE_CACHED_READS=1 pnpm exec vitest run src/server/use-cache.scan.test.ts | each cached read's cacheLife and cacheTag arguments (a change fails; a new read is a note) |
| scripts/server-budget.json | node scripts/server-budget.mjs (CI's e2e job, after Playwright) | node scripts/server-budget.mjs --write after a change that cut statements (it never raises one) | statements of ten store pages (a product with a price break and one under a producer scheme included), the cart with three lines and the checkout, warm and cold, today's count + 2 |
| src/server/ai-round.baseline.json | src/server/ai-round.scan.test.ts | node scripts/ai-round.mjs lowers; --first accepts a rise (shown in the diff, its reason in the commit) | the characters of every agent's round (the AI manager's on no page and each area's, for a shop-only store and one with every feature on, and seven fixed rounds), tools over 2,500 characters, each agent's output limit and reasoning effort |
| src/server/route-load.baseline.json | src/server/route-load.graph.scan.test.ts | node scripts/route-load.mjs --write lowers; --first accepts a rise (shown in the diff); a heavy handler's reason is written by hand | files each of 26 server entries reaches by static imports (the proxy at most 120: leaf readers only, step 2.20), the largest import cycle in src/server, the forbidden modules and packages each entry reaches today, route handlers over 1,500 files (each with its reason) |
| scripts/trace-budgets.json | src/lib/trace-sizes.scan.test.ts (summing) and node scripts/trace-sizes.mjs --check (CI's e2e job, after the build) | node scripts/trace-sizes.mjs --write after pnpm build (never raises a figure; --first accepts a rise, shown in the diff) | megabytes traced beside the median function, the proxy, the store home, the store checkout, /api/health and /api/visit; traces that carry sharp, the product taxonomy, Chromium, react-dom, a file under public/ or a .map file |
| scripts/route-budget.json | node scripts/route-budget.mjs (CI's e2e job, after the build) | node scripts/route-budget.mjs --write after pnpm build (it never raises a figure; --first accepts a rise, shown in the diff) | chunk bytes at start of the largest route of each kind, the server-reference manifest's bytes and entries, routing rules (at most 1,600), storefront messages behind the store layout (at most 590,000), no admin sentence outside the admin; cold loads are printed, not held yet |
| scripts/ci-budgets.json | scripts/timed.mjs (every check of CI runs through it; src/lib/ci-recorder.scan.test.ts holds that) and the weekly .github/workflows/ci-budgets.yml | node scripts/ci-budgets-check.mjs --suggest (GH_TOKEN) prints ceilings of 1.25 times the median of the last ten CI runs on main; a ceiling only falls | seconds of each check, build, install and Playwright run, the build's peak memory and the push's runner minutes (empty until ten runs have been read) |
| e2e/signed-in/admin-handed.baseline.json | e2e/signed-in/admin-scripts.spec.ts (CI's signed-in job) | E2E_MEASURE=1 on the signed-in build prints the figures; write the lower ones by hand | five screens in English and Norwegian: document, words handed, script by idle; two saves' answers; the shared words' ceiling (`SHARED_WORDS`, 16,617 and 17,180 bytes) |
| none (RUN_BYTES, a constant in e2e/performance.spec.ts) | e2e/performance.spec.ts, `script run by idle` (CI's e2e job; Chromium only) | E2E_MEASURE=1 prints `[run-bytes]`; write the figure by hand when it falls (more than 5 % under fails, as one over does) | script bytes V8 ran by idle on a phone, within 5 %: the demo store's home, a product, the listing and the cart (step 1.14) |
| none (ADMIN_RUN_BYTES, a constant in e2e/signed-in/admin-run.spec.ts) | e2e/signed-in/admin-run.spec.ts (CI's signed-in job; Chromium only) | E2E_MEASURE=1 prints the figures; write the figure by hand when it falls | script bytes run by idle with the CPU slowed 4 times, within 5 %: the admin's home, orders, a product's editor and the page builder; largest paint and blocking time printed, not held (step 1.14) |
| none (MENU_CHARS, a constant in src/lib/store-nav.scan.test.ts) | src/lib/store-nav.scan.test.ts | lower it by hand when the menu shrinks; a new section of the menu raises it by what the section costs, with its decision | the store menu's JSON (tabs and sidebars) with every feature on: 14,140 characters (14,118 measured on 16 December 2026 once the two Company insight pages were every store's, D1031; 17,307 before step 2.28); besides the tabs' own links, an address at most twice |
| none (constants in the script) | docs/audits/bloat-review-2026-11/scripts/stylesheet-audiences.mjs, CI's e2e job after the build | lower the constants | classes no store page can draw: 18,500 raw and 3,200 Brotli (step 2.11, 15 December 2026); no admin-only class in the site's sheet, enforced since the split (0 bytes) |
| none (NEVER_RUN in src/lib/deprecated-node-apis.scan.test.ts, each file with why the server never runs it) | src/lib/deprecated-node-apis.scan.test.ts | patch the package (patches/, its reason in pnpm-workspace.yaml) or remove a line once its file no longer calls one | `new Buffer()` (DEP0005) and `url.parse()` (DEP0169) in the packages Next bundles into the server (incident 14e4ba3d): none, beyond the files named |

Step 1.1's scan looks for *.baseline.json under src only; e2e/signed-in/admin-handed.baseline.json is named here by hand, as are the two constants of step 1.14 that are not baseline files.

`pnpm check` is the pre-push rule (bloat review step 2.43): lint, the type check and `pnpm test:changed`, each timed by the same recorder.
`pnpm budgets` (scripts/budgets.mjs, incident 9b3d2c37) runs before a push every budget check CI holds after its quick gate: the scans and the
written rules always, the four database budgets with a local `DATABASE_URL` (it refuses any other host: the tests write), the five build checks
once `pnpm build` has run (it warns when the build is older than the last commit); server-budget needs Playwright first and stays in CI.
It runs every step, then lists what passed, failed and was left out, and why. src/lib/budgets-command.scan.test.ts fails when ci.yml gains a
budget step the command does not run, or runs one with another command.
Each build ends with `Build: N s, peak memory X GB (source)` (`scripts/next-build.mjs`, on Vercel too); `docs/build-memory.md` has the figures.

The server's measure 7, refreshes and store draws, is held by Platform, Usage and limits (`#cache`, `docs/capacity.md`) and `src/server/cache-events.int.test.ts`, which fails when 11 job refreshes of one subject in a day are not flagged, when 10 are, or when a platform tag is.

## The written rules

`node scripts/docs-ratchet.mjs --check` and src/lib/docs-budget.scan.test.ts hold, against src/lib/docs-budget.baseline.json:

- CLAUDE.md's bytes and lines, and the bytes loaded in every session (CLAUDE.md, its imports, unpathed .claude/rules files), are
  reported in the baseline; CLAUDE.md's own ceiling is written in the test (below).
- No new import in CLAUDE.md, and no .claude/rules file without a paths list.
- Lines over 500 characters: none in CLAUDE.md; counts that only fall in the rules, the decisions' prose and the living docs.
- Table rows over 500 characters, per file, which only fall (not docs/decisions.md, whose rows the 4,000-byte rule holds).
- A new rule or decision is at most 4,000 bytes; the old large ones are listed and may not grow.
- A rule file's headings are at most 10,000 bytes together; a decision number stands once.
- The ten never-sentences stay in CLAUDE.md; a tracker row is at most 300 characters; one line of CLAUDE.md names the plan.
- A dated report or evidence folder under docs/audits has an ignore file that covers it.
- `node scripts/docs-ratchet.mjs` lowers the baseline; no flag raises it.

## CLAUDE.md

CLAUDE.md is a core with a map of the rule files (bloat review step 2.1): src/lib/docs-budget.scan.test.ts fails when it passes
10,500 bytes or 160 lines. The two numbers are written in the test, not in the baseline, so no script raises them; they never rise.
The how-to that left it is in .claude/rules, loaded by path: the same test fails when a file there has no paths list, names a path
no file matches, or when the moved how-to is written back into CLAUDE.md.
A new rule gets a heading in its area's file under docs/rules and no line in CLAUDE.md: src/lib/rules-index.scan.test.ts holds every
heading unique and the map naming every rule file.

## Decisions and the rules' names (step 0.41)

src/lib/decisions.scan.test.ts fails when a decision number stands twice, when a row stands outside the one index between the two
markers of docs/decisions.md, or when a claimed decision's file (`node scripts/claim-decision.mjs`) is left without its text for over
14 days (it and `node scripts/decisions.mjs check` print a warning from 10 days, and `stubs` lists every claim still without text).
Each decision is a file docs/decisions/D{n}.md, none over 200,000 bytes and no line over 500 characters, and the index is
written by `node scripts/decisions.mjs write` (step 2.40); the test fails with that command when the index or a file is off.
The name check in src/lib/docs-budget.scan.test.ts fails when CLAUDE.md or a file under docs/rules cites a function or component
that no code defines.

## Sentences from the plan

Steps of the bloat review write their sentence under a heading of their own below this line.

### Where the words and the scripts may go (step 1.4)

- src/components/admin/admin-bundle.scan.test.ts: the frame reaches no zod, Supabase client or catalogue; a client module that reaches zod is
  named in ZOD_ALLOWED with the schema it runs (step 2.46). In src/lib a zod schema lives in a `<name>-schema.ts` file beside its helpers,
  and the helper file imports it only as a type, so a screen that reads a helper or a constant loads no zod.
- src/components/admin/admin-bundle.scan.test.ts (step 2.29): no admin client module reaches lib/i18n or a storefront language (lib/messages/{en,nb,sv,da}.ts), with no exception list; words come from the server or from useSiteWords().
- src/lib/admin-text-reach.scan.test.ts: the admin's words are not imported outside the admin; no module holds a table of every area
  (more than 40 area modules), and the median admin entry reaches at most 30 areas and 1.31 MB of catalogues; its ADMIN_REACH figures
  (median, largest entry, platform home) only fall, with room of two areas and 15 % of bytes for other changes (step 2.25).
- src/lib/admin-messages/imports.scan.test.ts: a catalogue file holds text only: it imports other catalogue files and the ALLOWED_LEAVES
  (`<thing>-labels.ts`, types only, each with its reason) and nothing else, and its walk reaches no zod, component or server file (step 2.50).
- src/lib/message-keys.scan.test.ts: a key nothing reads fails; tables read by matching are named in MATCHED_TABLES.
- The two baselines (admin-bundle, message-keys) are rewritten by the writer each failure message names, which writes
  today's figures: a rewrite is the deliberate step that accepts growth, shown in the diff.

### The builder's editors arrive after first paint (step 2.29)

- The rich text editor, the markup field and the two inline editors (Tiptap) are stand-ins in src/components/admin/lazy/editors.tsx,
  never imported directly by the builder or its fields (the rule's own words: `docs/rules/admin/website.md`, Editing words where
  they are). `warmEditors()` fetches their chunks when the browser is idle after the builder mounts. A press keeps its point in the
  builder's state (`actions.inline`) until the editor calls `onDone`; while an inline editor's chunk is on its way the block draws
  its own view (the `fallback`), never nothing: a block that vanished for a moment took the second press of a double press with it
  (e2e/signed-in/text-styles.spec.ts).
- An idle warm-up (`warmEditors()`, `warmBuilderDialogs()`, `warmBuilderFields()`) calls the loader its press uses: a part drawn in the
  browser only is a `drawnInBrowser()` over a loader the warm-up calls too (src/components/lazy/lazy-view.tsx). A plain `import()` of a
  module that a `dynamic()` also imports fetches a second copy that no press uses (Turbopack compiles them apart, 14 December 2026); it
  stays only where the chunks it shares with the press are the point (the rich text editor's Tiptap, `page-builder-fields`).
- The builder's first scripts: /admin/[store]/pages/[pageId] 1,826,980 bytes (scripts/bundle-budget.baseline.json), the editor marker
  (ProseMirror) in no route's first load, and /pages/{page} in e2e/signed-in/admin-scripts.spec.ts at 2,010,000 (1,986,176 on 14 December
  2026). The CSS panel is fetched when first opened (`lazy/builder-panels.tsx`) and the two-page editor only where it is drawn
  (`lazy/dual-editor.tsx`): the editor's routes import it on the server, which put it in every page's first scripts, two pages or one.
  A table's settings (`table-fields.tsx`, 23 December 2026) are fetched when they open, as every new part's are (`lazy/block-editors.tsx`).

### Migrations in tests (step 0.39)

Never edit a baseline; tests check the database the live files build, and the archive is history no test reads
(src/lib/ci-once.scan.test.ts fails when a test reads it).

### What an entry lists at start (D944)

scripts/route-budget.mjs holds the chunk bytes the largest route of each kind lists. A module behind `import()` is still on an
entry's list: only an import taken away lowers the figure. When `--write` refuses because another kind stands above its recorded
bytes and inside its limit, lower the kind that fell by hand in scripts/route-budget.json (`bytes`, and `max` 4 % above it).

### Store domains are no routing rule (D1041)

CI's hosts job runs `route-budget.mjs --store-domains` after its build: the redirects and rewrites before files must be as many as
`withoutStoreDomains` in scripts/route-budget.json, read from a build with that job's settings on a database with no store domain.

### A store page's first scripts (step 1.27)

src/lib/storefront-bundle.scan.test.ts holds by name the client modules the server code of the market layout, a built page, the
product page, a listing and the cart imports (src/lib/storefront-bundle.baseline.json: the lists only shrink), the pairs `import()`
newly reaches, the admin's words, the cookie purposes, and the bytes of the four messages/*-browser.ts files (only falls).
Rewrite the baseline with `WRITE_STOREFRONT_BASELINE=1 pnpm exec vitest run src/lib/storefront-bundle.scan.test.ts`; a new page
entry gets an empty reason, which the test refuses until you write why it cannot be a lazy stand-in.

### The admin's hand-downs (step 1.28)

src/components/admin/admin-words-handed.scan.test.ts holds every site that hands words to the browser (src/components/admin/admin-words-handed.baseline.json):
bytes handed in English and Norwegian, bytes named by the client parts, areas nothing names. Rewrite it with
`WRITE_ADMIN_WORDS_BASELINE=1 pnpm exec vitest run src/components/admin/admin-words-handed.scan.test.ts`. A site fails when it grows
by more than 2,000 bytes or a tenth, or hands an area nothing under it reads; a new site passes unless it hands over 50 KB. The writer
writes today's figures, so a rewrite is the deliberate step that accepts growth, shown in the baseline's diff; it never writes in a
newly handed area that nothing reads.

### Source file size (step 1.24)

The code ratchet (scripts/ratchet.mjs, src/server/ratchet.scan.test.ts, src/server/ratchet.baseline.json) also holds two counts that
only fall: source files over 100 KB (filesOver100Kb, 17 on 17 November 2026) and over 2,000 lines (filesOver2000Lines, 12), tests
aside. A file this large is read by window; split it, or move code out of it, and run `node scripts/ratchet.mjs` to lower the count.
What a session really loads is measured from its own transcript: `node scripts/session-load.mjs --step <id>` writes one file of paths,
bytes and counts under docs/audits/bloat-review-2026-11/session-load/ (src/lib/session-load.test.ts); `--summary` prints the medians
of the first 20 'before' and the first 20 'after' files. The rules area's measure 8 holds always loaded plus rules and docs read at 25,000 bytes.

### The storefront's server side (step 1.11)

src/server/use-cache.scan.test.ts lists every cached read's `cacheLife()` and `cacheTag()` in src/server/use-cache.baseline.json (a changed life or tag
fails, and the rewrite's diff shows it in review; a new or removed read is only noted), asks each to have both unless NO_LIFE or NO_TAG names it with a reason, and holds that no file under
src/app/admin/(gated)/[store] refreshes a tag that names no store but the five in PLATFORM_TAG_FROM_STORE. The three lists only shrink. A read keeps the hour only with
its reason in HOURLY (step 2.15, D1024); one that lives a week (`tagged`) is in a family of src/server/tag-writers.scan.test.ts, which holds
every module writing the family's tables to refresh its tag, or names it in `held` with why: the held lists only shrink.

### A store on a launch theme (step 1.6)

CI's e2e job seeds e2e-orbit before the build (`pnpm seed:themed`, e2e/seed/themed-store.seed.ts): a demo store wearing Orbit
whole, made by the platform's own functions, with two font families and its photographs in three sizes as fixtures.
e2e/performance.spec.ts holds four of its pages (the home, its first product, the listing and the about page): the document, its
payload and main, the style text and the identical rows of each; on the home also each stylesheet's bytes (a new sheet fails),
at most 2 font files and 80 KB, each preloaded, no picture more than 1.5 times too wide on a 3x phone and the pictures' bytes,
the router requests after load (the count plus 2), and the home as stored. Each figure is its first measure plus 5 %.
A first figure is not the end: after phase 2 the themed pages are judged against the bare store's bars (router requests, the
page's own calls, duplicate rows, late scripts), and step 4.5's table lists each figure beside its bar.

## Searches

Default searches (ripgrep and the tools built on it) skip docs/shopify-parity.md, docs/wave-10-notes, docs/ab-testing-spike,
the dated PSI reports docs/audits/psi-2026-*.md, every folder named evidence under docs/audits, supabase/archive and
supabase/migrations/meta.
The three ignore files are docs/.rgignore, docs/audits/.rgignore and supabase/.rgignore. To search a skipped file or folder, name
it as the search path: a glob does not lift the filter.
A review's evidence tables go in a folder named evidence, or stay out of the repository.
A prose line of Markdown under docs is at most 500 characters: node scripts/wrap-docs.mjs wraps, and node scripts/wrap-docs.mjs
--check counts. Table rows over 500 characters are left and may only fall (715 in 99 files on 16 November 2026).
There are 0 prose lines over 500 that can be wrapped; 27 unbreakable lines (one code span) are left as they are.

## Each check runs once in CI (step 0.38)

On Vercel the build skips the type check and runs with one worker and no Turbopack cache, to fit its 8 GB machine (D378,
`docs/build-memory.md`); CI's browser jobs skip it too (`SKIP_BUILD_TYPECHECK`), since `static` and the quick gate check every
push (`src/lib/ci-once.scan.test.ts`).

`pnpm lint` keeps a cache in node_modules/.cache/eslint (delete the folder to lint from nothing); CI restores it in `static` and
`pending`. It stays right only while no lint rule reads more than one file (`src/lib/ci-once.scan.test.ts`).

A push of tests alone (`*.test.ts`, `e2e/**`, `src/test/**`) is checked but not deployed (`scripts/deploy-needed.mjs`).

## The visitor's pages

e2e/performance.spec.ts (first scripts, documents, stylesheets, wire bytes and late scripts of the visitor's pages)
and e2e/prefetch.spec.ts (router requests of six pages, and of a 48-product category: FULL_LISTING_MOST) hold figures in CI's e2e job. They only fall.
`E2E_MEASURE=1 pnpm exec playwright test e2e/performance.spec.ts` prints each figure.
Two counts in src/server/ratchet.baseline.json hold the statements that read a whole page document (pageDocumentReads)
and the places that refresh a store's whole pages tag (pagesTagRefreshes); `node scripts/ratchet.mjs` lowers them.

### Every agent's round (step 1.19)

src/server/ai-round.scan.test.ts draws every agent's round (src/server/ai-round.ts) and holds it to src/server/ai-round.baseline.json. A change
that raises a round raises the baseline in the same commit (`node scripts/ai-round.mjs --first`), with its reason in the commit message; a
new tool over 2,500 characters is split, or the commit says why it is kept whole. A change to which tools a round sends needs a new eval run
on Platform → AI and its recording committed, as a prompt change does. A changed output limit or reasoning effort is a decision: update the
baseline and docs/decisions.md. Each AI manager round is a row of commerce.ai_usage with its turn, round, cached input tokens and whether it
called load_tools, and a log line `ai_manager.round` (numbers only); Platform → AI → Usage shows tokens per call from those rows.

The money path (step 1.7): e2e/performance.spec.ts makes a store that takes payments in test mode with SQL
(testStore("betaling"), its payment_providers and stripe_accounts rows) and asks a second `pnpm start` of the same build
(playwright.config.ts, E2E_MONEY_PORT, 3001), the only server with platform keys, dummy values in Stripe's test shape. The
payment stand-in: on the server, STRIPE_TEST_URL with STRIPE_ALLOW_TEST_URL=1 points the Stripe SDK at
e2e/fixtures/stripe-stub.mjs (this machine's address only, never on Vercel); in the browser, the test's own route serves
e2e/fixtures/stripe-js-stub.js for https://js.stripe.com/**. Held for a cart with two lines and the checkout at its payment
step, each at its first figure plus 5 %: the first scripts, the document, its payload and main, the router requests until quiet,
none on the settled payment form, and the other hosts (none on the cart, the provider's script alone on the checkout; any other
host fails).
After phase 2 the two-line cart is judged against the bare store's bars, and the checkout at its payment step has first scripts
of at most 670,000 bytes.
