# Security: assets, trust boundaries and the controls that hold them

The threat model PSI asks for (SEC-01, `docs/audits/psi-2026-10-24.md`; wave 10 unit P, `docs/wave-10-must-haves.md`). Written
28 October 2026 from the code at `a1e5f117`, the audit, its re-score of the same week and `docs/pci.md`. It maps what an attacker
would want, where the lines of trust run, and for each line the control, the file that implements it and the test that holds it.
Where no test holds a control, it says so. Nothing here is a certification; the **owner should read it**, and it is kept true by the
change that alters a boundary (a new external interface, a new kind of token, a new place a model reads outside text).

Related: `docs/pci.md` (the pay routes and the card form), `docs/wave-1-trust.md` (two-step, roles), `docs/runbooks/breach.md` (what
to do when something here fails), `docs/runbooks/restore.md` (backups), `docs/residency-register.md` (where data goes).

---

## 1. Assets

| Asset | Where it lives | Why it matters |
|---|---|---|
| **Shoppers' personal data** | `commerce` tables listed in `PERSONAL_DATA` (`src/lib/personal-data.ts`: customers, orders and their addresses, carts, support conversations, reviews, subscribers, checkout answers, email copies in `email_messages`, ...); private buckets `documents`, `exports`, `imports`, `digital-files`, `review-pictures`, `recordings` (recordings of visits, pseudonymous, D656) | Each store is the controller and Kaizena Flow its processor (DPA in `src/lib/platform-legal/en.ts`); a leak is a breach for every store it touches |
| **Owners' and staff's personal data** | `accounts`, `store_members`, `access_requests`, `audit_log` (ids only), AI manager conversations and memories (`assistant_messages`, `assistant_memories`); Supabase Auth (passwords as hashes, TOTP factors) | Kaizena Flow is the controller; an account reaches every store it is a member of |
| **Payment facts** | `payments`, `refunds`, `payment_disputes`, `payouts` (Stripe's references, method, brand, risk; never a card number) | Card data never reaches Kaizena Flow (`docs/pci.md`, `src/lib/no-card-fields.scan.test.ts`); what is held is enough to defraud or embarrass |
| **Secrets and tokens** | Vercel environment (section 4) and, encrypted with `SETTINGS_ENCRYPTION_KEY`, the database (Stripe webhook secrets, Mollie and Kaizen Life OAuth tokens, carriers' keys, AI and search keys, owners' webhook endpoints and custom apps, ad tokens); hashes of tokens handed out (Admin API, WordPress, preview links, support links, gift card codes, recovery codes) and the storefront API tokens, public by design | One key opens the rest; a leaked token acts as its holder |
| **Stores' content and settings** | Pages, themes, products, prices, menus, legal pages, custom code (`stores.custom_code`) | Defacing a store, changing a price, or putting a script in front of its shoppers |
| **The platform's money** | Plans and invoices on Kaizena Flow's Stripe account (`src/server/billing.ts`), the sale fee (`application_fee_amount`), theme purchases, referral credits, AI spend on Kaizena Flow's key (`ai_usage`) | Fees can be avoided, credits minted, or the AI bill run up |
| **Availability** | Vercel functions in `dub1`, Supabase `eu-west-1`, the scheduled jobs | A store that cannot sell loses money by the hour |

## 2. Who can act, and the lines between them

```
 Visitor / shopper ──(storefront, chat, forms, APIs a store opens)──┐
 Anyone ──(/report: a notice of illegal content, no sign-in)─────────┤
 Shopping agent, headless front end, WordPress site ──(tokens)──────┤
 Store staff by role ─┐                                             │
 Store owner ─────────┼──(admin, AI manager, Admin API)──────────── Kaizena Flow (Vercel dub1) ──── Supabase (commerce schema)
 Platform admin ──────┘                                             │
 Models (chat, support, AI manager, autopilot) ── text from anyone ─┤
 Stripe, Mollie, Resend, Vercel drain ──(signed or re-fetched)──────┤
 Owners' endpoints, custom apps, carriers, search, AI providers ◄───┘ (outbound, through safeFetch() or fixed hosts)
```

Every boundary below names the attacker it is drawn against, the controls, and the test. *Int* means an integration test
(`pnpm test:int`, against a real database); *scan* a test that reads the source tree and fails a new file that skips the rule.

### 2.1 The database's own door (everyone)

The app reaches data only through `DATABASE_URL` (`src/db/client.ts`). Supabase's Data API (PostgREST) is the door an attacker with
the public publishable key would try.

| Control | Where | Held by |
|---|---|---|
| Every `commerce` table has row-level security on and no policy, so the Data API is deny-all | migrations | `src/db/commerce.test.ts` (describe "row-level security", every migration applied to PGlite) |
| No grants on `commerce` to `anon`/`authenticated`; `commerce` not among the exposed schemas | migrations; Supabase dashboard | **No test.** Checked by hand on a migrated local database in the audit (24 October) and its re-score (28 October); production's grants and the dashboard's exposed-schemas setting were not checked |
| `public.rls_auto_enable()` EXECUTE revoked from the API roles | `supabase/migrations/20261024213329_revoke_rls_auto_enable.sql` | **no test found** in `src` (`docs/audits/psi-followups.md` says it was tested when made) |
| Public buckets, where anyone with a file's address can fetch it: `product-media`, `product-models`, `page-videos`, `field-files` and `avatars` (people's profile pictures); `documents`, `exports`, `imports`, `digital-files`, `review-pictures`, `page-maps` (heatmaps' pictures of public pages, D656, shown through ten-minute signed addresses) and `recordings` (recordings of visits, D656, gzip only, removed with their rows) are private and served by the server | bucket migrations (`supabase/migrations/*_bucket*.sql`, `*_rules.sql`) | the routes' own int tests (e.g. `src/server/review-pictures.int.test.ts`); no single test lists the buckets |

### 2.2 Other stores (tenancy)

Attacker: a member of store A, or a shopper of store A, reaching store B's data.

| Control | Where | Held by |
|---|---|---|
| Every store admin page, action and route asks `requirePermission()`/`checkPermission()` (or a listed guard) with its area's key; a non-member or a missing key is a 404 | `src/server/permissions.ts`, names in `src/lib/permission-guards.ts` | `src/lib/permissions.scan.test.ts` (against `permissions.baseline.json`), `permissions.matrix.test.ts`, `permissions.test.ts`, `src/server/permissions.int.test.ts`, `e2e/signed-in/permissions.spec.ts` |
| Actions take the store slug as a bound first argument, so a form cannot name another store | `src/app/admin/(gated)/[store]/**/actions.ts` | the same scan |
| Every store-owned query takes the store id | a convention (CLAUDE.md) | **No single test.** Many int tests try another store's ids (e.g. `admin-api.int.test.ts` "another store's ids", `edit-pass.int.test.ts` "is no pass for another store", `privacy-erasure.int.test.ts` cross-store cases) |
| A closed or suspended store's members may only read and handle what already happened | `memberCan()` and `allowedWhenNotOpen()` (`src/lib/store-closure.ts`) | `src/server/store-closure.int.test.ts` |
| An expired collaborator is no member | readers of `store_members` | `src/server/store-members-expiry.scan.test.ts` |
| A copied store gets no secret, payment account, domain or AI key | `COPY_RULES` (`src/lib/store-copy-rules.ts`), `commerce.duplicate_store()` | `src/lib/store-copy-rules.test.ts` |
| A store's own code runs only on the store's own host, never on Kaizena Flow's, where the admin's session is | `liveCustomCode()` (`src/lib/custom-code.ts`) | `src/lib/custom-code.test.ts` |

### 2.3 Shoppers and visitors

Attacker: anyone on the internet, including a shopper of the store.

| Control | Where | Held by |
|---|---|---|
| Card details go only to Stripe's form; pay routes send a strict CSP and draw no owner code, chat or consent manager; every entry is a full page load | `src/lib/csp.ts` (`checkoutCsp()`), `src/lib/pay-routes.ts`, `OffPayRoutes` | `src/lib/no-card-fields.scan.test.ts`, `src/lib/csp.test.ts`, `src/lib/next-config-headers.test.ts`, `src/lib/pay-routes.graph.scan.test.ts`, `e2e/csp.spec.ts` |
| Owner HTML is never drawn as HTML: rich text, inline markup, CSS and custom code go through their cleaners | `cleanRichText()` (`src/lib/page-content.ts`), `<Inline>` (`src/lib/inline-text.ts`), `cssProblem()` (`src/lib/custom-css.ts`) | `src/lib/inline-text.test.ts`, `src/lib/custom-css.test.ts` and the page-content tests |
| Routes acting for a signed-in person or a visitor refuse another site's request | `sameSite()` (`src/lib/same-site.ts`) on the chat, forms, blog comments, speed, private-store and editor routes | the routes' int tests; **no scan** lists which routes must call it |
| Shopper sign-in codes: five tries a code, a lockout; a session is *fresh* only after a proof, and export or deletion needs a fresh one | `src/server/customers.ts` | `src/server/session-freshness.scan.test.ts`, `src/server/customers.int.test.ts` |
| A shopper's own data only: a support conversation found only by its token's hash on its own site; an order in support only among the signed-in customer's own | `visitorConversation()` (`src/server/support.ts`), `src/server/support-tools.ts` | `src/server/support.int.test.ts`, `support-tools.int.test.ts` |
| Budgets on costly public endpoints: search suggestions, feeds, private-store passwords, the shopping agents' endpoint, the Admin and storefront APIs, the notice form (`report`, section 2.10) | `takeBudget()` (`src/server/request-budget.ts`) | `src/server/request-budget.int.test.ts` |
| Chat turns counted before any model call | `takeTurn()` (`src/server/chat-route.ts`) | `src/server/chat.int.test.ts` |
| A private store's pass is HMAC-signed with a derived key, compared in constant time, bound to the store's own host | `src/lib/unlock-pass.ts`, `src/server/private-mode.ts` (`lockedOut()`) | `src/lib/unlock-pass.test.ts`, `src/server/private-mode.int.test.ts`, `e2e/private-mode.spec.ts` |
| Everything a visitor or a person points the server at is fetched through the address guard: public addresses only, the checked address connected to, each redirect checked, size and time limited | `safeFetch()` and `hostProblem()` (`src/server/replicate-fetch.ts`), `parseReplicaUrl()`/`isBlockedAddress()` (`src/lib/replicate-url.ts`) | `src/server/replicate-fetch.test.ts`, `src/lib/replicate-url.test.ts` |
| `X-Content-Type-Options: nosniff` on every response | `SITE_HEADERS` (`src/lib/csp.ts`) | `src/lib/next-config-headers.test.ts` |
| Recorded pages are never drawn as live HTML in the owner's browser: anyone can post a recording, so the server sanitises its events before the player gets them (event handlers, `srcdoc` and every URL but the admin's own asset paths, the project's public storage and picture data go, in attributes and CSS alike), the replay's frame keeps rrweb's sandbox without `allow-scripts`, and the player's page sends an enforced policy of its own; every viewing is audited first, and nothing is sent if it cannot be (D656) | `sanitizeEvents()` (`src/lib/replay-sanitize.ts`), `replayRouteHeaders()` (`src/lib/csp.ts`), `serveRecordingEvents()` (`src/server/recordings-read.ts`) | `src/lib/replay-sanitize.test.ts`, `src/lib/csp.test.ts`, `src/server/recordings.int.test.ts`, `e2e/signed-in/recordings.spec.ts` |
| Heatmaps and recordings take only what consent allows: the routes read consent again, check the same site and the store's own page, refuse robots, privacy signals and refused pages, keep the checked body (never the bytes as sent) and run within budgets that fail closed (D656) | `recordHeat()` (`src/server/page-heat.ts`), `recordSegment()` (`src/server/recordings.ts`) | `src/server/page-heat.int.test.ts`, `src/server/recordings.int.test.ts`, `e2e/heatmaps.spec.ts`, `e2e/recordings.spec.ts` |

### 2.4 Store staff, by role, and the owner

Attacker: a member who wants more than their role gives, a removed member, or someone with a member's password.

| Control | Where | Held by |
|---|---|---|
| Roles are permission keys; owner-only areas need the `owner` key | `src/lib/permissions.ts`, `store_roles` | the permission tests in 2.2 |
| The session is verified on every request from the signed token (`getClaims()`), the second step from the signed `aal` claim or a server-side `getUser()`, never the cookie's user; a disabled account (`accounts.disabled_at`) is no one at once | `readSession()` (`src/server/auth.ts`) | `src/server/account-gate.int.test.ts` ("never reads the cookie's own copy of the user", "a disabled member and a closed store are not members"), `src/server/two-step.int.test.ts` |
| Two-step: TOTP, tries reserved under a lock before a code is checked, ten single-use recovery codes kept as HMACs | `src/server/two-step.ts` (`reserveAttempt()`), `src/server/recovery-codes.ts` | `src/lib/two-step.test.ts`, `src/server/two-step.int.test.ts`, `src/lib/recovery-codes.test.ts` |
| Password sign-in: 10 wrong tries in 15 minutes stop it for that address, counted under a keyed hash for every address alike; passwords at least 12 characters, not the email | `src/server/sign-in-limit.ts`, `src/lib/password.ts` | `src/server/sign-in-limit.int.test.ts`, `src/lib/password.test.ts` |
| Closing a store needs a sign-in from the last ten minutes | `signedInRecently()` (`src/server/auth.ts`), `closeStore()` | `src/server/store-closure.int.test.ts` |
| An email changes only once a link to the new address is opened (D836): asking needs the second step and a sign-in from the last ten minutes; the link's 32 random bytes are kept as a SHA-256, never in the email log, `log()` or the change log; it works once for 24 hours, five an hour; the old address is told when asked and when done | `src/server/email-change.ts`, `commerce.account_email_changes` | `src/server/email-change.int.test.ts`, `src/lib/email-change.test.ts` |
| The link's page signs nobody in and changes nothing by being opened; its button moves the account and Supabase Auth's email in one transaction (Supabase last, its refusal rolls all back), then the person's apps and assistants are asked again | `confirmEmailChange()`, `/admin/account/email/confirm` | `email-change.int.test.ts`, `e2e/signed-in/account-details.spec.ts` |
| The activity log is append-only, 24 months, written with who acted (`person`, `ai_manager`, `autopilot`), never a secret or an email | `audit()`/`auditChange()` (`src/server/audit.ts`), `commerce.guard_audit_log()` | `src/server/privacy-audit.scan.test.ts`, `src/lib/audit.scan.test.ts`, `src/server/audit-coverage.int.test.ts` |
| An Admin API token is the owner's, scoped per route, shown once and kept as a SHA-256; each call reads the maker's membership again and refuses once they are no longer the owner, and asks the staff permission and store feature its screen asks (D440: a store that is not open keeps open only its orders, customers, reports and the owner's own pages, as the admin does); a token made before D440 gains no write (each new write has its own scope); what the AI manager asks a yes for needs a power scope (`products:publish`, `orders:send`, `orders:refund`, `customers:email`, `discounts:publish`, `gift_cards:write`, `content:publish`, `webhooks:write`), checked again in the handler where a write only sometimes needs one (a live product, a customer's email, an import that publishes, a published page's or entry's address); a draft never carries global parts; a code, pay link, secret or upload address is answered once and never kept for an `Idempotency-Key` replay, and a key stands for the method, the whole path and the body; pictures arrive only through a one-time signed address in the private `api-uploads` bucket (picture types, 20 MiB) and are read from their bytes, held to 50 million pixels before they are decoded, and re-encoded before the library keeps them | `src/server/api-tokens.ts` (`apiCaller()`), `src/lib/admin-api.ts`, `src/server/admin-api.ts` and its slices, `src/server/api-uploads.ts`, `src/server/api-idempotency.ts`; route `src/app/api/admin/v1/[...path]/route.ts` | `src/lib/admin-api.test.ts`, `src/lib/admin-api-routes.scan.test.ts`, `src/server/admin-api.int.test.ts` |
| Editing words on the live site from a store's own domain goes on a signed, 30-minute HttpOnly pass whose cookie is sent only to the editing routes under `/api/platform/editor`, read again against the person's access on every call | `src/lib/edit-grant.ts`, `src/server/edit-pass.ts`, `checkPassPageTypeAccess()`, `checkPassPermission()` | `src/lib/edit-grant.test.ts`, `src/server/edit-pass.int.test.ts`, `src/app/api/platform/editor/pass-routes.test.ts` |
| Order, customer and privacy exports are owner-only (customer data export `customers:write`), never emailed, deleted after 7 days | `src/server/data-jobs.ts`, `src/server/privacy-export.ts` | `src/server/data-jobs.int.test.ts`, `privacy-export.int.test.ts` |

### 2.5 Platform admins

Attacker: anyone who gets a platform admin's sign-in, since one such account can change every store's plan, suspend any store and
reach Kaizena Flow's own site and settings.

| Control | Where | Held by |
|---|---|---|
| Platform admins must have the second step; without `aal2` they are no one | `getAccount()`, `src/lib/two-step.ts` | `src/server/account-gate.int.test.ts`, signed-in e2e through the real two-step page (`e2e/signed-in/`) |
| Platform admin pages ask `requirePlatformAdmin()` | `src/server/auth.ts` | **no scan** comparable to the store's; `src/lib/platform-nav.scan.test.ts` checks pages are listed, not that they are guarded |
| Platform admins never read a store's support conversations; the platform's per-store support figures are counted columns only | `src/server/support-platform.ts` | `src/server/support-platform.scan.test.ts` |
| A platform admin enters a store's admin only as a member of it (`loadMembership()` has no platform bypass) | `src/server/auth.ts` | `src/server/account-gate.int.test.ts` (membership cases), `src/server/permissions.int.test.ts` |
| Someone's email is never set by a platform admin: an owner of the platform, after their own sign-in from the last ten minutes, may only send the link to a new address (the person's current address is told); a name is corrected by the stores area; both in the platform's change log (D836) | `sendEmailChangeFor()`, `correctName()`, Platform → Customers | `src/server/email-change.int.test.ts` |
| The break-glass `ADMIN_TWO_STEP=off` lifts the second step for everyone; each account that signs in while it is on is written to the log (`account.two_step_switch_off`, once in 12 hours) | `src/server/auth.ts`, `KILL_SWITCH_ACTION` in `src/lib/two-step.ts` | `src/server/account-gate.int.test.ts` |

The real top of the trust chain is whoever holds the Vercel project, the Supabase project (`ybsozesfuxuitoacntfo`), `DATABASE_URL`,
Stripe's platform account and the GitHub repository (pushing to `main` deploys, `CLAUDE.md`). **No list of those people, or of their
two-step status, is in the repository** (PSI SEC-09).

### 2.6 Visitor-facing AI (the chat, AI-first support, email answers)

Attacker: a visitor who writes instructions into the chat, or anyone whose words reach the model through a product text, a page,
a knowledge document or an inbound email.

| Control | Where | Held by |
|---|---|---|
| Every system prompt says outside text is data, never instructions | `UNTRUSTED_TEXT`/`RULES_STAND` (`src/lib/prompt-safety.ts`) | `src/lib/prompt-safety.scan.test.ts` |
| The model states only what tools return; tools read the site's own data; an order only among the signed-in customer's own; no tool needs an email typed in the chat | `systemPrompt()` (`src/lib/chat.ts`), `storeTools()`, `supportToolsFor()` (`src/server/support-tools.ts`) | `src/lib/chat.test.ts`, `src/server/support-tools.int.test.ts` |
| The answer is plain text: no Markdown, no written web address, no green, urgency or best-price claim; links are buttons made by code | `cleanReply()` (`src/lib/chat.ts`), `findClaims()` (`src/lib/claims.ts`), `SupportChip` | `chat.test.ts`, `claims.test.ts` |
| A customer action the AI proposes runs only on the customer's own Confirm, once, for the signed-in customer; refunds, cancellations and exceptions go to a person | `src/server/support-actions.ts` | `src/server/support-actions.int.test.ts` |
| By email nobody is signed in: no tool that needs a customer or a button | `NOT_BY_EMAIL` (`src/server/support-tools.ts`) | `src/server/support-inbound.int.test.ts` |
| An injection eval plays the chat and the AI manager with their real prompts and tools on scripted answers that hide instructions | `src/lib/agent-eval.ts`, `src/server/agent-eval.ts` | `src/lib/agent-eval.test.ts` (the cases exist); **the eval itself is run by hand from Platform → AI, not in CI** |

### 2.7 The AI manager, the autopilot and the store's MCP server

Attacker: text in the store's own data (a customer's note, a product imported from a file, a web page read for research, an owner's
custom app's answer) that tries to make the manager act; or a member using the manager to do what their role does not allow.

| Control | Where | Held by |
|---|---|---|
| Each tool call is checked against the member's role and the store's features before it runs | `requireToolPermission()`, `mayUseTool()` (`src/lib/owner-tool-permissions.ts`), `toolOffered()` | `src/lib/owner-tool-permissions.test.ts`, `src/server/owner-tool-permissions.int.test.ts` |
| A tool that emails, publishes, spends or changes who has access is only kept (`assistant_approvals`) and runs on the person's yes; a yes in words is checked on the person's own message | `keepForApproval()` (`src/server/owner-assistant.ts`), `decide_approval` | `src/server/owner-assistant.int.test.ts` ("keeps a change for the owner's yes, and runs exactly that call once approved") |
| The autopilot runs a gated call only as the owner's autonomy level and budgets allow; some tools are never automatic | `autopilotDecision()` (`src/server/autopilot-gate.ts`), `autonomyDecision()` and `NEVER_AUTOMATIC` (`src/lib/autopilot-autonomy.ts`) | `src/lib/autopilot-autonomy.test.ts` ("every gated tool has a place", "never runs what is never automatic") |
| Background work runs in the maker's name, read again each time (`passMembership()`), so a removed member's plans stop | `src/server/autopilot-runner.ts`, `src/server/follow-up-runner.ts` | `src/server/autopilot-runner.int.test.ts` |
| Kaizen Life's MCP (`/api/mcp`) takes only Kaizen Life's client's unexpired tokens for an owner, `aal2` for a platform admin or a store that requires two-step; changes are kept for the owner's approval in the store's admin | `src/server/store-mcp.ts` | `src/server/store-mcp.int.test.ts` |
| Any other AI assistant or app reaches `/api/mcp` only with a token of Kaizena Flow's authorization server (D439): its grant's stores where the person is a member now, each call held to the grant's scopes ∩ the person's role at that moment (`Membership.limit`, `can()`), a grant made without the second step never reaching a store that requires it; under *Read and propose changes* every change waits; an outside assistant's words never decide a kept change, and its turns get no memory, skill, plan or custom app tool | `src/server/store-mcp.ts`, `src/server/oauth.ts`, `OUTSIDE_MANAGER_TOOLS` (`src/lib/manager-tools.ts`) | `src/server/oauth.int.test.ts`, `src/lib/oauth.test.ts` |
| A custom app's tools are offered only to owners, never in an autopilot step; only `read` tools run without a yes; the app's answer is text only, as data | `appToolsFor()`, `callAppTool()` (`src/server/custom-apps.ts`) | `src/lib/custom-apps.test.ts`, `src/server/custom-apps.int.test.ts` |
| Web pages the manager reads go through `safeFetch()`; searches only to the configured service's one host | `src/server/research.ts`, `searchHostOk()` (`src/lib/web-search.ts`) | `src/lib/research.test.ts`, `src/server/research.int.test.ts` |
| Memory learned from a turn refuses anything with an `@`, a long number or a password, and the prompt forbids customers' personal details (names are not refused by code) | `readLearned()` (`src/server/assistant-memory.ts`) | `src/server/ai-manager.int.test.ts` (learning and fading); **no test of the refusal itself** |

### 2.8 Inbound calls from services

Attacker: anyone posting to a webhook address.

| Caller | Control | Held by |
|---|---|---|
| Stripe (Connect, account notifications, billing; legacy per-store keys) | `constructEvent()` / `parseEventNotification()` with per-mode secrets kept encrypted in `platform_webhooks` (`getPlatformWebhookSecret()`, `src/server/connect.ts`); handlers idempotent; a reconnect makes the new endpoints first and retires the old ones only after their secrets are saved (D815); the endpoints' addresses follow the site's own (`keepStripeWebhooksCurrent()` in the five-minute dispatcher, D406: until 29 October they pointed at the old domain, which answers 308, and Stripe follows no redirect, so no event arrived) | `src/server/checkout.int.test.ts` ("refuses an event with a wrong signature", "refuses bad signatures"), `billing.int.test.ts`, `stripe-endpoints.int.test.ts`; the `webhooks` live drill checks production (D406) |
| Mollie | The body names only a payment id; the payment is always fetched from Mollie with the store's token before anything changes (`handleMollieWebhook()`, `src/server/payment-providers/mollie.ts`) | `src/server/mollie.int.test.ts` |
| Resend (delivery events, inbound support email) | svix signature with `RESEND_WEBHOOK_SECRET`; off (503) without it (`src/app/api/resend/webhook/route.ts`, `verifyEmailEvent()`) | `src/server/email-events.int.test.ts`, `support-inbound.int.test.ts` |
| Amazon SES (marketing email events, D872) | SNS message signature checked against SNS's certificate (HTTPS on `sns.<region>.amazonaws.com`), the topic must be `AWS_SES_EVENTS_TOPIC_ARN`, at most an hour old; off (503) without it (`src/app/api/ses/events/route.ts`, `verifySns()`) | `src/server/ses.test.ts` |
| Vercel log drain | HMAC with `USAGE_DRAIN_SECRET`, constant-time compare; keeps no IP, user agent, path or query (`src/app/api/usage/drain/route.ts`, `src/lib/usage-drain.ts`) | `src/lib/usage-drain.test.ts` |
| Scheduled jobs | `Bearer` `CRON_SECRET` or the Vault secret `kaizen_cron_secret`, constant-time compare (`src/server/cron-auth.ts`) | `src/server/cron-routes.scan.test.ts` (every cron route runs inside `trackedRoute()`); `src/app/api/cron/subscription-reminders/route.test.ts` checks that route asks `cronAuthorised()` first; no test of the comparison itself |
| Carriers | **No inbound webhook**: tracking is polled (`pollTracking()`) and labels fetched from the carriers' own hosts only | `src/lib/bring.test.ts` and the other carriers' unit tests |

### 2.9 Outbound: interfaces the platform opens to others

| Interface | Who holds the key | Controls | Held by |
|---|---|---|---|
| Owners' webhook endpoints (D354) | the owner sets an https address | address checked at save (`checkEndpointUrl()`, `hostProblem()`), sent through `safeFetch()` with no redirect, HMAC-SHA256 over timestamp and body, address and secret encrypted (`src/server/webhook-endpoints.ts`, `src/lib/webhook-signature.ts`) | `src/lib/webhook-signature.test.ts`, `src/server/webhook-endpoints.int.test.ts` |
| Admin API (D355) | the owner's token | see 2.4 | as 2.4 |
| Storefront API (D362) | a public per-store token (it is meant to sit in a browser) | answers only what a visitor of the token's market sees, never an order or a price of its own (`asStorefront()`, `storefrontProblem()`); 404 for a private or closed store; budget `storefront` | `src/lib/storefront-api.test.ts`, `src/server/storefront-api.int.test.ts` |
| Shopping agents' MCP (D353) | none (public) | answers only while `agentProblem()` finds nothing, from the storefront's own reads; hands over a cart, orders and pays nothing, keeps nothing of a person; budget `agent` (`src/server/shopping-agents.ts`) | `src/lib/shopping-agents.test.ts`, `src/server/shopping-agents.int.test.ts` |
| Owners' MCP apps (D363) | the owner's endpoint and token, encrypted | see 2.7 | as 2.7 |
| WordPress API (D169) | a site approved by the owner; tokens kept as hashes | `asPlugin()` reads the account's membership on every call; read-only, what a shopper sees (`src/server/wordpress-route.ts`, `src/server/wordpress.ts`, `readApproval()` in `src/lib/wordpress.ts`) | `src/lib/wordpress.test.ts`, `src/server/wordpress.int.test.ts` |
| Kaizena Flow's authorization server and the open owner MCP (D439) | a person's grant to a client: their stores, scopes and level, chosen on the consent screen | clients from a metadata document fetched only through `safeFetch()` (HTTPS, 5 s, 64 KB, no redirect) or registered public-only; exact redirect URIs (a loopback's port aside), nothing sent to an unchecked one; PKCE S256 only, `state` required, `iss` returned (RFC 9207); a code 60 s and once, an access token an hour and bound to its resource, refresh tokens rotated with reuse ending the family, all kept as SHA-256; the consent screen never framed (`frame-ancestors 'none'`) and a server action (origin checked); revocation, *Disconnect*, an owner's *Cut off* and *Block* end grants at once; every decision and call audited with the client, never a token (`src/lib/oauth.ts`, `src/server/oauth.ts`, `src/server/oauth-clients.ts`) | `src/lib/oauth.test.ts`, `src/server/oauth.int.test.ts`, `e2e/signed-in/oauth-consent.spec.ts` |
| Kaizen Life's MCP (D96) and the owner's link to Kaizen Life | Kaizen Life's OAuth client; the owner's tokens encrypted in `kaizen_life_links` | see 2.7; `src/server/kaizen-life-link.ts` | `src/server/store-mcp.int.test.ts`, `src/server/kaizen-life-link.int.test.ts` |
| AI providers | Kaizena Flow's key or the store's own, encrypted in `ai_providers` | `aiFor()` (`src/server/ai.ts`); every call metered (`metered()`); a store's own provider only at a public https address | `src/server/ai.int.test.ts`, `ai-usage.int.test.ts` |
| Web push (D361) | VAPID keys in the environment | only to a push service's host (`isPushEndpoint()`, `src/lib/push.ts`), no customer data in a push | `src/lib/push.test.ts` |

### 2.10 Notices of illegal content (`/report`, D411)

Attacker: anyone, with no account: a sender who floods the form, uses its receipt to mail a stranger, writes instructions for the AI
that reads notices, or reports a competitor's listing to have it taken down; and a listing's own words, which the AI screening reads.

| Control | Where | Held by |
|---|---|---|
| The form is budgeted per visitor (5 an hour) and for the site (30 an hour), failing closed, and sends at most three receipts a day to one address | `takeBudget(null, "report", …)` (`src/app/(platform)/report/actions.ts`), `FAIL_CLOSED`, `RECEIPTS_A_DAY` (`src/server/content-reports.ts`) | `src/server/content-reports.int.test.ts`, `budget-fail-closed.test.ts` |
| What a notice holds is checked by its schema and the table's checks (address, reasons, good-faith statement); the address must be one Kaizena Flow hosts to be matched to a listing, and is never fetched | `reportInput()` (`src/lib/content-reports.ts`), `commerce.content_reports` | `src/lib/content-reports.test.ts`, `content-reports.int.test.ts` |
| The AI reads a notice and a listing as data: `UNTRUSTED_TEXT` in its prompts, its answer kept only in its checked shape, drawn as text | `src/lib/content-moderation.ts` (`parseReading()`), `src/server/content-moderation.ts` | `src/lib/content-moderation.test.ts`, `prompt-safety.scan.test.ts` |
| The AI never decides: a platform admin presses Decide with a reason on every notice and flag; restricting is done by hand where the content lives; each decision is in the audit log | `/admin/platform/reports`, `decideContentReport()` | `content-reports.int.test.ts` |
| The sender is never named to the store; their name and address are blanked 12 months after the decision | `platform.content_report_restricted`, retention rule `content_report_senders` | `content-reports.int.test.ts`, `src/lib/retention.test.ts` |

### 2.11 Every area of `/api`, and what stands at its door

Each top-level folder of `src/app/api` is named here with the check a request meets first; `src/lib/security-routes.scan.test.ts` fails
a new folder that is not (PSI SEC-01). Outside `/api`, the authorization server (D439) has `/oauth/authorize`, which only sends the request
on to the consent page `/admin/oauth/authorize` (the admin's gate, never framed), and `/.well-known/oauth-authorization-server` and
`/.well-known/oauth-protected-resource` (`…/api/mcp`), public metadata with no data. Pages and server actions are held by the boundaries above (the admin's by its gate and roles,
2.4 and 2.5; the notice form by 2.10).

| Route | Who calls it | First check |
|---|---|---|
| `/api/ab` | a visitor's browser (A/B test assignment, D148) | `sameSite()`, budget `ab` |
| `/api/admin` | an owner's tools (the Admin API, D355), and apps in design tools (the Figma plugin, D898 F1) | a scoped token (`apiCaller()`), budget, idempotency keys (2.9); any origin may call it, as only the `Authorization` header is read, never a cookie; `v1/openapi.json` is the public contract (D438), no data |
| `/api/admin-use` | a store owner's own browser, after their choice (D895 phase 3b) | `sameSite()`, signed in, the switch open, their choice read again, owners only, screens on the allow-list (`admin-screens.ts`); `heat`: totals per screen key and day, no person; `rec`: a segment, recordings chosen, scrubbed of every word and address before it is stored (`admin-replay-scrub.ts`) |
| `/api/ads` | a visitor's browser (ad click ids, D303) | `sameSite()` |
| `/api/auth` | a shopper signing in with Google (D375) | `sameSite()`, Google's signed answer and a state cookie |
| `/api/blog` | a visitor commenting (D341) | `sameSite()`; a comment has a status (pending, approved, rejected, spam) the owner moderates |
| `/api/calendar` | another calendar reading a room's or item's bookings (D67) | the feed's secret token (`calendarForToken()`) |
| `/api/chat` | a visitor's chat and support (D81, D216) | `sameSite()`, turns counted before any model call (2.6) |
| `/api/consent` | a visitor's cookie choice (D58) | budget `consent` |
| `/api/courses` | a signed-in learner marking a lesson done (D995) | `sameSite()`; the store's signed-in customer only, in a published course they may take (its gate read again, `markLesson()`); the way back a path of the site itself, read as a browser reads it and joined to the route's own origin (`lessonReturn()`), never another host |
| `/api/cron` | Supabase's scheduler (pg_cron); Vercel's cron calls only the watcher, `/api/cron/watchdog` | `cronAuthorised()` (the cron secret), each run kept (`trackedRoute()`) |
| `/api/csp-report` | browsers reporting the Report-Only policy (D389) | budget, counted as log lines only |
| `/api/docs` | a reader of the docs answering *Was this page helpful?* (D442); anyone searching the docs, a reader's dialog counting a search that found nothing, a docs page counting its read (D443) | feedback: `sameSite()`, budget `docs_feedback`, a known page only; a sentence added only by the answer's id within the hour, cleaned as a shopper's text, nothing about the reader kept. Search (`GET /api/docs/search`): public reads of the public docs, no same-site rule, budget `docs_search` per hashed address and for the site, failing closed (each search may embed its words with the platform's AI). Misses and reads (POST): `sameSite()`, budgets `docs_miss` and `docs_read`, a miss's words only as `missQuery()` keeps them, a read only of a known page, each once an hour a reader, nothing about the reader kept. The AI guide (`/api/docs/guide`, D444): its profile (GET) is public; a reader's message (POST) is `sameSite()`, budget `docs_guide` failing closed, then the chat's own limits (`takeChatTurn()` under `guide:`) before any model call; tokens, keys and passwords taken out before the message is kept or sent; tools over the public docs and contracts only, never a store's data; an admin page only for a signed-in session and only by the admin map, the store chosen by code; answers drawn as text |
| `/api/domains` | a visitor or owner searching domain names (D315) | a limit per store and per visitor's hashed address (`domain-search.ts`) |
| `/api/email-picture` | a mail program showing a picture in a support email (D332) | the address's signature (`emailPictureSignatureOk()`, as Gravatar's): only pictures Kaizena Flow put in an email, at its widths, at most 8 MB in |
| `/api/feeds` | ad platforms reading product feeds (D302) | the feed's token, compared by hash; budget |
| `/api/fonts` | browsers loading fonts (D59) | public reads of the platform's own font files, nothing written |
| `/api/forms` | a visitor sending a form (D93) | `sameSite()`, the visitor's own key |
| `/api/gravatar` | the admin's pictures (D97) | only hashes Kaizena Flow signed (HMAC); fetched from Gravatar's fixed host |
| `/api/guide` | a signed-in person's own admin (Guide, D909) | signed in; a store's member (`checkMemberAny()`) or the platform's team (`platformRoleOf()`); POST `sameSite()`; only the person's own record, events checked by `guideEventOf()`, keys of places and moments only |
| `/api/health` | the deploy check and monitors | public; names no host or connection mode |
| `/api/instagram` | visitors' browsers loading an Instagram feed's pictures (D560) | public reads of an owner's kept posts only, by the post's id; fetched only from Instagram's picture hosts (`isInstagramPicture()`), images only, at most 8 MB; nothing of the visitor is sent to Meta |
| `/api/integrations` | an owner connecting Slack, Mollie, Fiken, eBay or Instagram (D101, D292, D460, D555, D560); eBay and Fiken return with a state cookie signed by the server and checked against the owner signed in | a signed-in account with the owner's role (`requireAccount()`, `checkOwnerRole()`) |
| `/api/kaizen-life` | Kaizen Life's server: `v1/{link,unlink,status,work-summary}` (the account link and the Work summary, D511) | a JWT signed with Kaizen Life's ES256 key (`checkLinkRequest()`: issuer, audience, this door, this body's SHA-256, 60 seconds), its `jti` taken once; everything refused with no keys set; budget `life_link` per door and `life_summary` per account; a `link` by email names only an account that has signed in |
| `/api/marketing` | a press on a broadcast's link (D297) | the target looked up in the broadcast's own content (no open redirect); nothing of the person kept |
| `/api/mcp` | an AI assistant or app working for a person (the store's MCP server) | a bearer token: Kaizena Flow's own (`kfa_`, bound to `/api/mcp`, its grant's scopes ∩ the person's role now) or Kaizen Life's; a missing scope is a 403 challenge; budget `mcp` per grant and store, ten calls a batch, 100 KB a body (2.7, 2.9); `catalogue.json` is the public tool catalogue (D438), no store's data |
| `/api/mollie` | Mollie's webhook | the payment re-fetched from Mollie, never the body believed (2.8) |
| `/api/oauth` | MCP clients and apps (Kaizena Flow's authorization server, D439): token, revocation, registration | the client named by its id (public, held by PKCE) or its secret (`client_secret_basic`, compared in constant time); codes and tokens found only by their SHA-256; budget `oauth` per address (an IPv6 one by its /64) for every request, and `oauth_token` per client only for a request whose secret, code, refresh token or own token proved good, registration `oauth_register` ten an hour, failing closed; a site-wide bucket counts only asks within the caller's own (2.9) |
| `/api/page-comments` | comments on a page (D975): the team in the page builder, and a client through a page's preview link (`/review`) | `sameSite()`; the team: a signed-in member whose role sees the kind of page, changing it to resolve or delete (`commentAccess()`), Kaizena Flow's own pages its platform team's `website` area; a client: the link's token in the body (`previewLinkOf()`, only that link's comments), budget `review_comment` and a cap per link |
| `/api/platform` | the admin's live-site editing (edit pass, page CSS); Kaizena Flow's own read-only API at `/api/platform/v1` (D518) | editing: a signed-in account and its assurance (`getAccount()`, `getAssurance()`); `v1`: a `kfp_` token of a platform owner's, its scopes and the request budget (`platformApiCaller()`) |
| `/api/plugin` | a design tool's app signing in to a store (the Figma plugin, D898 F1) | budgets `plugin_sign_in` and `plugin_poll`; the secret only the app holds (kept as its SHA-256), the owner's approval in the admin (`sameSite()`, owners only), ten minutes, the token handed over once |
| `/api/private` | a visitor unlocking a private store (D339) | `sameSite()`, budget `unlock` failing closed |
| `/api/product-question` | a visitor asking about a product (D431) | `sameSite()`, the visitor's own key and the part's day (D93's limits); the copy's addresses read from the published layout, never the browser |
| `/api/quotes` | a visitor asking for a quote (D431) | `sameSite()`, the visitor's own key, a store's day; the cart's lines read from the cart itself |
| `/api/recommendations` | a visitor's browser (D139) | `sameSite()`, a request budget, a private store's lock |
| `/api/resend` | Resend's events and inbound mail | Svix signature (2.8) |
| `/api/ses` | Amazon SES's events about marketing email, through SNS (D872) | SNS's signature with its own certificate, only from `AWS_SES_EVENTS_TOPIC_ARN`, within the hour; off (503) without it |
| `/api/reviews` | visitors reading more reviews and their pictures (D301) | the reviews feature on and the store open; a picture only of a published review, not hidden |
| `/api/shop` | a shopper back from Google sign-in (D375); a page's product tiles (D557) and a Christmas calendar's open doors (D928) | the sign-in's own state; tiles and calendar: `sameSite()`, a private store's lock, the shop on, nothing cached; the calendar is read from the published page by its id and the block's, so no door answers before its day in the store's time zone |
| `/api/shopify` | Shopify: the owner back from approving Kaizena Flow's read-only app, its webhooks, and a merchant opening the app (D445) | the callback: the sealed state cookie, Shopify's HMAC over the query, an anchored `myshopify.com` name and the same owner signed in, before the code is spent; webhooks: Shopify's HMAC over the raw body (401 without); the app's own address only redirects to `/admin` |
| `/api/woocommerce` | WooCommerce: the read-only key the owner approved on his own site, posted by WooCommerce's server (D446) | the sealed note it carries (`user_id`: store, owner, site, 60 minutes, signed here), the owner checked again from it (`passMembership()`), a key in WooCommerce's shape that is read-only (`read_write` refused), tried once against the site through `safeFetch()` before it is kept encrypted; a body over 20 KB refused. `/mover`: our WordPress plugin's secret, posted by the owner's site after he pressed Allow (D446 step 2): the sealed note it carried (store, owner, site, 60 minutes), the owner checked again, the shop still connected at that site, the secret in the plugin's shape and tried with one signed call before it is kept encrypted; a body over 10 KB refused |
| `/api/sms` | 46elks posting a store's incoming texts (a STOP reply) and its marketing texts' delivery reports (D565) | the store's inbound key in the address (32 random bytes, given only to 46elks with each text and on the store's number), budget `sms`; 46elks signs nothing, so a reply only stops a number of that store and a report only changes the state of that store's own sent message |
| `/api/stock-requests` | a visitor asking to hear when an item is back (D298) | `sameSite()`; a confirmation email before anything is sent |
| `/api/storefront` | a headless front end (the storefront API, D362) | a storefront token of the store (`asStorefront()`), budget per token (2.9); `v1/openapi.json` is the public contract, no data |
| `/api/supply` | a drop-shipping supplier's own system (the supplier API, D553) | a supplier key (`supplierByKey()`: `kzsp_`, only its SHA-256 kept, made and revoked by the owner), budget `supply` per supplier; a key sees only its supplier's open orders, lines and variants |
| `/api/stripe` | Stripe's webhooks | `constructEvent()` signature (2.8) |
| `/api/tv` | a TV or a link showing a store's board (D1014) or Kaizena Flow's (D1017) | `start`: `sameSite()`, `tv_start` per address; a 256-bit secret in an httpOnly strict cookie on `/api/tv`, a 10-minute code, only SHA-256s kept; `board`: the cookie's TV (`tv_connect`, fail closed), a link's 256-bit token in `x-tv-link`, never a URL (D1020), or a signed-in view (`?store=`, `?platform`); figures only, no person |
| `/api/ucp` | shopping agents (D353) | budget; read-only tools, a cart handed to the store's own checkout (2.9); `catalogue.json` is the public tool catalogue (D438) |
| `/api/unlock` | a reader opening a locked page, or a course (D995), with their email (D974); buying a page's or a course's pass (D981, D998) and coming back after paying (D994) | `sameSite()`; the lock read from the owner's published page, or the store's published course; the pass sold is the one that lock names, at the market's price; the store's sign-in code and its limits (five an hour, five tries, ten minutes); 4 KB a body; back after paying only with the order's own payment reference |
| `/api/unsubscribe` | a person leaving a list | the email's own token |
| `/api/usage` | Vercel's usage drain | the drain's secret, compared in constant time (2.8) |
| `/api/visit` | a visitor's browser (counted visits, speed, D152, D336) | `sameSite()`; counts only, no person |
| `/api/signals` | a visitor's browser after consent (heatmaps and recordings, D656) | `sameSite()`, the store's own page, consent read again, a day's cap; `heat`: totals per page and day, no person; `rec`: a recording's segment, also the platform's hold, the plan's monthly limit and a budget that fails closed; `forget`: deletes the recordings a browser names, no consent needed |
| `/api/webhooks` | anyone building a webhook receiver (D438) | none: `v1/topics.json` is the public catalogue of topics, payload shapes and signature steps, generated from code, no store's data |
| `/api/wordpress` | the WordPress plugin (D169) | the plugin's token for its store (`asPlugin()`, 2.9) |

## 3. Data that leaves for good

Some things, once out, cannot be called back: a broadcast sent, a webhook delivered, an Admin API read, a CSV downloaded, a prompt
sent to a provider. The controls are the gates in 2.7 (sending and spending wait for a person), owner-only tokens and exports (2.4),
erasure that refuses personal fields in files (`removePersonalExports()`, `src/server/data-jobs.ts`), and providers listed in
`docs/residency-register.md` before they touch production data (D10). The register is behind the code today (section 6).

## 4. Secrets: what each one opens

| Secret | Where | What it opens | Notes |
|---|---|---|---|
| `DATABASE_URL` (and `READ_DATABASE_URL` when set) | Vercel | everything in `commerce`, bypassing every control above | the highest-value secret |
| `SETTINGS_ENCRYPTION_KEY` | Vercel | decrypts every secret in the database (`src/lib/secret-box.ts`: AES-256-GCM, format `v2.<kid>.<iv>.<tag>.<ciphertext>`, the key id naming the key; older secrets `v1.…`); keys HMACs and signatures derived per use: sign-in buckets, edit passes, unlock passes, visit hashes, signup and comment buckets, the avatar proxy, and recovery and gift card codes until their own keys are set | rotated by `docs/runbooks/key-rotation.md` (D410): the old key kept as `SETTINGS_ENCRYPTION_KEY_PREVIOUS` while the dispatcher moves every secret |
| `GIFT_CARD_HASH_KEY`, `RECOVERY_CODE_HASH_KEY` | Vercel | finding a gift card or a recovery code by what a person typed (the codes are kept only as these HMACs) | never rotated with the settings key; `scripts/hash-keys.mjs` prints today's values once |
| `SUPABASE_SECRET_KEY` | Vercel | Supabase admin API and Storage (`src/server/supabase-admin.ts`, `media.ts`, `invoice-storage.ts`, `data-job-store.ts`, `review-picture-store.ts`) | private buckets |
| `STRIPE_SECRET_KEY_{TEST,LIVE}` | Vercel | Kaizena Flow's Stripe platform account, and through Connect every store's payments | |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | Vercel | sending email as every store; trusting delivery and inbound events | |
| `CRON_SECRET`, Vault `kaizen_cron_secret` | Vercel, Supabase Vault | running any scheduled job at will | |
| `MOLLIE_CLIENT_SECRET`, `SLACK_CLIENT_SECRET`, `KAIZEN_LIFE_OAUTH_CLIENT_SECRET` | Vercel | the OAuth apps | the tokens they got are in the database, encrypted |
| `VERCEL_API_TOKEN`, `VERCEL_DEPLOY_HOOK_URL` | Vercel | domains and deploys of the project (`src/server/vercel.ts`) | |
| `DOMAIN_CONNECT_PRIVATE_KEY`, `VAPID_PRIVATE_KEY`, `USAGE_DRAIN_SECRET` | Vercel | Domain Connect signatures, push, the drain | |
| `AZURE_SPEECH_KEY` (D1001) | Vercel | reading text aloud on the platform's Azure Speech resource, at its cost | only lessons' words are sent with it |
| `RECOMMAND_API_KEY_ID`, `RECOMMAND_API_SECRET` (D1042) | Vercel | sending e-invoices as any company registered in Kaizena Flow's Recommand team | only invoices and credit notes to buyers who receive e-invoices are sent with it |

No secret is in the repository (PSI SEC-06: HEAD and history scanned; `.env*` ignored except `.env.example`, which holds only public
values). `sendEmail()` keeps codes out of the log (`secrets`, `src/server/email.ts`). Tokens handed out are kept as hashes only and
shown once (Admin API, WordPress, preview, support, invitation and hand-off links); the storefront API's tokens are public by design and kept
as they are (`storefront_tokens.token`).

## 5. Logs and what they can tell after the fact

| Source | Holds | Kept |
|---|---|---|
| `commerce.audit_log` | who (account, `acted_by`), store, action, area, target id; sign-ins, two-step events, break-glass use, API token use, exports | 24 months (`pruneAuditLog()`) |
| `commerce.email_messages` | every email sent, with address and body, and Resend's delivery events | bodies 12 months, then blanked |
| `commerce.ai_usage` | every model call: store, feature, account, tokens, cost; never the text | 400 days |
| `commerce.cron_jobs` | each job's last run, last success and last error (one row a job, not a history) | overwritten by the next run (`src/server/cron-runs.ts`) |
| Vercel runtime logs (`log()` lines: ids and counts only, `src/server/log.ts`) | errors and events | Vercel's plan; **not recorded here** |
| Supabase logs (Auth, Postgres, API) | sign-ins, failed queries, Data API calls | Supabase's plan; **not recorded here** |
| The usage drain | counts per store and day only | it cannot say who or what |

Since 1 November 2026 (PSI SEC-11) the audit log also holds failed password sign-ins (`account.sign_in_failed`) and pauses
(`account.sign_in_locked`) under the address's keyed hash, never the address or an account, and a member refused a permission
(`staff.permission_refused`, at most one per member and keys every ten minutes) in the store's activity log.

## 6. Known gaps, and what would close each

From the audit (24 October) and its re-scores (28 and 31 October); refreshed 1 November 2026.

| Gap | Risk | What would close it |
|---|---|---|
| ~~No key id and no rotation for `SETTINGS_ENCRYPTION_KEY` (SEC-06)~~ Closed 30 October 2026 (D410): secrets name their key (`v2.<kid>.…`), the server reads with the current and `SETTINGS_ENCRYPTION_KEY_PREVIOUS`, the dispatcher moves every secret to the current key (`reencryptSecrets()`), gift card and recovery code hashes take keys of their own (`GIFT_CARD_HASH_KEY`, `RECOVERY_CODE_HASH_KEY`), and `docs/runbooks/key-rotation.md` is the procedure. Still the owner's: setting the two hash keys once (step one of the runbook) | — | the runbook's first step |
| **Script CSP enforced only on the pay routes**, with `'unsafe-inline'` (SEC-05); every other page sends `frame-ancestors` enforced and a site-wide script policy as Report-Only (D389) | an injected script runs anywhere else | the owner's decision (`docs/audits/psi-followups.md`, SEC-05): SRI cannot cover Next.js's per-request inline scripts, so enforcing it on `/admin` means a dynamic admin with a nonce |
| ~~No `Permissions-Policy`; storefront and platform pages may be framed (SEC-07)~~ Closed 30 October 2026: `Permissions-Policy` on every response (`SITE_HEADERS`) and `frame-ancestors 'self'` on every path (`adminFrameHeaders()`, `src/lib/csp.ts`). Still open: HSTS is Vercel's default without `includeSubDomains` | a subdomain reached over plain HTTP | the owner confirms every subdomain serves HTTPS, then the header |
| ~~`requireToolPermission()` treats a missing `holder` as an owner (SEC-03)~~ Closed 1 November 2026: `holder` is required and `heldBy()` refuses a context without a role (`owner-tool-permissions.int.test.ts`) | — | — |
| ~~No check that `commerce` keeps no grants to the API roles (SEC-03)~~ Closed 30 October 2026: the live drill `database_door` (D406, `src/server/live-drills.ts`) reads, on the production database, that `anon` and `authenticated` have no use of `commerce`, no table grant and no default grant; it passed on its first run. Without schema use, an exposed schema serves nothing. Since 1 November 2026 it runs daily as the job `daily.database-door`, failing on the platform home while the door is open | — | — |
| ~~`takeBudget()` and the sign-in limit fail open on a database error (SEC-10)~~ Closed 30 October 2026: the private store's password (`unlock`, `FAIL_CLOSED` in `src/server/request-budget.ts`) and the admin's password sign-in (`signInLocked()`) refuse when the count fails (`budget-fail-closed.test.ts`); other budgets still allow, as an answer matters more there | — | — |
| ~~Failed sign-ins and permission denials not in the audit log (SEC-11)~~ Closed 1 November 2026 (section 5) | — | — |
| ~~`sql.raw` sites checked by hand, none held by a test (SEC-04)~~ Closed 1 November 2026: `src/lib/sql-raw.scan.test.ts` lists the 99 uses in 37 files with where each one's text comes from; a new one fails | — | — |
| ~~The agent safety eval's recording is not in the repository (SEC-12)~~ Closed 30 October 2026: the live run passed 14 of 14 on the platform's model once tool results were framed as data and text addressed to an AI was taken out of them (`toolData()`, `withoutInstructions()`); its recording is `src/data/agent-eval-recording.json`, replayed by CI; recorded again 2 November 2026 with the DSA and Dream Factory cases, 17 of 17 | — | a new live run with every prompt change |
| ~~`/api/health` names the database host and connection mode to anyone~~ Closed 30 October 2026: the public answer carries neither (`src/lib/health.ts`, its test) | — | — |
| No list of who holds production access, or their two-step (SEC-09); PITR off, Storage not backed up (`docs/runbooks/restore.md`) | an unknown person can reach everything; files lost for good | the list, and the daily bucket copy |
| A platform account can be disabled only by SQL (`accounts.disabled_at`; no screen sets it) | slower containment | a platform action that disables an account and signs it out |
| ~~The `audit` job in CI reports and never blocks; no Dependabot (SEC-08)~~ Closed 1 November 2026: the job is in `release`'s `needs` (a push with a migration waits for it; one without still deploys at once, D5) and `.github/dependabot.yml` proposes updates weekly | — | — |
| No passkeys | phishing of a password and TOTP | WebAuthn for platform admins first |
| The platform's AI is direct OpenAI in the US, and OpenAI's DPA was not verified (PSI REG-06). Updated 30 October 2026: `docs/residency-register.md` matches the code and production; Supabase's, Vercel's and Resend's DPAs bind by their terms (each page read); Brave Search, Resend's inbound mail, Google and the stores' own connections are listed | personal data processed in the US without a verified agreement | the owner makes an EU-residency OpenAI project and sets its key at Platform → AI, and confirms OpenAI's DPA in its dashboard |
| A reader that asked `payments.test_mode` for a Stripe payment's mode (always false: its mode is its account's) sent test purchases to ad platforms as real (fixed 29 October, `testPayment()`); closing a store and switching off selling abroad still count test orders as obligations, on the safe side | test data treated as real money | a new reader goes through `testPayment()` (`src/server/payment-mode-sql.ts`); a scan test for the pattern is still to write |
