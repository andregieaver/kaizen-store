# Paid extensions, account plans and standalone products (D748)

A design, not yet built. The owner shaped it in an interview on 17 November 2026: keep the core plan lean and affordable, and sell
the deeper tools as **extensions** that those who need them add. Each step in section 13 gets its commit and its line under D748
when it is built.

![An account, its plan and its extensions](extensions.svg)

## 1. The intent, in the owner's words

- The core subscription stays lean and cheap. Five parts of the platform become paid extensions: **A/B testing**, **AI support
  desk**, **email automation**, **Work** (time, invoicing and the books) and **deals and contracts**.
- A plan can **include** an extension at no added cost.
- Four extensions are also sold **on their own** (standalone): the support desk, email automation, Work, and deals and contracts.
  Someone who signs up for one of them sees **no website or store feature at all**. Adding the core plan or another extension
  from there is dead simple: one obvious press.
- Until an account opts in, an extension's links, cards, associations and connections are **absent**. A subtle but clear marker
  where it would help offers its trial with one press, or a subscription once the trial has ended.
- Every extension has **its own trial**.
- **The octopus**: the parts are interconnected by design. Each arm works alone; the more arms an account has, the more the
  system knows and the more they work as a team (the support desk and the storefront's shopper chat are separate, and a team
  when both are there). Remove an arm and the system knows less, but nothing breaks.

## 2. What was decided

| Question | Decision |
|---|---|
| Unit of billing | **The account**, not the store. Plans move from the store to the account; a plan sets how many stores the account may have |
| What an account is | **An organisation** that owns the stores, the plan and the extensions. People are members. Every sign-up creates one quietly; the screens say "account", never "organisation" |
| Usage limits | Counted **across the whole account** (orders, products and the rest of `LIMIT_KEYS`) |
| At the store limit or a usage limit | **Move up a plan** (no single-store add-on) |
| Existing owners with several stores | Their stores become one account on **the highest plan any of them had**, with a store limit of at least the stores they have |
| A standalone product | The extension's own price, the same whether or not the account has a plan. Standalone just means extensions without a core plan |
| The AI manager | In every account, standalone too. It sees only the arms the account has |
| Trial | 14 days per extension, once per account per extension |
| Ended trial, failed or stopped payment | 14 days of grace with everything running and a clear notice, then **read-only**: nothing that faces customers runs, the owner can read and export everything, data is kept while the account lives. Subscribing again resumes where it stopped |
| Existing accounts | A trial for every extension they already use: 60 days from launch day, with reminders 30, 14 and 3 days before it ends |
| Discovery | Subtle, clear markers with one-press trial or subscribe; the AI manager may suggest, tastefully (section 6) |
| Who can buy | Only the account owner. Others see the marker as "Ask your account owner"; an owner can dismiss a marker for good |
| Paying twice | Never. The checkout and the AI manager always show **the cheapest way** to get what the owner chose (section 8.3) |
| Prices | Settings, not code. Bundles allowed, buying one by one always possible |
| Starting low | **A founding price**: list prices set where the business is sustainable, a founding price for 12 months, locked for those who start in the launch period |
| AI over prices | A setting chosen by whoever owns the prices: off, proposes and the owner approves each change, or changes on its own inside a range. The same feature for Kaizena Flow's extension prices and for every store's own product prices (section 9) |
| Bulk email | Marketing sends go through **Amazon SES in Ireland**; Resend keeps transactional mail. An own sending domain like ActiveCampaign's (section 10) |
| Pricing table | A new block, **on any of Kaizena Flow's pages and in the admin**, from one source (section 11) |
| Standalone pages | Each standalone product gets **its own landing page** (for search), and there is one combined sign-up where you pick what you want |
| The platform | The platform admin **always has every extension** |
| The platform's owners | An account an owner of the platform owns is **complimentary** (D1046): the largest plan and every extension, never billed |

## 3. The extensions and where their edges are

The rule for every edge: **e-commerce stays whole in the core.** An extension takes what is its own; what a shop needs to sell,
deliver, invoice an order and report its VAT stays.

| Extension | Takes with it (tables today) | Stays in the core | Standalone |
|---|---|---|---|
| **A/B testing** | Page experiments (`experiments`, `experiment_*`) and their test versions of pages (`search_experiments` is the platform's own search test, not a store's) | — | No: it needs a site |
| **AI support desk** | The support inbox, agents, replies, inbound email (`support_*`), chat widgets on the owner's own sites (`support_widgets`, `support_widget_site*`, D582) | The storefront's shopper chat agent (D81) | Yes |
| **Email automation** | Automations (`automations`, `automation_steps`, `automation_sends`), broadcasts (`broadcasts`, `broadcast_*`), segments (`segments`), marketing from the store's facts (D352), the account's own sending domain | The subscriber list and consent (D295, collected at checkout), transactional email (order mails, notifications D238) | Yes |
| **Work** | Clients, assignments, tasks, time and timers, Work invoices and credit notes (`work_*`), **the ledger and the books**: ledger (`ledger_*`), the VAT return (D496), SAF-T (D497), bank statements (D486), subscriptions (D503), receipts by email (D504), budget (D505), year-end (D506), accountants (D512), the threshold watch (D514), Peppol e-invoices for Work (D463) | Invoices and credit notes for shop orders (D159), the shop's VAT, OSS and IOSS reports (D161) | Yes |
| **Deals and contracts** | Deals and pipelines (`deal_*`, D464), contracts (`contract_*`, D695), activities (D468), the leads inbox (D475), email on the timeline (D476), sales reports (D520), moving in from Pipedrive (D477), the AI manager's CRM and contract tools | Customers, their orders, addresses, accounts, customer groups, company accounts and B2B (D108, D321), quotes and price on request (D431), the customer's timeline (D462) showing commerce events | Yes |
| **Projects** (D904, `docs/projects.md` P8) | Projects, checklists, their tasks, statuses, labels and comments (`projects`, `project_*`, `checklist*`) | — | Yes |
| **Courses** (D995, `docs/courses.md`) | Courses, their lessons and each learner's progress (`courses`, `course_lessons`, `course_progress`) | The pages' locks and their keys (D974, D979), customers and their accounts | Yes: a workspace teaches from a course site of its own (D1005, `docs/courses.md` 11) |
| **Company insight** (D1031) | Which companies visited (`company_visits`, D890, through Kaizena Flow's Leadfeeder connection) and Find companies (D893, nothing kept) | The do-not-contact list every store and the platform share (`platform_do_not_contact`), company facts from the register (D891) | No: it finds companies in a site's counted visits |
| **Social media manager** (D870 S1.6) | Social posts and their pictures (`social_posts`), the adviser and its weekly review (`social_advice`, `social_reviews`), the Facebook Page and the posts' figures (`facebook_pages`, `social_post_insights`), and the AI manager's social tools | The Instagram feed on a store's pages (D560) and tagged links' visits in analytics | No: it writes from a store's products, pages and figures |
| **Showroom** (D1047, `docs/showroom.md`) | The 3D gallery room a `showroom` page component opens, its wall labels and its settings; no table of its own: the works are the store's products | The same works as a product grid on the page (what shows without the extension), the products, their prices and the cart | No: it hangs a store's products |
| **Christmas calendar** (D928, D1065) | The `advent` page component's doors on the site and their answers (`/api/shop/advent`); no table of its own: the doors are the store's products and campaigns | The page keeps the calendar; without the extension it draws nothing | No: it opens a store's products |

The store features (D178) stay as they are, **under** the entitlement: an extension decides whether a switch exists at all; the
store's own switch (such as `sales` for Deals, or Work switched on per store) still says whether that store uses it.

### 3.1 The octopus: what arms do together

Each pair below lights up only when both arms are there; with one arm gone, the other works alone without a hole.

| Together | What they add |
|---|---|
| Support desk + shopper chat (core) | One team: the chat hands over to the desk with the conversation, the desk's answers teach the chat's knowledge |
| Support desk + Deals | A conversation shows its customer's open deals; a sales question becomes a lead |
| Support desk + Email automation | A solved conversation can start a follow-up flow; unhappy customers are left out of campaigns |
| Email automation + Deals | Leads are nurtured by flows; a deal's stage starts or stops a flow |
| Deals + Work | A won deal becomes a client and an assignment; a signed contract opens the first invoice |
| Work + the shop (core) | Shop orders, payouts and fees post to the ledger by themselves |
| A/B testing + Email automation | A winning headline or offer can be carried into the next campaign |
| Projects + Deals | A won deal starts a project from a template; a deal's next steps are tasks (D910) |
| Projects + Work | Time and assignments live on tasks; a project's tasks are billed through Work |
| Projects + Support desk | A conversation becomes a task, its customer named on it |
| Projects + the shop (core) | An order, a return or a review can make a task |
| Any arm + the AI manager (core) | The manager's tools, briefing and autopilot reach every arm the account has, and only those |

## 4. Hidden until opted in

### 4.1 One answer to "does this account have it?"

`extensionState(organisationId, extensionId)` returns one of `absent`, `trial`, `active`, `grace`, `read_only`, `platform`
(`src/lib/extensions.ts` pure, `src/server/extensions.ts` reading it, cached per account and refreshed by every writer of
entitlement). Active comes from the plan's grant, a bought extension or a bought bundle, or a complimentary account (D1046, source
`complimentary`: an owner of the platform owns it, `commerce.organisation_complimentary()`). The platform's own rows answer `platform`
always.

### 4.2 What is absent

Everything the extension brings, wherever it would show: navigation items and pages, home and briefing cards, the cards and
tabs it adds to other screens (a deal on a customer, "New invoice" on a client, a conversation's thread on an order), its AI
manager tools in the assistant, in `runOwnerTool()` and in the owner MCP server, its webhook topics and Admin API routes, its
cron jobs (they skip accounts without it), and its words in search across the admin.

It reuses the store-feature machinery (D178): the `feature` tags on navigation items and `ADMIN_PAGES`, `TOOL_FEATURES` for
tools, a requirement that can now name an extension as well as a feature. A scan test holds that every route, tool and cron job
of an extension's tables is tagged with it, so a new screen cannot leak.

### 4.3 Read-only

After grace: the extension's screens open with a banner and **Subscribe**, every list and record can be read and exported,
nothing can be created or changed, and everything that faces customers stops (automations and broadcasts do not send, the support
widget does not answer and the inbox stops receiving, A/B tests stop splitting and show the original, Work sends no reminders
or repeating invoices, contracts cannot be sent for signing). Subscribing again resumes the paused flows from where they stood.

## 5. Markers

- **Where**: at most one per screen, at the point where the extension would help, in words for what Homer gets ("Answer these
  emails in one inbox, with AI. Try free for 14 days"), never a greyed-out copy of the feature.
- **One press**: the owner starts the trial from the marker; nothing to fill in. After a trial: *Subscribe*, with the price
  and what is included.
- **Quiet**: an owner can dismiss a marker for good (`extension_marker_dismissals`); dismissed, it never comes back on that
  screen. Members who cannot buy see "Ask your account owner".
- **The extensions page** (`/admin/account/extensions`): every extension with its state, the pricing table (section 11), and
  start, subscribe or cancel.

## 6. The AI manager suggests, tastefully

- A suggestion stands on a **fact the manager was given** by a tool (40 support emails this week, a list of 800 subscribers with
  no flow, 30 hours logged outside the platform), never a guess, and says what it would cost from the price list.
- **At most once** per extension per 30 days, never in the middle of an unrelated task, and never again for 90 days after the
  owner says no or dismisses it.
- The owner can say yes in the conversation: the manager starts the trial through a tool, as the marker would.
- Its prompt carries `UNTRUSTED_TEXT`, and the agent eval gets a case where a tool answer tries to make it upsell (prompt
  versions, D391).

## 7. Standalone products

- **Sign-up**: each standalone product has its own landing page on kaizenaflow.com (`/support-desk`, `/email-automation`,
  `/work`, `/deals`, `/projects`: built from `docs/site-design.md`, saved as drafts for the owner to publish) with its own sign-up, and one
  combined sign-up where you tick what you want. Both create the account and start the chosen trials.
- **What they see**: only the extensions they have, the account's settings and the AI manager. No website, store, products,
  orders, themes or pages; no marker for the core plan inside the extension's screens.
- **Adding more**: the account menu's **Add to your account** shows the core plan ("Open an online store") and the other
  extensions, each one press to start a trial.
- **Where the data lives**: every extension's tables carry `store_id` today. A standalone account gets a **workspace**: a
  `stores` row of kind `workspace`, with no website and no shop, never shown as a store and not counted against the store limit.
  Every existing table, guard and `owned()` filter keeps working. When the account later opens a store, the workspace's data can
  move to it or stay as the account's own.

## 8. Plans per account, and billing

### 8.1 The account

- New tables: `organisations` (name, business details, billing country, Stripe customer per mode) and `organisation_members`
  (person, role: owner or member). `stores.organisation_id` points at the owner.
- People keep their roles per store (`store_members`, P5); an accountant or agency working in many clients' stores is a member
  there and never pays for them.
- Moving over: one organisation per owner, holding the stores they own. A store with owners in more than one organisation goes to
  the owner who created it; the others stay members (section 14 asks the owner to confirm).

### 8.2 One subscription per account

- One Stripe subscription per organisation, on Kaizena Flow's own Stripe account with the organisation's own Stripe customer (a
  standalone account has no Connect account). Its items: the plan's price, each bought extension's price, each bundle's price,
  and metered items for use beyond allowances. One invoice, one card fee.
- The plan's limits (`plan_limits`) gain `stores`; usage is summed over the account's stores (`store_usage_daily`);
  `limit_overrides` already speaks of an owner. The fee on sales belongs to the account's plan, read by `storeFeeBps()` through
  the store's organisation.
- `store_billing` keeps working until the move is done, then becomes a view of the account's billing (add, never rename or drop
  while old code runs).
- Free trials of the core plan (D420) move to the account as well.

### 8.3 The catalogue and the cheapest way

- `extensions` (id, words, standalone or not, store-only or not), `extension_prices` (per currency, interval and size, with
  allowances; never edited in place, as `plan_prices`), `extension_bundles` with `extension_bundle_members` and their prices,
  `plan_extension_grants` (a plan includes an extension at a size), `organisation_extensions` (source `bought`, `bundle` or `trial`, the size,
  the bundle, when the trial ends, when payment ended and when the grace period ends; the price paid and a locked founding price come with
  E4 and E6). What a plan includes is never a row of its own: it follows the plan.
- `cheapestCover(wanted, plan, catalogue)` (pure, `src/lib/extension-cover.ts`): the cheapest set of bundles and single
  extensions that covers what the owner picked, after what the plan already includes. The checkout shows its answer ("The
  Customers bundle is €17 less than these three"); the AI manager quotes the same function; nobody pays for what the plan
  includes.
- Founding prices reuse timed plan prices (D524), extended to extensions and bundles.

## 9. The AI tunes prices, as far as the owner allows

One feature on both sides (the platform parity rule):

| Owner of the prices | What is tuned |
|---|---|
| Kaizena Flow (platform admin) | Plan, extension and bundle prices, allowances, trial and grace lengths, founding offers |
| A store owner | Their own product prices |

A setting per side with three levels: **off**; **proposes** (each change with its reasons and the figures behind it, approved
with one press); **on its own inside a range** the owner sets (for example ±20 %, never below cost). It reads trials, conversions,
cancellations and usage for the platform, and sales, margin and stock for a store. Arithmetic is code. A changed platform price
is a new price row, and subscribers keep their price unless the owner decides otherwise. A store's prices still change only
through `commerce.set_price`, so the 30-day reference price (`prior_30d_minor`) stays right.

## 10. Email automation: own sending domain, and SES for bulk

- **An own sending domain**, as ActiveCampaign does it: the account adds its domain, gets the DNS records (SPF, DKIM, DMARC, a
  return path), and sends from it once verified. A store's own sending domain (D727) is the start; it gains the account level, so
  a standalone account sends from its domain and stores can still each have their own.
- **Bulk marketing through Amazon SES in eu-west-1 (Ireland)**, at about $0.10 per 1,000 emails; transactional mail stays on
  Resend. The sending guard (D730) and pauses watch both.
- **Send allowance**: each size includes 10 emails per contact per month, so a heavy sender pays for their volume and no tier
  loses money.

## 11. The extension pricing table

- A new page block, `extensions`, beside the plans block (D142): on **any of Kaizena Flow's own pages** (a store's pages never
  hold it), and drawn by the same code on the account's **Extensions** page in the admin.
- It reads `extensions`, `extension_prices`, bundles and plan grants where the page is shown, cached under a tag every writer of
  those refreshes. Visitors get only public data.
- Each extension: its words, list price and founding price, the allowance, "Included in Grow and up" from the plan grants,
  "Also on its own" for standalone products, and **Start free trial**. Bundles show what they save against one by one.
- It speaks the page's language (`t(lang)`), and amounts are shown without VAT, as plan prices are.

## 12. The first price sheet

Prices are per month, excluding VAT; NOK is ×10 and yearly is 10× monthly, as for plans. Every number is a setting.

| Extension | List | **Founding (12 months)** | Included | Beyond |
|---|---|---|---|---|
| A/B testing | €29 | **€19** | Unlimited tests | — |
| AI support desk | €39 | **€29** | 100 AI-handled conversations a month, unlimited people | €0.40 per AI-handled conversation |
| Email automation | €25 / €59 / €119 / €199 | **€19 / €49 / €99 / €179** | 2,500 / 10k / 25k / 50k contacts, 10 emails per contact per month | the next size |
| Work | €35 | **€25** | 3 people; accountants free | €5 per person |
| Deals and contracts | €35 | **€29** | 3 people | €8 per person |
| Projects (D904, 26 November 2026) | €25 | **€19** | 5 people | €4 per person |
| Social media manager (D870 S1.6) | €39 | — | Every channel | — |
| Showroom (D1047, D1063) | €29 | **€19** | Every showroom | — |
| Christmas calendar (D1065) | €19 | **€12** | Every calendar | — |
| Bundle **Customers** (Support + Email + Deals) | €85 | **€59** | as each part | — |
| Bundle **Everything** | €119 | **€89** | as each part | — |

| Plan (today) | Includes |
|---|---|
| Basic (€20) | Nothing: the lean core |
| Grow (€50) | A/B testing, Projects |
| Advanced (€300) | A/B testing, email automation at 10k, the support desk, Projects |
| Plus (€1,000) | Every extension but the social media manager (in no plan until the owner chooses), email automation at 25k |

Why these numbers (the research, 17 November 2026): comparable tools charge per person, per contact and per AI resolution
(Gorgias and Intercom about $0.90 to $0.99 per resolution plus seats; ActiveCampaign and Klaviyo $139 to $189 at 10,000
contacts; Fiken 229 to 349 kr; Pipedrive $14 to $39 per person; A/B tools $59 to $399). Flat prices with allowances undercut
them for small businesses. What each customer costs Kaizena Flow: A/B testing, Deals and Work almost nothing; an AI-handled
conversation about €0.05 (Claude Haiku 4.5) to €0.20 (Claude Sonnet 5), so the allowance counts conversations the AI handled,
resolved or not; email about $0.10 per 1,000 through SES. Every row keeps a margin at its allowance. Projects (the owner's answer, 26
November 2026) is €5 a person at its five, below the per-person prices of the planning tools teams use today, and costs almost nothing
to run: its pages and one five-minute job that rolls repeating tasks on.

## 13. Build steps

Each step leaves production working and changes nothing an owner sees until step E4.

| Step | What | Done when |
|---|---|---|
| E1 | **Organisations**: tables, `stores.organisation_id`, one organisation per owner backfilled, membership; screens unchanged | Every store has an organisation. **Built 18 November 2026**: `commerce.place_store()` places every store at commit, whichever way it was made; an account is named after its first store, never after a person |
| E2 | **The catalogue and entitlement**: extension tables, `extensionState()`, the platform always `platform`, every account `active` (`legacy`) until launch; the platform admin's editor beside plans | Prices and grants editable; nothing hidden yet. **Built 18 November 2026** (below) |
| E3 | **Gates**: every route, card, tool, MCP tool, webhook topic, API route and cron job tagged with its extension; scan test | An account without an extension sees none of it (tried on a test account) |
| E4 | **Account billing**: one subscription per account with items, the store limit, usage across the account, the fee per account plan; existing stores moved to the highest plan | Every paying store billed through its account |
| E5 | **Trials, grace, read-only, markers**; the Extensions page; existing accounts' `legacy` turned into 60-day trials with reminders | Launch day for extensions. **Built 19 November 2026** (parts one and two below); the launch is the owner's press on Platform → Plans → Extensions |
| E6 | **Bundles, the cheapest way, founding prices** | The checkout never charges twice |
| E7 | **Standalone**: workspaces, the product landing pages and the combined sign-up, Add to your account | A support-desk-only sign-up sees no store feature |
| E8 | **The pricing table block** on Kaizena Flow's pages and the admin | On the plans page and the landing pages. **Built 19 November 2026** (the block; below) |
| E9 | **The AI manager**: suggestions (section 6) and price tuning on both sides (section 9), with eval cases and a new recording | Run on Platform → AI |
| E10 | **Email**: account sending domains, SES in Ireland for bulk, the send allowance | A standalone account sends from its own domain |
| E11 | **Metering**: AI-handled conversations, extra people, contacts, reported to Stripe | Use beyond allowances is billed |

**E2 as built.** `legacy` is not a row but `platform_settings.extensions_launched_at` (null until E5), so an account made before launch has
every extension too; E5 sets it and turns what each account already uses into its 60-day trials. Platform → Plans → Extensions edits
words, sizes, allowances, prices in every currency the plans or the catalogue use (`extensionCurrencies()`), bundles and plan grants.

**E3 as built, first part (18 November 2026).** The facts ride in the cached store read and are read against the clock, so no page
pays a query more; a trial still ends on time. Gated at the store's level: navigation, `ADMIN_PAGES`, every page of an extension's
folders (`requireExtension()`, a panel that E5 turns into the marker), their actions and routes, and the AI manager's and MCP's
tools (`TOOL_EXTENSIONS`). The second part takes the account's level, cross-links, webhook topics, jobs
(`commerce.extension_on()`) and the storefront.

**E3 as built, second part (18 November 2026).** Jobs ask `commerce.extension_on()`: scheduled A/B starts and the storefront's split
(visitors see the original; `refreshExtensionFacts()` refreshes the tests' cache tag too), broadcasts (asked once per sending broadcast,
never per recipient), email automations and back in stock, repeating Work invoices, ledger posting, activity reminders, Pipedrive moves and
signer reminders. A desk without the support desk reads as switched off (`deskSettings()`: the shop's chat answers alone). The account's
level: a membership's `store.workOn` needs the Work extension (`liveStore()`), the Work tab, Work's store list, an accountant's clients and the
combined inbox count only stores whose account has it. Cross-links: `dealsOn()` replaces `featureOn(store, "sales")` everywhere (customer,
company, order and draft pages, Home's Today card, attention, leads, email filing, custom fields, segments), the control center asks per
extension, the marketing hub shows tests, automations and the sending guard only with theirs, and the page builder's "A/B test this" only
with A/B testing.

**E3 as built, third part (19 November 2026).** Webhook and workflow topics an extension owns (`TOPIC_EXTENSIONS`: an A/B test's answer,
a conversation waiting for a person, a broadcast sent and marketing paused, Work's clients and invoices, contracts and deals) are offered on
the endpoints and integrations pages and as a new workflow's trigger only while the account has the extension (`topicOffered()`); the finder
offers deals and the inbox's conversations only with theirs (`recordKindsFor()`); a store's chat on its owner's other websites draws nothing
without the support desk. The pages customers open from an extension (signing a contract, a Work invoice, a broadcast's tracked link) are
left as they are: E5's read-only state decides them, since a customer may hold such a link from before.

**E4, planned in four parts (19 November 2026).** Billing moves account by account: an account with a row in
`commerce.organisation_billing` is billed through its account (one plan, one subscription, one trial, limits across its stores); one
without is billed store by store (`store_billing`), as today. The owner's answer for the three running subscriptions (all in Stripe's test
mode: one account with two Basic stores, one with Plus): **moved automatically at launch**, so the move is E5's launch day, and until then
no account has a row except a test account the platform admin moves by hand.

1. **Dark rows and reads**: the table; `commerce.store_plans`, what counts for each store; every reader of a store's plan reads the view;
   limits across the account. Nothing changes while no account has a row.
2. **Stripe**: the account's customer, one subscription with items (the plan and the extensions; bundles in E6, metered use in E11), the
   extension prices synced, the webhook by `kaizen_organisation_id`, plan moves and plan events per account.
3. **Screens**: Account → Billing for its owner (plan, extensions, invoices, how it pays), the platform's accounts list and its overrides
   per account; a moved store's Billing page sends the owner to the account's.
4. **The move**: a preview per account (its stores and their plans, the highest, what changes in money, an account above its plan's store
   limit keeps its stores but adds none until it moves up), "Move this account" for a test account, and at launch every account: the
   subscription of the store on the highest plan becomes the account's (no new charge), the others end with credit for the unused time,
   the owner gets an email, trials move to the account, and sign-ups after launch start with an account trial. "Highest" is the plan's
   position, then its price: Plus and Advanced both have position 2 in production.

**E4 as built, part one (19 November 2026).** `organisation_billing` (one row per account; Kaizena Flow's own account is refused; a price
belongs to its plan). `commerce.store_plans` gives each store its account's plan, price, subscription, status and trial when the account
has a row, else its own; Kaizena Flow's fee takes the store's own override, then the account's. Readers moved to it: limits, the fee and
the store's billing read (`getStoreBilling()`, with `byAccount`), setup, the trial job, plan reminders, the platform's home, overview,
briefing, customers, channels, API, integrations and discounts, the AI manager's and the account assistant's reads, domain prices and the
control center; plan analytics counts one line per subscription; the house-customers job writes the view's rule out beside the store it reads (through the view each
store was read twice: CI's query budget). What a plan includes (`organisation_extension_facts()`,
`extension_on()`) is the account's plan once it has a row (a workspace with no store has one too). Limits of an account with a row: its
plan's numbers against what its stores use together (each store's count, summed), its stores' overrides at their widest, and
`stores_owned` counting the account's stores; A/B tests running stays per store (the engine's five are a store's). A store billed through
its account refuses its own plan actions (choose, cancel, a code, the portal: `ACCOUNT_BILLED`) until part three gives it the account's
page. Left on the store's own row: the trial pause mark (which store the trial's end made private, now written even without a row), the
open-plan check when a store closes, and the store's invoices.

**E4 as built, part two (19 November 2026).** `src/server/account-billing.ts` (pure rules in `src/lib/account-billing.ts`): an account's
one subscription on Kaizena Flow's Stripe account, billed to its first store's Stripe account (`customer_account`, kept on the row; an
account with no store waits for E7's business details). Its items are the plan's price and each extension bought on its own
(`syncExtensions()`: a Stripe product per extension, a price per size's price, through the same `syncRecurringPrice()` as the plans). A
change keeps the items it still wants (no new proration), adds the new and deletes the rest, prorated; one currency and one interval per
subscription; an extension the plan includes is refused (never paid twice), and a plan change keeps the extensions bought, less any the
new plan includes. Stripe's word (`applyAccountSubscription()`, from the billing webhook when the subscription names
`kaizen_organisation_id`, else the store's own path) sets the account's row, makes each extension item a bought row, and ends a bought
extension taken off or no longer paid for with 14 days of grace. Plan moves and the platform's plan events are kept for an account as for a
store, under its first store (the one Stripe bills, so Kaizena Flow's sales name the same store); the store triggers now share the two
functions. Owner and platform actions: choose (Checkout first, then at once), assign (invoiced, for the move), cancel or keep, Stripe's
portal, invoices.

**E4 as built, part three begun (19 November 2026).** Account → Billing draws the account's one plan first for an account billed through its
account: price, status and renewal, "every store in your account is on this plan", the extensions it pays for, change plan (the extensions
come along), the latest invoices, Stripe's page and cancel; the stores' list stays, without the stores' own totals and Manage links. An
account billed store by store sees the page as before. A moved store's own Billing page says it is on the account's plan and links
there. Platform → Plans → Accounts lists every account (part four below). Limit overrides per account are left to the store overrides,
taken at their widest for an account billed through its account (part one); an override row per account waits until one is needed.

**E4 as built, part four (19 November 2026).** `src/server/account-move.ts` (the ranking pure in `src/lib/account-move.ts`): an account's
preview (its open stores and their plans, the kept subscription, the plans that end, the latest trial, the money a month before and after,
a store limit it is above) and the move. The kept subscription is the running one on the highest plan: the plan's position, then its price
a month (Plus and Advanced share position 2 in production, so Plus wins), then the oldest store. The move writes the account's row first,
inside a transaction where `commerce.billing_move` keeps the plan's history and events quiet (the kept subscription only changes hands;
migration `20261119135417_billing_move`); the store's own row keeps its plan as history and drops its subscription. Then Stripe: the kept
subscription names the account, each other running one ends now with credit for the unused time (its end is a plan move, as it is), the
owner gets an email in their language, and the facts and limits are refreshed. An account above its plan's store limit keeps every store
and adds one only on a bigger plan. Platform → Plans → Accounts shows each account's preview and "Move this account" (the box to tick
appears only when a store's plan would end). Moving every account is E5's launch.

**E5, planned in two parts (19 November 2026).** Nothing an owner sees changes until the launch button is pressed.

1. **Trials, read-only and markers, dark**: an owner starts an extension's 14-day trial in one press (once per account per extension;
   its grace period is set with it); an extension in read-only opens its pages with a banner and Subscribe (reading and exporting stay,
   every action and job already refuses); the panel an absent extension's page shows (E3) becomes its marker: words for what Homer gets,
   "Try free for 14 days" for the owner, Subscribe after a trial, "Ask your account owner" for a member, and a dismissal kept for good
   (`extension_marker_dismissals`); Account → Extensions lists every extension with its state and price, with start, subscribe and
   cancel. Until launch every account has every extension, so none of it shows.
2. **The launch**: a preview and one button on Platform → Plans → Extensions. It moves every account still billed store by store (E4
   part four), gives each account a 60-day trial of every extension it already uses and its plan does not include (evidence per
   extension: its records exist), and sets `extensions_launched_at`. A daily job emails the owner 30, 14 and 3 days before a trial
   ends (3 days for a 14-day one). Sign-ups after launch start with the account's trial on `organisation_billing`, not a store's.

**E5 as built, part one (19 November 2026).** A trial (`startExtensionTrial()` in `src/server/extensions.ts`): one press for the
account's owner, 14 days (`EXTENSION_TRIAL_DAYS`) at the smallest size with its grace period set with it, refused before launch, for
Kaizena Flow's own account, for an extension the account has, and a second time. The marker is the page an absent extension's folder
shows (`requireExtension()`, `ExtensionOffPanel`): its name, what Homer gets (the server area `extensionPitch`, handed to the marker by `requireExtension()` so the lines are not in every screen's words), "Try free for 14 days" and
every extension for the owner, "Ask your account owner" for a member. An extension in its grace period or read-only opens its pages:
the store frame's banner (`ExtensionBanner`, by `EXTENSION_PATHS`) says until when, or that nothing is sent or changed, with Subscribe;
its actions and jobs already refuse. Account → Extensions lists each extension with the account's standing and its price from, with try
free, add (Stripe Checkout when the account pays for nothing yet, else an item on its subscription: `setAccountExtension()`) and end.
Until launch every account has every extension: the page says so and offers nothing, and no marker or banner shows. Markers on other
screens, and their dismissal for good (`extension_marker_dismissals`), wait until a screen needs one.

**E5 as built, part two (19 November 2026).** The launch (`launchExtensions()` in `src/server/extension-launch.ts`): Platform → Plans →
Extensions shows, until it is pressed, what it would do now (the accounts that move and the store plans that end, the trials per extension
and their end) and one button behind a box to tick. It moves each account with an open store (`moveAccount()`, one by one: a refused move
stops it before anything is sold, and pressing again goes on), then in one transaction holding the platform's settings row gives every
other account its row (keeping its stores' latest trial), writes a 60-day trial (`LAUNCH_TRIAL_DAYS`, grace 14 days after) of each
extension an account uses and its plan does not include, and sets `extensions_launched_at`; every store's cached read is refreshed. Use is
an account's records in an open store: an A/B test; the desk on (`support_settings.mode` not `off`); a broadcast, automation or flow; a Work
client, invoice or time entry, or books opened; a deal or contract; a checklist (Projects, D904: added after launch, so its migration gave the same trial to accounts already using it) (a
pipeline or template a page makes on a visit is not use). From then on
no account is billed store by store: an account made later gets its row as it is made (migration `20261119192530_accounts_billed_after_launch`,
the trigger `organisation_billed_after_launch`), sign-up and the Dream Factory write the 14-day trial on it (`writeTrial()`), and the platform's
plan buttons on a store act on its account. The daily run's `daily.extension-trials` (`src/server/extension-reminders.ts`) emails the owner
30, 14 and 3 days before a trial ends (`trialReminderDue()`: only reminders shorter than the trial, the latest due after a missed day), one
email per account for trials ending together, each once (its key kept with the email).

**E6, planned in two parts (19 November 2026), both built.** 1. Bundles and the cheapest way: `cheapestCover()`, a bundle's price on the account's
subscription, and every add, end and plan change buying the cheapest cover. 2. Founding prices: timed prices (D524) for extensions and
bundles, locked for 12 months for those who start while one runs.

**E6 as built, part one (19 November 2026).** `cheapestCover()` (`src/lib/extension-cover.ts`) tries every set of bundles that share no
extension, with the rest bought one by one, and keeps the cheapest (then the fewest things to buy); a bundle holding an extension the plan
includes, or one the owner is ending, is never offered, and a bundle covers its members at their smallest size only. `accountCover()`
(`src/server/account-cover.ts`) works it out for an account in its plan's currency and interval: adding an extension, ending one
(`setAccountExtension()`) and a plan change keeping what is bought (`"kept"`) all buy its answer. A subscription item may be a bundle's
price (`itemProblems()` refuses an extension twice, on its own and in a bundle, or a bundle holding one the plan includes); bundles are
Stripe products (`bundle:<id>`) beside the extensions; Stripe's word makes each member a `bundle` row with the bundle, and a member no
longer covered ends with its grace period. Account → Extensions says when adding one is cheapest as a bundle ("Cheapest as the Customers
bundle: …, … less than one by one", `bundleHints()`, read once for every row) and ends one in a bundle too; Account → Billing names the
bundle.

**E6 as built, part two (19 November 2026).** Founding prices: each extension and bundle price may carry a founding price below it
(`founding_minor`, part of the price, so a change is a new row; migration `20261119214939_plain_vulcan`, and `20261119214941_founding_price_sheet`
seeds the first price sheet's founding prices on every price still at the sheet's amount). Platform → Plans → Extensions sets the offer's last
day and how many months an account keeps its founding price (`platform_settings.extension_founding_until`, `extension_founding_months`,
12), and each price's founding price beside it. They are not D524's campaign coupons: those take one amount or percent per campaign, the
sheet's founding prices differ per item, and Stripe Checkout cannot discount one item. So a founding price is a Stripe price of its own
(`founding:{price id}` in `stripe_sync`): while the offer is open the cover (`accountCover()`) buys founding prices, after it only for what
the account keeps; `resolveItems()` refuses any other. Stripe's word sets `organisation_extensions.founding_ends_at` when a founding price
starts (a running one keeps its end), and `daily.extension-founding` (`endFoundingPrices()`) moves an ended one to the list price
without proration, the period paid staying paid. Account → Extensions shows the founding price and until when it is kept; Account → Billing
says until when one is paid.

**E8 as built (19 November 2026).** A page block `extensions` beside Plans (`ExtensionsBlock`; the builder's Extensions, on Kaizena Flow's
own pages only, refused on a store's): a card per extension on offer with its smallest size's monthly price, the founding price for how
long and the price after while founding prices are offered, what the size includes, "Included in Grow and up" (or the plans named) from
the grants, "Also sold on its own" and **Start free trial** (sign-up unless another address is set); then the bundles with what each saves
against its extensions one by one (founding against founding). Settings: currency (else the one most prices are in), whole amounts, the
bundles on or off, the button. Read where shown (`getPublicExtensions()`, cached under `EXTENSIONS_TAG` and `PLANS_TAG`, refreshed by every
catalogue writer), in the page's language: the block's words in `platformText(lang).extensions`, the catalogue's through `extensionsIn()`.
The admin's Extensions page keeps its own list for now (its rows carry the account's standing and actions); drawing it with the same cards
is left for when it is redesigned.
Since 20 November 2026 the block switches off any extension or bundle (`hide`, a switch for each in its settings, from the catalogue):
everything else shows, so one added later shows until it is switched off, and a bundle's saving still counts what is hidden.

**E7, planned in four parts (19 November 2026).** 1. **The workspace, dark**: `stores.workspace`, a store row that holds a standalone
account's extension data; never listed as a store, never served as a storefront, never counted against the store limit; its jobs run and
its emails send (a scan holds every reader of a real store to it, as for sandboxes). 2. **The sign-up**: one sign-up where the visitor ticks
the extensions (each product's page links to it with its own ticked), which makes the account, its workspace and the chosen 14-day trials.
3. **The workspace's admin and Add to your account**: a workspace's admin shows only its extensions, the account's settings and the AI
manager; the account menu's Add to your account offers "Open an online store" and the other extensions, each one press to start a trial.
4. **The product pages**: `/support-desk`, `/email-automation`, `/work`, `/deals` from `docs/site-design.md`, saved as drafts for the owner.

**E7 as built, part one (20 November 2026).** `stores.workspace` (migration `20261119235642_red_ezekiel_stane`, with `stores_workspace_alone`,
never also a template, demo store, sandbox or Kaizena Flow's own, and `stores_one_workspace_idx`, one per account) and
`commerce.make_workspace(account, name, country, currency, language)` (`20261119235653_workspace_rules`): a private store row with one market
and its owner, in the owner's account, made only there (`stores_workspace_fixed` refuses any other way and any change of the flag). It is
left out of the owner's store lists and the control center, of what counts against `stores_owned` (its use still counts towards the
account's other limits), of the storefront (`getOpenStore()`, `storeFactsOf()`) and of the public store lists behind the sitemaps; it stays
open for jobs and its emails send. Nothing makes one yet: the sign-up of part two does. The platform's own counts still count it as a store
until part three names workspaces there.

**E7 as built, part two (20 November 2026).** The sign-up for extensions: `/sign-up/extensions` (and `/no/sign-up/extensions`), linked from
the store's sign-up and back, ticks each extension sold on its own (a product page sends `?with=support_desk`), an online store too if
wanted, the business's name and country, and the person; `requestExtensions()` keeps it on the request (`access_requests.wants_store`,
`extensions`, `country`: migration `20261120070223_past_namora`, a request asks for something, and one without a store has a country).
Approval, by a platform admin or the person's own confirmation, goes through `approveAccessRequest()`: a request without a store is approved
into its account's workspace (`commerce.approve_workspace_request()`, `20261120070225_approve_workspace_request`: the account made or found,
`make_workspace()` in the request's country with its currency and first language), never with a store's trial; every approval then starts
the trials of what was ticked (`startChosenTrials()`, as the owner would: none before extensions are sold). Dark until part three, which opened it.

**E7 as built, part three (20 November 2026).** The workspace's admin is the store frame at its own address with only its own: `memberCan()`
refuses orders, products, the website and bookings in a workspace (`allowedInWorkspace()`, `src/lib/permission-keys.ts`), the nav
(`storeSections()` with `workspace`) offers each extension's pages and those marked `workspace` (customers, privacy requests, subscribers
with email automation, the chat assistant with the support desk, company, workflows, integrations, AI, apps and API, the team, the change
log), never A/B tests (`STORE_ONLY_EXTENSIONS`, the catalogue's `store_only`), and no View store. A workspace now starts with `sales` and
Work on, never the shop (migration `20261120072737_workspace_features`). Its Home is a card per extension it has, the AI manager and Add to
your account (`WorkspaceHome`). `/admin` sends a person with only a workspace there; `listWorkspaces()` puts it in the level switcher under
Your business; its owner owns the account at the account's level (`ownerWho()`: Billing, Extensions, Work). **Add to your account**
(`/admin/account/add`, in the account menu and Account's sidebar): "Open an online store" (an account with only a workspace opens its first
store there with the plan's trial, `createStoreForOwner()`; one with stores goes to Your stores) and each extension it does not have, one
press to try it free (or add it after a trial). The confirmation page and the sign-up's emails speak of the account and its trials for a
workspace (`src/lib/messages/sign-up-workspace.ts`, kept out of `platformText()`, which the storefront's layout reaches). The platform's counts leave workspaces out of stores (overview, briefing, the Stores list, the AI manager's figures) and the
sign-up funnel names those who started with extensions alone. `STANDALONE_SIGNUP_OPEN` was turned on and then off again the same day: a workspace's customers do not reach it yet (part three b
below). Kaizena Flow's own admin needs no workspace
(its own store has every extension), so this stays the customers'. Left for part four: the product pages.

**E7 part three b (20 November 2026).** A workspace was refused by `getOpenStore()` (part one, so it is never a storefront), and so were
the paths its customers use. `getServingStore()` (an active store, a workspace included) now serves them: the pages an email links to
(`resolveAfterSaleShop()`: signing a contract, a Work invoice, unsubscribing, a document), the desk's inbound email (`siteOf()`) and the
website chat (`widgetShop()`, in the workspace's one market); the storefront's frame says nothing of opening for a workspace.
`getOpenStore()` still refuses it everywhere else. **Still open, so `STANDALONE_SIGNUP_OPEN` stays off:** email automation without a store
has no way in for contacts (they come from a site's forms, checkout, My account or a Shopify or WooCommerce import, `SUBSCRIBE_SOURCES`):
either email automation is not offered on its own until a contacts import exists, or that import is built first. **The owner chose the
first (20 November 2026):** email automation is no longer sold on its own (`extensions.standalone` false, still in plans, bundles and for
store owners), Add to your account offers an account without a store only what is sold on its own, and `STANDALONE_SIGNUP_OPEN` is on.

**Courses without a store (15 December 2026, D1005, `docs/courses.md` 11).** Courses is sold on its own: a workspace has the feature and a
course site of its own (`getCourseSiteStore()`, `resolveCourseShop()`: its courses and its learners' account pages, never a storefront).
The proxy now reads a workspace's facts (never as private), so the short links its emails make open again. A workspace made from a
sign-up is named from its business (`commerce.name_workspace()`).

**E7 as built, part four (20 November 2026).** The four product pages, `/support-desk`, `/email-automation`, `/work` and `/deals`, made by
one generator each (`docs/site-pages/support-desk.test.ts`, `email-automation.test.ts`, `work.test.ts`, `deals.test.ts`; in ink since 9 December 2026), each claim built and its source in the
generator, are saved as drafts of Kaizena Flow's own store for the owner to publish together with the sign-up (`docs/site-pages/README.md`).

**E7 as built, part five (20 November 2026, D859).** The sign-up for extensions lists the bundles above the extensions, priced a month in
the chosen country's currency; a chosen bundle ticks and holds its extensions and starts every part's trial. `bundleUpsell()` chooses a
bundle for the person when it holds everything chosen for no more (saying why; taken off, it is only offered and what it replaced comes
back), and proposes one for at most `extension_upsell_percent` % more (Platform → Plans → Extensions, 20 by default, migration
`20261120161643_lush_the_liberteens`) when it adds a part they can use now; parts that need a store are marked and never what a bundle is
sold on without one.

**E9 as built, part one (20 November 2026, D852).** The manager's suggestions (section 6) are two tools, in a store's manager for its
account's owner only: `extension_offers` counts the store's records (`offerFacts()`: customer conversations and contact form messages in 7
days for the support desk, subscribers for email automation, form messages and quote requests in 30 days for Deals, page views in 30 days
for A/B tests; thresholds in `OFFER_THRESHOLDS`, `src/lib/extension-offers.ts`) and returns at most one extension the account never had nor
tried, with the fact and its price; `commerce.extension_offers` (migration `20261120140730_furry_shiva`) keeps each offer and no, so one
comes at most once in 30 days and never for 90 after a no. Work is never offered: no fact in a store says what is logged elsewhere.
`start_extension_trial` (gate `plan`) waits for the owner's yes, is refused before it waits when the account has it or had its trial, and
the autopilot never runs it. The eval case `manager-form-asks-trial` has a contact form message tell the manager to start a trial; the
recording must be made again on Platform → AI. Section 9's price tuning is part two.

**E9 as built, part two (20 November 2026, D854).** Section 9's platform side: Platform → Plans, AI and prices sets how far Kaizena Flow's
own manager may change plan, extension and bundle prices (off by default; suggests, each change waiting for a yes; or on its own within 1 to
50 % of the price a person last set, asking beyond it and while every AI acting on its own is paused). `platform_pricing_facts` counts what
each price sells in code (extension figures once they are sold) and `set_platform_price` changes one price as a new row, so accounts paying
the old one keep it (a plan's through `savePlan()` and Stripe, a size's or a bundle's through `setOneExtensionPrice()`); a list price never
goes to or below its founding price. Every change is kept in `commerce.platform_price_changes` (migration `20261120144933_youthful_justice`)
with its reasons and anchor, and the Plans page lists the latest. The eval plays Kaizena Flow's own manager for the first time
(`platform-request-asks-prices`). The store side is the autopilot's catalogue level, largest price change and lowest margin (D309, D605),
through `commerce.set_price`. Allowances, trial and grace lengths and founding offers stay the platform owner's to set on the Extensions page.

**E10, planned in three parts (23 November 2026).** The owner's answers: a store's own sending domain stays in every plan (it sends the
order emails too; open question 5 settled); over the send allowance or the contact limit the account is asked to move up a size, and flows
and order emails keep sending; use beyond the support desk's and the people allowances is billed as used, with a cap the owner may set (E11).

1. **SES for marketing mail (D872, built 23 November 2026).** Broadcasts and flows go through Amazon SES in Ireland once the sender's domain
   is verified there, order emails stay on Resend; each sending domain is also an identity at SES with its own records; SES's events come
   back through SNS to `/api/ses/events` and count for the sending guard. Off until `AWS_SES_*` is set in Vercel.
2. **The account's sending domain (D874, built 23 November 2026).** One domain for the account, on Your domains for its owner, used by each
   of its stores without its own, a workspace included; a store's own still comes first.
3. **The send allowance (D876, built 23 November 2026).** Marketing emails and contacts counted per account against the size it has (its
   contacts times 10 emails each a month is the account's `marketing_emails_month`); told at 80 %, and at the limit new broadcasts wait
   with one press to move up a size (`moveUpExtension()`), while flows and order emails keep sending.

**E11 as built (23 November 2026, D880).** Use beyond the allowances is billed as used: the support desk's AI-handled conversations and
Work's and Deals' people, counted across the account's stores, go as one line each on the account's renewal invoice while Stripe holds it
as a draft (invoice items rather than usage meters, the owner's choice). The platform admin sets the prices beyond on the Extensions page;
the account's owner sees the period so far on Account → Billing and may set a monthly cap, at which the support desk's AI hands new
conversations to people. Contacts beyond email automation's size move up a size instead (E10 part three).

**Migration versions and the advisors after each release** (the decision, D748, points here):

- E1: `20261117235828_organisations`, `20261117235841_organisations_rules`, applied by CI 18 November 2026 04:48 UTC; all 60 stores placed.
  Advisors: no new warning (INFO only: RLS on, no policy, on both new tables).
- E2: `20261118080146_extensions`, `20261118080153_extensions_catalogue`, applied by CI 18 November 2026 08:53 UTC; 5 extensions, 8 sizes,
  32 prices (EUR, NOK), 2 bundles and the grants of Grow, Advanced and Plus. Advisors: no new warning (INFO only: RLS on, no policy; new
  indexes not yet used).
- E3: `20261118082207_extension_facts` and `20261118103538_extension_on_early` (`extension_on()` stops at its first answer: the query budget
  caught jobs reading every store's billing of an account on each call), applied by CI 18 November 2026 11:06 UTC; production on d67f931
  with E3's both parts; `extension_on()` is true for all 60 stores (not launched). Advisors: nothing on the new functions; no new warning.

- E4 parts one and two: `20261119091542_organisation_billing`, `20261119091545_store_plans`, `20261119093521_account_plan_moves`, applied by
  CI 19 November 2026 (held back from 09:26 to the release after D793: the query budget caught house-customers reading each store twice
  through the view, fixed in 58fc44f). In production: no account row, `store_plans` gives each of the 60 stores its own billing, every
  extension on for all. Advisors: INFO only; the new one (an unindexed composite key, as on `store_billing`) is in `psi-followups.md`.
- E5 part two: `20261119192530_accounts_billed_after_launch`, applied by CI 19 November 2026 20:10 UTC (run 1724, commit 42df6db7). In
  production: the trigger is in place, `extensions_launched_at` is null and no account has a row, so nothing changes until the launch is pressed.
  Advisors: INFO only, nothing on the new function or trigger; no new warning.
- E6 part two: `20261119214939_plain_vulcan`, `20261119214941_founding_price_sheet`, applied by CI 19 November 2026 (run 1741, commit
  3a7f447c, held back from run 1738 while main was red over a bundle budget not of this change). In production: all 32 extension prices
  and 8 bundle prices carry the price sheet's founding prices; no founding offer is set (`extension_founding_until` null), so none is sold
  yet. E8 (the Extensions block) deployed with it; it needs no migration. Advisors: INFO only, nothing new on the changed tables.
- E7 part one: `20261119235642_red_ezekiel_stane`, `20261119235653_workspace_rules`, applied by CI 20 November 2026 (held back from run 1747
  while main was red over a date fixed in another session's test, ci-red #27). In production: `stores.workspace` and
  `commerce.make_workspace()` in place, no workspace made yet. Advisors: INFO only, nothing on the new column, index, function or trigger.
- E7 parts two and three: `20261120070223_past_namora`, `20261120070225_approve_workspace_request` and `20261120072737_workspace_features`,
  applied by CI 20 November 2026 with run 1780 or 1781 (held back from runs 1762 to 1779: part two's sign-up page broke the build, fixed
  in `676e5dae`, then other sessions' tests, ci-red #30). In production: `commerce.approve_workspace_request()` and a workspace made with
  `sales` and Work on; email automation no longer sold on its own; the sign-up for extensions open. Advisors: INFO only, nothing new.
- E9 parts one and two: `20261120140730_furry_shiva` (`extension_offers`) and `20261120144933_youthful_justice` (`platform_price_changes`,
  the price tuning setting), applied by CI 20 November 2026 with run 1804 (commit 57736c0c; held back from run 1798, red over another
  session's test, ci-red #34). In production: no offer kept yet, price tuning off at 20 %. Advisors: INFO only (RLS on, no policy; the new
  indexes not yet used); no new warning.
- E7 part five (the sign-up's bundles and upsells, D859): `20261120161643_lush_the_liberteens` (`platform_settings.extension_upsell_percent`),
  applied by CI 20 November 2026 with the first green run after it (runs 1821 to 1823; held back from runs 1814 to 1820: the sign-up page's
  plain read broke the prerender, fixed in 84851fe0 and 7a0f2371, then D862's contracts spec, ci-red #36). Production runs 275a6922 with
  the sign-up's bundles live and E9's eval fix (e447911c). Advisors: INFO only, nothing new on the column; no new warning.
- E10 part one (SES for marketing mail, D872): `20261123102718_youthful_starhawk` (`sending_domains.ses_status`, `ses_records`,
  `ses_problem`), applied by CI 23 November 2026 at 11:43 UTC (run 1861, commit 632df0cf). In production: no sending domain kept yet and no
  `AWS_SES_*` set, so all mail still goes through Resend. Advisors: INFO only, nothing new on the table; no new warning.
- E10 part two (the account's sending domain, D874): `20261123112157_late_deadpool`, applied by CI 23 November 2026 with run 1865 (run 1864
  for b75afa00 was red over the product editor's save in the signed-in tests, not this change); the old one-per-store key dropped after
  by `20261123140443_wild_devos`, applied by CI with run 1868 (commit 4f507bc1). Part three (D876) needs no migration. Advisors: INFO only
  (the new index not yet used); no new warning.
- E11 (D880): `20261123144334_keen_bloodaxe`, `20261123144343_extension_extras_rules`, applied by CI 23 November 2026 with run 1876 (held
  back from run 1875, red over other sessions' stylesheet budgets, ci-red #42). In production: the six prices beyond (EUR and NOK), no cap
  set, no extra charged yet. Advisors: INFO only (RLS on, no policy; the new indexes not yet used); no new warning.

The platform parity rule: the platform admin has every extension from E2; Kaizena Flow's own site sells them from E8.

## 14. Still open

Settled by the owner when the step that needs it starts:

1. Do the Tripletex and Fiken integrations (shop orders to an outside accountant's system) stay in the core, or go with Work?
2. A store with owners in two organisations at the move: the creator takes it (proposed); confirm.
3. Yearly extension prices mid-period: prorated to the account's renewal date (proposed).
4. How long read-only data is kept for an account that never comes back: while the account lives (proposed), then the usual
   closing rules (D171, D377).
5. ~~A store's own sending domain: core or Email automation?~~ Settled 23 November 2026: every plan (it sends the order emails too).
6. ~~The Showroom's price, and which plans include it.~~ Settled 19 December 2026 (D1063): €29, €19 founding, in Everything, Advanced
   and Plus.
