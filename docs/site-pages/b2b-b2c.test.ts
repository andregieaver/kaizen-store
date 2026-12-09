// B2B and wholesale (`/b2b-b2c`, renamed *B2B and wholesale* in the header's Sell column), made again in ink on 9 December 2026 from the site
// map (docs/site-pages/site-map.md, *The pages*): price lists, prices without VAT for businesses, company accounts, pay by invoice, quotes.
//
// What changed: the live page was the feature pages' sand template (an eyebrow, rows of ticks that alternate sides, no picture), and its
// customer-group line was repeated word for word on the discounts page. Its signature touch: the store's own *Private* and *Business*
// switch (the header's, `buyer` in src/lib/messages), drawn as a segmented switch over one cart: on *Business* the cart's prices drop their
// VAT and *Pay now* becomes *Pay by invoice*; the switch moves on by itself until a visitor picks (the builder's tabs, `cycle`, never with
// reduced motion; the page reads fully without it). Every line is built today; its source is beside it. Held back: nothing the site map asks
// for is missing.
import { expect, it } from "vitest";

import { DISPLAY, GRAPHITE, INK, MIST, PAPER, SEAM } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { doc } from "./parts";
import { readyRun, startLink } from "./sell-parts";

const k = inkSite("b2b-b2c");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Businesses see prices without VAT (D63), price lists (D321), payment terms (D293); the store sells to consumers, businesses
// or both (`stores.audience`).
const hero = () =>
  k.hero({
    title: L(`Sell to businesses. ${quiet("At their prices, on their terms.")}`, `Selg til bedrifter. ${quiet("Til deres priser, på deres vilkår.")}`),
    lead: [
      { text: L("Prices without VAT, price lists of their own and invoices with time to pay.", "Priser uten mva., egne prislister og faktura med betalingsfrist."), bold: true },
      { text: L(" In the same store your consumers shop in, or in a store for businesses only.", " I den samme butikken som forbrukerne handler i, eller i en butikk bare for bedrifter.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one cart, as a private buyer and as a business sees it. Prices are kept with VAT and businesses see them without
// it (D63, `shownAmount()`); 2 500 with 25 % VAT is 2 000 without, 1 196 is 957 (the figures are an illustration, D916). A company with
// payment terms pays by invoice (D293; the checkout's own words, `paymentTerms.choice` and `payNow`, src/lib/messages/en.ts and nb.ts). The
// last line of each cart is its button, drawn by the page's CSS.
const cart = (o: { aside: string; lines: string[]; pay: string; alt: string }) =>
  k.win({
    bar: "",
    frame: "card",
    parts: [
      { kind: "title", title: L("Cart", "Handlekurv"), aside: o.aside, asideTone: "accent", asidePill: true },
      { kind: "rows", items: o.lines.map((text) => ({ text, tone: "neutral" })) },
      { kind: "title", title: o.pay, aside: "" },
    ],
    alt: o.alt,
    settle: false,
  });

const stage = () =>
  k.stage(
    [
      {
        id: k.id(),
        type: "tabs",
        className: "kf-buyer",
        look: "pills",
        tabsAlign: "center",
        cycle: 6,
        items: [
          {
            id: k.id(),
            title: L("Private", "Privat"),
            body: doc(),
            blocks: [
              cart({
                aside: L("Prices in kroner, with VAT", "Priser i kroner, med mva."),
                lines: [L("Wool blanket × 2 · 2 500", "Ullpledd × 2 · 2 500"), L("Cushion cover × 4 · 1 196", "Putetrekk × 4 · 1 196"), L("Subtotal · 3 696", "Delsum · 3 696")],
                pay: L("Pay now", "Betal nå"),
                alt: L("The cart as a private buyer sees it: prices in kroner with VAT, a subtotal of 3 696, and Pay now.", "Handlekurven slik en privat kjøper ser den: priser i kroner med mva., en delsum på 3 696, og Betal nå."),
              }),
            ],
          },
          {
            id: k.id(),
            title: L("Business", "Bedrift"),
            body: doc(),
            blocks: [
              cart({
                aside: L("Prices in kroner, without VAT", "Priser i kroner, uten mva."),
                lines: [L("Wool blanket × 2 · 2 000", "Ullpledd × 2 · 2 000"), L("Cushion cover × 4 · 957", "Putetrekk × 4 · 957"), L("Subtotal · 2 957", "Delsum · 2 957")],
                pay: L("Pay by invoice · 30 days", "Betal med faktura · 30 dager"),
                alt: L(
                  "The same cart as a business sees it: prices in kroner without VAT, a subtotal of 2 957, and Pay by invoice in 30 days.",
                  "Den samme handlekurven slik en bedrift ser den: priser i kroner uten mva., en delsum på 2 957, og Betal med faktura på 30 dager.",
                ),
              }),
            ],
          },
        ],
      },
    ],
    { className: "kf-b2b" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What selling to businesses can have.
const ITEMS = (): Item[] => [
  // D321: fixed prices or a percentage off for a group or a company, list breaks; `buyer_price()` takes the lowest; shown as *Your price*.
  {
    icon: "tag",
    name: L("Price lists", "Prislister"),
    line: L(
      "Fixed prices or a percentage off for a group or one company, with lower prices for larger orders. Where two lists apply, the lower price wins.",
      "Faste priser eller en prosent avslag for en gruppe eller én bedrift, med lavere priser for større ordrer. Gjelder to lister, vinner den lavere prisen.",
    ),
  },
  // D108, D321: employees invited to a company, its locations, the PO number on the invoice (`documents_po_number()`), approval above a limit
  // (`needsApproval()`).
  {
    icon: "briefcase",
    name: L("Company accounts", "Bedriftskontoer"),
    line: L(
      "Employees invited to one account, several delivery places, their order number on the invoice, and approval above a limit.",
      "Ansatte invitert til én konto, flere leveringssteder, innkjøpsnummeret deres på fakturaen, og godkjenning over en grense.",
    ),
  },
  // D293: 15, 30 or 60 days within a credit limit; a reminder 3 days before it is due; the staff alert when it is overdue.
  {
    icon: "wallet",
    name: L("Pay by invoice", "Betal med faktura"),
    line: L(
      "15, 30 or 60 days within a credit limit you set. A reminder goes 3 days before it's due, and you hear when it's late.",
      "15, 30 eller 60 dager innenfor en kredittgrense du setter. En påminnelse går 3 dager før forfall, og du får vite når den er forsinket.",
    ),
  },
  // D157: VAT numbers checked in VIES, reverse charge (`vatTreatment()`).
  {
    icon: "globe",
    name: L("VAT across borders", "Mva. over landegrensene"),
    line: L("VAT numbers are checked in the EU's register, and the reverse charge is used where it applies.", "Mva.-numre sjekkes i EUs register, og omvendt avgiftsplikt brukes der den gjelder."),
  },
  // D431: quote requests (off by default; for everyone or businesses); the AI manager prices drafts (`set_draft_prices`), sending waits for
  // the owner.
  {
    icon: "messageCircle",
    name: L("Quote requests", "Tilbudsforespørsler"),
    line: L("Let businesses ask for a price. The AI manager can draft one, and nothing is sent without your yes.", "La bedrifter be om en pris. KI-sjefen kan lage et utkast, og ingenting sendes uten ditt ja."),
  },
  // D321: a list marked exclusive hides its products from everyone else (`OFFERED`, `offeredTo()`).
  {
    icon: "eye",
    name: L("A catalogue of their own", "En egen katalog"),
    line: L("A price list can hide its products from everyone else, so a company sees what's made for it.", "En prisliste kan skjule produktene sine for alle andre, så en bedrift ser det som er laget for den."),
  },
];

const items = () =>
  k.list({
    title: L(`Wholesale without a second store. ${quiet("Or a store of its own.")}`, `Engros uten en butikk til. ${quiet("Eller med en egen.")}`),
    under: [
      { text: L("Consumers, businesses or both: you choose.", "Forbrukere, bedrifter eller begge: du velger."), bold: true },
      { text: L(" Where you sell to both, buyers switch between Private and Business at the top of the page.", " Der du selger til begge, bytter kjøperne mellom Privat og Bedrift øverst på siden.") },
    ],
    items: ITEMS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Works with: a quote request is a lead, made a deal with one press (D475), a deal won when its order is paid (D464); a company's timeline
// of quotes, orders and deals (D462, src/lib/customer-timeline.ts). The AI manager: quote requests read and priced as drafts
// (`set_draft_prices`), sent only on the owner's yes (D431).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "briefcase",
        name: L("Deals and contracts", "Avtaler og kontrakter"),
        line: L("A quote request becomes a deal with one press, and the deal is won when its order is paid.", "En tilbudsforespørsel blir en avtale med ett trykk, og avtalen er vunnet når ordren er betalt."),
        href: "/deals",
        link: L("See deals and contracts", "Se avtaler og kontrakter"),
      },
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("Each company has one timeline of its quotes, orders and deals.", "Hver bedrift har én tidslinje med tilbudene, ordrene og avtalene sine."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
    ],
    ai: L("It reads quote requests and drafts their prices. Nothing goes to the customer until you say yes.", "Den leser tilbudsforespørsler og lager utkast til prisene. Ingenting går til kunden før du sier ja."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: prices without VAT (D63; the storefront: "Businesses see prices without VAT. You can switch at any time at the top of the
// page."), the risk of invoices (D293 credit limits; D891, a Norwegian company sold to on terms newly flagged in Brønnøysund), businesses only
// (`stores.audience`), and abroad (D157).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do businesses see prices without VAT?", "Ser bedrifter prisene uten mva.?"),
        a: [
          { text: L("Yes, once they choose Business.", "Ja, når de velger Bedrift."), bold: true },
          { text: L(" They can switch at any time at the top of the page.", " De kan bytte når som helst øverst på siden.") },
        ],
      },
      {
        q: L("What if a company doesn't pay?", "Hva om en bedrift ikke betaler?"),
        a: [
          { text: L("You decide who gets time to pay, and how much.", "Du bestemmer hvem som får betalingsfrist, og hvor mye."), bold: true },
          {
            text: L(
              " Each company has its own credit limit, and if a Norwegian company you sell to on invoice is newly flagged in the Brønnøysund registers, you're told.",
              " Hver bedrift har sin egen kredittgrense, og hvis en norsk bedrift du selger til på faktura, blir flagget i Brønnøysundregistrene, får du beskjed.",
            ),
          },
        ],
      },
      {
        q: L("Can I sell only to businesses?", "Kan jeg selge bare til bedrifter?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Choose businesses only, and every price in your store is shown without VAT.", " Velg bare bedrifter, så vises alle prisene i butikken uten mva.") },
        ],
      },
      {
        q: L("Can businesses in other countries buy?", "Kan bedrifter i andre land kjøpe?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" A valid EU VAT number gets the reverse charge, and each country has its own currency and prices. ", " Et gyldig mva.-nummer fra EU gir omvendt avgiftsplikt, og hvert land har egen valuta og egne priser. ") },
          { text: L("See selling across Europe", "Se salg i hele Europa"), href: "/languages-and-currencies" },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Open for business. ${quiet("Keep your consumers.")}`, `Åpent for bedrifter. ${quiet("Behold forbrukerne.")}`),
    lead: [{ text: L("Choose consumers, businesses or both, and add your first price list.", "Velg forbrukere, bedrifter eller begge, og legg inn den første prislisten."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the switch: the two tabs in one track of Graphite with a hairline, the chosen one Ink on
// Paper, in Mona Sans; the cart's lines without the preview's dots, its subtotal in bold, and its last line drawn as its button, Ink on Paper.
const OWN = [
  `.kf-buyer [role=tablist]{width:max-content;max-width:100%;margin:0 auto 8px;gap:0;padding:4px;border:1px solid ${SEAM};border-radius:999px;background:${GRAPHITE}}`,
  `.kf-buyer [role=tab]{border-radius:999px;color:${MIST};font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-weight:500;padding-inline:22px}.kf-buyer [role=tab][aria-selected=true]{color:${INK}}`,
  `.kf-buyer .kz-app-preview{max-width:560px;margin-inline:auto}`,
  `.kf-buyer li>span[aria-hidden]{display:none}.kf-buyer li:last-child{font-weight:600}`,
  `.kf-buyer .content-start>:last-child>div{justify-content:center;padding:11px;border-radius:999px;background:${PAPER}}.kf-buyer .content-start>:last-child span{color:${INK};font-size:15px}`,
];

function build() {
  return inkPageDoc({
    title: L("B2B and wholesale", "B2B og engros"),
    slug: "b2b-b2c",
    seo: {
      title: L("B2B and wholesale: prices, terms, invoices | Kaizena Flow", "B2B og engros: priser, vilkår og faktura | Kaizena Flow"),
      description: L(
        "Sell to businesses with prices without VAT, price lists, company accounts and invoices with time to pay, in the same store. 14 days free.",
        "Selg til bedrifter med priser uten mva., prislister, bedriftskontoer og faktura med betalingsfrist, i den samme butikken. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), items(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const b2bPage = () => k.bilingual(build);

inkChecks("b2b-b2c", b2bPage);

it("switches one cart between a private buyer and a business, and links only to the site's final addresses", () => {
  const page = JSON.stringify(b2bPage());
  expect(page).toMatch(/"type":"tabs"[^]*?"cycle":6/);
  expect(page).toContain("Pay by invoice · 30 days");
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/deals", "/crm", "/languages-and-currencies", "/pricing"]) expect(page).toContain(`"href":"${href}"`);
});
