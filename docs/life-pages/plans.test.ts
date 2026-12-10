// Kaizena Life's pricing (`/plans`, *Pricing* in the header, the store *Kaizena Life*), made in ink on 10 December 2026 from the site map
// (docs/life-pages/site-map.md, *The pages*: "Free and Plus only (Pro is never named). 14 days of everything with no card. What each plan
// includes, from the app's plan definitions; prices only from the store's plans block, never in the words. Cancelling, and questions").
//
// What each plan holds is read from the app (lifesaver-app), not from the old page:
// - Free (`subscription_plans` free, "Default tier for users without an active paid subscription", supabase/migrations/
//   20260620120000_subscription_plans.sql): Today, the calendar, tasks, projects, checklists, reminders, notes, contacts, community, the
//   Podcast Studio (addon.podcast_studio), email and the assistant (app-features.md section 4, from production `plan_entitlements`). Family
//   and the shopping list have no gate (`app/app/family/layout.tsx`, `app/app/groceries`); Work is "not behind a plan"
//   (`app/app/work/layout.tsx`, `lib/billing/feature-keys.ts`).
// - Plus adds the areas behind `requireFeaturePage()`: Money (`page.finances`, `app/app/money/page.tsx`), Household, Training, Analytics and
//   the activity log (`app/app/{household,training,analytics,activity}/layout.tsx`), and one space of your own beside the built-in Personal
//   and Work (`lib/spaces/limits.ts`, DEFAULT_BY_SLUG free 0, plus 1; `messages/en/spaces.json` quota.builtInsFree, field.namePlaceholder).
//   The keys the plan also lists but nothing enforces (integrations, sharing, AI capture, the Gantt view) are not sold as Plus here.
// - The trial: 14 days of every feature, no card (`supabase/migrations/20261112170955_onboarding_trial_and_quiet_defaults.sql`); after it the
//   trial's features pause until a plan is chosen (`messages/en/today.json` trial.ended*).
// - Buying and cancelling: plans are sold in the store with the email you sign in with, and unlock in the app by themselves
//   (`messages/en/billing.json` store.*); Settings, Billing in the app leads to the store (`lib/billing/life-store.ts`). The store's
//   subscription page cancels in one click and the plan lasts to the end of the paid period (`subscription-section.tsx`), reached from the
//   order email's *See or change the subscription* (`src/server/shopper-emails.ts`, `src/lib/email-text.ts`); then the account is on Free.
// - Prices: the store's (VAT included, the market's currency, monthly or yearly), drawn by the Plans block where the page is shown (D912).
//
// Held back:
// - The store's Plans block, until the store has a category that holds Plus alone (`PLUS_ONLY`): the block draws a category's plans (D914),
//   and the three plan products, Free, Plus and the one this site never names, share one category, *Plans* (production, 10 December). Drawn
//   as it is, it would name the third and give Free's card a checkout. Until then Plus's card leads to the 14 days of everything.
// - The site map's touch (tick the parts you want and see which plan covers them): not built. It needs inputs in the page, and the builder's
//   blocks have none (an HTML component runs sandboxed and cannot read the store's plans); a clear comparison of the two plans stands in.
// - Any amount of money, a "most popular" mark, the add-ons the old page priced.
import { expect, it } from "vitest";

import { DISPLAY, GRAPHITE, INDIGO, INK, MIST, PAPER, SEAM, STONE, px } from "../site-pages/ink";
import { margin, pad } from "../site-pages/parts";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, START_HREF, t, type Item, type LifeKit } from "./life";

/**
 * The store's product category holding Plus alone (D914), for the Plans block to draw Plus's price and button. None yet: Free, Plus and the
 * plan this site never names share one category, *Plans* (`0c05a23a-e5ca-4f90-86e8-446a9c3c36ae`, production, 10 December). The owner makes
 * one (Products, Categories), sets its id here, and Plus's card shows the price and *Choose Plus* from the store.
 */
const PLUS_ONLY: string | null = null;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`Free for as long as you like. ${quiet("Plus when you want more.")}`),
    lead: [
      { text: t("Every new account starts with 14 days of everything, with no card."), bold: true },
      { text: t(" After that you keep Free, or choose Plus.") },
    ],
    link: { text: t("See every feature"), href: "/features" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The two plans, side by side on the window's backdrop: what each holds in a sentence, and its button. Free signs up; Plus shows the
// store's price and checkout (the Plans block) once the store has Plus in a category of its own, and the 14 days of everything until then.
const card = (k: LifeKit, o: { name: string; lead: string; line: string; blocks: unknown[]; className: string }) => ({
  id: k.id(),
  className: `kl-plan ${o.className}`,
  radius: 20,
  border: { style: "solid", color: SEAM, width: { top: 1, left: 1, right: 1, bottom: 1 } },
  background: { type: "color", color: GRAPHITE },
  style: pad(40, 40, 40),
  at: { sm: { style: pad(28, 24, 28) } },
  blocks: [
    k.heading(2, o.name, 40, { phone: 32, extra: { className: "kl-plan-name" } }),
    k.words([{ text: o.lead, bold: true }, { text: o.line }], { size: 17, extra: { style: margin(8, 0, 0, 0) } }),
    ...o.blocks,
  ],
});

const plusBuy = (k: LifeKit) =>
  PLUS_ONLY
    ? [
        {
          id: k.id(),
          type: "plans",
          categoryId: PLUS_ONLY,
          decimals: "hide_whole",
          switcher: true,
          className: "kl-price",
          buttonLabel: t("Choose Plus"),
          buttonHref: "",
        },
      ]
    : [k.mainAction("left", { label: t("Try Plus for 14 days"), href: START_HREF })];

const plans = (k: LifeKit) => ({
  id: k.id(),
  type: "row",
  layout: "2",
  htmlId: "plans",
  gap: 24,
  equalHeight: true,
  contentMax: 1200,
  style: pad(16, 24, 120),
  background: { type: "color", color: INK },
  at: { md: { gap: 20 }, sm: { gap: 16, contentMax: 480, style: pad(8, 12, 72) } },
  columns: [
    card(k, {
      name: t("Free"),
      className: "kl-free",
      lead: t("No card, no end date."),
      line: t(" Today, the calendar, tasks and projects, the family, the shopping list, contacts, community, the Podcast Studio and the assistant."),
      blocks: [k.mainAction("left", k.start())],
    }),
    card(k, {
      name: t("Plus"),
      className: "kl-plus",
      lead: t("Everything in Free, and more."),
      line: t(" Money, Household, Training, Analytics, the activity log and a space of your own."),
      blocks: plusBuy(k),
    }),
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What each plan holds, part by part: the app's areas grouped as the header's menu is, the assistant last. A tick where the plan has it.
const YES = "{{check}}";
const NO = "—";
type Line = [part: string, free: boolean];
const GROUPS = (): { name: string; lines: Line[] }[] => [
  {
    name: t("Your day"),
    lines: [
      [t("Today, with its briefing"), true],
      [t("The calendar, and planning the week"), true],
      [t("Tasks, projects, checklists and reminders"), true],
      [t("Notes, with recordings"), true],
    ],
  },
  {
    name: t("Home"),
    lines: [
      [t("The family: a shared calendar, a wall display, challenges and wish lists"), true],
      [t("The shopping list, with its budget and receipts"), true],
      [t("Money: income, spending, savings, debt and a budget"), false],
      [t("Household: categories and repeating expenses"), false],
    ],
  },
  {
    name: t("You"),
    lines: [
      [t("Contacts"), true],
      [t("Community"), true],
      [t("Podcast Studio"), true],
      [t("Work, from your Kaizena Flow store"), true],
      [t("Training"), false],
      [t("Analytics"), false],
      [t("The activity log"), false],
      [t("Spaces: Personal and Work"), true],
      [t("A space of your own, such as Business or Studies"), false],
    ],
  },
  {
    name: t("The assistant"),
    lines: [
      [t("Typing and talking"), true],
      [t("Its memory, personas and the morning briefing"), true],
      [t("Email, routines, calls and texts"), true],
    ],
  },
];

const compare = (k: LifeKit) => {
  const groups = GROUPS();
  const rows = [[t("What you get"), t("Free"), t("Plus")], ...groups.flatMap((g) => g.lines.map(([part, free]) => [part, free ? YES : NO, YES]))];
  // A section's name above its first row (the header is row 0).
  const sections: (string | null)[] = [null];
  for (const g of groups) g.lines.forEach((_, i) => sections.push(i === 0 ? g.name : null));
  return {
    id: k.id(),
    type: "row",
    layout: "1",
    moreLines: ["1"],
    htmlId: "compare",
    gap: 40,
    contentMax: 1200,
    style: pad(24, 24, 120),
    background: { type: "color", color: INK },
    at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(16, 20, 72) } },
    columns: [
      {
        id: k.id(),
        blocks: [
          k.headline(t(`Free and Plus, part by part. ${quiet("Most of it is in both.")}`)),
          k.under([
            { text: t("Plus adds Money, Household, Training, Analytics, the activity log and a space of your own."), bold: true },
            { text: t(" Everything else is in Free.") },
          ]),
        ],
      },
      {
        id: k.id(),
        blocks: [
          {
            id: k.id(),
            type: "table",
            rows,
            sections,
            header: true,
            rowHeaders: true,
            mobile: "scroll",
            fixedHeader: "never",
            headerColor: PAPER,
            sectionColor: STONE,
            iconColor: INDIGO,
            className: "kl-table",
            typography: { text: { color: MIST, size: px(16), lineHeight: { unit: "", value: 1.5 } } },
          },
        ],
      },
    ],
  };
};

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. How paying works: the trial, the price, cancelling and the email to buy with.
const PAYING = (): Item[] => [
  {
    icon: "gift",
    name: t("14 days of everything"),
    line: t("Every new account starts with all of Plus, with no card. After 14 days the Plus parts pause until you choose Plus."),
  },
  {
    icon: "calendar",
    name: t("Monthly or yearly"),
    line: t("Pay for Plus by the month or by the year, in your currency, with VAT included."),
  },
  {
    icon: "rotateCcw",
    name: t("Cancel in one click"),
    line: t("From the link in your order email or from Billing in the app. Plus lasts to the end of the period you paid for, then you are on Free."),
  },
  {
    icon: "mail",
    name: t("The same email"),
    line: t("Buy Plus with the email you sign in with, and it unlocks in the app by itself."),
  },
];

const paying = (k: LifeKit) =>
  k.band({
    title: t(`How paying works. ${quiet("No surprises.")}`),
    under: [
      { text: t("Plus is sold in our store, on Kaizena Flow."), bold: true },
      { text: t(" Billing in the app's settings brings you here.") },
    ],
    facts: PAYING(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do I need a card to start?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" Sign up with your email, and you have 14 days of everything. Free stays free after that.") },
        ],
      },
      {
        q: t("What happens after the 14 days?"),
        a: [
          { text: t("You are on Free, unless you choose Plus."), bold: true },
          { text: t(" Money, Household, Training, Analytics and the activity log pause, and come back when you choose Plus.") },
        ],
      },
      {
        q: t("Can I cancel at any time?"),
        a: [
          { text: t("Yes, in one click."), bold: true },
          { text: t(" Plus lasts to the end of the period you paid for, and then you are on Free.") },
        ],
      },
      {
        q: t("Are the prices with VAT?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Prices include VAT and are shown in your currency.") },
        ],
      },
      {
        q: t("Is the assistant in Free?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Typing, talking, its memory and the morning briefing are in Free, and so is the Podcast Studio.") },
        ],
      },
      {
        q: t("Can I buy Plus in the app?"),
        a: [
          { text: t("Plus is sold here, in our store."), bold: true },
          { text: t(" Billing in the app's settings brings you here. Buy with the email you sign in with, and Plus unlocks in the app by itself.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: Start free, and every feature (the page is the plans: the kit's link to them would lead here).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Start free. ${quiet("Decide on Plus later.")}`),
    lead: [
      { text: t("No card needed."), bold: true },
      { text: t(" Every new account starts with 14 days of everything.") },
    ],
    link: { text: t("See every feature"), href: "/features" },
  });

// The page's own CSS: the look (inkCss), then the plans and the table. A plan's name in Mona Sans; its button at the foot of its card so both
// line up; the Plans block's own card and name hidden inside Plus's, which has both already. The table's parts in Paper, its sections small
// capitals in Stone, a dash in Stone; on a phone the three columns stay side by side, the parts' names wrapping.
const OWN = [
  `.kl-plan{display:flex;flex-direction:column}.kl-plan>:last-child{margin-top:auto!important}`,
  `.kl-plan-name{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif}`,
  `.kl-price [data-kz-text=name]{display:none}.kl-price .rounded-card{border:0;background:none;padding:0;box-shadow:none}`,
  `.kl-table th[scope=row]{color:${PAPER};font-weight:500}.kl-table td,.kl-table th{padding-block:14px}`,
  `.kl-table th[scope=colgroup]{background:none;border-color:${SEAM};font-size:13px;letter-spacing:.08em;text-transform:uppercase;padding-top:28px}`,
  `.kl-table table{min-width:0}.kl-table td{color:${STONE};text-align:center}.kl-table td,.kl-table thead th:not(:first-child){width:96px;text-align:center}`,
  `@media (max-width:767px){.kl-table td,.kl-table thead th:not(:first-child){width:56px;padding-inline:4px}.kl-table th[scope=row]{padding-left:0}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Pricing"),
    slug: "plans",
    seo: {
      title: t("Pricing: Free and Plus, 14 days of everything"),
      description: t("Kaizena Life is free with no card and no end date. Plus adds Money, Household, Training and Analytics. New accounts start with 14 days of everything."),
    },
    rows: [hero(k), plans(k), compare(k), paying(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const plansPage = () => lifePage("plans", build);

lifeChecks("plans", plansPage);

it("shows Free and Plus only, signs Free up, and writes no price", () => {
  const page = plansPage();
  const json = JSON.stringify(page);
  expect(json).toContain(`"href":"${START_HREF}"`);
  expect(json).toContain('"href":"/features"');
  expect(json).not.toContain('"href":"#');
  // Pro is never named, nor a most popular plan, nor any amount of money.
  expect(json).not.toMatch(/\bPro\b|most popular|€|\bEUR\b|\bNOK\b|\bSEK\b|\d+ ?(kr|euro)|premium|offline|App Store/i);
  // Free's card signs up: its only button is the app's sign-up.
  const row = page.rows[1] as { columns: { blocks: { type: string; first?: { href: string } }[] }[] };
  const free = row.columns[0].blocks.filter((b) => b.type === "dualButton" || b.type === "plans");
  expect(free).toHaveLength(1);
  expect(free[0].first?.href).toBe(START_HREF);
  // Each line of the comparison is a part with a tick or a dash, Plus ticking every one.
  const table = (page.rows[2] as { columns: { blocks: { type: string; rows: string[][] }[] }[] }).columns[1].blocks[0];
  expect(table.type).toBe("table");
  for (const [, free, plus] of table.rows.slice(1)) {
    expect(["{{check}}", "—"]).toContain(free);
    expect(plus).toBe("{{check}}");
  }
});

// The store's price for Plus, once the store has a category holding Plus alone (PLUS_ONLY).
if (PLUS_ONLY) {
  it("draws Plus's price from the store's Plans block, filtered to Plus", () => {
    const json = JSON.stringify(plansPage());
    expect(json).toContain(`"categoryId":"${PLUS_ONLY}"`);
  });
} else {
  it.todo("draws Plus's price from the store's Plans block once the store has a category holding Plus alone (PLUS_ONLY)");
}
