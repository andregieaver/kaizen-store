// Kaizena Life's shopping list page (/shopping-list): a new page (docs/life-pages/site-map.md, *The pages*): one live list for the
// household, what is probably running out, what is often bought, receipts read from a photo, a monthly budget, insights and the Sunday
// recap; it links up to the family page and across to Money.
//
// Sources (the app's code wins: /home/user/lifesaver-app): the list is in every plan (`/app/groceries` opens a checklist with no plan gate;
// `server/actions/groceries.ts` falls back to the person's own space without a family) and live for everyone on it
// (`components/checklists/checklist-realtime-bridge.tsx`). Its words are the app's (`messages/en/checklists.json` `groceries.*`): the
// suggestions *Probably running out* (`lib/groceries/insights.ts` `forecast`: a steady rhythm of 1 to 60 days, nearly due, not on the
// list) and *Often bought* with *Bought # times*, *Already on the list*, *Later*, prices per pack or per kg with *Same as last time* and
// a price history, the totals *Left* and *In the basket*, *Finish shopping trip*, the receipt (`groceries.receipt.*`,
// `server/actions/grocery-receipts.ts`: read, checked by you, saved as a trip with its prices) and the monthly budget
// (`groceries.budget.*`, `components/groceries/shopping-budget.tsx`: from the date you choose, by week, at this pace). The sections are
// the family's defaults (`messages/en/family.json` `defaults.grocerySections`), more than one shopping list `listType.shoppingHint`;
// insights, the rhythm, staples, badges, the year and the Sunday recap are the family's (`family.json` `insights.*`, `year.*`;
// `insights.noFamily`; `lib/notifications/dispatch-grocery-recap.ts`, Sundays at 18:00). The assistant's tool `add_to_groceries`
// (`lib/agent/mcp-tools.ts`: "we're out of coffee"). Held back: barcode prices from Norwegian chains and *cheaper today* (they come
// from one country's shops); a link from a trip to Money (there is none); any amount.
//
// Its one signature touch: the shop. Things are ticked off one by one as the window comes into view (`data-fx-in`), the bar under
// *In the basket* grows with each, and *Finish shopping trip (4)* appears once the fourth is in. A count, never an amount. Never with
// reduced motion: without it the window shows the trip as it ends.
import { expect, it } from "vitest";

import { INDIGO, SEAM, STONE } from "../site-pages/ink";
import { MARKS, partOf, SHOW, TICK } from "./batch-c";
import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type Item, type LifeKit } from "./life";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero; its link goes to the closest page, Kaizena Life for families.
const hero = (k: LifeKit) =>
  k.hero({
    title: t(`One shopping list for everyone at home. ${quiet("It changes as you shop.")}`),
    lead: [
      { text: t("Add it at home, tick it off in the shop."), bold: true },
      { text: t(" Everyone sees the same list as it changes, and it learns what you buy and how often.") },
    ],
    link: { text: t("See Kaizena Life for families"), href: "/families" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: the family's Groceries list (`defaults.groceries`, the family `defaults.name`), its suggestions as chips, three
// of its sections, *Later*, and what is in the basket. The things on it are an illustration (D916).
const list = (k: LifeKit) =>
  k.win({
    bar: t("Groceries"),
    parts: [
      { kind: "title", title: t("Groceries"), aside: t("Our family") },
      { kind: "rows", icon: "sparkles", title: t("Probably running out"), items: [{ text: t("Coffee"), tone: "neutral" }, { text: t("Oat milk"), tone: "neutral" }] },
      {
        kind: "checklist",
        title: t("Fruit and vegetables"),
        half: true,
        items: [
          { text: t("Bananas"), done: true },
          { text: t("Tomatoes"), done: false },
          { text: t("Avocados × 2"), done: false },
        ],
      },
      {
        kind: "checklist",
        title: t("Dairy and eggs"),
        half: true,
        items: [
          { text: t("Milk"), done: true },
          { text: t("Eggs (12)"), done: true },
          { text: t("Butter"), done: false },
        ],
      },
      {
        kind: "checklist",
        title: t("Bread"),
        half: true,
        items: [
          { text: t("Rye bread"), done: true },
          { text: t("Crispbread"), done: false },
        ],
      },
      { kind: "checklist", title: t("Later"), half: true, items: [{ text: t("Birthday candles"), done: false }] },
      { kind: "title", title: t("In the basket"), aside: t("Finish shopping trip (4)"), asideTone: "accent", asidePill: true },
      { kind: "progress", value: 44 },
    ],
    alt: t(
      "The family's shopping list in Kaizena Life: Coffee and Oat milk suggested as probably running out, the list in sections, and Bananas, Milk, Eggs and Rye bread ticked off one by one into the basket, ready to finish the shopping trip.",
    ),
    extra: {
      className: "kl-list",
      motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } },
    },
  });

const stage = (k: LifeKit) => k.stage([list(k)], { className: "kl-shop" });

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The list: suggestions, sections, duplicates, Later, prices, several lists.
const LIST = (): Item[] => [
  {
    icon: "sparkles",
    name: t("Probably running out"),
    line: t("What you buy on a steady rhythm comes up as a one-tap suggestion when it is nearly due, before anyone has to remember it."),
  },
  {
    icon: "star",
    name: t("Often bought"),
    line: t("Start typing and what you buy most comes first, with how many times you have bought it."),
  },
  {
    icon: "check",
    name: t("Never twice"),
    line: t("Add milk when it is already there and the list says so, even when it was written a little differently."),
  },
  {
    icon: "clipboardList",
    name: t("Sorted into sections"),
    line: t("Fruit and vegetables, bread, dairy and eggs, meat and fish, frozen, dry goods and household, as a shop is laid out."),
  },
  {
    icon: "clock",
    name: t("Later"),
    line: t("Drag what can wait to Later, and it stays there for another trip."),
  },
  {
    icon: "tag",
    name: t("Prices as you shop"),
    line: t("Type a price, per pack or per kg, and the list adds up what is left and what is in the basket, and keeps each thing's price history."),
  },
  {
    icon: "listChecks",
    name: t("A list for each need"),
    line: t("More than one shopping list, each with its own prices, totals, trips and insights."),
  },
];

const listRow = (k: LifeKit) =>
  k.list({
    title: t(`It learns what you buy. ${quiet("And says what is running out.")}`),
    under: [
      { text: t("A list that remembers for you."), bold: true },
      { text: t(" Everything added and ticked off is remembered, so the list knows your staples and how often you need them.") },
    ],
    items: LIST(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. After the shop: the trip, the receipt, the budget, insights and the Sunday recap.
const AFTER = (): Item[] => [
  {
    icon: "shoppingCart",
    name: t("Finish the trip"),
    line: t("What is ticked off is saved as a shopping trip and leaves the list, ready for the next one."),
  },
  {
    icon: "camera",
    name: t("Read the receipt"),
    line: t("Take a photo of a receipt. The shop, the time, the items and their prices are read for you to check before it is saved."),
  },
  {
    icon: "wallet",
    name: t("A monthly budget"),
    line: t("Set an amount for each month from the date you choose, such as payday, and see each week and where the month is heading."),
  },
  {
    icon: "bell",
    name: t("The Sunday recap"),
    line: t("Sundays at 18:00: the week's trips, the streak and what is running out. Insights show your rhythm, staples and badges."),
  },
];

const after = (k: LifeKit) =>
  k.band({
    title: t(`After the shop. ${quiet("The list keeps count.")}`),
    under: [
      { text: t("Every trip is remembered."), bold: true },
      { text: t(" Finished trips and what is in the basket count towards the month's budget.") },
    ],
    facts: AFTER(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with (site-map.md, *Links between pages*): the family and Money, and what the assistant does here.
const works = (k: LifeKit) =>
  k.worksWith({
    pairs: [
      {
        icon: "users",
        name: t("For families"),
        line: t("The family shares one Groceries list, and gets the insights, the shopping year and the Sunday recap."),
        href: "/families",
        link: t("See Kaizena Life for families"),
      },
      {
        icon: "wallet",
        name: t("Money"),
        line: t("Income, expenses, savings and debt, with a budget and a three-month forecast for the rest of your money. In Plus."),
        href: "/money",
        link: t("See Money"),
      },
    ],
    assistant: t("Say “we're out of coffee” and the assistant puts it on the list, once, even if someone has already added it."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: the family, live changes, prices, receipts, the plan.
const questions = (k: LifeKit) =>
  k.questions({
    items: [
      {
        q: t("Do I need a family to use it?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" On your own you get your own list. In a family everyone shares it, and insights and the Sunday recap come with the family.") },
        ],
      },
      {
        q: t("Does everyone see a change straight away?"),
        a: [
          { text: t("Yes."), bold: true },
          { text: t(" Add or tick something on one phone and it changes on the others while they look at it.") },
        ],
      },
      {
        q: t("Do I have to add prices?"),
        a: [
          { text: t("No."), bold: true },
          { text: t(" A list works without them. Add a price when you like, and the totals, the budget and the price history use it.") },
        ],
      },
      {
        q: t("How is a receipt read?"),
        a: [
          { text: t("An AI model reads the photo."), bold: true },
          { text: t(" You see the shop, the time, each item and its price, and correct anything before the trip is saved.") },
        ],
      },
      {
        q: t("What does it cost?"),
        a: [
          { text: t("Nothing."), bold: true },
          { text: t(" The shopping list is in every plan, Free included.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end: Start free, and the plan it needs (`k.plan`).
const end = (k: LifeKit) =>
  k.end({
    title: t(`Write it once. ${quiet("Everyone sees it.")}`),
    lead: [
      { text: t("Free, with no card."), bold: true },
      { text: t(" Start a list on your own, or make a family and share one.") },
    ],
    link: k.plan("free"),
  });

// The page's own CSS: the look (inkCss), then the touch. The window is as narrow as a list is; marks grey and green, not Saffron (nothing
// waits for a yes); the suggestions as the app's chips; Later in a dashed box, as the place to drop things; the basket's bar green. With
// motion, once in view: four lines ticked in turn, the bar a step longer with each, then the button with its count.
const p = partOf(".kl-list");
const pIn = partOf(".kl-list[data-fx-in]");
const tick = (part: number, line: number, at: number) => `${pIn(part)} li:nth-child(${line})>span{animation:kl-tick .3s ${at}s both}`;
const OWN = [
  `.kl-list .kz-app-preview{max-width:720px;margin:0 auto}`,
  MARKS(".kl-list"),
  `${p(2)} ul{flex-flow:row wrap;gap:8px}${p(2)} li{border:1px solid ${SEAM};border-radius:999px;padding:4px 12px 4px 10px;gap:6px}`,
  `${p(2)} li>span[aria-hidden]{display:none}${p(2)} li::before{content:"+";color:${INDIGO};font-weight:600}`,
  `${p(6)}{border:1px dashed ${SEAM};border-radius:12px;padding:12px}${p(6)} li>span:last-child{color:${STONE}}`,
  `${p(8)}>div>div{background:#22a04b!important}`,
  TICK,
  SHOW,
  "@keyframes kl-fill{from{width:0}}",
  `@media (prefers-reduced-motion:no-preference){${tick(3, 1, 0.9)}${tick(5, 1, 1.7)}${tick(4, 1, 2.5)}${tick(4, 2, 3.3)}`,
  `${pIn(8)}>div>div{animation:kl-fill 3.2s steps(4,end) .4s both}${pIn(7)} [data-kz-text=meta]{animation:kl-show .3s 3.8s both}}`,
];

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Shopping list"),
    slug: "shopping-list",
    seo: {
      title: t("Shopping list for the whole household | Kaizena Life"),
      description: t(
        "One live shopping list for everyone at home. It suggests what is running out, reads receipts, keeps a monthly budget and sends a Sunday recap. Free.",
      ),
    },
    rows: [hero(k), stage(k), listRow(k), after(k), works(k), questions(k), end(k)],
    css: inkCss(...OWN),
  });
}

export const shoppingListPage = () => lifePage("shopping-list", build);

lifeChecks("shopping-list", shoppingListPage);

it("starts free, links the family and Money, and names no amount or chain", () => {
  const { css, ...doc } = shoppingListPage();
  const page = JSON.stringify(doc);
  expect(page).toContain("https://kaizenalife.com/sign-up");
  for (const href of ["/families", "/money", "/assistant", "/plans"]) expect(page).toContain(`"href":"${href}"`);
  expect(page).not.toContain('"href":"#');
  expect(page).toContain("In every plan, Free included");
  // No barcode prices from one country's chains, no "cheaper", no currency (the claims check finds any amount), no phone apps, no "Pro".
  expect(page).not.toMatch(/barcode|Kassalapp|cheaper|Rema|Kiwi|Meny|iPhone|Android|App Store|offline|\bPro\b|€|\bkr\b/i);
  expect(page).toContain('"trigger":"view"');
  expect(css).toContain("prefers-reduced-motion:no-preference");
});
