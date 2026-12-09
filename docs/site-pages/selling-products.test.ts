// The online store (`/selling-products`, *Online store* in the header's Sell column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): products, variants, stock in several places, downloads, gift cards and reviews. Gift cards and
// reviews join this page from the live pages that sold them as extras.
//
// What changed: the live page was the feature pages' sand template (an eyebrow, three ticks, rows of bullets that alternate sides, no
// picture) and said *shop* where the owner's store is meant. This page shows one product instead. Its signature touch: the product's own
// window, switched like a variant picker between the hardback (stock by place, how it is delivered) and the e-book (its download link), the
// switch moving on by itself until a visitor picks (the builder's tabs, `cycle`, never with reduced motion; the page reads fully without it).
// Every line is built today; its source is beside it. Held back: nothing the site map asks for is missing; the AI's product texts and
// restock suggestions are named once, in *Works with*.
import { expect, it } from "vitest";

import { DISPLAY, INK, MIST, PAPER, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { doc } from "./parts";
import { readyRun, startLink } from "./sell-parts";

const k = inkSite("selling-products");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Goods, downloads and services in one catalogue (`DELIVERIES`, src/lib/product-input.ts), gift cards (D300) and reviews (D301)
// built in.
const hero = () =>
  k.hero({
    title: L(`Sell what you make. ${quiet("Ship it, or send it as a file.")}`, `Selg det du lager. ${quiet("Send det i posten, eller som en fil.")}`),
    lead: [
      { text: L("Products in every size and colour, stock in each place you keep it, and downloads.", "Produkter i alle størrelser og farger, lager på hvert sted du har det, og nedlastinger."), bold: true },
      { text: L(" Gift cards and reviews are part of it, with no apps to add.", " Gavekort og omtaler hører med, uten apper å legge til.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one product, two variants. The hardback keeps stock per place (D172, `stock_levels`), the last one held for
// whoever is paying (D396, holds at checkout); it goes by a carrier to the door or a pickup point (D133 to D138) or is collected from a
// place (`pickup_options`, D237). The e-book keeps no stock (`keepsStock`, docs/rules/admin/commerce.md, Products); its links are given
// when the order is paid and stop at the limit (`downloadLimit` 5 and `downloadDays` 30 by default, product-input-schema; *gives a paid
// order its download links, which stop at the limit*, src/server/checkout.int.test.ts); the withdrawal tick is asked for and kept (D153).
// The figures are an illustration (D916).
const SIDE = () => [L("Products", "Produkter"), L("Orders", "Ordrer"), L("Stock", "Lager"), L("Gift cards", "Gavekort"), L("Reviews", "Omtaler")];

const hardback = () =>
  k.win({
    bar: L("Products", "Produkter"),
    side: SIDE(),
    parts: [
      { kind: "title", title: L("The Fjord Cookbook", "Fjordkokeboka"), aside: L("Hardback", "Innbundet"), asideTone: "accent", asidePill: true },
      {
        kind: "rows",
        icon: "package",
        title: L("Stock by place", "Beholdning per sted"),
        half: true,
        boxed: true,
        items: [
          { text: L("Oslo warehouse · 42", "Lageret i Oslo · 42"), tone: "neutral" },
          { text: L("Bergen warehouse · 6", "Lageret i Bergen · 6"), tone: "neutral" },
          { text: L("1 held while a customer pays", "1 holdt av mens en kunde betaler"), tone: "accent" },
        ],
      },
      {
        kind: "rows",
        icon: "truck",
        title: L("Delivery at checkout", "Levering i kassen"),
        half: true,
        boxed: true,
        items: [
          { text: L("Bring · to the door", "Bring · på døren"), tone: "neutral" },
          { text: L("PostNord · pickup point", "PostNord · hentested"), tone: "neutral" },
          { text: L("Collect in Oslo", "Hent i Oslo"), tone: "neutral" },
        ],
      },
    ],
    alt: L(
      "A product in Kaizena Flow, the hardback of a cookbook: its stock in two warehouses with one held for a customer paying, and its delivery by carrier, pickup point or collection.",
      "Et produkt i Kaizena Flow, en kokebok innbundet: beholdningen på to lagre med én holdt av for en kunde som betaler, og levering med transportør, hentested eller henting.",
    ),
    settle: false,
  });

const ebook = () =>
  k.win({
    bar: L("Products", "Produkter"),
    side: SIDE(),
    parts: [
      { kind: "title", title: L("The Fjord Cookbook", "Fjordkokeboka"), aside: L("E-book", "E-bok"), asideTone: "accent", asidePill: true },
      {
        kind: "rows",
        icon: "zap",
        title: L("Download", "Nedlasting"),
        half: true,
        boxed: true,
        items: [
          { text: L("Link ready when the order is paid", "Lenken er klar når ordren er betalt"), tone: "accent" },
          { text: L("Up to 5 downloads", "Opptil 5 nedlastinger"), tone: "neutral" },
          { text: L("Works for 30 days", "Virker i 30 dager"), tone: "neutral" },
        ],
      },
      {
        kind: "rows",
        icon: "shieldCheck",
        title: L("At checkout", "I kassen"),
        half: true,
        boxed: true,
        items: [
          { text: L("Consent to start at once asked for", "Samtykke til å starte med en gang"), tone: "neutral" },
          { text: L("Kept with the order", "Lagret med ordren"), tone: "neutral" },
          { text: L("No parcel, no stock to count", "Ingen pakke, ingen beholdning å telle"), tone: "neutral" },
        ],
      },
    ],
    alt: L(
      "The same cookbook as an e-book in Kaizena Flow: a download link ready when the order is paid, up to 5 downloads for 30 days, and the customer's consent kept with the order.",
      "Den samme kokeboka som e-bok i Kaizena Flow: en nedlastingslenke som er klar når ordren er betalt, opptil 5 nedlastinger i 30 dager, og kundens samtykke lagret med ordren.",
    ),
    settle: false,
  });

/** The variant picker: the builder's tabs (D91, panels holding components, D208), drawn as a product page's variant chips (the page's CSS). */
const stage = () =>
  k.stage(
    [
      {
        id: k.id(),
        type: "tabs",
        className: "kf-variants",
        look: "pills",
        tabsAlign: "center",
        cycle: 6,
        items: [
          { id: k.id(), title: L("Hardback", "Innbundet"), body: doc(), blocks: [hardback()] },
          { id: k.id(), title: L("E-book", "E-bok"), body: doc(), blocks: [ebook()] },
        ],
      },
    ],
    { className: "kf-store" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What a product can have.
const ITEMS = (): Item[] => [
  // MAX_VARIANTS 2048 (src/lib/product-input.ts); each variant goods, a download or a service (`DELIVERIES`), priced per market
  // (`commerce.set_price`).
  {
    icon: "tag",
    name: L("Every size and colour", "Alle størrelser og farger"),
    line: L("Up to 2,048 variants a product, each with its own price and stock.", "Opptil 2 048 varianter per produkt, hver med egen pris og egen beholdning."),
  },
  // D172 (stock per location, every change with its reason), D396 (held at checkout, pre-orders), D397 (low-stock notices).
  {
    icon: "package",
    name: L("Stock in every place", "Beholdning på hvert sted"),
    line: L(
      "Each change is kept with its reason, the last one is held for whoever is paying, and you hear when it runs low. Pre-orders too.",
      "Hver endring lagres med årsaken, den siste holdes av for den som betaler, og du får beskjed når det blir lite igjen. Forhåndsbestilling også.",
    ),
  },
  // Downloads: links when paid, the limit and days per product (`downloadLimit`, `downloadDays`), the withdrawal tick (D153).
  {
    icon: "zap",
    name: L("Downloads", "Nedlastinger"),
    line: L("Books, music, patterns or courses. The link is there when the order is paid, for as many downloads and days as you choose.", "Bøker, musikk, mønstre eller kurs. Lenken er der når ordren er betalt, for så mange nedlastinger og dager du velger."),
  },
  // Carriers (D133 to D138, D458, D459), methods, pickup and local delivery (D237), free above a basket value (Shipping, commerce.md).
  {
    icon: "truck",
    name: L("Shipping and pickup", "Frakt og henting"),
    line: L(
      "Bring, PostNord, DHL and more, pickup points, collecting from you, and free shipping above the amount you set.",
      "Bring, PostNord, DHL og flere, hentesteder, henting hos deg, og fri frakt over beløpet du setter.",
    ),
    href: "/orders-and-shipping",
    link: L("See orders and shipping", "Se ordrer og frakt"),
  },
  // D300: money, never a discount; who it is for on the line, emailed on the day chosen (`gift_card_send_on`); spent at checkout.
  {
    icon: "gift",
    name: L("Gift cards", "Gavekort"),
    line: L("Money, not a discount. Emailed to the person it's for on the day the buyer picks, and spent at checkout.", "Penger, ikke rabatt. Sendt på e-post til den som skal ha det, den dagen kjøperen velger, og brukt i kassen."),
  },
  // D301: only buyers write reviews, so each is a verified purchase; staff publish, hide with a reason and answer.
  {
    icon: "star",
    name: L("Reviews from buyers", "Omtaler fra kjøpere"),
    line: L("Only customers who bought can write one, so every review is from a real purchase. You publish, hide or answer them.", "Bare kunder som har kjøpt, kan skrive en, så hver omtale kommer fra et ekte kjøp. Du publiserer, skjuler eller svarer."),
  },
  // Bundles (D322), quantity rules and price breaks (D323).
  {
    icon: "shoppingBag",
    name: L("Bundles and price breaks", "Pakker og mengderabatt"),
    line: L("Sell a set as one product, set a minimum or a step, and lower the price when they buy more.", "Selg et sett som ett produkt, sett et minimum eller et steg, og senk prisen når de kjøper flere."),
  },
];

const items = () =>
  k.list({
    title: L(`Everything a product needs. ${quiet("Nothing to add on.")}`, `Alt et produkt trenger. ${quiet("Ingenting å legge til.")}`),
    under: [
      { text: L("One catalogue for what you ship, send and do.", "Én katalog for det du sender, laster ned og utfører."), bold: true },
      { text: L(" Each variant is goods, a download or a service, all in one cart and checkout.", " Hver variant er en vare, en nedlasting eller en tjeneste, alt i én handlekurv og én kasse.") },
    ],
    items: ITEMS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Works with: an order, a cart left behind or a review starting a flow (`order.paid`, `checkout.abandoned`, `review.created`,
// src/lib/flow-triggers.ts); an order, return or review becoming a task (docs/projects.md P8.3a); a signed-in customer's parcel answered
// in the chat from the order (`order_details`, docs/support.md 2.2). The AI manager: `write_product_texts` (D308, drafts) and
// `restock_suggestions` (src/lib/owner-tools.ts).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("A paid order, a cart left behind or a new review can start a flow of emails.", "En betalt ordre, en forlatt handlekurv eller en ny omtale kan starte en flyt av e-poster."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
      {
        icon: "listChecks",
        name: L("Projects", "Prosjekter"),
        line: L("An order, a return or a review becomes a task for your team with one press.", "En ordre, en retur eller en omtale blir en oppgave for teamet ditt med ett trykk."),
        href: "/projects",
        link: L("See Projects", "Se Prosjekter"),
      },
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("A signed-in customer asks where their parcel is, and the chat answers from the order.", "En innlogget kunde spør hvor pakken er, og chatten svarer ut fra ordren."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
    ],
    ai: L(
      "It writes product texts from each product's own facts, saved as drafts for you, and suggests what to restock.",
      "Den skriver produkttekster ut fra hvert produkts egne fakta, lagret som utkast til deg, og foreslår hva du bør fylle på.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: the free move (site-map.md, *Move your store*), what is built in (D300, D301, D322, D396, D397), businesses (D63, D321,
// D293) and Europe (`commerce.countries`: the EU's 27 and Norway).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Can I bring my products from another store?", "Kan jeg ta med produktene fra en annen nettbutikk?"),
        a: [
          { text: L("Yes, and we move them for free.", "Ja, og vi flytter dem gratis."), bold: true },
          { text: L(" Products, customers and orders come with them. ", " Kunder og ordrer blir med. ") },
          { text: L("How moving works", "Slik foregår flyttingen"), href: "/move-your-store" },
        ],
      },
      {
        q: L("Do I need apps for reviews or gift cards?", "Trenger jeg apper for omtaler eller gavekort?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Both are part of Flow, as are bundles, pre-orders and low-stock notices.", " Begge er en del av Flow, det samme er pakker, forhåndsbestilling og varsler om lav beholdning.") },
        ],
      },
      {
        q: L("Can I sell to businesses too?", "Kan jeg selge til bedrifter også?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Prices without VAT, price lists of their own and invoices with time to pay. ", " Priser uten mva., egne prislister og faktura med betalingsfrist. ") },
          { text: L("See B2B and wholesale", "Se B2B og engros"), href: "/b2b-b2c" },
        ],
      },
      {
        q: L("Can I sell in other countries?", "Kan jeg selge til andre land?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Every EU country and Norway, each with its own currency, prices and VAT. ", " Alle EU-land og Norge, hvert med egen valuta, egne priser og egen mva. ") },
          { text: L("See selling across Europe", "Se salg i hele Europa"), href: "/languages-and-currencies" },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: a first product in four fields (D941: a name, a photo, a price, how many), and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Your first product. ${quiet("Four fields.")}`, `Ditt første produkt. ${quiet("Fire felt.")}`),
    lead: [{ text: L("A name, a photo, a price and how many you have.", "Et navn, et bilde, en pris og hvor mange du har."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the variant picker: chips with a hairline of Stone, the chosen one Ink on Paper, in Mona Sans.
const OWN = [
  `.kf-variants [role=tablist]{margin-bottom:8px}`,
  `.kf-variants [role=tab]{border:1px solid color-mix(in srgb,${STONE} 45%,transparent);border-radius:999px;color:${MIST};font-family:"${DISPLAY}",ui-sans-serif,system-ui,sans-serif;font-weight:500;letter-spacing:-.01em}`,
  `.kf-variants [role=tab][aria-selected=true]{border-color:${PAPER};color:${INK}}`,
];

function build() {
  return inkPageDoc({
    title: L("Online store", "Nettbutikk"),
    slug: "selling-products",
    seo: {
      title: L("Online store: products, stock and downloads | Kaizena Flow", "Nettbutikk: produkter, lager og nedlastinger | Kaizena Flow"),
      description: L(
        "Sell goods, downloads and services: variants, stock in several places, shipping and pickup, gift cards and reviews. 14 days free.",
        "Selg varer, nedlastinger og tjenester: varianter, lager flere steder, frakt og henting, gavekort og omtaler. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), items(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const sellingProductsPage = () => k.bilingual(build);

// Kaizena Flow (each window's side title) reads the same in Norwegian.
inkChecks("selling-products", sellingProductsPage, { sameInNb: 2 });

it("switches the product between its two variants, and links only to the site's final addresses", () => {
  const page = JSON.stringify(sellingProductsPage());
  expect(page).toMatch(/"type":"tabs"[^]*?"cycle":6/);
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/orders-and-shipping", "/move-your-store", "/b2b-b2c", "/languages-and-currencies", "/pricing"]) {
    expect(page).toContain(`"href":"${href}"`);
  }
});
