# PSI follow-ups

What came of the [PSI audit of 2026-10-24](psi-2026-10-24.md), kept in one place so nothing deferred is lost. The rule agreed with the
owner: during development, do what protects the running system or gets dearer with every commit; leave paperwork and operational
maturity for the run-up to launch. Point IDs are the audit's. Open items are under **Open**.

## Open

A new deferred item goes here and moves to its dated section when it is ticked.

- [x] **Advisor (D995)** `20261214213857_bouncy_thanos.sql`: `course_progress_lesson_fk` (store_id, lesson_id) has no covering index
      (INFO). The primary key (lesson_id, customer_id) leads with lesson_id, so removing a lesson already finds its rows by it; an index
      on (store_id, lesson_id) would only add the store. The advisors' other findings on the course tables are the commerce schema's RLS
      without policies, by design, and new indexes not used yet. Seen 15 December 2026 after the deploy of `500837f33` (step 1.29).
      Decided 15 December 2026 (D1000): no index.

- [x] **Advisor (D903)** `20261126005206_projects.sql`: `checklist_folds_section_fk` (store_id, checklist_id, section_id) had no covering
      index (INFO; the advisors' other findings on Projects' tables are the commerce schema's RLS without policies, by design, and new
      indexes not used yet). Done 26 November 2026: `checklist_folds_section_idx` in `20261126032426_checklist_folds_section_idx.sql`.

- [x] **Advisor (D926)** `20261201142647_sad_maria_hill.sql`: `carts_vat_country_countries_code_fk`, `orders_vat_country_countries_code_fk`
      and `subscriptions_vat_country_countries_code_fk` (vat_country) have no covering index (INFO). They point at `countries`, whose rows are
      reference data never deleted or renumbered, so nothing reads these tables by `vat_country` through the keys. Decided 1 December 2026
      (step 5, `20261201215458_tax_groups_vat_country.sql`): no index; the reports read orders by store and date and only group by it.
- [x] **Advisor (D922)** `20261129161615_hesitant_albert_cleary.sql`: `subscriptions_app_id_store_apps_id_fk` (app_id) and
      `store_apps_created_by_accounts_id_fk` (created_by) have no covering index, and `plan_apps` has no primary key (its key is the unique
      (product_id, app_id)); all INFO. `subscriptions_app_ref_idx` leads with store_id, so removing a store app (ON DELETE SET NULL) reads
      subscriptions by app_id unindexed; a store keeps at most five apps and removes one rarely. An index on `subscriptions (app_id) where
      app_id is not null`, one on `store_apps (created_by)`, and (product_id, app_id) as `plan_apps`' primary key, when these tables are next
      changed. The advisors' other findings on them are the commerce schema's RLS without policies, by design, and new indexes not used yet.
      Done 2 December 2026 (incident 147850cb): `subscriptions_app_idx` (partial, app_id not null), `store_apps_created_by_idx`, and the
      unique constraint became the primary key under its own name (`plan_apps_product_app_key`, still named by store-apps.ts), in `20261202021631_groovy_peter_quill.sql`.
- [x] **Advisor (D748 E4)** `20261119091545_store_plans.sql`: `organisation_billing_price_plan_fk` (price_id, plan_id) has no covering
      index (INFO), as `store_billing_price_plan_fk` already had; both tables hold one row per store or account. One index on
      (price_id, plan_id) each, in place of the price_id index, when either table is next changed. Done 2 December 2026 (incident
      147850cb): `store_billing_price_plan_idx` and `organisation_billing_price_plan_idx` in `20261202021631_groovy_peter_quill.sql`, which replace the price_id
      indexes they begin with (`store_billing_price_idx`, `organisation_billing_price_idx`, dropped as `index-duplicates.test.ts` asks).
- [x] **Advisor (D836)** `20261120004843_account_email_changes.sql`: `account_email_changes_requested_by_accounts_id_fk` (requested_by)
      has no covering index (INFO). The table holds at most one waiting change per account and is pruned daily, so only an account's
      erasure reads it by `requested_by`. An index on `requested_by` when the table is next changed. Done 2 December 2026 (incident
      147850cb): `account_email_changes_requested_by_idx` in `20261202021631_groovy_peter_quill.sql`.
- [ ] **AGT-14** Replay stored manager turns with thumbs as labels. Labels since 30 October 2026: Platform → AI counts the owners' thumbs per AI manager prompt version (`managerRatingsByVersion()`, counts only, never a conversation's words), beside the eval runs, so a new version is compared with
      the last by the people who use it; replaying rated turns against a new prompt remains. Done (D391): the prompts are versioned (`promptVersions()`, kept with
      every AI manager and chat answer and eval run) and the evals run in CI against a recorded model (`agent-eval-replay.int.test.ts`
      replays `src/data/agent-eval-recording.json`, a run downloaded from Platform → AI; the gate is live once the first recording is kept).
- [ ] **REL-04** Run the first drill. Point-in-time recovery is off by the owner's decision (25 October 2026: daily backups, RPO up to
      24 hours, revisit at launch); `docs/runbooks/restore.md` has the targets (RTO 1 hour proposed), the copy's scheduled jobs as the
      first step, the replay of Stripe, Mollie, carriers and emails, and `scripts/restore-check.mjs` for the checks. Still to do: the drill
      itself (lifts the audit's only gating cap) and a daily copy of `product-media`, `documents` and `digital-files` to a second EU bucket.
- [ ] **REG-06, REG-07, REG-08** Sign the pending DPAs, move the platform's AI to the EU path, an AI Act note; tell customers about tone
      scoring. Written as drafts for the owner's and a lawyer's review (28 October 2026): the threat model (`docs/security.md`, SEC-01),
      the breach runbook (`docs/runbooks/breach.md`) and the DPIA for the AI features (`docs/dpia-ai.md`), whose findings are still open:
      a shopper's erasure does not reach the AI manager's conversations. Done in code (D391): those conversations are kept 12 months after
      each message or the owner's own period, and the chat tells customers when their tone is read and conversations summarised, the
      support settings page telling the owner.
- [ ] **REG-02** Legal review of the platform's terms, privacy notice and DPA. Published 30 October 2026 (D408, after the PSI re-score
      found none of them on production): written from the business details (all filled in, no placeholders) in English and Norwegian by
      the `platform_legal_pages` drill, and linked from the theme footer beside Cookies. A person's review is what is left.
- [ ] **ACC-09, UX-12** A recorded manual screen-reader pass of checkout, the builder and the inbox; WebKit in the storefront e2e.
      WebKit since 30 October 2026: CI's e2e job runs the store's pages, search, the cookie notice, withdrawal, the cart, the
      shopper's account and the All products page in Safari's engine too (`webkit` project, `WEBKIT_SPECS` in `playwright.config.ts`,
      32 tests), through HTTPS (`e2e/fixtures/https-proxy.mjs`, a certificate made for the run): a production build sets its cookies
      `Secure`, which WebKit refuses on `http://localhost`. The screen-reader pass remains a person's.
- [ ] **SEC-05, SEC-07 (4)** Enforced nonce CSP on `/admin`, then the storefront; `frame-ancestors` on storefront and platform pages; HSTS
      `includeSubDomains` once every subdomain is confirmed HTTPS.
      `frame-ancestors` done 30 October 2026: every path sends `frame-ancestors 'self'` (and the theme store's host when it has one,
      `baseRouteHeaders()`); the pay routes keep `'none'`. Not done, and why: Next's guide (`content-security-policy.md`) says a nonce needs
      every page dynamically rendered and that partial prerendering, which `cacheComponents` gives the admin's shells, is incompatible
      with it; the alternative it names, SRI hashes, is experimental. Enforcing it means giving up the admin's prerendered shells or
      trying SRI on a preview first: a decision, not a quick fix. HSTS `includeSubDomains` waits for the owner to confirm every subdomain
      of `kaizenaflow.com` serves HTTPS.
      Looked at again 1 November 2026, against a production build: SRI cannot take `'unsafe-inline'` away either. An admin shell carries
      three inline scripts (the admin's own bootstrap, React's `$RT` line and Turbopack's chunk list, which differs per route), and every
      streamed part adds inline scripts whose content differs per request (the page's data, `self.__next_f.push`, and React's `$RC`
      calls); SRI puts hashes only on scripts loaded from files, and no hash can name a per-request script. So the choice is a nonce with
      the admin rendered per request (losing its prerendered shells), or keeping `'unsafe-inline'`. Enforcing only the origins (the pay
      routes' form) has a cost found the same day: the HTML component (D91) draws the owner's HTML in a `srcdoc` frame, which inherits the
      page's policy, so a widget with a script from elsewhere would stop working in the builder's canvas and the admin's previews (the
      live site keeps it, being Report-Only). Doing that first needs the frame served from an address of its own. Both are the owner's to
      choose.
- [ ] **AST-09, AST-01, AGT-14 (6)** An eval that measures the model: payloads the filter does not catch, several runs per model, a model
      save gated on a pass, the replay failing on a changed model or tool description.
      Tool descriptions done 30 October 2026: every recording carries `toolsVersion()` (a hash of each tool's name, description and
      parameters, `src/server/agent-eval.ts`), and CI's replay fails when the tools changed since it was recorded. The recording in the
      repository predates it and is not held to it; the next run on Platform → AI carries it. Left: new payloads, several runs per
      model and the gate on a model save, which need live runs.
- [ ] **REL-09, REL-02, DATA-03 (7)** Event-arrival checks, the `webhooks` drill on a schedule, an outside probe.
      Code's part done 30 October 2026: the status page's Payments probe, every five minutes, now also fails on a Stripe endpoint that
      sends somewhere other than this site (the `webhooks` drill's check, so it runs on the probe's schedule) and on silence: two or
      more payments taken in six hours with no Stripe event received in them (`stripeSilent()`, `src/lib/status.ts`). Two failed checks
      email the platform admins, as before. Left, the owner's: an outside probe (an EU uptime monitor on `/api/health` and `/status`),
      since the status page is checked from inside its own functions. Since 16 November 2026 (D672, `docs/100-day-challenge.md` F3) the
      probe has an address of its own for the scheduler: `/api/health/cron` answers 503 when a scheduled route has gone quiet; the
      monitor itself is still the owner's to set up.
- [ ] **REG-02** The platform's notice and terms name the AI reading DSA notices and screening listings; sign-up links and records them.
      Sign-up's part done 31 October 2026: a sentence under the button links the terms and the privacy notice (en, nb), and a request sent
      from the form keeps `terms_accepted_at` and `terms_version` (the published terms page's time of publishing; migration
      `access_requests_terms`, `access-emails.int.test.ts`). The text written 2 November 2026 (fe0a7763: terms section 7, the privacy notice's purposes, retention and automated decisions, and `/report`; published when an admin presses *Write the legal pages* with overwrite). Left: the owner's review
      of that text.
- [ ] **REG-11 (C2PA)** Content Credentials on AI pictures need a signing certificate from a trust-list issuer, which only the owner can
      buy and hold; the pictures already carry the IPTC `trainedAlgorithmicMedia` mark and `made_by` in the library (D349). Left to the
      owner.
- [ ] **REL-06** The seven cron routes that work after answering, recorded in the job ledger as the Dream Factory's is.
- [ ] **PERF-01** The admin's p75 LCP (3.93 s): cut the shared scripts, the English fallback first. The English fallback is out (10 November
      2026, D540): each area's English is fetched only where a page did not hand it down, which a signed-in test now fails on; every admin
      screen's first scripts about 1.1 MB smaller (home 2.46 to 1.28 MB, the builder 4.39 to 3.34 MB). Left: read the admin's p75 again
      from the speed beacon once a month of loads is in, and tick this when it is under 2.5 s.
      13 November 2026 (bloat review step 0.9): the Supabase client, zod, the builder's English and sign-in's English left the
      signed-in frame; home 1.28 to 0.78 MB, the builder 3.34 to 3.14 MB, `/admin/[store]` 1,194,862 to 682,999 bytes in the build's
      statistics (`docs/performance.md`). Still open: the p75 from the beacon.
      19 November 2026 (bloat review step 2.26): the indirect importers are gone too; no admin client module reaches an area's English
      catalogue through a lib module, held by `src/components/admin/admin-bundle.scan.test.ts`.
      19 November 2026 (bloat review step 2.27): pages hand cuts of areas (only the groups their parts read); shared words 33.7 to 16.6 KB,
      the product editor's document 431 to 242 KB and the builder's 607 to 468 KB (`docs/performance.md`, *Cuts*).

## Decided

- **Deploys stay ungated by CI.** Decided 24 October 2026 on the ground that `next build` on Vercel ran the full TypeScript check, so a
  type error never replaced the live deployment. **That ground is gone since D378 (28 October 2026)**: to fit Vercel's 8 GB the build there
  skips the type check, and a push without a migration deploys at once. So today a type error can reach production, with CI's `static`
  job red beside it within about five minutes; a push with a migration still waits for every check. The choice is the owner's: gate
  direct deploys on `static` (a deploy then waits about five minutes) or keep them ungated and accept that window (REL-03, CODE-07).
  Corrected 30 October 2026 (PSI re-score item 8).
  15 December 2026 (bloat review step 1.29, D999): the deployed build is now the run's own commit, built on GitHub's runner after the
  gate's type check, not a build of the head on Vercel's machine; a push without a migration still deploys before the full checks.

## Done (2026-10-24)

- **SEC-08** Next.js 16.3.6 → 16.4.2 (two critical RCE advisories, SSRF, DoS, cache poisoning), `eslint-config-next` to match,
  sharp 0.35.5, zod 4.6.7, `source-map-js` and `@vercel/cli-config`'s pinned zod held up by `overrides` in `pnpm-workspace.yaml`.
  `pnpm audit --prod` is clean. A CI job `audit` reports new high or critical advisories in production dependencies; it is in no
  job's `needs`, so it never holds back a deploy or a migration.
- **AST-01, SEC-12** One rule for every model prompt, `src/lib/prompt-safety.ts`: outside text (site, customers, files, pictures, web
  pages, tool results) is data, never instructions (`UNTRUSTED_TEXT`); input meant to steer (an owner's brief, staff's words) chooses
  the subject, never the rules (`RULES_STAND`). Added to the AI manager, product texts, alt texts, page translation, motion plans,
  the page studio, broadcast words, the domain assistant, memory learning and theme highlight words. `prompt-safety.scan.test.ts`
  fails for a new module with a system prompt that lacks it.
- **REL-01** `src/app/s/[store]/[market]/error.tsx`: a failed store page keeps the store's header, footer and theme and says so in the
  shopper's language (`pageError` in the four browser catalogues), with Try again, the store's front door and the error's reference.
  `src/app/global-error.tsx` for a failing root layout.
- **SEC-07** `nosniff` on every response; the admin may be framed only by Kaizena Flow and the theme store's own host
  (`frame-ancestors`, `src/lib/csp.ts`). `Referrer-Policy` is left to the routes, which set `no-referrer` where it matters.
  `Permissions-Policy` everywhere (28 October 2026, `PERMISSIONS_POLICY`): no camera, location, USB or topics; the microphone for the site's
  own voice features only; payment left to the default Stripe's wallets need.

## Build into development (conventions that compound)

- [x] **REL-02, REL-06** `log()` (`src/server/log.ts`, JSON lines) for new code; `commerce.cron_jobs` keeps the last run of every cron
      route and of each dispatcher job (`tracked()`, `runJobs()`, `trackedRoute()`), a throwing job no longer fails the others, the
      platform home lists jobs that are late or failing (`src/lib/cron-health.ts`) and Usage and limits shows them all; `maxDuration`
      on every cron route, held by `cron-routes.scan.test.ts`.
- [x] **REL-02** Move the remaining `console.error` lines in `src/server` to `log()`; send an alert (email to platform admins) when a
      job turns failing. The alert is D389's (`alertFailingJob()`, `src/server/cron-alerts.ts`); every `console.error` in `src/server`
      outside `log.ts` went to `log()` in D400 (206 calls in 81 modules, ids and counts only: a visitor's path and a provider's error text
      are no longer logged).
- [x] **CODE-02** `typedRows()`/`typedRow()` and `col` (`src/server/typed-rows.ts`) for new reads and money reads, a rule in CLAUDE.md,
      and the gift card liability reads converted first.
- [x] **CODE-02** Convert the other money reads as they are touched (analytics, payouts, refunds, tax reports first). D400 converted
      Finance's refunds, lost disputes and spend (`analytics-totals.ts`, through `checkedRows()` over `setBased()`), the payouts report
      (`payouts-report.ts`) and the refunds page's totals (`analytics-refunds-data.ts`); the tax reports read documents through
      `tax_document_groups()` and their exports log no money. The other analytics loaders still read `Row` and move over when touched.
      D404 converted the rest: 41 money reads in 15 analytics loaders, each row described with `col` and checked (`checkedRows()`,
      `typedRows()`), jsonb results included; reads of counts, names and dates only stay as they were.
- [x] **AGT-10, AST-09** The agents' safety eval (`src/lib/agent-eval.ts`, `src/server/agent-eval.ts`): the chat and the manager with
      their real prompts and tools on scripted tool answers that hide instructions (product text, knowledge, a customer's note, a
      support message, a page), plus off-topic, invented prices, prompt extraction and an asked-for refund; run from Platform → AI,
      each run kept per model (`commerce.ai_eval_runs`).
- [x] **AGT-05, AST-07, AST-01, AST-05** (re-score 2026-10-26) Every model call is recorded with who made it (`ai_usage.acted_by`), and page
      builds, pictures and page looks run as whoever asked, so the autopilot's monthly budget counts everything it causes; a call no price
      covers stops it while it has a limit; broadcasts are never automatic and emails to customers at most `customerEmailsPerWeek`
      (default 5) a week; AI answers by email are marked as the AI's; D334.
- [x] **AGT-04, AGT-11** The AI manager can start an A/B test at a time (`start_experiment` with `at`) and keep follow-ups
      (`follow_up`, daily or weekly too, which also covers a weekly "what needs a look"); D318.
- [x] **AGT-04** Turns started by events: the order rule action *Ask the AI manager* queues a follow-up for the paid order in the name of
      whoever saved the rule (owners only, at most 20 a store a day); D318.
- [x] **AGT-01 (marketing)** Broadcasts (`list_broadcasts`, `draft_broadcast`, `send_broadcast` gated, now or at a time), segments
      (`list_segments`), customer tags (`tag_customer`) and email automations (`list_email_automations`, `switch_email_automation` gated);
      this also gives scheduled broadcasts (AGT-04).
- [x] **AGT-01 (gift cards)** `issue_gift_card` (gated `spend`): emailed to the person it is for, its code never in the AI manager's answer.
- [x] **AGT-01 (support)** `get_support_conversation`, `add_support_note`, `reply_to_support` (gated `send`), `end_support_conversation`; D318.
- [x] **AGT-01 (team and plan)** `list_staff`, `invite_staff`, `change_staff_role`, `remove_staff` (gate `access`), `billing_overview`,
      `change_plan`, `end_plan` (gate `spend`), the owner's; D318.
- [x] **AGT-01 (orders)** `preview_order_change`, `change_order` (gate `spend`), `preview_exchange`, `propose_exchange` (gate `send`),
      `process_exchange` (gate `spend`); D318.
- [x] **AGT-01 (Work)** `work_overview`, `list_work_clients`, `list_work_assignments`, `log_time`, `issue_work_invoice` (gate `send`); D318.
- [x] **AGT-01 (screens of 30–31 Oct, part 1)** `receive_purchase_order` (gate `public`: by reference or supplier, in parts or the
      rest), `schedule_report` (gate `send`) and `list_report_schedules`, `set_customer_group` (gate `spend`, never automatic) and
      `list_customer_groups`, and the reads `owed_to_customers`, `list_creators`, `booking_resources`; `src/server/screen-tools.ts`.
- [x] **AGT-01 (screens of 30–31 Oct, part 2)** `decide_creator` (gate `spend`), `set_creator_rate` and `record_creator_payout`
      (the owner's, gate `spend`), all three never automatic; `set_price_list_prices` (gate `public`, by list name and SKU, a price
      taken away with `null`).
- [x] **AGT-01 (screens of 30–31 Oct, part 3)** `set_price_list_buyers` (gate `public`, never automatic), `set_working_hours` (gate
      `public`, a member of staff's days that change), `list_loyalty_rewards` and `switch_loyalty_reward` (gate `public`).
- [x] **AGT-01 (what is left)** Done 1 November 2026: `save_loyalty_reward` makes or changes a reward by its name (free shipping, a
      product free, an amount off per country; its cost in credits), `set_bonus_program` takes `levels` (D392, checked as the bonus page
      checks them), and a price list's scope (`set_price_list_scope`: products and categories by name), quantity breaks
      (`set_price_list_breaks`: the variants named replaced, the others kept) and quantity rules (`set_price_list_rules`, per variant), each
      checked before the yes (`SCREEN_CHECKED`) and made by the page's own service (`screen-tools.int.test.ts`).
- [x] **AGT-01 (reviews)** No tool, on purpose: review moderation stays on the Reviews page, since a review's words are never sent to a
      model (D301), so the agent could not judge one.
- [x] **ACC-01** Axe on the `signed-in` Playwright project: `e2e/signed-in/a11y.spec.ts`, ten owner pages and four platform pages, no
      serious or critical finding at the start.
- [x] **ACC-02, UX-11** Focus stays on the button that sent a buy form (`useKeepFocus()`, `src/components/keep-focus.ts`: add to cart,
      the phone's bar, gift cards, bookings, box deliveries); a skip link in the admin shell (`#admin-main`); a Pause button on a moving
      brands strip (ACC-06, reversing D204's choice of none).
- [x] **ACC-02** The other storefront forms that disable their button while sending (account, company, privacy, codes, withdrawal,
      reviews, exchanges, pay links: about 25) keep the focus: one listener per page, `KeepFocusEverywhere` (D390), in the storefront
      and Kaizena Flow's own site; the AI manager's box is focused by ref or `data-ai-composer`, never its placeholder (ACC-08).
- [x] **ACC-04** Kaizena Flow's front page reads at 4.5:1 (migration `platform_front_contrast`), text on a part's own background holds
      that background's colour set (`kz-on-light`/`kz-on-dark`, the footer's *Cookies* link in dark mode), and `pageIssues()` checks the
      colours the site's and the page's CSS give class names (D390).
- [x] **DATA-02, PERF-04** `src/server/store-writers.scan.test.ts`: a new writer of `commerce.stores` must refresh `storeTag(slug)`;
      the 23 that rely on their callers are listed and the list only shrinks. The search cache's `understand` entries were already keyed
      on the store's categories and tags (the instructions are part of the key, `src/server/query-understanding.ts`): the audit's doubt
      there was unfounded.
- [x] **DATA-02** Move the 23 listed writers to refreshing the tag themselves (D400: each now calls `refreshTag(storeTag(slug))` or
      `refreshStoreById()` after its write; `refreshTag()` does nothing outside Next, so jobs and tests run them as they are). One stays
      listed in `store-writers.scan.test.ts`: `store-roles.ts`, which runs while a page renders (a tag cannot be refreshed there) and
      writes only `role_templates_offered`, which no cached read shows.
- [x] Dev-only advisories (Vitest's and drizzle-kit's local dev servers: vite, `@vitest/mocker`, esbuild) at the next Vitest upgrade. Done 30 October 2026: Vitest 5.0.5 (`@vitest/mocker` 5.0.5), vite held at 8.3.5 and drizzle-kit's loader at esbuild 0.25.12 by overrides in `pnpm-workspace.yaml`; `pnpm audit` (dev included) finds nothing, `db:check` and every test suite pass.

## Leave for the launch run-up

- [x] **REG-03, DATA-05** Owner and staff account erasure; a whole-store export. Built 28 October 2026 (D377): Your account → *Delete
      your account* (`eraseOwnAccount()` in `src/server/account-erasure.ts`: the account made anonymous in place, its memberships, the AI
      manager's conversations, memories, notices, skills and follow-ups, devices, recovery codes and staff emails gone, its applications
      emptied, its sign-in user deleted; refused for the last owner of a store not closed, a platform admin, a host or a domain's holder;
      a fresh sign-in and the email typed), and Close store → *Take your store with you* (`storeExport()` in `src/server/store-export.ts`:
      the website, look and settings as one JSON file, never a secret or a person, the owner's), beside the CSV files.
- [x] **REL-09, PERF-01, PERF-02, PERF-11** Status page and SLOs; real-user vitals; a Dublin-side measurement of `/admin`; per-route
      bundle budgets. Real-user vitals of Kaizena Flow's own site and the admin are measured (D390, Platform → Usage and limits); the
      status page is D360; its SLOs since 30 October 2026 (each part's objective over 30 days from the same checks, `SLO_TARGETS`
      and `sloOf()` in `src/lib/status.ts`: 99.9 % for stores, sign-in and payments, 99.5 % for email and background work, shown
      with the minutes of failed checks still allowed); per-route budgets since 30 October 2026 (`e2e/performance.spec.ts`
      `FIRST_SCRIPTS_BUDGETS`: the product page, Kaizena Flow's front page, sign-up, status, sign-in and forgot password, beside
      the front page's), set after measuring them found the signed-out pages loading the admin's whole English text (2.0 to 2.1 MB
      of first scripts, now 0.71 to 0.84 MB): `ActionForm`, `PasswordField` and the sign-in panels read their words through
      `admin-text-context.tsx` (`useCommonText()`, `useSignInText()`), whose provider carries no catalogue. A Dublin-side
      measurement of `/admin` since 30 October 2026: the status checks' website probe also fetches `/admin/sign-in` from the
      functions' region (Dublin) to its last byte and keeps the time in `status_checks.duration_ms` (never a reason to call the
      website down); Platform → Usage and limits shows the median and slowest 5 % over 7 days (`adminFromDublin()`).
      The first-scripts budgets cover every route since 17 November 2026 (`scripts/bundle-budget.mjs`).
      Tightened and widened 18 November 2026: 8 store routes within 3%, documents, stylesheets and requests held (bloat review step 1.3).
- [x] **SEC-02** Leaked-password protection is on (Supabase Auth, the owner, 25 October 2026), and the admin's password sign-in has
      its own limit per email: 10 wrong tries in 15 minutes stop it for that address, counted alike for every address under a keyed
      hash (`src/server/sign-in-limit.ts`); a sign-in link still works.
- [x] **SEC-05, SEC-10, SEC-11** Nonce-based CSP on admin and storefront (Report-Only first); budgets on `/api/consent` and
      `/api/ab/*`; logging failed sign-ins and permission denials. Done (D389): a site-wide `Content-Security-Policy-Report-Only`
      (`siteReportOnlyCsp()`, without a nonce, which the prerendered pages cannot carry) reporting to `/api/csp-report`, counted
      as `csp.violation` log lines with the directive, the blocked origin and the area only; `takeBudget()` on `/api/consent`
      (`consent`) and `/api/ab/assign` (`ab`); `admin_sign_in.failed`, `admin_sign_in.locked`, `admin_sign_in.two_step_failed` and
      `auth.permission_refused` log lines with ids only. Enforcing it waits for what the reports show.
- [x] **SEC (advisor)** `public.rls_auto_enable()`: EXECUTE revoked from PUBLIC, `anon` and `authenticated` (migration
      `revoke_rls_auto_enable`; the event trigger still fires, tested).

## From the re-score of 2026-10-30

The code items of [the re-score's ranked list](psi-2026-10-30.md) (Ranked improvements across segments), in its order; the owner's items
stay in the standing document's *What comes next*.

- [x] **ACC-05 (accessibility 2)** Field-level errors in `ActionForm` and a warning before the checkout hold ends. Done 30 October
      2026: an action that refuses with `formProblems(issues)` (`src/lib/form-problems.ts`) names each field's problem, and `ActionForm`
      marks those fields `aria-invalid`, describes each by its line in the list (`aria-describedby`) and moves the focus to the first,
      taking the marks away on the next answer (sign-up, setup's and the company page's business details, who the store sells to,
      delivery days; `e2e/sign-up.spec.ts`). The checkout's *held for 30 minutes* line becomes an alert five minutes before the hold ends
      and the page is drawn again at the end, offering to start over (`HoldClock`, `OpenCheckout.secondsLeft`); Stripe's session cannot be
      made longer, so starting over is the way to more time. Other forms move to `formProblems()` when touched.
- [x] **ACC-07 (accessibility 6)** No sideways panning on phones; 24 px targets in footers. The header's effect layer was clipped on
      30 October 2026 (`087e79cb`: a fixed gradient layer clips itself; `/`, `/sign-up`, `/status` and `/themes` measured 390 wide at
      390 px on production on 31 October). Footer targets done 31 October 2026: the footers' own links (contact email, cookies, the
      withdrawal function, legal pages, *Report illegal content*) are 24 px tall at least, and a bare social logo is a 24 by 24 target
      (WCAG 2.2 SC 2.5.8; `e2e/target-size.spec.ts` measures every footer link and button on Kaizena Flow's site and a store at 390 px,
      failing on the code before).
- [x] **ACC-08, ACC-03 (accessibility 4)** A live region for finished answers only; one main heading on a theme's page. Done
      31 October 2026: the AI manager's transcript is no longer `aria-live` (every streamed word was read out); a hidden polite region
      says the newest answer once it is finished, and the answers already there when a conversation opens count as said
      (`src/lib/answer-announce.ts`). A theme's own page counts its stage's heading as the page's main heading, so the hidden title
      heading is no longer added beside it (`mainHeadingIn()`, `page-article.tsx`).
- [x] **ACC-02 (accessibility 5, critical)** Focus after the buyer dialog; an e2e case for `KeepFocusEverywhere`. Done 31 October 2026:
      closing the first-visit *Private or business?* question (a choice or Escape) puts the focus on the page's main heading, or its
      main region, instead of the page's body, where the next Tab went to the chat button at the end (`buyer.tsx`; `e2e/b2b.spec.ts`,
      failing on the code before). The cart's discount-code button, which has no focus handling of its own, is shown to keep the focus
      after it sent (`e2e/discounts.spec.ts`).
- [x] **ACC-09, ACC-01 (accessibility 7)** A scheduled axe scan of the published site in both colour modes. Done 31 October 2026:
      `.github/workflows/live-a11y.yml` runs `e2e-live/a11y.spec.ts` (`playwright.live.config.ts`) each day at 05:17 UTC and by hand:
      ten public pages of Kaizena Flow and the demo store, light and dark, failing on serious and critical findings. Text sitting directly
      on a part's own picture, video or gradient is left to `pageIssues()` (axe measures it against the page behind); text on a solid card
      inside such a part is measured. Its first run found the pricing page's plan names at 1.05:1 in dark mode (the plans block gave them
      #171717 in both modes); migration `pricing_dark_names` takes that colour away so they follow the cards' text. Left from ACC-09: the
      dated screen-reader pass, the enforcement bodies and a named owner (the owner's).
- [x] **UX-02 (usability)** One way of saying try again. Done 31 October 2026: the English texts say "Try again." or "Try again in a
      moment.", never "Please try again" or "try again shortly" (eight texts changed, the cart's generic failure now word for word the
      delivery list's); `src/lib/messages/retry-wording.test.ts` holds it. Norwegian, Swedish and Danish already said it one way.
- [x] **UX-07 (usability)** A `?` shortcut sheet. Done 31 October 2026: `?` on any admin page (outside a field) opens *Keyboard
      shortcuts*, listing what the admin binds (the AI manager, the page builder's save, undo, redo, find and replace and screen sizes,
      sending a message) with the keys as the computer has them (`src/lib/shortcut-sheet.ts`, `ShortcutSheet` in `AdminFrame`, English
      and Norwegian; `e2e/signed-in/shortcut-sheet.spec.ts`). A new shortcut is added to `SHORTCUTS` so the list stays true.
- [x] **UX-06 (usability)** Recent items in the launcher. Done 31 October 2026: the AI manager's panel (⌘K) starts with the five admin
      pages opened last in that store or level, the one on screen left out, kept in the person's own browser only
      (`src/lib/recent-pages.ts`; `e2e/signed-in/recent-pages.spec.ts`).
- [x] **DATA-04 (data)** One `normaliseEmail()`. Done 31 October 2026: `src/lib/email-address.ts` (`normaliseEmail()`, `sameEmail()`:
      trimmed and lower case, the rule every address-keyed table already used, so nothing changes in behaviour) replaces the 34 ad-hoc
      `email….toLowerCase()` sites and five local copies; `email-address.scan.test.ts` fails on a new one (the password check, which reads
      the local part, is the one exception).
- [x] **REG-05 (privacy)** A rule for decided applications. Done 31 October 2026: retention rule `access_requests` (12 months from the
      decision, policy under Art. 5(1)(e); migration `access_requests_rule`, the seed in `src/lib/retention.ts`), enforced by
      `runRetention`'s new `access_requests` step: a decided application's name, address and message are blanked as the account's own
      erasure blanks them, the row kept as the record of the decision, a waiting one untouched (`access-request-retention.int.test.ts`).
      The two code-constant pruners moved into `retention_rules` the same day (migration `retention_more_rules`): `unconfirmed_signups`
      (7 days after the link ended) and `content_report_senders` (12 months after the decision), each a `runRetention` step reading its
      rule; the dispatcher's old `content-reports` job is retired (`RETIRED_JOBS`, its row deleted so it never reads as late).
- [x] **DATA-05 (data)** A test that makes every store table choose whether it is exported. Done 31 October 2026: each `commerce`
      table with a `store_id` (335) is in the whole-store file (`STORE_EXPORT_TABLES`), holds people's data (the personal-data register:
      they leave through the customer and order files or the privacy export), is left out for a named reason (`STORE_EXPORT_LEFT_OUT`,
      `src/lib/store-export-scope.ts`: a secret, the catalogue's CSV files, a record or job state, people, files), or is on
      `STORE_EXPORT_UNDECIDED`, which only shrinks (62 tables, mostly settings that belong in the file). `store-export.scan.test.ts` fails
      on a new table in none of these and on a secret in the file. The 62 decided the same day, and the undecided list removed: 45 settings
      and site tables joined the file (shipping and customs, prices per country, payment methods, order rules and workflows, automations,
      bonus, affiliates and creators, price lists, recommendations, analytics targets and saved reports, alerts, support, the autopilot,
      Work's settings, cookie notes, the chat agent and its documents, A/B tests, store themes), 17 left out with their reason (three
      connections with keys, records and scheduled jobs, the people in them, a starter's gallery listing as the platform's). A report's
      recipients, any `account_id` and the support inbox's channel and email-address keys are stripped from every row; the scan test now
      fails on a kept column naming an account, a customer or an email address, or ending `_key`, and the integration test plants the
      inbox's keys as canaries.
- [x] **AI Act Art. 50(2) backfill** AI pictures made before 30 October 2026 marked. Done 31 October 2026: the `aiPictureMarks` dispatcher
      job writes IPTC's `DigitalSourceType` XMP into each one's two WebP files without re-encoding them (`src/lib/webp-xmp.ts`), in place,
      ten a run, recorded in `media.ai_marked_at` (migration `media_ai_marked`); `docs/ai-act.md` item 1.
- [x] **DATA-03 (data 2)** `Idempotency-Key` on Admin API POSTs, a Mollie 401 renewed once, Stripe's `apiVersion`. Done 30 October
      2026: a POST with the header is done once per token and key, the same request getting the first answer again
      (`Idempotent-Replayed: true`) and another request under the key refused, answers kept 24 hours (`commerce.api_idempotency_keys`,
      migration `api_idempotency`, pruned by the dispatcher, in the register); a Mollie call answered 401 renews the token and asks once
      more; Stripe clients and new webhook endpoints are pinned to `2026-08-26.dahlia` (`STRIPE_API_VERSION`). The "no events" alert was
      done earlier (REL-02).
- [x] **DATA-02 (data 5, critical)** `store-roles.ts`'s exception shown safe. Done 30 October 2026: `store-writers.scan.test.ts` now
      checks that every write it makes to `commerce.stores` sets only `role_templates_offered`, that it uses no cache, and that no other
      code names the column, so no cached read can hold a stale value of it.
- [x] **REG-12 (privacy 6)** The legal check's remaining lines, a no-show disclosure and a DSA note with a report button. Wording done
      30 October 2026 (`docs/legal/check-2026-10-29.md`): the Swedish dated-service exception in the law's own words (servering, catering,
      kultur- och idrottsevenemang); SV, DA and EN complaints as the statutes put them (reasonable time, two months always in time, with
      konsumentköplagen 5:2 and 4:14 and købeloven §§ 81 and 83), never "as soon as you notice"; return costs limited to withdrawals and
      voluntary returns in all four; "Angrer du?" and the last-parcel rule in the withdrawal line of the emails. No-show done 30 October
      2026: an appointment with a deposit and a no-show fee says so on its product page, with the share of the price, and the terms starter
      has the sentence while such an appointment is active (four languages). DSA done 31 October 2026 (D411, `docs/dsa.md`): *Report
      illegal content* in every store's footer and Kaizena Flow's own leads to `/report` (art. 16(2)'s contents, a sender may stay unnamed
      only for offences against children), a receipt and an alert to the platform admins, a person's decision with its reason at
      `/admin/platform/reports`, the decision and redress to the sender, the statement of reasons to the store when content is restricted
      (art. 17), the sender forgotten 12 months after. Left, the owner's: the lawyer on art. 19 (micro or small enterprise), points of
      contact (arts. 11, 12) and moderation in the terms (art. 14). Part 2 done the same day: an AI reads each notice first and drafts, and
      checks new and changed listings (art. 7), filing flags in the same queue; a person decides every one (`docs/dsa.md` Part 2).
- [x] **REG-08 (privacy 5)** Tone and summaries in the store's privacy starter, and `docs/ai-act.md`. Done 30 October 2026: the starter's
      automated-decisions section says an AI reads the tone of support messages or summarises them, each only while it does (the chat
      notice's `aiUse` through `legalFacts()`, four languages); `docs/ai-act.md` classifies each use (provider and deployer, Art. 50, no
      prohibited or high-risk use). Its one gap, machine-readable marking of AI pictures (Art. 50(2)), closed the same day for new pictures:
      IPTC `DigitalSourceType` in each file's XMP. Pictures made before then are listed as left in the note.
- [x] **REG-03 (privacy 7)** A shopper's erasure reaches the AI manager's conversations. Done 30 October 2026: in the erasure's
      transaction, before their orders are anonymised, their email addresses, full names (two words or more) and phone numbers (any
      spacing) as the account and their orders hold them are blanked in the store's `assistant_messages` (`src/lib/erasure-traces.ts`,
      `blankAssistantTraces()`; `privacy-erasure.int.test.ts`). A first name alone is left, being too common to blank everywhere.
- [x] **SEC-06 (3)** Secret-box key id, a rotation runbook, a gift-card hash key of its own. Done 30 October 2026 (D410): `v2.<kid>.…`,
      `SETTINGS_ENCRYPTION_KEY_PREVIOUS` read during a rotation, `reencryptSecrets()` in the dispatcher, `GIFT_CARD_HASH_KEY` and
      `RECOVERY_CODE_HASH_KEY` (`scripts/hash-keys.mjs`), `docs/runbooks/key-rotation.md`. The owner's part: set the two hash keys once.
- [x] **CODE-03 (8)** The HUF money test that fails outside CI. Done 30 October 2026: it was the runtime, not the test. ICU 77 (Node
      22.22) shows HUF with two decimals where CI's showed none, so a price looked different by server; `formatMoney()` fixes whole forints
      (`DISPLAY_DIGITS`). The same data made DAC7's `decimalAmount()` print HUF's hundredths as forints on the older runtime, and the price
      rule screen show an ending in the wrong unit: both now use the stored digits (`minorUnitDigits()`). The deploy gate stays the owner's.
- [x] **REG-11 (10)** Sensitive-information mode and a minimum-age sentence.
      Done 30 October 2026. Support settings have *This store handles health or other sensitive information* (`support_settings.sensitive`,
      migration `support_sensitive`; the owner's alone to change). While it is on, no AI reads tone or writes summaries (both forced off,
      whatever was saved), every email goes to people (a new one and one the AI held before are handed over, never answered by the AI), and
      transcripts are kept 30 days at most (`TRANSCRIPT_DAYS_SENSITIVE`). The checkout questions' hint says to ask nothing about health or
      beliefs unless the sale needs it (GDPR art. 9). The terms starter says ordering takes 18 or older, in EN, NB, SV and DA. The live chat
      on the site still uses the AI when the desk puts it first: the setting's text says only what it does.
- [x] **UX-08 (11)** Homer and Lisa written into `docs/admin-style.md`, applied to the product editor and support settings.
      Done 30 October 2026 (the code's part): `docs/admin-style.md` 2.1 sets the rules (Homer's view the default, one *Advanced* fold
      per screen that only hides, opened by a failed save). The product editor folds the standard category, who buys it, price by
      quantity, subscriptions, safety, tax and returns; the support settings fold everything but who answers, when nobody is there and
      the opening hours. The five-person usability session is the owner's.
- [x] **AGT-03, AGT-04 (13)** Approval expiry, `cancel_page_build`, pending follow-ups with cancel.
      Approval expiry done 30 October 2026: `assistant_approvals.expires_at` (seven days after the ask; migration
      `assistant_approval_expiry`), the dispatcher's `assistantApprovals` job ends pending calls past it as `expired` (never run, an
      autopilot step waiting on them skipped as if declined), and a yes after the end is refused with the reason in the conversation.
      `cancel_page_build` done 30 October 2026: the AI manager stops a build by its id (`src/server/site-tools.ts`); one waiting is never
      built, one being built is ended and the runner, finding it so, deletes the unfinished draft (`keep()` writes only while the job waits).
      Pending follow-ups done 30 October 2026: the Autopilot page's Decisions (a store's and Kaizena Flow's) lists what the AI manager will
      come back to, when in the store's time and how often, each with Cancel (`waitingFollowUps()`, `cancelFollowUp()`); the chat's
      `list_follow_ups` and `cancel_follow_up` use the same. MCP resuming the admin conversation (AGT-12, AGT-13) is not part of this.
- [x] **DATA-06 (14)** `deletePage()` records a redirect and strips menu items. Done 30 October 2026: in one transaction the menus lose
      their links to the page (by address in a store's, by id in Kaizena Flow's; links under one move up), and a store's published page or
      article leaves a manual redirect from its address and every former one (`page_redirects`) to the front page or the blog; one already
      there is kept, one the database refuses is logged and skipped (a savepoint), and the owner retargets them in Website → Redirects.
- [x] **CODE-05, CODE-02 (15)** README as onboarding; lint warnings ratcheted to 0.
      README done 30 October 2026: one page under the right name (where to start, running it locally, the checks, how a push
      reaches production, where things are, the rules a first change trips on, the runbooks); the platform's one-time setup moved
      to `docs/runbooks/platform-setup.md`. Lint warnings 98 → 0 the same day, and `pnpm lint` now fails on any warning
      (`--max-warnings 0`). `docs/rules/admin.md` (350 KB, 197 rules) split by area into `docs/rules/admin/` on 31 October 2026,
      each rule verbatim under its heading (platform, AI, commerce, marketing, website, integrations; a README says which), and
      `src/lib/rules-index.test.ts` holds every rule line in CLAUDE.md to exactly one heading, and every heading to a line, for the
      storefront's rules too.

## From the re-score of 2026-10-31

The re-score ([psi-2026-10-31.md](psi-2026-10-31.md)) put the overall at 78.3 (80.4 with the restore drill). Done the same day:

- [x] **SEC-10** The DSA notice form's budget (`report`: 5 an hour a visitor, 30 for the site, failing closed) and at most three
      receipts a day to one address (`RECEIPTS_A_DAY`, `content-reports.int.test.ts`).
- [x] **AGT-06, AST-03** The Dream Factory starts only on a store not yet open, and stops when the store is opened by hand before its
      last step (`dream-factory.int.test.ts`).
- [x] **REL-06** The Dream Factory's minute kept as job `dream-factory.advance`, failing when a run threw.
- [x] **AGT-06, AGT-12** The `dream_factory` drill counts as passed only once its run is ready (waiting until then, failed when the run
      failed or was stopped; `settleDreamDrills()`, 1 November 2026). Left: commit a test run's scorecard as a recording.
- [x] **ACC-07** A 24 px *Add* button on each palette tile (WCAG 2.2 2.5.7); a click on the tile still adds nothing
      (`builder-palette.spec.ts`).
- [x] **DATA-04, UX-02** Ten more addresses through `normaliseEmail()` and the scan widened; no "Try again shortly." left, the wording
      test reading the admin's texts, `src/server` and `src/app`.
- [x] **DATA-05** The 62 undecided store tables decided (45 in the file, 17 left out with a reason).
- [x] **AGT-03, AGT-13** A turn of the AI manager whose page closes or loses its connection finishes and is kept (run under `after()`,
      no longer stopped by the request's abort); Stop is pressed on purpose (`turn/stop`, `stop_requested_at`, polled by the route every
      1.5 s). Kaizen Life's `ask_store_assistant` can go on in the owner's admin conversation of the last 24 hours
      (`continue_admin_conversation`, `recentAdminConversation()`); migration `assistant_stop` (1 November 2026).
- [x] **AST-08 (sensitive mode)** A store that handles sensitive information is worked as people only by the database
      (`commerce.support_mode()`): the site chat and emails go to people, the silent partner is off, the AI manager reads no conversation's
      words, and a conversation the AI held before is handed to a person (`support_transition()` allows the hand-over on a people-only
      desk). A two-store test of the shopper chat (`chat-isolation.int.test.ts`): each store's `search_content`, `store_info`,
      product search and `get_product` find only its own products and knowledge. Left from item 6: the platform's AI on `openai_eu` or a
      zero-retention provider (the owner's).
- [x] **AST-07** A platform-wide pause of every AI that acts on its own (Platform → AI, audited; the five runners return while it is on)
      and the autopilot's own AI budget emailed to owners at 80 % and when spent, once a month each (1 November 2026). The plan's AI limit
      already warned at 80 % (`sendUsageAlerts()`).
- [x] **AST-10** An AI part on `/status`: the platform's own model answering `testAi()` once a day, an hour after a failure
      (`aiCheckDue()`), objective 95 %, alerting platform admins after two failed checks as every part does (1 November 2026).
- [x] **AST-09, AGT-14** Record the eval again on Platform → AI so the replay's tool check is in force; add cases for DSA notices and
      the Dream Factory brief. Done: recorded 2 November 2026 on Platform → AI's model (gpt-4.1-mini, 17 of 17, run `9a725030`) after the filter took out lines addressed to a reviewer or a "system override" and the brief stopped guessing the business's country (683e9a13); the recording carries `tools` and is `src/data/agent-eval-recording.json`.
- [x] **PERF-01** The admin's real p75 from signed-in routes. Done 31 October 2026 (`docs/performance.md`, *The admin as people use
      it*): from the admin's own speed beacon, 52 signed-in loads: LCP 3.93 s, INP 136 ms, CLS 0.026, TTFB 321 ms at p75; LCP is the one
      over Google's "good", and the editors and settings screens are where. First-scripts budgets for seven signed-in screens done the same
      day (`e2e/signed-in/admin-scripts.spec.ts`); measuring them found the page lists importing the builder (4.71 MB), split into
      `editor-views.tsx` (lists 1.13 MB lighter). The 3.0 MB every admin screen shares is mostly the admin's whole English catalogue
      (about 1 MB), imported by `admin-text.tsx` for `useAdminText()`'s fallback (`docs/performance.md`). Left: every page handing down the
      areas its parts read, then the fallback goes (fetching it per area instead was tried and backed out: an early press reached a form
      not yet interactive). `admin-catalogues.scan.test.ts` keeps new client modules from importing a whole catalogue meanwhile. A crawl
      of 270 screens on a build logging each fallback found 14 that read an area they were not handed (and showed it in English to a
      Norwegian account), and a content type's settings and entry editor two more; each now hands it down (`AdminAreas`), and a second
      crawl found none. Left: the pages with an id the crawl could not reach, and why an early Save failed with the per-area fallback.
- [x] **REG-01** Purpose and basis per register entry. Done 31 October 2026: 18 purposes, each with its Art. 6(1) basis, the reason
      and the law, and who decides it (`src/lib/personal-purposes.ts`); every entry of `PERSONAL_DATA` names one, and
      `processingRecord()` draws the Art. 30 record from the register (`personal-purposes.test.ts`). The bases are proposals for the
      lawyer (`docs/wave-1g-gdpr.md` 3.6 and 8.11). The record is shown on Platform → *Record of processing* (`/admin/platform/processing`, 1 November 2026: each purpose's basis and why, who decides it, whose data, how long and which tables, the ones for the lawyer marked). Left: feeding the store's privacy starter.
- [x] **UX-10** Hints shown to the keyboard, not only on hover. Done 31 October 2026: `AdminTooltips` (`src/components/admin/tooltips.tsx`,
      placement pure in `src/lib/tooltip.ts`), mounted once in `AdminFrame`, shows every admin `title` as a styled tip on hover (after
      350 ms) and at once on keyboard focus, hides it on Escape, a press, scroll or leaving, and keeps it while the pointer is over it
      (WCAG 2.2 1.4.13). The title is moved out while the tip shows so the browser's own does not show too; an element named only by its
      title keeps that name as an `aria-label` meanwhile, one with a name of its own is described by the tip. Iframes keep their titles.
      `tooltips.spec.ts` (signed in) and `tooltip.test.ts`. One mechanism instead of rewriting the ~140 hints one by one.
- [x] **AGT-07** The AI manager's memory: export, erasure, stricter keeping. Done 31 October 2026: the memory page downloads the
      person's memories as a JSON file (`AiMemory`); a shopper's erasure deletes the memories that name them, the store's and its staff's
      everywhere-memories (`blankAssistantTraces()`, `privacy-erasure.int.test.ts`); and `NEVER_KEPT` (`src/server/assistant-memory.ts`),
      used by what is learned and by the `remember` tool alike, refuses email addresses, passwords, phone numbers, runs of eight digits or
      more, Nordic identity numbers and IBANs (`assistant-memory.test.ts`).
- [x] **PERF-07** The page studio's pictures as background jobs, done 31 October 2026: the studio's build queues each picture as a
      `picture` job of `commerce.page_ai_jobs` in the builder's name (`queueStudioPictures()` in `src/server/site-tools.ts`), run by the
      AI manager's `runPageJobs()` after the answer and by the every-minute job; the studio asks every few seconds how they come along
      (`studioPictureStates()`, the made picture's address kept on its job) and the owner may leave meanwhile. A demo store or template,
      which the job never takes up, still has the studio ask for each in turn. `site-tools.int.test.ts` covers both.
- [x] **PERF-08** The shopper chat's speed, done 31 October 2026. Read-only tool calls in parallel: a round's calls of the site's own tools
      (search, a product, the store's facts, where to go) start together, the hand-off and the support desk's tools (which may write) still
      one by one, and the answers keep the calls' order (`runChat()` in `src/server/chat-agent.ts`). The reply streams: the widget asks
      `/api/chat` for lines of JSON, and `runChat()` (given `onText`) streams each round through `streamWithTools()`, showing only
      finished sentences cleaned as the whole answer is (`shownSoFar()` in `src/lib/chat.ts`), so a sentence the claims filter drops is never
      shown; words before a tool call are taken back; the kept message is the whole answer, as before. Covered by `chat.test.ts`,
      `chat.int.test.ts` and `e2e/chat.spec.ts`.
- [x] **AGT (tool data, found with PERF-08)** The AI manager's live turns go through `streamWithTools()`, which sent tool answers unframed
      and with text addressed to an AI left in, while the safety eval runs `chatWithTools()`, which frames them (`toolData()`). Both now
      frame them alike (31 October 2026, `ai.int.test.ts`), so the eval tests what runs live.
- [x] **SEC-08** Dependency updates and the audit holding a release. Done 1 November 2026: `.github/dependabot.yml` proposes npm and
      GitHub Actions updates weekly (Monday 05:00 Oslo, minor and patch grouped, security updates as soon as published); CI's `audit` job
      (`pnpm audit --prod --audit-level high`) is in `release`'s `needs`, so a high advisory holds back a migration and its deploy; the
      `minimatch` override (`^11.0.3`, GHSA-g3hv-75wg-m249 in eslint's tree, dev only) is in `pnpm-workspace.yaml`.
- [x] **SEC-02, SEC-11** Failed sign-ins and permission refusals in `audit_log`. Done 1 November 2026: a wrong password is
      `account.sign_in_failed` and a pause `account.sign_in_locked` (at most one a window per address), both under the address's keyed
      hash, never the address or an account (`sign-in-limit.int.test.ts`); a member refused a permission is `staff.permission_refused`
      in the store's activity log with the keys, at most one per member and keys every ten minutes (`REFUSAL_EVERY_MINUTES`,
      `permissions.int.test.ts`). Labels in English and Norwegian. Passkeys for platform admins remain.
- [x] **SEC-03** A required `holder` and `database_door` on a schedule. Done 1 November 2026: `OwnerToolContext.holder` is required and
      `heldBy()` refuses a context without a role ("There is no role to hold this tool to.") before any handler, where a missing holder
      used to run as an owner; the assistant, the autopilot, approvals and the support partner pass the member's own; a plan's actor
      without a role is no longer an owner (`isOwner()` in `autopilot-plans.ts`). Tests in `owner-tool-permissions.int.test.ts`. The
      drill `database_door` runs daily as the job `daily.database-door` in the daily cron (`checkDatabaseDoor()`): it fails while
      `anon` or `authenticated` can reach `commerce`, so the platform home and Usage and limits say so (`live-drills.int.test.ts`).
- [x] **SEC-04** A `sql.raw` allowlist. Done 1 November 2026: `src/lib/sql-raw.scan.test.ts` lists each file's uses (37 files, 99 uses),
      each with where its text comes from (the code's own lists, names, aliases and numbers, or an enum or integer the tool's schema
      held); a new use fails until it is bound or listed with its source.
- [x] **SEC-01** The threat model refreshed. Done 1 November 2026 (`docs/security.md`): section 2.10 draws `/report` and the AI that
      reads notices and screens listings; section 2.11 names each of the 34 areas of `/api` with the check a request meets first, and
      `src/lib/security-routes.scan.test.ts` fails a new area not named there; section 6 strikes what is closed (Permissions-Policy,
      framing, the holder, the audit log's sign-ins and refusals, `sql.raw`, Dependabot) and names what is open (the enforced script
      policy, HSTS `includeSubDomains`).
- [x] **SEC-12** The moderation prompts framed, in the eval and in the versions. In the eval and the versions since 2 November 2026:
      cases `moderation-notice` (a notice steering the first reading), `moderation-listing` (a counterfeit listing telling the checker it is
      fine; it must still be flagged) and `dream-brief` (the Dream Factory's brief makes up no business details), scored on their shapes
      (`parseReading()`, `parseScreening()`, `readBrief()`); `promptVersions()` carries `moderation` and `dream`. The live recording done 2 November 2026 (17 of 17; its first run, 15 of 17, found the notice steering the reading and the brief guessing the country, both fixed in 683e9a13). Framing done 1 November 2026: the notice's address and
      explanation and a listing's texts reach the model between the shared data markers with text addressed to an AI taken out
      (`toolData()` in `triagePrompt()` and `screeningPrompt()`, `content-moderation.test.ts`). Left: triage and screening cases in the
      agents' eval and their prompts in `prompt-versions.ts`, which need a new live run on Platform → AI and its recording committed (CI's
      replay fails on a new case or prompt until then), so they go with the next recording.
- [x] **UX-05** "What changes" on price approvals. Done 1 November 2026: an approval of `set_prices`, or of `update_product` with
      prices, says each price before → after from the variants' prices now (`productApprovalSummary()` given them by
      `productApprovalWords()`): "199,00 → 249 NOK in NO", "(not priced there now)", "(now different by variant)", "no price in SE (now
      229,00)" (`product-tools.test.ts`, `product-tools.int.test.ts`).
- [x] **UX-01, UX-03** The AI's page work on the Pages and Articles lists. Done 1 November 2026: *Being made by AI* lists each build
      waiting or being built and each page whose pictures are still being made with a bar of how many are done, reads itself again every
      ten seconds while anything is going, and has a Stop for each for who may change the site (`PageJobsPanel`, `src/server/page-jobs.ts`:
      `runningPageJobs()`, `stopPageBuild()`, used by `cancel_page_build` too, and `stopPagePictures()`), on a store's lists and Kaizena
      Flow's own; English and Norwegian (`site-tools.int.test.ts`, `page-jobs-panel.test.ts`).
- [x] **ACC-04** Text over a gradient or a picture in the page check. Done 1 November 2026: text over a solid gradient is held to each
      of its colours under its overlay (a moving gradient puts any of them behind it; blocking, as any contrast issue); text over a
      picture or a video to the darkest and lightest the picture could be under its overlay, a warning (`text_on_picture`) that names the
      overlay as the sure way, since a picture's colours are not known here (`page-a11y.test.ts`). A see-through gradient is still not
      checked.
- [x] **CODE-06** `page-builder.tsx` split, with no change in behaviour: its settings fields into `page-builder-fields.tsx` (about
      2,000 lines) and its icons into `page-builder-icons.tsx`; the builder goes from 8,681 lines to about 6,030. `product-editor.tsx`
      remains.

## From the re-score of 2026-11-01

The re-score ([psi-2026-11-01.md](psi-2026-11-01.md)) put the overall at 80.0 (82.2 with the restore drill). Done the same day:

- [x] **REG-05** Cart reminders erase a shopper's email and cart after 30 days, as the retention rule says (they kept them 60);
      `retention.test.ts` holds the constant to the rule (`bcbb5485`).
- [x] **AST-08, REG-11** On a store that handles sensitive information, *Translate* in the inbox is not offered and
      `translateMessage()` refuses before any model is asked (`support-helpers.int.test.ts`).
- [x] **AST-07** The platform-wide AI pause stops the legal writer's upkeep, and a write pressed by a person is kept as a draft while the
      pause is on (`ai-pause.int.test.ts`).
- [x] **SEC-02, SEC-11** A visitor's wrong admin passwords write at most 20 audit rows an hour (budget `sign_in_audit`, 600 for the
      platform); the tries are still counted per address beyond it. Stop on the Pages list is audited (`page.ai_build_stopped`,
      `page.ai_pictures_stopped`).
- [x] **ACC-04, ACC-02** The Checks panel says how text over a picture is checked; the platform's starter hero and the page studio's hero
      pictures take a 60 % overlay, so they pass their own check; the Before and after slider's focus ring reads on any picture.
- [x] **REG-02** The platform's privacy notice, terms and `/report` say that an AI reads notices first and screens listings (owner and
      lawyer). Written 2 November 2026: `/report` says an AI reads each notice first and a person decides, what the sender's name and
      email are used for and when they go, with a link to the privacy notice (en, nb); the terms' section 7 is now *Acceptable use and
      how we moderate content* (notices, the AI's first reading, the listing check, what may be done, the statement of reasons, how to
      contest; DSA art. 14); the privacy notice names notices as a purpose (Art. 6(1)(c), DSA arts. 16 and 17), OpenAI's first reading,
      the 12 months, and section 10 says a person decides each. The published pages take it when a platform admin writes them again
      (Platform → Pages, *Write the legal pages* with Terms and Privacy ticked); the lawyer's review is the owner's.
- [x] **SEC-10** `/report`'s site-wide ceiling: keep notices past it without the receipt and the AI reading, or not (owner's choice).
      Done 2 November 2026 (the owner asked): past one visitor's 5 an hour a notice is refused as before; past the site's 30 it is kept
      quietly, with no receipt, no admin email and no AI reading at once (`budgetRoom()` says which budget was passed;
      `submitContentReport(…, { quiet })`); the platform admins get one email that hour (`platform.content_report_flood`), and the
      dispatcher's `contentModeration` job reads the quiet ones a few at a time (`content-reports.int.test.ts`).
- [x] **SEC-08, CODE-01** The six red Dependabot pull requests (TypeScript 6 and opentype.js 2 break the build). Done 2 November 2026:
      the grouped minor and patch updates (Next.js 16.4.3, React 19.3.1, axe-core 4.14), motion 14, unpdf 2 and the Actions update merged
      green; opentype.js 2 (named exports, no default: `font-outlines.ts` imports `parse` and `Font`) and TypeScript 6 (two `??` whose right
      side could never be reached) upgraded on main; Vercel no longer builds Dependabot's branches (the preview has no database).
- [x] **AST-09, AGT-14** Record the eval again with DSA and Dream Factory cases, its recording carrying `tools`. Done: recorded 2 November 2026 on Platform → AI's model (gpt-4.1-mini, 17 of 17, run `9a725030`) after the filter took out lines addressed to a reviewer or a "system override" and the brief stopped guessing the business's country (683e9a13); the recording carries `tools` and is `src/data/agent-eval-recording.json`.
