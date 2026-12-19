# The build's memory on Vercel (D378)

Production deploys failed from 27 October 2026 (`72751a02`) to 28 October: the build ran out of memory. The last good deploy was
`d865c02b`. This note records what was measured and what was changed.

## What was measured

The build was run in this repository's sandbox (4 cores, like Vercel's standard build machine), under a cgroup memory cap of
8 GB, the size of that machine, and sampled every second per process. The database was the seeded one (850 prerendered pages).

| Setup | Outcome under 8 GB |
| --- | --- |
| As deployed before 28 October (`next build`, Node's default heap) | The type check died: "JavaScript heap out of memory" (its heap limit was about 2 GB) |
| As deployed on 28 October (`--max-old-space-size=7168`) | Killed (exit 137) when the type check started, the compile's memory still held |
| No type check, default heap | Killed when the page-data workers started |
| No type check, no Turbopack build cache | Killed when the page-data workers started (compile 5.8 GB instead of 7.2 GB) |
| No type check, no build cache, one worker | Passed |
| The same, with Tailwind's scan scoped (below) | Passed, peak about 7.2 GB of process memory |

What held the memory, measured without the cap:

- **Turbopack's compile:** about 7.2 GB in the `next build` process with its build cache, and 5.8 GB without. This is native memory, outside Node's heap, and it is held until the pages start rendering.
- **The type check:** a `tsc` of about 5 GB, and it needs a 7 GB heap limit to finish. It starts before the compile's memory is let go.
- **Page data and rendering:** each worker holds about 1.3 to 1.9 GB, and three of them start by default.
- **Tailwind's PostCSS worker:** 750 MB. Tailwind read every file git tracks, among them the 560 MB of Drizzle snapshots in `supabase/migrations/meta` and the taxonomy's 13 MB of JSON.

## What changed

- `next.config.ts` sets these on Vercel only (`ON_VERCEL`):
  - no type check: CI's `static` job and the quick gate run `pnpm typecheck` on every push. Since 16 November 2026 (bloat review step 0.38) CI's three browser builds skip it too (`SKIP_BUILD_TYPECHECK=1`): one push checked the same commit five times, 183 s each;
  - no Turbopack build cache;
  - one worker;
  - no source maps (D709, 17 November 2026, measured below; `serverSourceMaps` too since step 1.20, 18 November 2026).
- The source-map switches step 1.21 weighed, from the rows of step 1.20 below: `serverSourceMaps: false` is on for Vercel (peak 6.8 GB under the 8 GB cap,
  from 7.6 to 7.8 GB without it); `enablePrerenderSourceMaps: false` gained nothing (7.9 GB) and is not set. `serverSourceMaps` was already in
  `next.config.ts` (step 1.20), so commit 2 of step 1.21 adds no switch to it.

Stage 2 is needed, and done (D999, 15 December 2026).
Peak with the switches: 6.8 GB; step 1.29 builds in CI and deploys the prebuilt output.

- `pnpm build` is `scripts/next-build.mjs`: `next build` with a 7 GB heap everywhere except Vercel.
- Tailwind reads the code under `src`, never data: without `src/data`, tests (`*.test.ts`, `*.test.tsx`, `src/test`), the interface texts (`src/lib/messages`, `src/lib/admin-messages`), `src/db`, the JSON and text files, and without any SQL.
  It has two entries since 15 December 2026 (bloat review step 2.11, D997): `src/app/globals.css`, the site's, which also leaves out
  `src/app/admin` and `src/components/admin` but the admin files a public page draws, one line each; and `src/app/admin/admin-entry.css`,
  the admin's, which reads it all. Both read the files once more each build: measured below.
  - The CSS lost 37 selectors, all of them words in docs, e2e selectors or numbers in the taxonomy's JSON. No class the app uses was lost.
  - Narrowed on 16 November 2026 (bloat review step 0.35). Measured on 12 November 2026: the SQL and the message files added no
    class, and the tests added ten that nothing draws (order-1038, order-1042, col-1, row-1, row-2, m-1, sepia, block-1, md:mr-0,
    lg:ml-auto). D378 put the SQL in on purpose, in case seeded content carried a class: the baseline files hold no class
    attribute, a seeded page's classes are the themes' own names, and content made in production never passes through a build, so
    it could never rely on the scan. Tailwind reads about 3,984 files, not 5,931.

## Watch

- No paid build machine, plan or add-on is used, now or later (the owner, bloat review step 1.21). If the build needs room: the two
  source-map switches below, then the build in CI deployed prebuilt (step 1.29, D999: since 15 December 2026, every production build).
- **A type error can now reach production** without failing the deploy, when a push has no migration (those deploy before the checks finish). CI's `static` job still goes red.
- **The margin was about 0.8 GB on 28 October** (about 1 to 1.7 GB since D709, below). If the build grows past it:
  - cut what the compile holds;
  - or build in CI and deploy the built output (bloat review step 1.29, the free way: done, D999; the runner has 15.3 GB).
- **Vercel environment variables:** a `NODE_OPTIONS` set there overrides none of this, but a large heap set there would let the compile hold more.
- **11 November 2026: the margin was crossed once.** Vercel's build of `f5c1ec8` (D555) was killed for memory while collecting page data
  with one worker; the same commit built when the deploy hook was asked again a few minutes later. On 17 November it happened twice
  (`d066e58d`, `0624ff3c`); the next section is what was done.
- **Every build ends with a line**, `Build: N s, peak memory X GB (source)` (`scripts/next-build.mjs`, step 1.20), on Vercel too: it is the last line of the build log. Read the peak
  there after each deploy (the source is the container's own peak when the kernel keeps one, else the machine's used memory, which counts every process on the machine).
  CI's builds print the same line into the run's summary. `scripts/ci-budgets.json` holds the ceilings on every check's seconds, filled from ten CI runs on `main`
  (`node scripts/ci-budgets-check.mjs --suggest`); the build's peak memory is read by hand from Vercel's log and written under the next heading.
- **Source-map switches, 18 November 2026 (step 1.20, measured below).** The peak with `serverSourceMaps: false` was 6.8 GB under the 8 GB cap against 7.6 to 7.8 GB without it
  (two runs); `enablePrerenderSourceMaps: false` alone gained nothing (7.9 GB). The first stays, on Vercel only; the second is not kept.
  If the peak with a switch is 6.0 GB or less, the build has a quarter of the machine free; nothing is paid for either way, and the free
  way past that is to build in CI and deploy the built output (step 1.29). At 6.8 GB the peak is above 6.0 GB, so that step does not wait.

### What every build reports

A production build ends by writing `build-stats.json` in the repository root (`scripts/next-build.mjs`, step 1.21): the commit, the build's
seconds, its peak memory, the build machine's memory and the peaks of the ten builds before it (numbers and a commit hash only; the file is
git-ignored). The peak is read as in the `Build:` line: the container's own peak where the kernel keeps one, else the machine's memory in
use, sampled each second. The ten earlier peaks are read from production's `/api/health` when a production build starts, so no store is
needed. `next.config.ts` traces the file with the health route, so `/api/health` carries it as `build` (public, numbers only), and the
wait for the deploy (`scripts/await-deploy.mjs`) prints the build's line against its ceiling in the run's summary under
`### Production build`. The ceiling is the median of the last ten production builds plus 10%, never above 75% of the machine
(`scripts/lib/build-stats.mjs`); until a later commit turns it on, a build above it is only printed.

## Stage 2: the build in CI (bloat review step 1.29)

The repository is public (GitHub's API, 18 November 2026), so Actions minutes on GitHub's standard runners are not metered. `vercel build`
sets `VERCEL` on a GitHub runner too, so `next.config.ts` keys the memory limits on `TIGHT_MACHINE` (Vercel's own machine: `VERCEL` without
`GITHUB_ACTIONS`): the one worker stays there only, and a runner uses two. The type check, the Turbopack build cache and the source maps
stay off for every Vercel deployment, wherever it is built, so what production runs and logs does not change. `scripts/next-build.mjs`
keeps its 7 GB heap on a runner.

Since 15 December 2026 (D999) the `pending` and `release` jobs build every production deployment this way: `vercel pull
--environment=production`, `vercel build --prod` on Node 24 (production's), `vercel deploy --prebuilt --prod --skip-domain
--archive=tgz`, then `vercel promote` once the order guard still says deploy (`docs/ci-migrations.md`). Every one of the project's
variables is Production's alone, and `vercel pull` cannot read a Sensitive variable back (`DATABASE_URL` is one), so the build reads
production's catalogue through CI's own `PRODUCTION_DATABASE_URL` on the pooler's transaction port, as the app connects.
`NEXT_ENABLE_ADAPTER=1` has Next's adapter write the output, as on Vercel's machine. The build's line and `/api/health`'s `build` now
report the runner: read the peak in the `pending` or `release` job's log.

**Server action names across deploys.** Next names every server action with a hash salted by its encryption key, which it keeps in
`.next/cache` unless `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` is set. A runner starts without that cache, so each build drew a new key and
renamed every action: a page opened before a deploy answered its next save with 409 ("Server Action … was not found on the server")
and the admin's error page (seen 15 December 2026 saving the Chrome UX Report key). The key is a Production variable on Vercel,
**not Sensitive** (`vercel pull` cannot read a Sensitive one back, and the build needs it), so CI's builds and Vercel's own (the
deploy hook) name actions alike. Since then an action keeps its name until its file or export changes. Where one is still missed, the
admin's `error.tsx` says Kaizena Flow was updated and reloads the page (`unstable_isUnrecognizedActionError`).

**The trials (14 and 15 December 2026)**, each an unpromoted production deployment of the commit, opened signed in to Vercel. The
runner has 4 cores and 16,077,528 or 16,366,632 kB (MemTotal; no cgroup limit), with 2 GB of swap; "peak" is the machine's used
memory.

| Trial | Setup | Build | Peak | Result |
| --- | --- | --- | --- | --- |
| 1 (`601df9f0`) | three workers, build cache | 244 s | 11.8 GB | upload refused: 49,752 files, the API takes 15,000 |
| 2 (`4aedcb8d`) | two workers, one archive | 228 s | 11.4 GB | refused: 4,170 routes, a deployment may hold 2,048 |
| 3 (`59563a66`) | Next's adapter | 189 s | 12,210,572 kB, 75.9% | pages and health right; over the 75% line |
| 4 (`ee0ffa0f`) | a 4 GB heap | 255 s | 12,185,264 kB, 74.4% | the heap gained 25 MB; under only on a larger runner |
| 5 (`197ea785`) | no Turbopack build cache | 185 s | 10,405,192 kB, 63.6% | passed: health, the commit, three pages 200 and styled |

The cache held about 1.7 GB on the runner, as on Vercel's machine (1.4 GB in the compile), and a runner starts without it and
throws it away: a Vercel build is made without it wherever it runs. The heap is the workflow's 7 GB again: the memory is
Turbopack's, outside Node's heap. Static pages take 57 to 68 s with two workers, against several minutes with Vercel's one.

**The first production build on the runner** was `500837f33` (run 49437783914's `release`, 15 December 2026): 215 s, 10,355,384 of
16,366,632 kB (63.3%), 2,023 pages in 65 s, uploaded in 129 s and promoted in 5 s; the push took 1,806 s to go live, the full
checks included, as it brought two migrations. Its build line reads "ceiling 8.6 GB": the median rule still holds the ten builds of
Vercel's machine (about 8.2 GB), so a runner build reads over it until the history holds runner builds. The rule is left as it is
(step 1.29); the 75% line is 11.5 to 11.7 GB on the runner.

On 14 December 2026 Vercel's own build of `8c34f2adc` was killed for memory 854 s in, generating static pages (1,796 of 1,994, one
worker, "peak memory 7.9 GB (cgroup)"), after pages of `/account/sign/[token]` and `/account/stock/[token]` took more than 60 s;
production stayed on `8455aaf05`. The day's earlier builds passed at 7.8 GB. On 15 December the hook's builds of `4aedcb8d7` (999 s, 7.8 GB) and
`59563a66c` (240 s, 7.9 GB) were killed the same way.

## Function answers at the CDN: not D999 (15 December 2026)

**Seen:** from a Claude Code cloud session, every dynamic route on `kaizenaflow.com` that names `s-maxage` (`/api/fonts/files/…`,
`/api/fonts/preview/…`) answered `x-vercel-cache: BYPASS` on every request, with `s-maxage` passed to the client unconsumed;
`Vercel-CDN-Cache-Control` changed nothing. D999 (the build moved to CI) was suspected.

**Cause: the session's own proxy, not the build.** A cloud session's outbound proxy adds credentials to every request to the hosts it
is given keys for, and `kaizenaflow.com` is one of them. Vercel's CDN never serves or stores a request that carries an `Authorization`
header: it answers `BYPASS` and passes `Cache-Control` through as the function wrote it. Shown on another domain of the same deployment,
which the proxy leaves alone (`kaizenalabs.com/api/fonts/preview/lora`): plain `HIT`; with `-H 'Authorization: Bearer x'`, `BYPASS` and
`s-maxage=31536000` unconsumed; with a cookie, `HIT`. Signs of it in a session: `kaizenaflow.com` answers over HTTP/1.1 with
`Connection: close` while every other domain answers over HTTP/2, and only `kaizenaflow.com` bypasses.

**What was measured:**

| Where from | Address | Answers |
| --- | --- | --- |
| The session (proxy adds credentials) | `kaizenaflow.com`, fresh URLs too | `BYPASS` from the first request, never `MISS` |
| The session | the same deployment on `kaizen-store-delta.vercel.app`, `themes.`, `docs.`, `demo.kaizenstore.site`, `kaizenalabs.com`, `kaizenalife.com` | `MISS`, then `HIT` |
| The session, signed in through a share link | the live CI-built deployment's own URL (`fd58e9a5`), CI-built `d5accc89` and Vercel-built `8455aaf0` | `MISS`, then `HIT`, all three |
| Vercel's side (the Vercel connector's fetch, `iad1`) | `kaizenaflow.com/api/fonts/files/44e710b0….woff2` | `MISS`, then `HIT` (`age: 1`), `s-maxage` consumed |

The output CI builds is also the same as Vercel's for these routes. A route handler built with `vercel@65` (65.17.0, CI's,
`@vercel/next` 30.0.1) and with 68.9.0 (Vercel's machine on 14 December, `@vercel/next` 37.0.0), both with `NEXT_ENABLE_ADAPTER=1`,
gets the same `.vc-config.json` and routes; 68.9 only adds `afterCacheBypass` (the `htmlLimitedBots` rule for prerendered pages). The
step 0.32 `HIT` of 15 November was read before `kaizenaflow.com` was among the proxy's hosts.

**Fix:** nothing in the app or the workflow. Read the CDN's behaviour on `kaizenaflow.com` from outside a cloud session (a browser, the
Vercel connector's `web_fetch_vercel_url`, which returns the headers), or from the session through a domain the proxy leaves alone
(`kaizenalabs.com` and `themes.kaizenaflow.com` serve the same deployment). Timings taken from a session through the proxy (the fair lab
of `docs/performance.md`) are the function's on every request, never the CDN's.

## Measured again, 17 November 2026 (D709)

The same way as above: the seeded database (`node scripts/db-setup.mjs --seed`, 1,471 pages generated, 850 on 28 October), `VERCEL=1`
so `next.config.ts` takes Vercel's settings, a cgroup v1 memory cap in the sandbox (4 cores), each process's resident memory sampled
every second. "Peak" is the build's whole resident memory.

| Setup (commit `2a4a6650`) | Compile (`next build` process) | Peak | Under an 8 GB cap |
| --- | --- | --- | --- |
| As deployed (no type check, no build cache, one worker) | 7.5 GB, 113 to 126 s | 8.35 GB uncapped | **Killed** (two OOM kills) as page data started, right after "Compiled successfully": Vercel's failure |
| The same, without source maps (`turbopackSourceMaps`, `turbopackInputSourceMaps` off) | 6.2 to 6.3 GB, 102 s | 6.3 to 7.0 GB | Passed |

**What grew.** The compile's memory follows the code it compiles. Since this note was written (28 October, `57369a11`) the source
outside tests went from 28.4 MB to 38.9 MB (+37%), pages from 480 to 588, routes from 189 to 280, and new packages came in
(CodeMirror, rrweb, signpdf, pdf-lib, node-forge, subset-font). The compile went from 5.8 to 7.5 GB with it. Nothing else had
grown: `outputFileTracingIncludes` is traced after the compile, prerendered pages are rendered by the one worker after the compile has
let go (it peaks at about 1.5 to 1.7 GB, at a time the compile holds about 1.1 GB), Tailwind's `@source` lines were narrowed on
16 November (D667) and its worker stays under 200 MB.

**What was cut.** Turbopack wrote 8,129 server source maps (366 MB on disk) and held them in memory while compiling. Production
never reads them: Vercel's functions run Node without `--enable-source-maps` (no `NODE_OPTIONS` is set on the project), Next turns
server maps on only for its debug prerender, and browser maps were never made (`productionBrowserSourceMaps` is off). Stacks in the
logs (`log.ts`'s `errorStack`) were, and stay, positions in the built chunks. Off on Vercel only; a local or CI build still writes them.

**The margin is about 1.0 to 1.7 GB** against 8 GB (peaks of 6.3 to 7.0 GB). At the rate the code grew over these three weeks the
compile gains about 0.5 GB a week, so this buys **two to three weeks, not a lasting answer.** There is no other large, safe cut left
in the configuration: what remains is the compile of the code itself. The owner has ruled out a paid build machine, so the lasting
answer is bloat review step 1.29's free way: build in CI and deploy the built output. After it (D999), the one worker stays on Vercel's
machine only (the manual redeploy), and the no-source-map settings stay for every Vercel deployment.

## Measured again, 18 November 2026 (bloat review step 1.20)

The two source-map switches the first measurement did not try, one build each under a cgroup v1 memory cap of 8 GB with swap off, `VERCEL=1`, the seeded
database (1,524 pages), a build directory cleared before each run, one build at a time (the machine's other builds ran beside it). "Peak" is the cgroup's own
highest use (`memory.max_usage_in_bytes`, GB of 1,024 MB), which counts the files the build reads and writes as well as its processes, so it reads higher than
the resident figures above; the rows compare with each other. The `Build:` line's own peak (the machine's used memory) was 7.8 to 14.0 GB because other builds ran
at the same time, and is not the figure. No build was killed.

| Setting (the tree after commit 1 of step 1.20, `next.config.ts` as noted) | Peak under the 8 GB cap | Seconds | Date |
| --- | --- | --- | --- |
| (a) As the code is (`turbopackSourceMaps` and `turbopackInputSourceMaps` off), first run | 7.83 GB | 235 | 18 Nov 2026 |
| (a) The same, second run (how much two runs differ) | 7.63 GB | 222 | 18 Nov 2026 |
| (b) With top-level `enablePrerenderSourceMaps: false` on Vercel | 7.85 GB | 188 | 18 Nov 2026 |
| (c) With (b) and `experimental.serverSourceMaps: false` | 7.21 GB | 171 | 18 Nov 2026 |
| (d) With `serverSourceMaps: false` alone | 6.84 GB | 198 | 18 Nov 2026 |

`enablePrerenderSourceMaps` gained nothing (0.0 to 0.2 GB above (a): inside the 0.2 GB between the two runs of (a)), so it is not in `next.config.ts`. `serverSourceMaps: false`
gained 0.8 to 1.0 GB over (a) alone and 0.4 to 0.6 GB with the other switch, more than 0.3 GB each time, so it stays in `next.config.ts` for Vercel only; CI's and local builds
keep their source maps. The name `turbopackSourceMaps` (already off since D709) is the Turbopack one in this Next version's config type, `serverSourceMaps` is the
generic one beside it.

## Two Tailwind entries, 14 December 2026 (bloat review step 2.11)

Two `VERCEL=1` builds of each commit of step 2.11 on the same machine (4 cores, 15 GB, no cap, the seeded database), one at a time. "Peak"
is the highest sum of resident memory over the build's processes, sampled every half second; the `Build:` line's own figure (the machine's
used memory) read 8.2 to 8.9 GB.

| Setup | Peaks of two builds | Seconds |
| --- | --- | --- |
| One Tailwind entry (commit 1: the rules moved, the sheet unchanged) | 8,127 and 8,765 MB | 188 and 182 |
| Two Tailwind entries (commit 2: the site's and the admin's) | 8,284 and 8,350 MB | 184 and 191 |

The second entry adds nothing two builds can tell apart: the median went from 8,446 to 8,317 MB, inside the 640 MB between two builds of one commit.

On Vercel the same commit was killed for memory in its compile, 104 s in (`06cc1f7`, "Build: 104 s, peak memory 7.8 GB (cgroup)"), and
the second entry was reverted that evening (`8455aaf05`). It went back on 15 December 2026, once production was built on the runner
(step 1.29, D999): a local `VERCEL=1` build of it took 184 s with a peak of 9.0 GB (the machine's used memory).

## The type check in CI, 26 November 2026

CI's type check (`static` and the quick gate) ran with the workflow's 7 GB heap. While `tsconfig.tsbuildinfo` from an earlier run is restored it
checks only what changed; run 2041 started before run 2040 had saved that file, checked the whole program and ran out of heap after 290 s
("Ineffective mark-compacts near heap limit", exit 134). Measured here with `tsc --noEmit --extendedDiagnostics`, no build info:

| Commit | Types | Instantiations | Memory used | Check time |
| --- | --- | --- | --- | --- |
| `64fc197` (the last green run, 2030), 9 GB heap | 2,710,593 | 6,980,540 | 7.62 GB | 256 s |
| `27c9180` (run 2041), 7 GB heap | 2,718,225 | 6,994,312 | 7.38 GB (peak resident 7.70 GB) | 273 s |

No commit made a jump (0.3% more types between the two): a cold check of the whole program had grown to the limit, and the warm runs hid
it. The two type check steps now set a 12 GB heap of their own; GitHub's standard runner for a public repository has 16 GB. The builds keep
7 GB (`scripts/next-build.mjs`), and Vercel's build runs no type check (above). If a cold check nears 12 GB, the program's types are the
thing to cut, not the heap.

## The browser jobs' builds on a runner, 18 December 2026 (D1054)

CI's three browser jobs (`e2e`, `hosts`, `signed-in`) each run `pnpm build` on a GitHub runner, in Playwright's container beside a
Postgres service: three workers, source maps and, until this day, Turbopack's build cache. A runner has 16,077,528 or 16,366,632 kB
(15.3 or 15.6 GB as the `Build:` line counts) and 2 GB of swap. The line reads the container's own peak (`memory.peak`), which counts
the files the build reads and writes as well as its processes, so it reads higher than the memory in use.

| Job | Builds | Lowest peak | Median | Highest | Seconds (median) |
| --- | --- | --- | --- | --- | --- |
| `e2e` | 16 (runs 2473 to 2490) | 13.5 GB | 14.1 GB | 14.3 GB | 236 |
| `hosts` | 16 | 13.6 GB | 14.1 GB | 14.6 GB | 237 |
| `signed-in` | 16 | 13.7 GB | 14.2 GB | 14.7 GB | 254 |

Run 2491's `hosts` build (`d7d29f8d`) stopped 204 s in, between 440 and 880 of 1,761 static pages and 11 s after "Finished writing
to filesystem cache in 45s". Next printed nothing: the log ends with "Build: 204 s, peak memory 13.7 GB (cgroup)" and exit code 1,
as the builds killed on Vercel's machine ended. A job cannot read the runner's kernel log, so the kill is read from that ending and
was not seen. The commit built in the run's other two jobs (`signed-in` at 14.7 GB), and the job's own steps passed on it on a
session's machine: a `VERCEL=1` build of the same 1,761 pages (212 s), the routing rules and the 30 tests of its five specs.

Since D1054 a build on a runner writes no build cache (`NO_BUILD_CACHE` in `next.config.ts`). No job keeps `.next/cache`, and the
cache held about 1.7 GB in the production build's trials above.

The first two runs after:

| Job | Run 2492 (`30cf2d4b`) | Run 2493 (`288b339f`) |
| --- | --- | --- |
| `e2e` | 165 s, 13.5 GB | 196 s, 12.1 GB |
| `hosts` | 159 s, 12.8 GB | 231 s, 13.1 GB |
| `signed-in` | 156 s, 14.0 GB | 153 s, 13.7 GB |

Six builds took 153 to 231 s (median 162) where the medians were 236 to 254, and peaked at 12.1 to 14.0 GB (median 13.3) where the
medians were 14.1 to 14.2. The time fell by a third. The peak fell by less than a gigabyte, and the highest after is above the lowest
before: the room is wider, not wide. A build stopped the same way again is not this cache: the next thing to cut is a worker, as on
Vercel's machine above.
