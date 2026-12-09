// Selling across Europe (`/languages-and-currencies`, renamed *Selling across Europe* in the header's Sell column), made again in ink on 9
// December 2026 from the site map (docs/site-pages/site-map.md, *The pages*): markets, languages, currencies, VAT with OSS and IOSS, the EU's
// rules, data in Dublin, at about half the words of the page of 5 November (1,153 words; this one about 600).
//
// What changed: the page of 5 November was the feature pages' sand template (cards, feature rows, six questions). Its signature touch: one
// product card that changes by country: its name in the country's language, its price, currency, VAT and the ways to pay there; the
// countries move on by themselves until a visitor picks one (the builder's tabs, `cycle`, never with reduced motion; the page reads fully
// without it). Every line is built today; its source is beside it.
//
// Held back on purpose, checked again in production on 9 December 2026: the store's own interface text (buttons, checkout, emails) is
// hand-written in Norwegian, Swedish, Danish and English only (src/lib/messages/), and `commerce.ui_translations` is still empty, so every
// other language shows it in English (docs/rules/storefront.md, Interface text). The page says "27 languages" (`platform_languages`, 27 rows)
// of the owner's own words only, and names the four the store itself comes in; the card's VAT and payment lines are notes in the page's own
// language, not the store's words. Vipps is not named (not among `PAYMENT_METHODS`); Klarna is named only where the card needs no country
// list (src/lib/payment-methods.ts says "Most of Europe").
import { expect, it } from "vitest";

import { DISPLAY, PAPER, SEAM, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { doc } from "./parts";
import { readyRun, startLink } from "./sell-parts";

const k = inkSite("languages-and-currencies");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. `commerce.countries`: the EU's 27, Norway and Northern Ireland (XI) in production on 9 December; a market brings its currency,
// VAT (`commerce.vat_rate`) and language (D109); data in Dublin (Supabase eu-west-1 and Vercel dub1, CLAUDE.md).
const hero = () =>
  k.hero({
    title: L(`One store. ${quiet("Every EU country and Norway.")}`, `Én butikk. ${quiet("Alle EU-land og Norge.")}`),
    lead: [
      { text: L("Each country gets its own currency, prices, VAT and ways to pay.", "Hvert land får egen valuta, egne priser, egen mva. og egne betalingsmåter."), bold: true },
      { text: L(" Your products and pages in your customers' language, and your data in Dublin.", " Produktene og sidene dine på kundenes språk, og dataene dine i Dublin.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one sweater in four markets. Its name is the owner's own words in the country's language (products translated with
// AI and checked by a person, D110, `/admin/{store}/translate`); the price is the market's (`commerce.current_prices`); the VAT the country's standard rate for clothing (`vat_rate`:
// NO 25, DE 19, NL 21, PL 23); the ways to pay those `PAYMENT_METHODS` offers there (cards with Apple Pay and Google Pay everywhere; iDEAL in
// the Netherlands in euro; BLIK and Przelewy24 in Poland; SEPA Direct Debit in euro countries). The tabs carry each country's own name, which
// reads the same in Norwegian. The prices are an illustration (D916).
type Market = { tab: string; name: string; price: string; language: string; currency: string; vat: string; pay: string };
const MARKETS = (): Market[] => [
  {
    tab: "Norge",
    name: "Ullgenser",
    price: "1 290",
    language: L("Language · Norwegian", "Språk · norsk"),
    currency: L("Currency · Norwegian kroner", "Valuta · norske kroner"),
    vat: L("VAT · 25 %, included", "Mva. · 25 %, inkludert"),
    pay: L("Pay with · cards, Apple Pay, Google Pay", "Betal med · kort, Apple Pay, Google Pay"),
  },
  {
    tab: "Deutschland",
    name: "Wollpullover",
    price: "119,00",
    language: L("Language · German", "Språk · tysk"),
    currency: L("Currency · euro", "Valuta · euro"),
    vat: L("VAT · 19 %, included", "Mva. · 19 %, inkludert"),
    pay: L("Pay with · cards, Klarna, SEPA Direct Debit", "Betal med · kort, Klarna, SEPA Direct Debit"),
  },
  {
    tab: "Nederland",
    name: "Wollen trui",
    price: "124,00",
    language: L("Language · Dutch", "Språk · nederlandsk"),
    currency: L("Currency · euro", "Valuta · euro"),
    vat: L("VAT · 21 %, included", "Mva. · 21 %, inkludert"),
    pay: L("Pay with · iDEAL, cards, Klarna", "Betal med · iDEAL, kort, Klarna"),
  },
  {
    tab: "Polska",
    name: "Wełniany sweter",
    price: "529,00",
    language: L("Language · Polish", "Språk · polsk"),
    currency: L("Currency · złoty", "Valuta · zloty"),
    vat: L("VAT · 23 %, included", "Mva. · 23 %, inkludert"),
    pay: L("Pay with · BLIK, Przelewy24, cards", "Betal med · BLIK, Przelewy24, kort"),
  },
];

const card = (m: Market) =>
  k.win({
    bar: "",
    frame: "card",
    parts: [
      { kind: "title", title: m.name, aside: m.price, asideTone: "accent", asidePill: true },
      { kind: "rows", items: [m.language, m.currency, m.vat, m.pay].map((text) => ({ text, tone: "neutral" })) },
    ],
    alt: L(
      `The same sweater as the store shows it in ${m.tab}: named ${m.name}, priced ${m.price}, with its currency, VAT and ways to pay listed.`,
      `Den samme genseren slik butikken viser den i ${m.tab}: kalt ${m.name}, priset ${m.price}, med valuta, mva. og betalingsmåter oppført.`,
    ),
    settle: false,
  });

const stage = () =>
  k.stage(
    [
      {
        id: k.id(),
        type: "tabs",
        className: "kf-markets",
        look: "underline",
        tabsAlign: "stretch",
        cycle: 5,
        items: MARKETS().map((m) => ({ id: k.id(), title: m.tab, body: doc(), blocks: [card(m)] })),
      },
    ],
    { className: "kf-europe" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What changes by country.
const ITEMS = (): Item[] => [
  // `platform_languages` (27); the owner's products, pages and menus translated with AI and ticked by a person (D110); the interface hand-written in
  // nb, sv, da and en (src/lib/messages/), `ui_translations` empty in production on 9 December.
  {
    icon: "messageCircle",
    name: L("In their language", "På deres språk"),
    line: L(
      "Your products, pages and menus in any of 27 languages, translated with AI and checked by you. The store's own buttons, checkout and emails come in Norwegian, Swedish, Danish and English.",
      "Produktene, sidene og menyene dine på hvilket som helst av 27 språk, oversatt med KI og sjekket av deg. Butikkens egne knapper, kasse og e-poster finnes på norsk, svensk, dansk og engelsk.",
    ),
  },
  // `refreshAutoRates()` (the ECB's daily rates), rounding steps, per-country price rules; a price typed by hand is kept (D335 A2).
  {
    icon: "wallet",
    name: L("Their currency, your prices", "Deres valuta, dine priser"),
    line: L(
      "Prices follow the European Central Bank's daily rates and round to steps you choose, or you type a price for a country and it stays as typed.",
      "Prisene følger Den europeiske sentralbankens daglige kurser og rundes av til trinn du velger, eller du skriver en pris for et land, og den blir stående.",
    ),
  },
  // `PAYMENT_METHODS` (src/lib/payment-methods.ts, D291).
  {
    icon: "creditCard",
    name: L("The ways they pay", "Måtene de betaler på"),
    line: L(
      "Cards, Apple Pay and Google Pay everywhere, with Klarna, iDEAL, Bancontact, BLIK, Przelewy24, MobilePay, EPS and SEPA Direct Debit where they're used.",
      "Kort, Apple Pay og Google Pay overalt, og Klarna, iDEAL, Bancontact, BLIK, Przelewy24, MobilePay, EPS og SEPA Direct Debit der de brukes.",
    ),
  },
  // D157 (the VAT engine, VIES, reverse charge), D161 (the VAT, OSS and IOSS figures; never a filing).
  {
    icon: "percent",
    name: L("The right VAT", "Riktig mva."),
    line: L("Each country's rate on every order, with the VAT, OSS and IOSS figures ready for your accountant.", "Hvert lands sats på hver ordre, med tallene for mva., OSS og IOSS klare til regnskapsføreren din."),
    href: "/b2b-b2c",
    link: L("Selling to businesses abroad", "Salg til bedrifter i utlandet"),
  },
  // D237 (methods and rates per zone), D343 (DAP by default; DDP collected at checkout from an estimate).
  {
    icon: "truck",
    name: L("Shipping and duties", "Frakt og toll"),
    line: L(
      "Methods and rates per country. Outside the EU, you choose whether the buyer pays duties on delivery or you collect them at checkout.",
      "Fraktmåter og priser per land. Utenfor EU velger du om kjøperen betaler toll ved levering, eller om du tar den inn i kassen.",
    ),
    href: "/orders-and-shipping",
    link: L("See orders and shipping", "Se ordrer og frakt"),
  },
  // D153 and D158 (withdrawal, terms), `prior_30d_minor` (the 30-day reference price), cookie consent (docs/rules/storefront.md, Consent),
  // D479 (a visitor is never moved to another language).
  {
    icon: "shieldCheck",
    name: L("The EU's rules, built in", "EUs regler, innebygd"),
    line: L(
      "Withdrawal, the 30-day reference price beside a reduction, cookie consent, and visitors never sent to another language.",
      "Angrerett, 30-dagers referansepris ved et prisavslag, samtykke til informasjonskapsler, og besøkende som aldri sendes til et annet språk.",
    ),
  },
];

const items = () =>
  k.list({
    title: L(`Their language, their money. ${quiet("Their rules.")}`, `Deres språk, deres penger. ${quiet("Deres regler.")}`),
    under: [
      { text: L("Everything changes by country except your admin.", "Alt endres etter land, unntatt adminen din."), bold: true },
      { text: L(" You run every market from one place, and your data stays in the EU, on servers in Dublin.", " Du driver alle markedene fra ett sted, og dataene dine blir i EU, på servere i Dublin.") },
    ],
    items: ITEMS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Works with: the support desk translating a customer's message, marked *Translated by AI* (src/server/support-translate.ts); Markets in
// analytics, the countries side by side (`marketCheck()`, `/admin/{store}/analytics/markets`). The AI manager: `set_countries`,
// `set_languages`, `set_currencies` (the owner's approval once the store is open) and `market_check` (D900).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("A customer writes in their language, and your team reads it translated, marked as translated by AI.", "En kunde skriver på sitt språk, og teamet ditt leser det oversatt, merket som oversatt av KI."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
      {
        icon: "activity",
        name: L("Analytics", "Analyse"),
        line: L(
          "Markets puts your countries side by side: visits, orders and revenue, and products missing a price or a name in the language.",
          "Markeder viser landene dine side om side: besøk, ordrer og omsetning, og produkter som mangler pris eller navn på språket.",
        ),
        href: "/analytics",
        link: L("See analytics", "Se analyse"),
      },
    ],
    ai: L(
      "Ask it to add a country, a language or a currency, and to find where a country buys less than the rest. Once your store is open, a change waits for your yes.",
      "Be den legge til et land, et språk eller en valuta, og finne hvor et land kjøper mindre enn resten. Når butikken er åpen, venter en endring på ditt ja.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: one store (D109), the languages (the held-back claim, above), VAT returns (D161: the owner's figures, never a filing), duties
// (D343: DAP by default, DDP from an estimate shown before paying).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need a store for each country?", "Trenger jeg en butikk for hvert land?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" One store sells to all your countries, from one admin.", " Én butikk selger til alle landene dine, fra én admin.") },
        ],
      },
      {
        q: L("Which languages does the store come in?", "Hvilke språk finnes butikken på?"),
        a: [
          { text: L("Your own words in any of 27.", "Dine egne ord på hvilket som helst av 27."), bold: true },
          {
            text: L(
              " The store's buttons, checkout and emails are written in Norwegian, Swedish, Danish and English; in other languages they show in English.",
              " Butikkens knapper, kasse og e-poster er skrevet på norsk, svensk, dansk og engelsk; på andre språk vises de på engelsk.",
            ),
          },
        ],
      },
      {
        q: L("Does Flow file my VAT returns?", "Leverer Flow mva.-meldingene mine?"),
        a: [
          { text: L("No, but it gets you ready.", "Nei, men den gjør deg klar."), bold: true },
          { text: L(" The right VAT on every order, and the VAT, OSS and IOSS figures for you or your accountant to file.", " Riktig mva. på hver ordre, og tallene for mva., OSS og IOSS som du eller regnskapsføreren leverer.") },
        ],
      },
      {
        q: L("Who pays duties outside the EU?", "Hvem betaler toll utenfor EU?"),
        a: [
          { text: L("You choose, country by country.", "Du velger, land for land."), bold: true },
          {
            text: L(
              " The buyer pays on delivery, or you collect duties and import VAT at checkout from an estimate shown before they pay.",
              " Kjøperen betaler ved levering, eller du tar inn toll og importmva. i kassen etter et estimat som vises før de betaler.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: a country added brings its currency, VAT and language (D109) and its ways to pay (on unless switched off, `payment_methods`);
// the plans.
const end = () =>
  k.end({
    title: L(`Sell abroad. ${quiet("From the store you have.")}`, `Selg til utlandet. ${quiet("Fra butikken du har.")}`),
    lead: [{ text: L("Add a country, and its currency, VAT and ways to pay come with it.", "Legg til et land, så følger valutaen, mva. og betalingsmåtene med."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the countries' switch: their names in Mona Sans on a hairline, Stone until chosen, the chosen
// one in Paper, a little smaller on a phone; the card kept to a product card's width, its lines without the preview's dots.
const OWN = [
  `.kf-markets [role=tablist]{border-color:${SEAM};max-width:640px;margin:0 auto 8px}`,
  `.kf-markets [role=tab]{font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-size:16px;color:${STONE};letter-spacing:-.01em;padding-inline:8px}.kf-markets [role=tab][aria-selected=true]{color:${PAPER}}`,
  `.kf-markets .kz-app-preview{max-width:560px;margin-inline:auto}`,
  `.kf-markets li>span[aria-hidden]{display:none}@media (max-width:639px){.kf-markets [role=tab]{font-size:14px;padding-inline:4px}}`,
];

function build() {
  return inkPageDoc({
    title: L("Selling across Europe", "Salg i hele Europa"),
    slug: "languages-and-currencies",
    seo: {
      title: L("Selling across Europe from one store | Kaizena Flow", "Salg i hele Europa fra én butikk | Kaizena Flow"),
      description: L(
        "One store for every EU country and Norway, each with its own currency, prices, VAT and ways to pay, and your words in 27 languages. 14 days free.",
        "Én butikk for alle EU-land og Norge, hvert med egen valuta, egne priser, egen mva. og egne betalingsmåter, og dine ord på 27 språk. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), items(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const languagesPage = () => k.bilingual(build);

// The four countries' own names (the tabs), the sweater's four names in their languages and its four prices read the same in Norwegian.
inkChecks("languages-and-currencies", languagesPage, { sameInNb: 12 });

it("names only the four languages the store's own words come in, and says 27 only of the owner's words", () => {
  const page = JSON.stringify(languagesPage());
  expect(page).toContain("Norwegian, Swedish, Danish and English");
  expect(page).not.toMatch(/any language|every language|Vipps/i);
  expect(page).toMatch(/"type":"tabs"[^]*?"cycle":5/);
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/b2b-b2c", "/orders-and-shipping", "/support-desk", "/analytics", "/pricing"]) expect(page).toContain(`"href":"${href}"`);
});
