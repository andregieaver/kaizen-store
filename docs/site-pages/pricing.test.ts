// Pricing (`/pricing`, *Pricing* in the header), made again in ink on 9 December 2026 from the site map (docs/site-pages/site-map.md,
// *The pages*: "Four plans, 14 days free, the fee per sale, the AI a plan includes, extensions; the comparison once ticked").
//
// What changed: the live page was a heading and the Plans block, with the page's CSS hiding the comparison table (it said *Not included*
// in every cell while no plan had a feature ticked). The Plans block stays, with the owner's settings (euros, whole amounts, the switch
// between monthly and yearly with yearly first, Grow highlighted, the button to sign-up, the comparison on), now drawn on the window's
// backdrop; the CSS that hid the table is gone, because the block leaves the comparison out by itself until a plan has a feature ticked
// (`comparisonTable()`, src/lib/plan-offer.ts, `81d932e`). Around it, in ink: what a price is made of (the plan, the fee on each sale, the AI
// it includes, 14 days free), the extensions in their own block (read from the catalogue where the page is shown, as the plans are), and
// the questions people ask before they pay.
//
// No price, fee, allowance or count of plans is written in this page: the two blocks draw them from the database where the page is shown
// (`getPublicPlans()`, `getPublicExtensions()`), so the page never disagrees with what Flow charges.
//
// Held back:
// - The site map's signature touch, a sales slider that shows which plan costs least for your sales: not built. It would have to read the
//   plans' prices and fees in the visitor's browser, and nothing serves them there: an HTML component runs in a sandboxed frame of its own
//   origin (FRAME_SANDBOX, src/lib/html-frame.ts) that can read neither the page nor the site, and the platform's API needs a key
//   (`kfp_…`, src/app/api/platform/v1). Copying the numbers into the page would drift from the plans. It needs a block of its own (a
//   `plans` setting that draws the slider from `getPublicPlans()`), a product change for the lead.
// - The introductory offer ending 31 December (production, 9 December: *Introduction Offer*, 50 % off the first payment, from 2 to 31
//   December, on some plans) is an open question for the owner (site-map.md, *Open for the owner*): this page says nothing of it. The Plans
//   block shows a running campaign by itself (`m.campaignUntil()`, src/components/plans-view.tsx), so while it runs its banner and prices
//   show on this page as on the live one.
import { expect, it } from "vitest";

import { DISPLAY, INK, MIST, PAPER, SEAM, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { margin, pad } from "./parts";

const k = inkSite("pricing");
const { L } = k;

/** The plan the owner highlights on the live page (Grow, production `commerce.plans`, 9 December). */
const GROW = "2115202b-ae2c-490f-a1bf-caf105547f27";

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. 14 days free (TRIAL_DAYS, src/server/store-trial.ts). Every plan includes a store (`stores_owned`, at least 1 on each plan),
// its website (every store has its pages, D100) and AI each month (`ai_cost_month_micros` on each plan, production `plan_limits`,
// 9 December). Prices without VAT (docs/rules/admin/website.md, *Kaizen's plans on its own pages*: "shown without VAT"); the fee per sale
// lower on bigger plans (`plans.sale_fee_bps` falls from Basic to Plus in production; `storeFeeBps()`, docs/rules/admin/platform.md *Plans
// and billing*). The link: the builder's try, no account needed (`SANDBOX_PATH`, src/lib/sandbox.ts; site-map.md, *The header*).
const hero = () =>
  k.hero({
    title: L(`Pick a plan. ${quiet("Start with 14 days free.")}`, `Velg en plan. ${quiet("Start med 14 dager gratis.")}`),
    lead: [
      { text: L("Every plan includes a store, its website and AI each month.", "Hver plan har en nettbutikk, nettstedet til butikken og KI hver måned."), bold: true },
      { text: L(" Prices are without VAT, and the fee on each sale is lower on bigger plans.", " Prisene er uten mva., og gebyret per salg er lavere på større planer.") },
    ],
    link: { text: L("Try the builder first, no account needed", "Prøv byggeren først, uten konto"), href: "/admin/try" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The plans on the window's backdrop: the live page's Plans block with the owner's settings (production draft of `pricing`,
// 9 December), drawn where the page is shown. Its button label is the live page's, with its Norwegian (*Kom i gang*).
const plans = () =>
  k.stage(
    [
      {
        id: k.id(),
        type: "plans",
        currency: "EUR",
        decimals: "hide_whole",
        interval: "year",
        switcher: true,
        highlightId: GROW,
        comparison: true,
        className: "kf-plans",
        buttonLabel: L("Get started", "Kom i gang"),
        buttonHref: "/sign-up",
      },
    ],
    { className: "kf-pricing", htmlId: "plans", wide: true },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What a price is made of, a raised band of four facts.
const PARTS = (): Item[] => [
  // Monthly or yearly, the year for less (production `plan_prices`: each plan's year costs less than twelve months, 9 December); the card
  // says how much (`saveYearly`, src/lib/messages/en.ts). Change at any time, prorated (`choosePlan()`, docs/rules/admin/platform.md D18).
  {
    icon: "calendar",
    name: L("The plan", "Planen"),
    line: L("Pay monthly or yearly; a year costs less. Change plan whenever you like, and the difference is worked out for you.", "Betal månedlig eller årlig; et år koster mindre. Bytt plan når du vil, så regnes forskjellen ut for deg."),
  },
  // `storeFeeBps()` at checkout: the store's plan's fee (D18), shown on each card (`m.fee()`, plans-view.tsx), falling on bigger plans.
  {
    icon: "percent",
    name: L("A fee on each sale", "Et gebyr per salg"),
    line: L("A share of what your store sells, taken at checkout and shown on each plan. It gets smaller as the plan gets bigger.", "En andel av det butikken selger, trukket i kassen og vist på hver plan. Den blir mindre jo større planen er."),
  },
  // `ai_cost_month_micros` on every plan, shown on its card (`limitNames`, "of AI a month"); past it, Flow's AI connection gives no AI that
  // month (`aiFor()`, docs/rules/admin/platform.md *Usage and limits*).
  {
    icon: "sparkles",
    name: L("AI each month", "KI hver måned"),
    line: L("Each plan includes an amount of AI for the AI manager and the AI in your admin. The card shows how much.", "Hver plan har en mengde KI til KI-sjefen og KI-en i administrasjonen. Kortet viser hvor mye."),
  },
  // D420: 14 days without a plan; a plan chosen before the end is free until then; at the end with no plan the store goes private, kept.
  {
    icon: "clock",
    name: L("14 days free", "14 dager gratis"),
    line: L("Make your store, change it and open it before you pay. Choose a plan before the end and the days left stay free.", "Lag butikken, endre den og åpne den før du betaler. Velger du en plan før slutten, er dagene som er igjen fortsatt gratis."),
  },
];

const parts = () =>
  k.band({
    title: L(`What you pay for. ${quiet("Nothing hidden.")}`, `Det du betaler for. ${quiet("Ingenting skjult.")}`),
    under: [
      { text: L("A plan, a fee when you sell, and AI included.", "En plan, et gebyr når du selger, og KI inkludert."), bold: true },
      { text: L(" Extensions only if you add them.", " Utvidelser bare om du legger dem til.") },
    ],
    facts: PARTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The extensions, drawn by their own block from the catalogue (D748 E8, docs/rules/admin/website.md *Kaizena Flow's extensions on its own
// pages*): each one's price, what it includes, the plans that include it and the bundles, without VAT. Bigger plans include some of them
// (production `plan_extension_grants`, 9 December: Grow, Advanced and Plus); each is sold on its own too (docs/extensions.md 7), with 14 days
// free (EXTENSION_TRIAL_DAYS, src/lib/extensions.ts). The cards' button goes to the extensions' sign-up (sign-up-extensions.tsx) and keeps the
// block's own words (*Try free for 14 days*, translated by the block).
const extensions = () => ({
  id: k.id(),
  type: "row",
  layout: "1",
  htmlId: "extensions",
  gap: 40,
  contentMax: 1200,
  style: pad(112, 24, 120),
  background: { type: "color", color: INK },
  at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: k.id(),
      blocks: [
        k.headline(L(`Add what you need. ${quiet("Or start with it alone.")}`, `Legg til det du trenger. ${quiet("Eller start med det alene.")}`)),
        k.under([
          { text: L("The support desk, email automation, Work, deals, projects and more.", "Kundestøtte, e-postautomatisering, Work, avtaler, prosjekter og mer."), bold: true },
          {
            text: L(
              " Bigger plans include some of them, and each works on its own, without a store. Each has 14 days free.",
              " Større planer har noen av dem med, og hver av dem virker alene, uten nettbutikk. Hver har 14 dager gratis.",
            ),
          },
        ]),
        {
          id: k.id(),
          type: "extensions",
          currency: "EUR",
          decimals: "hide_whole",
          switcher: true,
          bundles: true,
          className: "kf-extensions",
          buttonHref: "/sign-up/extensions",
          style: margin(24, 0, 0, 0),
        },
      ],
    },
  ],
});

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: VAT on what Flow bills (D924, `billingTaxRates()`: 25 % MVA in Norway, else a reverse charge on the invoice), the trial's
// end (D420), changing plans (D18), the fee (D18), and the extensions alone (docs/extensions.md 7).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Are the prices with VAT?", "Er prisene med mva.?"),
        a: [
          { text: L("No, they are without VAT.", "Nei, de er uten mva."), bold: true },
          {
            text: L(
              " A business in Norway pays 25 % MVA on top. Elsewhere the invoice shows a reverse charge, and you account for the VAT yourself.",
              " En virksomhet i Norge betaler 25 % mva. i tillegg. Ellers viser fakturaen omvendt avgiftsplikt, og du gjør selv opp mva.",
            ),
          },
        ],
      },
      {
        q: L("What happens when the 14 days end?", "Hva skjer når de 14 dagene er over?"),
        a: [
          { text: L("Choose a plan and your store stays open.", "Velg en plan, så holder butikken åpen."), bold: true },
          {
            text: L(
              " Without one, your store goes private again and everything is kept. It opens again when a plan starts.",
              " Uten en plan blir butikken privat igjen, og alt blir tatt vare på. Den åpner igjen når en plan starter.",
            ),
          },
        ],
      },
      {
        q: L("Can I change plan later?", "Kan jeg bytte plan senere?"),
        a: [
          { text: L("Yes, at any time.", "Ja, når som helst."), bold: true },
          { text: L(" The change happens at once, and you pay only the difference for the rest of the period.", " Byttet skjer med en gang, og du betaler bare forskjellen for resten av perioden.") },
        ],
      },
      {
        q: L("When is the fee per sale taken?", "Når blir gebyret per salg trukket?"),
        a: [
          { text: L("At checkout, when your customer pays.", "I kassen, når kunden betaler."), bold: true },
          { text: L(" It is a share of the sale, and the plan you are on decides how big.", " Det er en andel av salget, og planen du har bestemmer hvor stor.") },
        ],
      },
      {
        q: L("Can I use an extension without a store?", "Kan jeg bruke en utvidelse uten nettbutikk?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Start with the support desk, Work or deals alone, and add a store whenever you want one.", " Start med kundestøtte, Work eller avtaler alene, og legg til en nettbutikk når du vil.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: the way in, and how to get started (site-map.md: Get started links to Pricing and back).
const end = () =>
  k.end({
    title: L(`Start today. ${quiet("Pay when you're ready.")}`, `Start i dag. ${quiet("Betal når du er klar.")}`),
    lead: [
      { text: L("Make your store, try it with demo products and open it when it's ready.", "Lag butikken, prøv den med demoprodukter og åpne den når den er klar."), bold: true },
      { text: L(" The first 14 days are free.", " De første 14 dagene er gratis.") },
    ],
    link: { text: L("New here? How to get started", "Ny her? Slik kommer du i gang"), href: "/get-started-fast" },
  });

// The page's own CSS: the plans' and extensions' cards as the windows are (Graphite on a hairline, no shadow), their names in Mona Sans, the
// prices in Paper; and the chosen period of the switch in Ink on its Indigo (the switch's label keeps its muted colour when chosen, Stone on
// Indigo, 3.4:1).
const OWN = [
  `.kf-plans input:checked+label,.kf-extensions input:checked+label{color:${INK}}`,
  `.kf-pricing section,.kf-extensions section section,.kf-extensions .grid>section{border-color:${SEAM}!important;box-shadow:none!important}`,
  `.kf-plans [data-kz-text=name],.kf-extensions [data-kz-text=name],.kf-plans [data-kz-text=price]{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.015em;color:${PAPER}}`,
  `.kf-plans [data-kz-text=meta],.kf-extensions [data-kz-text=meta]{color:${MIST}}.kf-plans .text-muted,.kf-extensions .text-muted{color:${STONE}}`,
];

function build() {
  return inkPageDoc({
    title: L("Pricing", "Priser"),
    slug: "pricing",
    seo: {
      title: L("Pricing: plans, fees and extensions | Kaizena Flow", "Priser: planer, gebyrer og utvidelser | Kaizena Flow"),
      description: L(
        "Kaizena Flow's plans, the fee on each sale, the AI each plan includes and the extensions, without VAT. 14 days free.",
        "Planene i Kaizena Flow, gebyret per salg, KI-en hver plan har med og utvidelsene, uten mva. 14 dager gratis.",
      ),
    },
    rows: [hero(), plans(), parts(), extensions(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const pricingPage = () => k.bilingual(build);

inkChecks("pricing", pricingPage, { sameInNb: 0 });

it("keeps the Plans block's settings and writes no price of its own", () => {
  const page = pricingPage();
  const json = JSON.stringify(page);
  const blocks = page.rows.flatMap((r) => (r as { columns: { blocks: { type: string }[] }[] }).columns.flatMap((c) => c.blocks));
  expect(blocks.find((b) => b.type === "plans")).toMatchObject({ currency: "EUR", interval: "year", switcher: true, comparison: true, highlightId: GROW, buttonHref: "/sign-up" });
  expect(blocks.some((b) => b.type === "extensions")).toBe(true);
  // No amount of money, percentage fee or count of plans in the page's own words.
  expect(json).not.toMatch(/€|EUR \d|\d+ ?(kr|euro)|1[.,]\d+ ?%|\b(four|fire) (plans|planer)\b/i);
  // The comparison is the block's to leave out, not the page's CSS (the live page hid it).
  expect(page.css).not.toContain("table{display:none");
  expect(json).not.toContain('"href":"#');
});
