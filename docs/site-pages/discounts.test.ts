// Discounts and offers (`/discounts`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "Codes, automatic offers, stacking, the 30-day price rule (said once). Touch: a cart where codes stack and a clashing one steps
// aside"). The offers' detail that was on Campaigns joins here; the timed sale stays there.
//
// Every line is built; its source is beside it (D31, D108, D114 to D116, D299 E1 to E4, D367, D380, D401; docs/rules/admin/marketing.md
// *Discounts in depth* and *Campaigns*; docs/rules/storefront.md *Prices are shown with `<Price>`*; src/lib/discounts.ts, src/lib/campaigns.ts;
// the shopper's words in src/lib/messages/{en,nb}.ts). The 30-day price rule is said here once, in the band. Its one moment: in the cart the
// codes go in one after another and a fourth, which cannot be used with the first, steps aside with the cart's own words (the page's CSS,
// once, never with reduced motion; without it the cart is shown as it ends).
//
// Held back: Kaizena Flow's own codes for its plans (PLATFORM_DURATIONS, through Stripe) are the platform's, not a store's, and not told here.
import { expect, it } from "vitest";

import { INDIGO, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("discounts");
const { L } = k;

// The guide for owners on the docs portal (content/docs/owners/marketing/discount-codes-and-campaigns.*.md).
const GUIDE = () => L("https://docs.kaizenaflow.com/owners/marketing/discount-codes-and-campaigns", "https://docs.kaizenaflow.com/no/owners/marketing/discount-codes-and-campaigns");

const hero = () =>
  k.hero({
    title: L(`Codes that stack. ${quiet("Offers that need no code.")}`, `Koder som kan kombineres. ${quiet("Tilbud som ikke trenger kode.")}`),
    lead: [
      // CODES_MAX = 5 (src/lib/discounts.ts); stackCodes() keeps the set that takes most off.
      { text: L("Up to five codes in one cart, each taking off what it should.", "Opptil fem koder i én handlekurv, og hver trekker fra det den skal."), bold: true },
      // CAMPAIGN_KINDS: offers without a code; D367 whichever saves the shopper more.
      {
        text: L(" Offers without a code apply by themselves, and where two can't be combined the shopper gets the larger saving.", " Tilbud uten kode gjelder av seg selv, og der to ikke kan kombineres, får kunden den største besparelsen."),
      },
    ],
    link: { text: L("Read how discounts work", "Les hvordan rabatter fungerer"), href: GUIDE() },
  });

// The cart as a shopper sees it: three codes used together, a fourth refused with `codeProblems.not_combinable`, and a tier's next step
// (`nextQuantity`). The codes and percents are an illustration (D916). Every line is `done: false` (a done line is struck through, as a
// task list's): the page's CSS ticks the three in use in Indigo.
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Cart", "Handlekurv"),
        parts: [
          { kind: "title", title: L("Your cart", "Handlekurven din"), aside: L("3 codes in use", "3 koder i bruk"), asideTone: "accent", asidePill: true },
          {
            kind: "checklist",
            title: L("Discount codes", "Rabattkoder"),
            mark: "tick",
            divided: true,
            boxed: true,
            items: [
              { text: L("SCARF20 · 20 % off scarves", "SKJERF20 · 20 % rabatt på skjerf"), done: false },
              { text: L("WINTER10 · 10 % off your order", "VINTER10 · 10 % rabatt på bestillingen"), done: false },
              { text: L("FREESHIP · Free shipping", "FRIFRAKT · Gratis frakt"), done: false },
              { text: L("VIP15 · Can't be used together with WINTER10.", "VIP15 · Kan ikke brukes sammen med VINTER10."), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "shoppingBag",
            title: L("In your cart", "I handlekurven"),
            half: true,
            boxed: true,
            items: [
              { text: L("Wool scarf, 20 % off", "Ullskjerf, 20 % rabatt"), tone: "accent" },
              { text: L("Winter mittens", "Votter"), tone: "neutral" },
              { text: L("Fjord blanket", "Fjordpledd"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "percent",
            title: L("Without a code", "Uten kode"),
            half: true,
            boxed: true,
            items: [
              { text: L("Buy 1 more to get 15 % off", "Kjøp 1 til for å få 15 % rabatt"), tone: "accent" },
              { text: L("Free shipping is already yours", "Gratis frakt har du allerede"), tone: "success" },
            ],
          },
        ],
        alt: L(
          "A cart in a store on Kaizena Flow: three discount codes used together, a fourth set aside because it can't be used together with one of them, and an offer without a code saying one more item gives 15 % off.",
          "En handlekurv i en butikk på Kaizena Flow: tre rabattkoder brukt sammen, en fjerde satt til side fordi den ikke kan brukes sammen med en av dem, og et tilbud uten kode som sier at én vare til gir 15 % rabatt.",
        ),
      }),
    ],
    { className: "kf-cart" },
  );

// Codes (D31, D299 E1 and E2, D380; StoreDiscount in src/lib/discounts.ts).
const codes = () =>
  k.list({
    title: L(`A code for every offer. ${quiet("For everyone, or for one.")}`, `En kode for hvert tilbud. ${quiet("For alle, eller for én.")}`),
    under: [
      // DISCOUNT_KINDS: percent, fixed (an amount per market), free_shipping.
      { text: L("A percent off, an amount off in each country's currency, or free shipping.", "Prosent av, et beløp av i hvert lands valuta, eller gratis frakt."), bold: true },
      { text: L(" With the dates, limits and people you choose.", " Med datoene, grensene og personene du velger.") },
    ],
    items: [
      // productIds, termIds (categories and tags), minQuantity, minSubtotals per market.
      {
        icon: "tag",
        name: L("On what you choose", "På det du velger"),
        line: L("The whole store, some products, or categories and tags, with a least number of items or amount if you like.", "Hele butikken, noen produkter, eller kategorier og merker, med et minste antall varer eller beløp om du vil."),
      },
      // tierIds, customerIds, segmentId; oncePerCustomer (signed in).
      {
        icon: "users",
        name: L("For the people you choose", "For personene du velger"),
        line: L("Everyone, a customer group, a segment or named customers, and once each if you like.", "Alle, en kundegruppe, et segment eller navngitte kunder, og én gang hver om du vil."),
      },
      // uniqueCodes, generateCodes() (GENERATE_MAX 10 000 at a time), an item used once (findUsableDiscount()).
      {
        icon: "listChecks",
        name: L("Single-use codes", "Engangskoder"),
        line: L("Make thousands of codes in one go, each used once, for a mailing, an event or a partner.", "Lag tusenvis av koder på én gang, hver brukt én gang, til en utsendelse, et arrangement eller en partner."),
      },
      // combinesWith (CODE_CLASSES products, order, shipping); stackCodes() keeps the set taking most off.
      {
        icon: "plus",
        name: L("Codes that combine", "Koder som kan kombineres"),
        line: L("Say which codes go together. When two clash, the cart keeps the set that saves the most.", "Velg hvilke koder som går sammen. Når to kolliderer, beholder handlekurven settet som sparer mest."),
      },
      // startsAt, endsAt, usageLimit; recurring: a percent that also lowers every renewal of a subscription.
      {
        icon: "calendarDays",
        name: L("Dates and limits", "Datoer og grenser"),
        line: L("A start, an end and a number of uses. On a subscription, a percent can last every renewal.", "En start, en slutt og et antall bruk. På et abonnement kan en prosent gjelde hver fornyelse."),
      },
    ],
  });

// Offers without a code (D114 to D116, D299 E3 and E4; CAMPAIGN_KINDS in src/lib/campaigns.ts).
const offers = () =>
  k.list({
    title: L(`Offers with no code to type. ${quiet("Shown where shoppers look.")}`, `Tilbud uten kode å skrive. ${quiet("Vist der kundene ser.")}`),
    under: [
      // campaignNotices(): announced on product pages and cards; nextSteps() in the cart.
      { text: L("Each offer is shown on the products it reaches.", "Hvert tilbud vises på produktene det gjelder."), bold: true },
      { text: L(" The cart says how far the next step is.", " Handlekurven sier hvor langt det er til neste trinn.") },
    ],
    items: [
      // percent, amount (amounts per country, splitAmount()).
      { icon: "percent", name: L("A percent or an amount off", "Prosent eller beløp av"), line: L("Off the store, some products, or categories and tags.", "Av hele butikken, noen produkter, eller kategorier og merker.") },
      // multi_buy (buy N pay for M), bxgy (bxgyOff(): cheapest given), gift (a free product over an amount).
      {
        icon: "gift",
        name: L("Buy more, get more", "Kjøp mer, få mer"),
        line: L("Buy 3 pay for 2, buy one and get another, or a free product when the cart reaches an amount.", "Kjøp 3 betal for 2, kjøp én og få en annen, eller et gratis produkt når handlekurven når et beløp."),
      },
      // tiered (tierPercent(), tierReward()), free_shipping (taken before codes, never with a subscription).
      { icon: "truck", name: L("Steps and free shipping", "Trinn og gratis frakt"), line: L("Save more the more is bought, or ship for free over an amount.", "Spar mer jo mer som kjøpes, eller send gratis over et beløp.") },
      // D115 groups and order limits, D116 per customer and some countries only.
      {
        icon: "globe",
        name: L("For some, or for a while", "For noen, eller for en periode"),
        line: L("For customer groups, some countries or a number of orders, from a start to an end.", "For kundegrupper, noen land eller et antall bestillinger, fra en start til en slutt."),
      },
    ],
  });

// The 30-day rule, said once (D524, `<Price>`: prior_30d_minor from commerce.current_prices), and the cart and checkout agreeing.
const fair = () =>
  k.band({
    title: L(`A reduction is a real one. ${quiet("Every time.")}`, `En reduksjon er en ekte reduksjon. ${quiet("Hver gang.")}`),
    under: [
      // `<Price>` shows the 30-day reference only for a genuine reduction (priorPrice: "Lowest price in the last 30 days").
      { text: L("A lower price is shown against the least it cost in the last 30 days, as EU rules ask.", "En lavere pris vises mot det minste varen har kostet de siste 30 dagene, slik EU-reglene krever."), bold: true },
      { text: L(" Where it isn't lower than that, no struck price is shown.", " Der den ikke er lavere enn det, vises ingen overstrøket pris.") },
    ],
    facts: [
      // evaluateCampaigns(), applyDiscount() and stackCodes() are used by cartSummary() and placeOrder() alike.
      { icon: "shoppingCart", name: L("Cart and checkout agree", "Handlekurv og kasse er enige"), line: L("Both work out the same discounts the same way.", "Begge regner ut de samme rabattene på samme måte.") },
      // D367: campaignsAndCodes() chooses whichever saves the shopper more, and the cart names what was left out.
      { icon: "circleCheck", name: L("The larger saving", "Den største besparelsen"), line: L("Where an offer and a code can't combine, the shopper gets the one that saves more.", "Der et tilbud og en kode ikke kan kombineres, får kunden den som sparer mest.") },
      // codeProblems: unknown, ended, used_up, minimum, not_applicable ... each in the shopper's language.
      { icon: "info", name: L("A reason for every no", "En grunn til hvert nei"), line: L("A code that doesn't apply says why, in the shopper's language.", "En kode som ikke gjelder, sier hvorfor, på kundens språk.") },
      // Amounts per market (`amounts`), never converted.
      { icon: "globe", name: L("Each country's own amount", "Hvert lands eget beløp"), line: L("An amount off is set in each country's own currency.", "Et beløp av settes i hvert lands egen valuta.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // issueSignupCode() on a newsletter's confirmed sign-up (J3); a cart reminder step's `discount_code_id` (src/server/cart-reminders.ts).
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("A welcome code for new subscribers, and a code in a cart reminder if you want one.", "En velkomstkode til nye abonnenter, og en kode i en påminnelse om handlekurven om du vil."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
      // D114: timed sales without a code, announced on products.
      {
        icon: "tag",
        name: L("Campaigns and ads", "Kampanjer og annonser"),
        line: L("Give an offer dates, and it starts and ends on time across your store.", "Gi et tilbud datoer, så starter og slutter det i tide i hele butikken."),
        href: "/campaigns",
        link: L("See campaigns and ads", "Se kampanjer og annonser"),
      },
      // D401: a loyalty reward is its own code, hidden from the codes list and changed only with its reward.
      {
        icon: "award",
        name: L("Loyalty and referrals", "Fordelsprogram og verving"),
        line: L("A reward a customer claims becomes a code of its own, kept apart from your list.", "En belønning en kunde henter, blir en egen kode, holdt utenfor listen din."),
        href: "/bonus-program",
        link: L("See loyalty and referrals", "Se fordelsprogram og verving"),
      },
    ],
    // create_discount and create_campaign follow the marketing area's level, within the deepest discount it may make without a yes
    // (src/lib/autopilot-autonomy.ts).
    ai: L(
      "Ask for a code or an offer in a sentence. It makes it within the deepest discount you allow, and asks you about anything deeper.",
      "Be om en kode eller et tilbud i én setning. Den lager det innenfor den største rabatten du tillater, og spør deg om alt som går dypere.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // customerIds; uniqueCodes.
      {
        q: L("Can a code be for one customer only?", "Kan en kode være bare for én kunde?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Name the customers who may use it, or give each person a single-use code of their own.", " Velg kundene som kan bruke den, eller gi hver person sin egen engangskode.") },
        ],
      },
      // combines_with_campaigns and combines_with_codes, both on by default (D367).
      {
        q: L("Do codes work during a sale?", "Virker koder under et salg?"),
        a: [
          { text: L("Yes, unless you say no.", "Ja, med mindre du sier nei."), bold: true },
          { text: L(" Then the shopper gets whichever saves more, and the cart says which was left out.", " Da får kunden det som sparer mest, og handlekurven sier hva som ble utelatt.") },
        ],
      },
      // D108, D31: campaigns come off before the group's discount and codes, which count what is left.
      {
        q: L("In what order are discounts taken off?", "I hvilken rekkefølge trekkes rabattene fra?"),
        a: [
          { text: L("Offers first, then a customer group's discount, then codes.", "Tilbud først, så en kundegruppes rabatt, så koder."), bold: true },
          { text: L(" Each counts what is left after the one before.", " Hver regner av det som er igjen etter den forrige.") },
        ],
      },
      // `market` in codeProblems ("The code does not apply in this country"): a fixed code without an amount for the market (discounts.ts 133).
      {
        q: L("Can a code work in some countries only?", "Kan en kode gjelde bare i noen land?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" An amount off is set in each country's currency, and a country you gave no amount is left out.", " Et beløp av settes i hvert lands valuta, og et land du ikke ga et beløp, er utelatt.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Make your first code today.", "Lag din første kode i dag."),
    lead: [
      { text: L("Pick what it gives and who may use it.", "Velg hva den gir og hvem som kan bruke den."), bold: true },
      { text: L(" The cart does the sums.", " Handlekurven tar regnestykket.") },
    ],
  });

// The page's own CSS: the codes go into the cart one after another, then the fourth, refused, steps aside and dims; the ticks are the
// AI manager's Indigo. Without motion the cart is shown as it ends.
const CODES = ".kf-cart .content-start>:nth-child(2) li";
export const PAGE_CSS = inkCss(
  `${CODES}:nth-child(-n+3) svg{color:${INDIGO}!important}${CODES}:nth-child(4){opacity:.5;transform:translateX(14px);color:${STONE}}`,
  `@media (prefers-reduced-motion:no-preference){@keyframes kf-code{0%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:none}}`,
  `@keyframes kf-aside{0%{opacity:0;transform:translateY(6px)}30%,55%{opacity:1;transform:none}100%{opacity:.5;transform:translateX(14px)}}`,
  [1, 2, 3].map((n) => `${CODES}:nth-child(${n}){animation:kf-code .5s ease-out ${(0.6 + n * 0.5).toFixed(1)}s both}`).join(""),
  `${CODES}:nth-child(4){animation:kf-aside 1.8s ease-in-out 2.6s both}}`,
);

function build() {
  return inkPageDoc({
    title: L("Discounts and offers", "Rabatter og tilbud"),
    slug: "discounts",
    seo: {
      title: L("Discounts and offers: Kaizena Flow", "Rabatter og tilbud: Kaizena Flow"),
      description: L(
        "Discount codes that stack, single-use codes and offers without a code, with the larger saving where two can't combine.",
        "Rabattkoder som kan kombineres, engangskoder og tilbud uten kode, med den største besparelsen der to ikke kan kombineres.",
      ),
    },
    rows: [hero(), stage(), codes(), offers(), fair(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const discountsPage = () => k.bilingual(build);

inkChecks("discounts", discountsPage);

it("says the 30-day rule once, and stacks the codes only with motion allowed", () => {
  const nb = JSON.stringify(discountsPage());
  expect(nb.split("30 days").length - 1).toBe(1);
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-code");
  expect(nb).toContain("kf-stage kf-cart");
});
