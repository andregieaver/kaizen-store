# Locked content (D974)

Written 13 December 2026. The plan for paid and email-gated pages and articles: one feature, *locked content*, with three keys,
built in phases. Phases 1 to 7 (an email, a plan, buying the page, the results, free pages a month, gift links, a whole company) are built; section 7 says how each differs from this plan.

The owner's choices, 13 December 2026:

1. **One lock, not a paywall and an email gate apart.** A lock line splits a page or article into teaser rows and locked rows; a
   gate row between them offers the keys the owner picked: an email, a membership (a plan), or buying this one page.
2. **The email key opens after the code is confirmed.** The reader types their email, gets the store's six-digit sign-in code (D28),
   types it, and reads on. A real address, the store's own customer, no new login and no new cookie.
3. **The newsletter is never the price.** Access for an email is the deal; the newsletter is its own unticked box beside it, kept
   as the reader's own consent with the words shown (GDPR article 7(4): consent is not freely given when a service is made to
   depend on it). There is no "subscribe to read" setting.

## 1. What Homer sees

- **The owner.** In the builder of a page or an article, *Who may read it* asks one more thing: *Past the lock line*.
  Phase 1 offers *Anyone who gives their email*. *Add the lock* puts a gate row under the page's second row (or at the end of a
  shorter page): a heading, a line and the email box, in the site's theme. On the canvas a dashed line sits above it, *Readers stop
  here*, and the rows under it carry a lock. He drags the gate row like any row to move the line. The same *Lock* button says what
  the lock does and offers *Remove the lock*.
- **The reader.** The teaser rows, then the gate row: *Keep reading, free*, an email box and *Read on*. A code arrives by email;
  typed in the same box, the page draws the rest. On any other device, the same: their email and a code. A store's blog cards say
  *Free with email* on a locked article.
- **A paid page (phase 3, D981).** The owner chooses *Readers who pay for this page*: one price in the store's main country, already
  typed (49 in a krone or krona country, else 5), and *Lock with this price*, which makes and prices the page's pass at once and puts the
  paid gate (*Read the rest*) under the second row; the canvas's line reads *Under this line, only readers who paid for the page*. Lisa's
  *Customise*: how long it stays open (*For good*, or a number of days), and a price of its own in each other country, an empty one
  saying what it takes instead (*Your price rule*, *Same as Norway*, *Not sold there*). The reader sees the teaser, *Read the rest of
  this page for 49 kr. Yours to read for good.*, a *Pay 49 kr* button straight to payment (no cart) with the withdrawal sentence under
  it, and the sign-in box for someone who paid already. The order page has *Read the page*, a link to it and the email to sign in with.
  Cards of a paid page say *Pay to read*.

Lisa's depth: the gate row is a normal row (style, section style, translations, a saved or global row, an A/B test of two gates);
its email box has its own words (button, note, the newsletter box's sentence, whether the box is offered); Display rules
(D179) can ask whether the visitor holds a key (`signedIn` on a store already does for the email key).

## 2. Rules

1. **Locked rows never reach a visitor without a key.** They are drawn in one `<Suspense>` hole after the gate row; the hole reads
   the request's session and draws the locked rows or the gate row, so the page around stays prerendered and a locked row's words,
   pictures and styles are not in the HTML, the RSC payload or the page's stylesheet for anyone else. The split is made on the
   page's rows before any row is left out for having nothing to show, so an emptied gate row never opens the lock.
2. **What a page says about itself stops at the lock line.** `publicRows()` keeps only the rows above the gate row, so the
   description, Open Graph, structured data, cards, the feed, recommendations, llms.txt and the chat agent's knowledge read the
   teaser alone; the sitemaps' pictures read `openContent()`. Search engines and AI crawlers have no session: they read the teaser.
3. **One gate a page**, a row in the page's flow (never a modal), shown to everyone (its own Display is Always), holding at least one
   email box (`unlock` component), which appears nowhere else. Pages, articles and their A/B variants may have one; headers,
   footers, product layouts and entry layouts may not (`savePage()`).
4. **The email key is a confirmed address.** On a store's page: a signed-in customer whose email is proven
   (`customers.email_verified_at`). On Kaizena Flow's own pages: a customer of Kaizena Flow's own store (D467) with a proven email,
   signed in on its site, or a person signed in to the admin. Staff previews draw every row.
5. **Unlocking is signing in.** `/api/unlock` (same site only) finds the gate in the owner's published page, asks
   `createSignInCode()`/`sendSignInCode()` and then `verifySignInCode()`/`startSession()`, as the account page does; the code's
   limits (five an hour, five tries, ten minutes) are the account's. A tick on the newsletter box goes through
   `setAccountSubscription()` with the words shown. Each unlock counts one for the page and the day (`page_unlocks`: no person in
   it), shown on the Pages and Articles lists.
6. **Locks need customer accounts.** A store whose accounts are off is told so in *Lock*, and accounts cannot be switched off
   while a published page is locked (`saveAccountsMode()`, read through the derived column `pages.lock_keys`).
7. **Prices never live in a page** (phases 2 and 3): a membership is a plan (D912) and one page is a hidden product sold through
   Buy now (D915), so VAT by country, invoices, refunds and the withdrawal consent are a sale's.

## 3. The model

- `PageRow.gate: { keys: LockKey[]; plans?: string[]; pass?: string }` marks the gate row; `LOCK_KEYS` are `email`, `members` (D979)
  and `pass` (D981). `plans` is kept with the members key alone and `pass` (the product's id) with the pass key alone.
- `UnlockBlock` (`type: "unlock"`): `button`, `note`, `news` (offer the newsletter box, on unless `false`), `newsText`; its words are
  in `mapBlockTexts()` for translations. Not in the palette: the gate row brings it.
- Pure helpers in `src/lib/content-lock.ts`: `splitAtGate()`, `openRows()`, `openContent()`, `lockOf()`, `gateOf()`, `lockKind()`,
  `lockProblem()`; the builder's edits in `src/lib/content-lock-edits.ts`: `gateRow()` (the starter), `withLock()` and `withoutLock()`.
- `pages.lock_keys`: derived by the database from `published` (bloat review step 2.16), never written: the keys of the published
  gate, or null. Cards (`pageCards()`, `articleCards()`) and the accounts check read it.
- `commerce.page_unlocks (page_id, day, unlocks)`: counts only.

## 4. Phases

| Phase | What | Migration |
|---|---|---|
| 1 | The email key, stores and Kaizena Flow's own site: lock line, gate row, `unlock` component, the access check, the leaks closed, card badges, `isAccessibleForFree`, unlock counts | `lock_keys`, `page_unlocks` |
| 2 | Members: the gate takes plans (any, or the ones picked); *Become a member* → Buy now → back on the page, signed in by the order (`takeCheckoutSignIn()`); access while `accessOf()` says active or ending. Kaizena Flow: owners with a running plan | none expected |
| 3 | This page: a hidden `pass` product made from the price typed in *Lock*, priced per market through `set_price`, access for good or a number of days, ended by a refund. Stores only: Kaizena Flow sells plans, not content | the product kind |
| 4 | What each lock brings in, in the Pages and Articles lists and the page's *Who may read it* card; the AI manager locks a page (`lock_content` gated `public`) and reports the counts | none expected |
| 5 | Free pages a month (D990): a gate's `free`, counted per reader in a preference cookie, only with consent; the count in `page_unlocks` | `free_reads` |
| 6 | Gift links (D992): a link that opens one locked page to whoever follows it, until it ends or is stopped; kept in a necessary cookie | `page_gifts` |
| 7 | A whole company (D993): a members or paid lock opened to everyone in a company (D108) whose main account holds the plan or bought the page | none |
| 8 | Back on the page after paying (D994): Stripe returns a buyer from a lock to the page, which opens for the browser that paid (a necessary cookie) | none |
| Later | Courses | |

## 5. Kaizena Flow's own site

Built in the same change (the owner's rule of 6 November 2026): the platform's pages and articles take the same lock and email key.
A reader on kaizenaflow.com signs in as a customer of Kaizena Flow's own store (D467), so they are in its customers, segments and
broadcasts like any store's reader; the code email is that store's. A person signed in to the admin already holds the key.

## 6. Tests

`src/lib/content-lock.test.ts` (the split, open rows, the checks, `publicRows()` and the excerpt stopping at the line, the builder's
edits), `src/server/content-lock.int.test.ts` (the key for a confirmed customer and not for an unconfirmed one or a guest, the
unlock steps, the newsletter consent, the counts, the accounts check), `e2e/locked-content.spec.ts` (a locked article read whole,
signed out and with a customer's session: the locked words only in the second). The pass (D981): `src/db/pass-product.test.ts` (the kind's
rules in the database) and `src/server/page-pass.int.test.ts` (made hidden and priced per country, who holds it: paid, within its days,
not refunded in full; a guest's order opened by the code; the pages an order's passes open). Results and the AI manager (D988): `src/lib/lock-results.test.ts` (the line
in both languages), `src/lib/site-tools.test.ts` (`lock` and `unlock` in `edit_page`) and `src/server/lock-results.int.test.ts` (the 30 days,
refunds, a lock only in a draft; `edit_page` locking a store's page and making its pass once; `list_pages`). Free pages a month (D990): `src/lib/free-reads.test.ts` (the cookie's value, the month,
what a lock says to a reader), `src/server/free-reads.int.test.ts` (nothing without consent, each page kept and counted once, then refused;
the site's fact; the results) and `e2e/free-pages.spec.ts` (the lock without consent; one page free, the next locked, the first open again). Gift links (D992): `src/lib/page-gifts.test.ts` (the token, the cookie's last five), `src/db/schedules.test.ts` (the table's rules),
`src/server/page-gifts.int.test.ts` (made, followed, counted, stopped, a wrong token; Kaizena Flow's own) and `e2e/gift-links.spec.ts` (a
link made in the builder opens the page signed out; stopped, the page says so). A whole company (D993): `src/lib/content-lock.test.ts` (the flag's edits and
checks), `src/lib/site-tools.test.ts` (`edit_page`'s `company`), `src/server/content-lock.int.test.ts` (an employee opens a members page with
the code; switched off, left or lapsed, nothing) and `src/server/page-pass.int.test.ts` (a page the main account bought). Back on the page
after paying (D994): `src/lib/paid-reads.test.ts` (the cookie's orders, the last five), `src/server/payment-session.int.test.ts` (Stripe's
return address), `src/server/page-pass.int.test.ts` (the route keeps a paid order and goes on to the page, which opens without signing in; a
refund closes it; a wrong reference, a page gone, an order not paid yet) and `src/server/content-lock.int.test.ts` (a plan the order started).

## 7. Built

- **Phase 1** (13 December 2026): see D974. How it differs from the plan above: the choice is *Past the lock line* in the page's
  *Who may read it* settings, not a toolbar button; the canvas tags the rows under the line *Locked* and a gate row cannot be
  duplicated; the unlock counts are kept from the first day, and the Pages and Articles lists show them as the next step. The builder
  sandbox (D457) offers the lock too.
- **Phase 2** (14 December 2026): see D979. *Members with a plan* beside the email key, with *Any plan* or *Only these plans*; the gate's
  starter holds the Plans component showing the plans that open it, and its box signs members in (no newsletter). A store's members are
  its customers with an active subscription to a plan product; Kaizena Flow's are accounts on a live store or workspace with an active or
  trialing plan. How it differs from the plan above: after buying, the reader is not yet brought back to the page (D979's next step).
- **Phase 3** (14 December 2026): see D981. *Readers who pay for this page*: one price in the main country and *Lock with this price* make
  the page's pass, a hidden digital product priced per country through `set_price`; Customise holds the days and the other countries'
  prices. The reader pays through Buy now and reads on; the order page links the page; a guest who paid opens it by signing in with the
  order's email. A refund of the whole order ends it. How it differs from the plan above: the price is saved from the lock field at once
  (a price is a product's, not a draft's), and the reader is not yet brought back to the page after paying (D979's next step).
- **Phase 4** (14 December 2026): see D988. Each locked page's key and last 30 days in the Pages and Articles lists ("Free with email · 42
  opened in 30 days", "Pay to read · 12 sold for 588 kr in 30 days") and in its *Who may read it* card; Kaizena Flow's own lists the same,
  with readers who opened. How it differs from the plan above: no `lock_content` tool: `edit_page` takes `lock` and `unlock` on the draft,
  as every edit, and `publish_page` keeps the owner's approval; `list_pages` gives each locked page's counts.
- **Phase 5** (14 December 2026): see D990. *Let readers open a few locked pages free each month* in *Who may read it* (three, or Lisa's number);
  a reader who allowed preference cookies reads that many locked pages a month whole, under a line saying how many are left, and then meets
  the lock with a line saying the month's are read. How it differs from the plan above: the count is a preference cookie on the reader's
  device, not a server's count, so a reader without consent meets the lock and the gate never asks for consent.
- **Phase 6** (14 December 2026): see D992. *Give it by link* under a locked page's *Who may read it*: *Make a gift link* (a month, or a week,
  three months or a year) shows the address once; whoever follows it reads the page whole under a line saying it is a gift, until it ends
  or is stopped, and the list says how often each was followed. How it differs from the plan above: the link goes through `/api/unlock` and
  a necessary cookie, not a signed address on the page itself, so the page stays prerendered.
- **Phase 7** (14 December 2026): see D993. *Open it to the whole company when its main account has the plan* (or *has bought it*) under a
  members or paid lock, offered while the store's Business feature is on; everyone in a company that is switched on reads when its main
  account holds the key. How it differs from the plan above: no switch for Kaizena Flow's own pages, whose members key is a team's already.
- **Phase 8** (14 December 2026): see D994. *Pay* and a members lock's *Buy now* bring the buyer back from Stripe to the page, which opens
  for that browser while the order holds the key. How it differs from the plan above (phase 2's *signed in by the order*): the order is kept
  in a necessary cookie with its payment's reference, and no account is signed in, since Stripe takes whatever email is typed.
- **Budgets** (14 December 2026, D974 and D979):
  - The builder's budgets (14 December 2026, after its first push went red): the canvas's lock line and email box stand-in
    (`lock-canvas.tsx`), the box's settings (`unlock-fields.tsx`) and the *Who may read it* fields (`page-reader-fields.tsx`) load where they
    are drawn, as the Christmas calendar's stand-in now does too; the lock line uses classes the stylesheet had; and the page editors no
    longer hand `builderVersions` beside `builder`, whose two groups it repeated (the versions dialog reads them from `builder`,
    `DifferenceList`).
  - The words and the store pages (14 December 2026, the second push): Flight sends an object once, so `builderVersions` beside `builder`
    had cost almost nothing; the builder came back under its words baseline when D979 moved the lock field's and the checker's words to
    the settings panel's. Every store page's list of lazy parts names the email box (`UnlockBox`), and the order page measured 652,216 against
    652,000: its first-scripts budget is 653,000, as D928 raised it for the calendar.
