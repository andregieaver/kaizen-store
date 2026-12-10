// Kaizena Life's Money page (/money): a new page (docs/life-pages/site-map.md, *The pages*): income, expenses, savings, debt and a
// budget, a three-month forecast and receipts read from a photo, with no bank connection, said plainly. In Plus.
//
// Sources (the app's code wins: /home/user/lifesaver-app): the page is Cash Flow in the app (`messages/en/common.json` `nav.money`) and
// needs Plus (`app/app/money/page.tsx`, `page.finances`; docs/life-pages/app-features.md, plans); new accounts get 14 days of everything
// (`supabase/migrations/20261130085339_room_feature_switches.sql`, `trial_end`, not family-invite accounts). Its three modes, the month
// (income, expenses and savings as filters), the budget and debt (`components/finances/finances-tabs.tsx`), the comparison of budget and
// actual (`compare.intro`), the forecast (`forecast.*`; `server/queries/finance-forecast.ts`: budget lines, recurring expenses of life
// areas and work, salary and invoices; `components/finances/cashflow-forecast-card.tsx`: income and expenses for each of three months),
// debt by importance (`debt.*`), categories and subcategories (`budget.addMain.*`), copying a budget (`budget.duplicate.*`): all
// `messages/en/finances.json`. Recurring expenses `messages/en/lifeArea.json` (`recurringExpenses.label`, `expenses.syncedToBudget`).
// Receipts (`transaction.scanReceipt`, `uploadReceipt`, `receiptScanned`; `components/finances/add-transaction-modal.tsx`: the amount,
// category, date and note filled in). The currency (`components/settings/finance-currency-settings.tsx`, `messages/en/settings.json`
// `finance.currency.*`). The warning on Today (`components/today/forecast-nudge.tsx`, `today.json` `nudge.deficitTitle`). The assistant's
// tools (`lib/agent/mcp-tools.ts`: `create_transaction`, `finance_overview`, `delete_transaction` asks first). No bank connection:
// entries are manual (app-features.md). Held back: any amount, and the shopping trips (they do not reach Money).
//
// Its one signature touch: the forecast bending. As the window comes into view (`data-fx-in`) a repeating cost, *Car lease*, joins the
// recurring expenses, and the three months' expense bars rise with it, the second past its income. Drawn as the app draws it, income in
// green and expenses in red; no amount anywhere. Never with reduced motion: without it the window shows the forecast with the lease in.
import { expect, it } from "vitest";

import { partOf, sideChosen } from "./batch-c";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero; its link goes to the closest page, the shopping list and the budget it keeps.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Your money, month by month. ${quiet("And the three months ahead.")}`),
    lead: [
      { text: t("Income, expenses, savings, debt and a budget, in one place."), bold: true },
      { text: t(" Add what comes in and goes out, or scan a receipt, and the forecast shows where the next three months are heading. In Plus.") },
    ],
    link: { text: t("See the shopping list and its budget"), href: "/shopping-list" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: Cash Flow in the app's frame, its menu on Cash Flow (`components/app-shell/nav-defs.tsx`): the month, the
// recurring expenses, the forecast, the latest entries and the debts, their words the app's. The entries are an illustration (D916).
const cash = (k: LifeKit) =>
  k.win({
    bar: t("Cash Flow"),
    side: [t("Today"), t("Calendar"), t("Planning"), t("Life"), t("Health"), t("Cash Flow")],
    parts: [
      { kind: "title", title: t("Cash Flow"), aside: t("December 2026") },
      {
        kind: "rows",
        icon: "rotateCcw",
        title: t("Recurring expenses"),
        half: true,
        items: [
          { text: t("Rent"), tone: "neutral" },
          { text: t("Phone and internet"), tone: "neutral" },
          { text: t("Car lease"), tone: "accent" },
        ],
      },
      {
        kind: "pairs",
        title: t("Cash-flow forecast"),
        legendFirst: t("Income"),
        legendSecond: t("Expenses"),
        values: [
          [80, 70],
          [78, 84],
          [80, 74],
        ],
        caption: t("Projected income vs expenses, next 3 months."),
        half: true,
      },
      {
        kind: "rows",
        icon: "wallet",
        title: t("Recent"),
        half: true,
        items: [
          { text: t("Groceries · Expense"), tone: "neutral" },
          { text: t("Salary · Income"), tone: "success" },
          { text: t("Savings account · Savings"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "creditCard",
        title: t("Debts"),
        half: true,
        items: [
          { text: t("Car loan · High"), tone: "warning" },
          { text: t("Credit card · Medium"), tone: "neutral" },
        ],
      },
    ],
    alt: t(
      "Cash Flow in Kaizena Life: recurring expenses, the latest entries, debts by importance, and the cash-flow forecast for the next three months. A car lease joins the recurring expenses and the forecast's expense bars rise, the second month's above its income.",
    ),
    extra: {
      className: "kl-cash",
      motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } },
    },
  });

const stage = (k: LifeKit) => k.stage([cash(k)], { className: "kl-money" });

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The month, the budget, the comparison, debt, repeating costs and categories.
const PARTS = (): Item[] => [
  {
    icon: "calendarDays",
    name: t("The month"),
    line: t("Income, expenses and savings for the month, what is left of it, where the money went by category, and the latest entries."),
  },
  {
    icon: "wallet",
    name: t("A budget"),
    line: t("Plan each month's income, expenses and savings line by line, and copy one month's budget into the next."),
  },
  {
    icon: "activity",
    name: t("Budget against actual"),
    line: t("Compare puts what you planned beside what happened, category by category, for the month."),
  },
  {
    icon: "creditCard",
    name: t("Debt"),
    line: t("Each debt with what is owed, what is paid and what is left, sorted by how much it matters to you."),
  },
  {
    icon: "rotateCcw",
    name: t("Costs that repeat"),
    line: t("Rent, the phone, the car: add them once, per month, and they count in the budget and the forecast."),
  },
  {
    icon: "tag",
    name: t("Your own categories"),
    line: t("Group income, expenses and savings in the categories and subcategories that suit you."),
  },
];

const parts = (k: LifeKit) =>
  k.list({
    title: t(`Everything in, everything out. ${quiet("In one place.")}`),
    under: [
      { text: t("A month, a budget and your debts, side by side."), bold: true },
      { text: t(" In the app it is called Cash Flow.") },
    ],
    items: PARTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. No bank connection, receipts, the forecast and the warning on Today.
const FACTS = (): Item[] => [
  {
    icon: "plug",
    name: t("Added by you"),
    line: t("Type an entry yourself, or ask the assistant to. Nothing is read from a bank."),
  },
  {
    icon: "camera",
    name: t("Receipts read for you"),
    line: t("Scan a receipt with your phone's camera, or upload one. The amount, category, date and note are filled in for you to check."),
  },
  {
    icon: "calendar",
    name: t("Three months ahead"),
    line: t("Budget lines, repeating costs and salary make a forecast of income against expenses for each of the next three months."),
  },
  {
    icon: "bell",
    name: t("A warning on Today"),
    line: t("When a coming month looks tight, Today says so before it arrives."),
  },
];

const band = (k: LifeKit) =>
  k.band({
    title: t(`Entries are yours. ${quiet("No bank connection.")}`),
    under: [
      { text: t("You decide what goes in."), bold: true },
      { text: t(" Kaizena Life never connects to your bank, so nothing arrives unless you put it there.") },
    ],
    facts: FACTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with (site-map.md, *Links between pages*): Today and the shopping list, and what the assistant does here.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "calendarDays",
        name: t("Today and calendar"),
        line: t("When the forecast sees a tight month coming, Today tells you before it arrives."),
        href: "/today",
        link: t("See Today and the calendar"),
      },
      {
        icon: "shoppingCart",
        name: t("Shopping list"),
        line: t("The shopping list keeps a monthly budget of its own, counted from the trips you finish. Free."),
        href: "/shopping-list",
        link: t("See the shopping list"),
      },
    ],
    assistant: t("Tell it what you spent and it records the expense in the right category, or ask how the month is going."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: the bank, the forecast, the currency, the plan, the assistant.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Does it connect to my bank?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" You add what comes in and goes out, scan a receipt, or ask the assistant to record it. Nothing is read from a bank.") },
        ],
      },
      {
        q: t("What does the forecast count?"),
        a: [
          { text: t("What you have planned."), bold: true },
          { text: t(" Budget lines, recurring expenses, salary and invoices, for each of the next three months.") },
        ],
      },
      {
        q: t("Which currency does it use?"),
        a: [
          { text: t("The one you choose."), bold: true },
          {
            text: t(" Pick it in Settings: the euro, the pound, the Nordic currencies, the złoty, the Swiss franc, or the US, Canadian or Australian dollar."),
          },
        ],
      },
      {
        q: t("Which plan is it in?"),
        a: [
          { text: t("Plus."), bold: true },
          { text: t(" Sign up and you get 14 days of everything, Money included, with no card. Keep it with Plus.") },
        ],
      },
      {
        q: t("Can the assistant change my numbers?"),
        a: [
          { text: t("Only as you ask."), bold: true },
          { text: t(" It records what you tell it to, and asks you to confirm before it deletes an entry.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plan it needs (`k.plan`).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Know where the month is going. ${quiet("Before it gets there.")}`),
    lead: [
      { text: t("Start free, with no card."), bold: true },
      { text: t(" Every new account gets 14 days of everything, Money included. Keep it with Plus.") },
    ],
    link: k.plan("plus"),
  });

// The page's own CSS: the look (inkCss), then the touch. The menu on Cash Flow; the forecast in the app's colours (income green,
// expenses red, as `cashflow-forecast-card.tsx`), its expense bars growing from their foot. With motion, once in view: the car lease
// joins the recurring expenses, then the three expense bars rise with it.
const p = partOf(".kl-cash");
const pIn = partOf(".kl-cash[data-fx-in]");
const BARS = `${p(3)} .h-28>span>span`;
const OWN = [
  sideChosen(".kl-cash", 6),
  `${BARS}:first-child,${p(3)} [data-kz-text=meta]>span:first-child>span{background:#22a04b!important}`,
  `${BARS}:last-child,${p(3)} [data-kz-text=meta]>span:last-child>span{background:#e5484d!important}${BARS}:last-child{transform-origin:bottom}`,
  "@keyframes kl-in{from{opacity:0;transform:translateY(-6px)}}@keyframes kl-grow{from{transform:scaleY(.8)}}",
  `@media (prefers-reduced-motion:no-preference){${pIn(2)} li:last-child{animation:kl-in .4s .8s both}`,
  `${pIn(3)} .h-28>span>span:last-child{animation:kl-grow .8s cubic-bezier(.2,.8,.2,1) 1.4s both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Money"),
    slug: "money",
    seo: {
      title: t("Money: budget, spending and a forecast | Kaizena Life"),
      description: t(
        "Income, expenses, savings, debt and a budget, with a three-month forecast and receipts read from a photo. Your own entries: no bank connection.",
      ),
    },
    rows: [hero(k), stage(k), parts(k), band(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const moneyPage = () => lifePage("money", build);

lifeChecks("money", moneyPage);

it("starts free, says Plus and no bank, links its parts, and names no amount", () => {
  const { css, ...doc } = moneyPage();
  const page = JSON.stringify(doc);
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/shopping-list", "/today", "/assistant", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"text":"In Plus"');
  expect(page).toContain("No bank connection");
  // No bank link promised, no phone apps, no "Pro", no currency sign (the claims check finds any amount).
  expect(page).not.toMatch(/connects? (?:to )?your bank account|Open Banking|PSD2|iPhone|Android|App Store|offline|\bPro\b|€|\bkr\b|\$|£/i);
  expect(page).toContain('"trigger":"view"');
  expect(css).toContain("prefers-reduced-motion:no-preference");
});
