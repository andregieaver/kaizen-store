> **Draft for the owner to check, 10 December 2026. Not legal advice.**

# Evidence for the three drafts

This file backs `privacy.md`, `terms.md` and `accessibility.md` in this folder, which `../legal.test.ts` builds into the drafts of `/privacy`, `/terms` and `/accessibility`. For each factual claim it gives the code or the production query that proves it. The list "For the owner to decide" is at the end.

## How to read the paths

1. **Life:** a path with no prefix is in the Kaizena Life app repository, `/home/user/lifesaver-app`. The checkout was taken on 10 December 2026; the latest commit is `666ec46`.
2. **Flow:** a path that starts `Flow:` is in Kaizena Flow's repository, `/home/user/kaizen-store`, the platform that runs kaizenalife.com.
3. **Query:** a SELECT run read-only against production. Unless it says otherwise, it ran against Kaizena Flow's database, Supabase project `ybsozesfuxuitoacntfo`. Store `066b3dce-44cb-42cd-a828-319341212c27` is kaizenalife.com.
4. **Life DB:** a SELECT run read-only against the app's own Supabase project, "lifesaver-app" (`ugljipgbugzilpfmeprc`, eu-west-1). Only counts and settings flags were read, no personal data.
5. **Env:** names of the app's production environment variables, listed through Vercel with values hidden (project `prj_cXyQn59ashmWEgmyInsMWIshJXpJ`). No value was decrypted or read. "Set" means only that the variable exists.

## 1. The live pages (what was compared)

| Page | Query | What the live page says today |
|---|---|---|
| Privacy, `/privacy` | `select slug, title, published_at, updated_at, content from commerce.pages where store_id = '066b…' and slug = 'privacy'` | Last updated 9 November 2026. Names "HumanWeb AS" as controller. Lists HeyGen, Fish Audio, RevenueCat, Apple and Google billing, a website chat, and GTM, GA, Meta and Clarity "on our marketing website only". Says health data is processed only with explicit consent. |
| Terms, `/terms` | same, `slug = 'terms'` | Dated 18 May 2026. No seller name or address. Billing through Apple In-App Purchase, Google Play and Stripe. No withdrawal, trial, renewal or disputes sections. Service "as is, without warranties". |
| Accessibility, `/accessibility` | same, `slug = 'accessibility'` | Dated 24 October 2026. "HumanWeb AS". Claims WCAG 2.2 AA partial conformance for website and app together, and "automated checks show no violations as of October 2026". Lists four app limitations. Answers within 10 working days. Names uutilsynet. |
| Account deletion | same, `slug = 'account-deletion'` | Settings, General, type DELETE, 30 days. Correct (see 2.20). Not changed. |
| Cookie policy | same, `slug = 'cookie-policy'` | Holds the cookie list and has the `cookies` role. Linked from the draft privacy policy. |
| Page roles | `select r.role, p.slug, p.published_at from commerce.page_roles r join commerce.pages p on p.id = r.page_id where r.store_id = '066b…'` | After the switch of 10 December the `privacy` and `terms` roles pointed at `privacy-policy` and `terms-and-conditions`, which it had taken off. Fixed that day: they point at the live `/privacy` and `/terms` (`store.legal_role_changed`); no order came in between. No `withdrawal-information` or `accessibility` role. |
| Translations | `select p.slug, t.locale from commerce.page_translations t join commerce.pages p on p.id = t.page_id where p.store_id = '066b…'` | Privacy, terms and accessibility have nb-NO and sv-SE translations of the old texts. |

Why the roles matter: Flow lists only published pages that hold a role as the store's legal links, and the checkout's terms link comes from the `terms` role (Flow: `src/server/legal-links.ts`; Flow: `docs/rules/admin/commerce.md` 170–181). While the roles were on unpublished pages (about 50 minutes on 10 December), the checkout linked no terms.

## 2. Privacy policy

### Who and where

| # | Claim in the draft | Evidence |
|---|---|---|
| 2.1 | Controller is Human Web André Giæver, org. no. 915429777, Ekebergveien 255b, 1166 Oslo; email support@kaizenalife.com | The task's instruction. Query: `select legal_name, org_number from commerce.stores where id = '066b…'` gives "Human Web André Giæver", 915429777. |
| 2.2 | The website runs on Kaizena Flow, which we also operate | Kaizena Flow's data processing agreement and privacy page on kaizenaflow.com name the operator "KaizenaLabs, organisation number 915429777", Ekebergveien 255b: the same organisation number. |
| 2.3 | The app's database and sign-in are in Ireland | Supabase `list_projects`: "lifesaver-app", region eu-west-1. |
| 2.4 | The app's server functions run in Dublin | `vercel.json` line 4: `"regions": ["dub1"]`. |
| 2.5 | Kaizena Flow uses Vercel (Dublin), Supabase (Ireland), Resend, and OpenAI only for AI features | Flow: `CLAUDE.md`, "Stack" (Supabase eu-west-1, functions pinned to `dub1`); the sub-processor list in Kaizena Flow's data processing agreement (Vercel, Supabase, Resend, OpenAI, Stripe). The kaizenalife.com store has no chat agent: query `select chat_agents from commerce.stores where id = '066b…'` gives null. |

### Data collected (section 3)

| # | Claim | Evidence |
|---|---|---|
| 2.6 | Sign in with email, Google or Kaizena Flow | `components/auth/auth-form.tsx` 178, 359, 368. There is no Apple button in the form. |
| 2.7 | Families: adults, roles, children by name with an optional birthday and a colour; visible to every adult | `lib/family/colors.ts` 3 (colour stored on `space_memberships` and `contacts`); `docs/compliance/data-map.md` (family rows). |
| 2.8 | Vault: encrypted; no card security code stored | `server/services/vault.ts` 15 (encrypted before it reaches Postgres), 118 and 152 (card number encrypted), 153–156 (no CVV, PCI DSS 3.3.2). |
| 2.9 | Location rounded to about 100 m; only the latest position; at most 12 hours | `supabase/migrations/20261124101241_commute.sql` 18–27 (latest position only, rounded, one row per person); `lib/calendar/commute.ts` 20 (`BACKGROUND_POSITION_MS = 12 * 60 * 60_000`); `server/services/commute.ts` 264–268 (older positions deleted); `server/actions/commute.ts` 78 and 167 (deleted when sharing goes off); `docs/compliance/retention-schedule.md` 57. |
| 2.10 | Purchases: the app receives the plan, its status and the period end | `docs/billing-kaizena-flow.md` 36–44; `lib/billing/kaizena-flow-billing.ts` 122–131. |
| 2.11 | Website visitors: visit count with no cookie and no IP, a visitor code that changes daily | Flow: `docs/rules/admin/marketing.md` around line 24. Query: `select visit_counting, heatmaps, recordings from commerce.stores where id = '066b…'` gives true, true, true; `select recordings_open from commerce.platform_settings` gives true. |

### Legal bases (section 4)

| # | Claim | Evidence |
|---|---|---|
| 2.12 | Health consent asked before Body, Health, Training and Running, and before a health document upload; withdrawn in Settings | `HealthConsentGate` in `app/app/body/layout.tsx` 2 and in the layouts of `app/app/training`, `app/app/running` and `app/app/health`; `server/actions/health-documents.ts` 33 and 66 (`requireHealthConsent`); `server/actions/health-consent.ts` 34 (`withdrawHealthDataConsent`). |
| 2.13 | Not asked before onboarding, wearable sync or the assistant's health tools (bracketed) | `docs/compliance/data-map.md` 55 ("not wearable sync or the assistant's tools — open point"). Onboarding asks height, weight and sex outside the gated layouts. |
| 2.14 | Collective memory uses patterns from at least 50 people; can be turned off in Settings, AI usage | `server/services/memory-collective.ts` 7 (`COLLECTIVE_MIN_USERS = 50`); `components/settings/ai-memory-card.tsx` 13–24 (the switch); `app/app/settings/ai-usage/page.tsx` 120. |

### AI (section 5)

| # | Claim | Evidence |
|---|---|---|
| 2.15 | Most requests go through OpenRouter to OpenAI's models | `lib/ai/env.ts` (an OpenAI client; `OPENAI_BASE_URL` points it at OpenRouter). Life DB: `select provider, count(*), max(created_at) from ai_usage_events where created_at > now() - interval '90 days' group by 1` gives openrouter 4,673 events (latest 10 Dec 2026) and openai 788 (latest 3 Dec 2026). Models in use: `gpt-5.4-mini`, `gpt-5.6-luna`, `text-embedding-3-small`, all OpenAI. |
| 2.16 | Voice conversations, image creation and voice-note transcription go to OpenAI directly | `app/api/live/session/route.ts` 129 (OpenAI Realtime, `store: false`); `lib/images/chat-image.ts` 28 (`api.openai.com/v1/images/generations`); `app/api/notes/transcribe/route.ts` 92 (`whisper-1`). |
| 2.17 | Some voice requests and outside personas go to our own gateway | `server/services/agent-deep-task.ts` around 52 (voice deep tasks); `server/services/hermes-chat.ts` 556 and 601 (gateway and external personas), 652 (the default path stays in the app, `runAgentLoop`). Env: `HERMES_GATEWAY_URL` set. Life DB: one persona of the gateway or external kind. |
| 2.18 | Memory: read, edit, delete each memory; turn memory off in Settings, AI usage; off stops saving and searching | `server/actions/ai-memory.ts` 19 (preferences), 44 (edit), 65 (delete); `components/assistant/agent-memory-list.tsx`; `app/app/settings/ai-usage/page.tsx` 120; `server/services/agent-memory.ts` 127, 290, 452 (the opt-out checked before writing and searching); `server/services/memory-reflection.ts` 342 (reflection skipped). |
| 2.19 | The summary profile is still given to the assistant while memory is off (bracketed) | `server/services/hermes-chat.ts` 310 calls `getUserMemoryProfile()` with no opt-out check; `server/services/agent-memory.ts` 489 reads `agent_user_profile`. |
| 2.20 | Community AI personas are labelled | `components/community/ai-badge.tsx` 11; used in `components/community/post-card.tsx` 268 and `components/community/conversation-list.tsx` 95. |
| 2.21 | Acting for you: direct requests run; unattended send, publish, spend and delete wait unless allowed; after outside content, always wait | `lib/agent/approval-gate.ts` 65 (allowed unattended by setting), 88–90 (outside content read: always asks), 91 (attended top-level run proceeds), 92 (unattended per settings). Settings: `components/assistant/agent-autonomy-settings.tsx`, shown in `app/app/assistant/settings/page.tsx` 5 and 232. |
| 2.22 | Adult voice mode: 18+, switched on in assistant settings, sent to OH | `lib/oh/config.ts` 20 (`https://api.oh.xyz`); `lib/profile/nsfw.ts` (`resolveNsfwMode`: date of birth 18+ and the switch); `server/actions/profile.ts` 666 (the switch). Env: OH key set. |

### Connected services (section 6)

| # | Claim | Evidence |
|---|---|---|
| 2.23 | Connectable today: Google (Gmail, Calendar, Drive, Photos picker), YouTube, X, Spotify, Strava, WHOOP, Oura, COROS, Kaizena Flow | `lib/integrations/registry.ts` (scopes, line 35 for the Photos picker); `lib/integrations/env.ts` (each provider needs its keys; COROS needs none, line 177). Env: keys set for Google, X, Spotify, Strava, WHOOP and Oura; none for LinkedIn, Meta, Garmin, Polar or Fitbit. |
| 2.24 | Access cancelled at the provider for Google, YouTube and Strava | `lib/integrations/revoke.ts` 43 (`oauth2.googleapis.com/revoke`), 52 (`strava.com/oauth/deauthorize`). |
| 2.25 | Gmail is read live and not stored | `AGENTS.md`, "Instant UI updates" ("Emails are read live from Gmail"). |
| 2.26 | Photos picker: only picked photos, copied to the family's wall album | `lib/integrations/google/photos-picker.ts`; `server/actions/wall-album-google.ts`. |
| 2.27 | Kaizena Flow link: Flow's assistant reads the day, tasks, reminders and free times and can add a task or reminder; never health, money, contacts or mail | `app/api/kaizena-flow/v1/[door]/route.ts` 23–51; `server/services/kaizen-store-caller.ts` 19–21 ("No memory, health, money, contacts or mail"), 26, 70–72. |

### Processors settled on (section 7)

| Processor | What for | Evidence |
|---|---|---|
| Supabase | Database, sign-in, files (Ireland) | Supabase `list_projects` (eu-west-1). |
| Vercel | Hosting, functions in Dublin, Speed Insights after consent | `vercel.json` 4; `app/layout.tsx` 150–188 (Speed Insights only after analytics consent). |
| Kaizena Flow | Hosts kaizenalife.com, cookies, visit counts, heatmaps, recordings, checkout | Rows 2.2, 2.5, 2.11. |
| OpenAI | Models, realtime voice, images, transcription, embeddings | Rows 2.15, 2.16. |
| OpenRouter | Gateway for most assistant requests | Row 2.15. |
| Own gateway and speech server | Some voice tasks, outside personas, speech-to-text for the adult voice mode | Row 2.17. Env: `WHISPER_TRANSCRIBE_URL` set; used by `app/api/oh/asr` and `app/api/agent/transcribe`. Host and country unknown. |
| fal.ai | Persona pictures in chat | `lib/images/fal.ts` 19 (`queue.fal.run`); `server/services/agent-images.ts` around 229–245; `lib/images/chat-image.ts` 264–304. |
| OH | Adult voice mode | Row 2.22. |
| Tavily | Web search | `lib/research/web-search.ts` 15 (`api.tavily.com/search`). |
| ElevenLabs | Voices, read-aloud, phone calls | `lib/voice/elevenlabs-tts.ts` 19; `lib/elevenlabs/phone.ts`; `app/api/assistant/tts/route.ts`; `app/api/assistant/call-audio/[conversationId]/route.ts`. |
| Twilio | Phone numbers and texts, reminders by text | `lib/twilio/sms.ts` 63; `lib/reminders/deliver.ts` 126, 194–198. Life DB: the agent phone setting is set. |
| LiveKit | Live audio rooms (podcast studio) | `lib/livekit/config.ts` 2 ("LiveKit Cloud … podcast rooms"), 35. |
| Resend | Emails | `lib/email/resend.ts` 5 (`api.resend.com/emails`); Kaizena Flow's sub-processor list. |
| Stripe | Checkout payments | Flow: `src/server/payment-session.ts`; Flow: `src/server/subscriptions.ts`. |
| Google Maps Platform | Leave-by travel times, place search | `lib/integrations/google/routes.ts` 20 (`routes.googleapis.com`); `lib/integrations/google/places.ts` 15–17; `docs/compliance/data-map.md` 89 and 92 (no names or titles sent). |
| MET Norway, OpenStreetMap Nominatim | Weather, place name for coordinates | `app/api/weather/route.ts` 8 (`api.met.no`), 104 (`nominatim.openstreetmap.org`). |
| Browser push services | Web notifications | `lib/push/vapid.ts` 4–7. Env: VAPID keys set. |
| Google Tag Manager | App analytics after consent | `app/layout.tsx` 150–188 (GTM, page signals and web vitals load only after analytics consent); `lib/cookies/registry.ts` (declares `_ga`, `_gid`, `_clck`, `_clsk`, `_gcl_*`, `_fbp`). Life DB: `select gtm_container_id is not null from app_settings` gives true. The container's tags were not visible. |

### Left out on purpose

| Vendor | Why it is not listed | Evidence |
|---|---|---|
| HeyGen / LiveAvatar | Keys exist only in the Preview environment, not Production; the video avatar stopped | Env (Preview only); route `app/api/heygen/token`. |
| Fish Audio | Routes exist, but nothing in the app calls them; the adult voice now uses OH | `app/api/fish/*` (no client caller found). Env: the Fish key is still set (owner list). |
| Runware | Only the platform admin's look-maker | `app/api/assistant/studio/looks/route.ts` 23–24. |
| Modal | Avatar worker for an admin demo only | Admin code only. |
| RevenueCat, Apple and Google in-app purchase, Life's own Stripe account | Removed on 25 and 30 November; the phone apps sell nothing | `docs/billing-kaizena-flow.md` 10 (phone apps sell nothing), 94 (Life's own Stripe removed 30 November), 114 (the legal texts still name RevenueCat). |
| Website chat | The app's marketing pages redirect to kaizenalife.com, so the sales chat is gone; the store has no chat agent | Env: `MARKETING_SITE_URL` set. Query: `chat_agents` null. |
| Website trackers (GTM, GA, Meta, Clarity on the site) | The store sends none | Query: `select tracking from commerce.stores where id = '066b…'` gives `{}`. |
| Firebase Cloud Messaging | Built, but not configured in production (bracketed in the draft) | `lib/push/fcm.ts` 28 (needs `FIREBASE_SERVICE_ACCOUNT_JSON`), 145. Env: that variable is not set. |
| Kassalapp, Open Food Facts | Barcode lookups only; no personal data is sent | Barcode code in `lib/groceries`. |

### Cookies and retention (sections 9 and 10)

| # | Claim | Evidence |
|---|---|---|
| 2.28 | Website: heatmaps under statistics consent, recordings under their own consent, fields masked, private areas blocked, recordings 30 days | Flow: `docs/rules/storefront.md` 288–307. |
| 2.29 | Website: cookie choice kept 12 months | Flow: `docs/rules/storefront.md` from 758 (consent log, 12 months). |
| 2.30 | App: analytics and marketing cookies only after consent | `app/layout.tsx` 150–188; `lib/cookies/registry.ts`. |
| 2.31 | Account deleted for good 30 days after the request | `server/services/account-deletion.ts` 8 (`DELETION_GRACE_DAYS = 30`). |
| 2.32 | Conversations have no time limit (bracketed) | `docs/compliance/retention-schedule.md` (conversations: life of the account). |
| 2.33 | Removed children kept 30 days | `app/api/cron/purge-deletions/route.ts` 231–242. |
| 2.34 | Error reports 60 days after last seen; audit logs 180 days; unattended run log 365 days; push log 30 days; read notifications 180 days | `app/api/cron/purge-deletions/route.ts` 29 and 65–67 (`client_logs`, `last_seen_at`), 85–87 (`agent_audit_logs`), 95–97 (`agent_run_log`), 114–116 (`push_dispatch_log`), 132–135 (`notifications`, read only); `docs/compliance/retention-schedule.md` 40. |
| 2.35 | Billing rows are kept after account deletion | `server/services/account-deletion.ts` 172. |
| 2.36 | Export as JSON in Settings, General | `app/api/account/export/route.ts`; `components/settings/settings-tabs.tsx` 432–434 (General tab). |

## 3. Terms of service

| # | Claim | Evidence |
|---|---|---|
| 3.1 | Plans are Free and Plus, monthly or yearly; prices with VAT | Query (products, variants and `selling_plans` of store `066b…`) gives `life-plus-monthly` (month) and `life-plus-yearly` (year), each with trial_days 0 and min_cycles 0. Prices from `commerce.current_prices`: NOK 199 / 1,990, SEK 199 / 1,990, EUR 19 / 186. EUR yearly moved from 185 to 186 on 9 December (automatic exchange rates, `rates_auto`). Pro (NOK 299 / 2,990) exists but is not shown on the plans page. |
| 3.2 | Plans are sold only on kaizenalife.com; the phone apps do not sell | `docs/billing-kaizena-flow.md` 10; `components/billing/billing-settings.tsx` 48–64 and 114 (native apps show the plan read-only). |
| 3.3 | AI use per plan, shown in Settings, AI usage | `app/app/settings/ai-usage/page.tsx`. |
| 3.4 | 14-day trial with no card, every base plan's features, no add-ons; then Free | `supabase/migrations/20261130085339_room_feature_switches.sql` 117 (`now() + interval '14 days'`; first set in `20261112170955_onboarding_trial_and_quiet_defaults.sql`); `server/queries/entitlements.ts` 378–381 and 564. |
| 3.5 | Today shows a notice from 3 days before the trial ends | `lib/billing/trial-reminder.ts` 2 (`ENDING_WINDOW_DAYS = 3`), 4; `components/today/trial-reminder.tsx` 22. No trial email exists. |
| 3.6 | No trial for accounts made through a family invitation | `supabase/migrations/20261130085339_room_feature_switches.sql` 117 (`when is_family_member then null`). |
| 3.7 | Before paying, the checkout states the price, the renewal and that you can cancel | Flow: `src/lib/messages/en.ts` 1088 (`subscriptionConsent`: "I agree to a subscription that renews … until I cancel it, and know I can cancel any time"). |
| 3.8 | The checkout records the terms shown with each order | Flow: `docs/rules/admin/commerce.md` 177–178 (`recordTermsAcceptance()` writes `order_terms` and `legal_snapshots`); Flow: `src/db/schema.ts` 16784 (`order_terms`). Query: `terms_at_checkout` is `link`. The `/terms` row holds the `terms` role since 10 December (section 1). |
| 3.9 | Renewal at the price agreed at checkout | Flow: `src/server/payment-session.ts` 94–97 (the recurring price is written into the Stripe session at purchase). |
| 3.10 | Email about 7 days before each monthly or yearly renewal | Flow: `src/lib/subscriptions.ts` 150–153. |
| 3.11 | A failed payment: Stripe retries; meanwhile the account works as Free; access comes back when paid | Flow: `src/lib/subscriptions.ts` 234 ("Payment failed, Stripe retries"); `docs/billing-kaizena-flow.md` 42–44; `lib/billing/kaizena-flow-billing.ts` 122–131 (only `active` gives the plan). |
| 3.12 | Cancel from Settings, Billing, or from the order page linked in the confirmation email | `docs/billing-kaizena-flow.md` 38–41 (the hand-off sends a subscriber to the subscription page); `app/app/settings/billing/page.tsx`; Flow: `src/lib/messages/en.ts` 1094 ("See or cancel the subscription"). |
| 3.13 | Cancelling waits for the end of the paid period; no refund of a started period | Flow: `src/server/subscriptions.ts` 531–533 and 558–564 (`cancel_at_period_end: true`); 554–556 (only staff, or an erasure, end one at once, with no refund). |
| 3.14 | Changing plan: at once; an upgrade pays the difference now; a downgrade becomes credit for the next renewal; moving to Free ends at the period's end | Flow: `src/server/plan-changes.ts` 18–23 (D921) and 192 (`proration_behavior: "always_invoice"`); Flow: `subscription-section.tsx` (the shop's subscription page) 42–46 (plans cannot be paused or skipped) and 144 (plan change shown while active). Corrected in this pass: the first draft did not describe the credit. |
| 3.15 | Withdrawal right of 14 days; the withdrawal page does not accept plan orders (bracketed) | Flow: `src/lib/withdrawal.ts` 370–372 (`serviceEligibility` refuses a service line with no booking); Flow: `src/server/return-facts.ts` 87–90 (service facts come only from bookings). A plan has no booking. The footer link is "Withdraw from contract" (Flow: `src/lib/messages/en-returns.ts` 3). Flow: `docs/returns.md` around 65 (a withdrawal does not end the subscription by itself). |
| 3.16 | The checkout does not ask for the express request to start within 14 days, so a withdrawal gets a full refund | Flow: `src/lib/withdrawal.ts` 392–395 (`needsServiceRequest` only for service lines with a start date; a plan has none). Query: every selling plan has `withdrawal_exclusion` none. |
| 3.17 | Deleting the account does not cancel the plan | `server/services/account-deletion.ts` has no call to Kaizena Flow or to a subscription; line 172 keeps billing rows on purpose. |
| 3.18 | Account deletion: Settings, General; 30 days; can be cancelled by signing in | Row 2.31; the live account-deletion page (section 1). |
| 3.19 | AI personas labelled; approval rules | Rows 2.20 and 2.21. |
| 3.20 | No link to the EU ODR platform | Flow: `docs/rules/admin/commerce.md` 177 ("Never link the EU ODR platform (repealed)"). |

## 4. Accessibility statement

| # | Claim | Evidence |
|---|---|---|
| 4.1 | The site moved to Kaizena Flow at the end of November 2026 | `docs/billing-kaizena-flow.md` 94 (Life's own billing removed 30 November); `docs/domain-move.md`. Env: `MARKETING_SITE_URL` set. |
| 4.2 | One dark scheme: body text at least 10.6:1, secondary text at least 5.4:1, links at least 8.6:1 | The ink theme the switch of 10 December installed (`docs/life-pages/switch.py`): page `#0c0d12`, card `#16171e`, headings `#f3f2ee`, words `#c5c7d0`, muted `#8b8e9a`, links `#a6aeff` (the site CSS); light and dark hold the same colours. WCAG ratios: words 11.5:1 (page) and 10.6:1 (card), muted 5.95:1 and 5.47:1, links 9.35:1 and 8.61:1, headings 17.3:1 and 16.0:1. |
| 4.3 | The platform warns when a pair falls below 4.5:1 | Flow: `src/lib/theme-check.ts` 38–39; Flow: `src/lib/theme.ts` 547–571. |
| 4.4 | Skip link "Skip to content" to the main area | Flow: `src/app/s/[store]/[market]/layout.tsx` 166 (`href="#main"`) and 178–179 (`<main id="main">`); Flow: `src/lib/messages/en.ts` 674. |
| 4.5 | Header, main and footer landmarks | Flow: `src/components/store-layout.tsx` 369 (`<header>`), 513 (`<footer>`); main as 4.4. |
| 4.6 | Page language set | Flow: `src/app/s/[store]/[market]/layout.tsx` 141–142 (`<html lang={market.lang}>`). It follows the market; whether it follows a language chosen inside one market is bracketed. Query: locales en-GB, nb-NO, sv-SE. |
| 4.7 | Reduced motion respected | Flow: `src/app/globals.css` 535, 635, 765, 935, 1135, 1155, 1199, 1301 (`prefers-reduced-motion: reduce`). |
| 4.8 | Drawn app screens have a text description | Flow: `src/components/app-preview-view.tsx` 292 (`role="img"` with `aria-label`). Query on the store's pages: every app-preview block has alt text (families 12 of 12, features 10 of 10, home 2 of 2, every use-cases page). |
| 4.9 | Automated axe-core checks, WCAG 2.0 to 2.2 A and AA, light and dark, on a test store | Flow: `e2e/a11y.ts` 9 (`WCAG_TAGS`); Flow: `e2e/a11y.spec.ts` 12, 61–63 (both schemes), 121. They run on the demo store in CI, not on kaizenalife.com. |
| 4.10 | (Removed) the dark accent on a card at 3.8:1 | Measured on the theme before the switch (`#0975e2` on `#1c1c1e`). The ink theme has no such pair (4.2), so the statement no longer lists it. |
| 4.11 | App limitations | The live statement of 24 October 2026; still seen in code: `components/life/task-project-kanban.tsx` 277–278 (only `PointerSensor`, no keyboard sensor); only the thinking indicator has `aria-live`. The placeholder and caption points were not re-checked. |

## 5. Main corrections against the live pages

1. **Wrong controller and seller.** The live pages name "HumanWeb AS"; the terms name no seller at all. All three now name Human Web André Giæver, 915429777, Ekebergveien 255b, support@kaizenalife.com.
2. **Billing changed.** The live texts describe Apple and Google in-app purchase, RevenueCat and Life's own Stripe. Since 30 November, plans are sold only at the kaizenalife.com checkout on Kaizena Flow, through Stripe; the phone apps sell nothing.
3. **Processors.** Removed: HeyGen, Fish Audio, RevenueCat, Apple and Google billing, the website chat, and the website trackers. Added: OpenRouter, OH, fal.ai, Tavily, Google Maps Platform, MET Norway and Nominatim, LiveKit, Kaizena Flow as host of the site, and the app's own gateway and speech server.
4. **The website is now Kaizena Flow.** The policy now covers its heatmaps, recordings with their own consent, visit counting without cookies, and the 12-month cookie record.
5. **Missing data categories added:** families and children, location for leave-by alerts, vault, community, purchases.
6. **Health consent was over-claimed.** The live page says health data is processed only with explicit consent; the app does not yet ask in onboarding, for wearable sync or for the assistant's health tools. Bracketed until fixed.
7. **AI section made accurate:** what goes where; memory controls and their gap; personas labelled; the real approval rules; adult voice mode; Google Limited Use.
8. **Terms rebuilt for consumer law:**
   - added: seller identity, prices with VAT, the 14-day trial, renewal, the 7-day renewal email, cancellation at the period's end, plan changes, failed payments
   - added: the withdrawal right with the model form, and the full refund that follows because the checkout asks no express request
   - added: complaints and disputes, Norwegian law, liability that respects mandatory rights
   - removed: the "as is, without warranties" wording, which cannot bind a consumer, and the ODR platform, which closed in July 2025
9. **Accessibility statement:** limited to the new website, with the app in its own section. It no longer claims "no violations": the axe checks run on a test store, not on kaizenalife.com. Its contrast figures are those of the ink theme (4.2).
10. **Store settings found broken:** after the switch the Terms and Privacy roles pointed at unpublished pages, so the checkout showed no terms link; fixed on 10 December (section 1).

## 6. For the owner to decide

### Identity and contact

1. **KaizenaLabs and Human Web André Giæver.** Kaizena Flow's documents name "KaizenaLabs" with the same organisation number. Decide how the two names are shown (privacy 2).
2. **The store's contact email is a personal address.** `commerce.stores.contact_email` holds a personal address, not support@kaizenalife.com. Order emails and the checkout may show it. Change it to support@kaizenalife.com in the store settings. The drafts do not use it.
3. **Kaizena Flow's own privacy page uses another support address.** The drafts do not use it; check whether that is intended.

### Store settings in Kaizena Flow (needed before or when publishing)

4. **The legal roles.** Done on 10 December: Terms on `/terms`, Privacy on `/privacy` (the starters `privacy-policy` and `terms-and-conditions` are off the site, their drafts kept). Still open: give `/accessibility` the Accessibility role, and add a Withdrawal information role, which can point to section 7 of the terms or its own page.
5. **Translations.** The nb-NO and sv-SE versions of all three pages still hold the old texts. Translate the new texts, or remove the old translations, so no visitor reads the old ones (accessibility 6.4).
6. **The withdrawal page refuses plan orders.** A Kaizena Flow fix is needed for subscription plans (Flow: `src/lib/withdrawal.ts` 370–372). Until then, remove option 7.3.3 from the terms.
7. **Ending the subscription after a withdrawal.** A withdrawal does not cancel the Stripe subscription by itself. Staff must end it at once (with "cancel now") and refund in full by hand, or Kaizena Flow must do it as part of the fix in item 6.
8. **The express request at checkout.** Decide whether the checkout should ask the buyer to request that the plan starts at once. With it, you keep the share of the price for the days used. Without it, as today, a withdrawal within 14 days is a full refund. Terms 7.4 is written for today.

### Prices and plan terms

9. **Whether to state prices in the terms** (terms 4.3), given that EUR prices follow automatic exchange rates and changed on 9 December.
10. **Notice period for price changes** (terms 6.3; 30 days drafted).
11. **Notice before you end an account or change the terms** (terms 13.2 and 15.1; 30 days drafted), and the right to end a plan with a refund after a worsening change (terms 15.2).
12. **Extra refunds** beyond the law, for example after a yearly renewal (terms 8.3).
13. **Age limit.** 16 is drafted. The app has no age check at sign-up. Decide the age, and whether to add a check (privacy 12, terms 3.1).
14. **The name of the law for faulty digital services** in Norway (terms 8.2), the start rule for the 14 days (terms 7.2), liability wording (terms 16.2) and the complaint reply time (terms 17.2, 14 days drafted). These are for a lawyer to confirm.

### Privacy: facts to confirm

15. **Data processing agreements** with every processor in privacy section 7, with the date each was accepted.
16. **Transfer basis per US provider** (Data Privacy Framework or standard contractual clauses): OpenAI, OpenRouter, fal.ai, ElevenLabs, Twilio, Tavily, OH, LiveKit, Resend, Google, Vercel.
17. **Training settings** in the OpenAI and OpenRouter accounts. The app sends no data-use instruction to OpenRouter with each request.
18. **Locations to confirm:** OH, Tavily, ElevenLabs (and how long call audio is kept), LiveKit Cloud region, Resend.
19. **The gateway and speech server** behind `HERMES_GATEWAY_URL` and `WHISPER_TRANSCRIBE_URL`: name the hosting company and the country.
20. **Stripe's contracting entity**, normally Stripe Payments Europe, Ireland.
21. **Google Tag Manager in the app.** The container is set, but its tags could not be read. List the tags it holds in privacy 7.18, or remove Tag Manager from the app.
22. **Google API verification** and the Limited Use statement (privacy 6.5). Gmail uses Google's broadest scope, `https://mail.google.com/` (`lib/integrations/registry.ts` 11 and 22), which needs Google's verification and security assessment.
23. **Apple Health.** Confirm whether the iPhone app reads Apple Health (privacy 6.1).
24. **LinkedIn, Meta, Garmin, Polar and Fitbit** are in the code but have no keys. Keep them out of the policy until they can be connected.
25. **Bookkeeping period** for purchase records (5 years drafted) and the **backup period**.
26. **Phone notifications.** Firebase is not configured in production, so the phone apps get no push. Set it up and add Firebase to the list, or keep the bracketed sentence out.
27. **Cookie page address.** Done: the cookie page is served at `kaizenalife.com/cookies` (the old `/cookie-policy` redirects there); the draft links it.

### Privacy: app changes, or change the wording

28. **Health consent gaps:** onboarding (height, weight, sex), wearable sync and the assistant's health tools are not behind the consent (`docs/compliance/data-map.md` 55). Fix the app, or say so in privacy 4.3.
29. **Memory off still sends the summary profile** (`server/services/hermes-chat.ts` 310). Fix the app, or say so in privacy 5.3. The profile is not shown in settings.
30. **No time limit for conversations and call transcripts.** Decide a period (privacy 10.2).

### Clean-up outside the three pages

31. **The plans page FAQ** still mentions a video avatar, which has stopped.
32. **Unused keys and code:** remove the Fish Audio key from production and the HeyGen routes, so the processor list stays true.
33. **The app's own legal texts** still name RevenueCat (`docs/billing-kaizena-flow.md` 114). Point them to the new pages.

### Accessibility

34. **Which rules apply.** In Norway, the regulation on universal design of ICT applies to private websites (WCAG 2.0 or 2.1 AA, depending on the version in force). The European Accessibility Act covers e-commerce in the EU, and in the EEA once Norway takes it in. Decide the standard to name (accessibility 2) with someone who knows the current Norwegian rules.
35. **Test before you claim:** a keyboard pass of every page, the cookie banner with a screen reader, Stripe's card form, and the language attribute when a visitor switches language (accessibility 4.2, 4.8, section 6).
36. **The accent on dark cards.** Done: the ink theme has no pair under 4.5:1 (4.2).
37. **Re-check the four app limitations** from October before publishing (accessibility 5).
38. **The 10-working-day reply time** (accessibility 7). It is kept from the live page; confirm you can meet it.
