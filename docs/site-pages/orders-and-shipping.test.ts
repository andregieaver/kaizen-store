// Orders, payments and shipping (`/orders-and-shipping`, *Orders, payments and shipping* in the header's Run column): a new page of the site map
// (docs/site-pages/site-map.md, *The pages*), made in ink on 9 December 2026. Until now the site said nothing of what happens after a sale:
// the orders list and drafts (D173), sending and changing orders (D174), shipping methods and carriers (D237, D133), tracking (D238), returns
// and exchanges (D153, D239, D364), and payments, payouts and disputes (D288 to D291, D417).
//
// Its one signature touch: one order's life in a single window, from paid to refunded, each step lighting in turn as the bar fills while the
// window comes into view (the builder's waypoint, `data-fx-in`), never with reduced motion; the page reads fully without it, every step lit.
// Its main action is the store's sign-up (`/sign-up`): orders come with every store. Held back: Mollie (offered only *when Kaizena Flow offers
// it*, content/docs/owners/payments/set-up-payments.en.md) and Sendcloud (connected but checked before any feature is available, D483), return
// labels (carrier by carrier), and shipping emails from carriers other than Bring (only Bring's tracking codes are verified, D238).
import { expect, it } from "vitest";

import { PAPER, SEAM, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";

const k = inkSite("orders-and-shipping");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Orders, payments, shipping and returns; methods per country (D291), labels booked with the store's own carrier agreement
// (D133, D374), tracking shown to the shopper (D238, `ParcelTracking`).
const hero = () =>
  k.hero({
    title: L(`Every order, start to finish. ${quiet("In one window.")}`, `Hver bestilling, fra start til slutt. ${quiet("I ett vindu.")}`),
    lead: [
      { text: L("Orders, payments, shipping and returns in one place.", "Bestillinger, betaling, frakt og returer på ett sted."), bold: true },
      {
        text: L(
          " Shoppers pay the way their country does, labels book with your own carrier, and customers follow each parcel from their order page.",
          " Kundene betaler slik de er vant til i sitt land, etiketter bestilles hos din egen transportør, og kundene følger hver pakke fra bestillingssiden sin.",
        ),
      },
    ],
    // The docs portal's article on orders (content/docs/owners/orders/manage-orders.en.md).
    link: { text: L("Read how orders work", "Les hvordan bestillinger virker"), href: "https://docs.kaizenaflow.com/owners/orders/manage-orders" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one order's life. Paid by card, held at checkout and charged when sent (D289, `when_sent`); the packing slip
// (`packingSlipData()`); a label booked with Bring (D134, D374); sent with the parcel's own email (D174); delivered, from Bring's verified
// tracking (D238, `record_carrier_delivery()`); a return of one unit (D153) refunded to store credit, a gift card emailed (D364); the payment
// in a payout with its real fee (D290). The menu is the admin's (Orders, Draft orders, Returns, Invoices). Names and dates are an
// illustration (D916).
const LIFE = (): string[] => [
  L("Paid by card", "Betalt med kort"),
  L("Packing slip printed", "Pakkseddel skrevet ut"),
  L("Label booked with Bring", "Etikett bestilt hos Bring"),
  L("Sent: tracking emailed", "Sendt: sporing sendt på e-post"),
  L("Delivered", "Levert"),
  L("Return of one mug", "Retur av én kopp"),
  L("Refunded as store credit", "Refundert som tilgodelapp"),
];

const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Orders", "Bestillinger"),
        side: [L("Orders", "Bestillinger"), L("Draft orders", "Utkast til bestillinger"), L("Returns", "Returer"), L("Invoices", "Fakturaer")],
        parts: [
          { kind: "title", title: L("Order #1042 · Maria Berg", "Ordre #1042 · Maria Berg"), aside: L("Delivered", "Levert"), asideTone: "accent", asidePill: true },
          { kind: "progress", value: 100 },
          { kind: "rows", icon: "package", title: L("Its life", "Livet til bestillingen"), half: true, boxed: true, items: LIFE().map((text) => ({ text, tone: "accent" })) },
          {
            kind: "rows",
            icon: "creditCard",
            title: L("Payment", "Betaling"),
            half: true,
            boxed: true,
            items: [
              { text: L("Card held at checkout", "Kortet reservert i kassen"), tone: "neutral" },
              { text: L("Charged when sent", "Belastet ved sending"), tone: "neutral" },
              { text: L("In the payout of 12 December", "I utbetalingen 12. desember"), tone: "neutral" },
              { text: L("Fee read from Stripe", "Gebyr lest fra Stripe"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "One order in Kaizena Flow from paid to refunded: packed, a Bring label booked, sent, delivered, one mug returned and refunded as store credit, beside its payment and payout.",
          "Én bestilling i Kaizena Flow fra betalt til refundert: pakket, etikett bestilt hos Bring, sendt, levert, én kopp returnert og refundert som tilgodelapp, ved siden av betalingen og utbetalingen.",
        ),
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-order" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Orders (D173: search by number, email, name, product, SKU, tag and tracking number; saved views; tags; up to 250 at once; drafts with a
// pay link or paid outside), changes after the sale (D174: a lower total refunded, a higher one paid by a link), order rules (D238: tag or
// hold, at most 50).
const ORDERS = (): Item[] => [
  {
    icon: "eye",
    name: L("Find any order", "Finn hvilken som helst bestilling"),
    line: L(
      "Search by number, name, email, product or tracking number, keep your views, and act on up to 250 orders at once.",
      "Søk etter nummer, navn, e-post, produkt eller sporingsnummer, lagre visningene dine, og håndter opptil 250 bestillinger på én gang.",
    ),
  },
  {
    icon: "clipboardList",
    name: L("Draft orders", "Utkast til bestillinger"),
    line: L("Make an order for a customer and send a link to pay, or mark it paid another way.", "Lag en bestilling for en kunde og send en lenke for betaling, eller merk den som betalt på annen måte."),
  },
  {
    icon: "wrench",
    name: L("Change an order after the sale", "Endre en bestilling etter salget"),
    line: L("Add or take away goods. A lower total is refunded, a higher one paid by a link.", "Legg til eller ta bort varer. En lavere sum refunderes, en høyere betales med en lenke."),
  },
  {
    icon: "zap",
    name: L("Order rules", "Ordreregler"),
    line: L("Tag or hold orders by your own rules, the moment they come in.", "Merk eller hold igjen bestillinger etter dine egne regler, i det de kommer inn."),
  },
];

const orders = () =>
  k.list({
    title: L(`Every order in reach. ${quiet("Even after the sale.")}`, `Hver bestilling innen rekkevidde. ${quiet("Også etter salget.")}`),
    under: [
      { text: L("Order numbers run without gaps.", "Ordrenumrene går uten hull."), bold: true },
      { text: L(" An order changed after the sale keeps its number and gets its own documents.", " En bestilling som endres etter salget, beholder nummeret og får egne dokumenter.") },
    ],
    items: ORDERS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Shipping: methods by zone, weight and profile, pickup and local delivery (D237); carriers on the store's own agreement (D133, D134,
// D136 to D138, D458, D459, each as far as its features); pickup points at checkout (D135); *Book labels* on the orders list, packing slips and
// a pick list (D374, D174); parcels sent in parts, each with its own email (D174); tracking shown to the shopper (D238).
const SHIPPING = (): Item[] => [
  {
    icon: "mapPin",
    name: L("Methods that fit", "Fraktmåter som passer"),
    line: L("Rates by zone and weight, pickup in your shop, local delivery by area, and pickup points at checkout.", "Priser etter sone og vekt, henting i butikken, lokal levering etter område, og hentesteder i kassen."),
  },
  {
    icon: "truck",
    name: L("Your own carrier", "Din egen transportør"),
    line: L("Connect Bring, PostNord, Helthjem, Porterbuddy, Instabox, DHL, UPS or nShift with your agreement.", "Koble til Bring, PostNord, Helthjem, Porterbuddy, Instabox, DHL, UPS eller nShift med din avtale."),
  },
  {
    icon: "package",
    name: L("Labels in bulk", "Etiketter i bunker"),
    line: L("Book the day's labels from the orders list, with packing slips and a pick list to print.", "Bestill dagens etiketter fra bestillingslisten, med pakksedler og plukkliste å skrive ut."),
  },
  {
    icon: "mail",
    name: L("Every parcel followed", "Hver pakke fulgt"),
    line: L("Send an order in parts. Each parcel gets its own email, and customers follow it on their order page.", "Send en bestilling i deler. Hver pakke får sin egen e-post, og kundene følger den på bestillingssiden sin."),
  },
];

const shipping = () =>
  k.band({
    title: L(`Packed, labelled, sent. ${quiet("Followed to the door.")}`, `Pakket, merket, sendt. ${quiet("Fulgt til døren.")}`),
    under: [
      { text: L("Shipping prices come from your own carrier's agreement.", "Fraktprisene kommer fra avtalen med din egen transportør."), bold: true },
      { text: L(" If a carrier fails to answer, checkout falls back to your own rate.", " Svarer ikke transportøren, bruker kassen din egen pris.") },
    ],
    facts: SHIPPING(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Payments and returns: Stripe on the store's own account, methods per country (D291, content/docs/owners/payments/payment-methods.en.md),
// charged at checkout, when sent or by hand (D289), payouts matched to orders with the real fees (D290), chargeback evidence drafted and sent
// only by the owner (D417), withdrawals in two steps with the 14-day clock (D153), exchanges priced as at checkout (D239), refunds to store
// credit as a gift card (D364).
const MONEY = (): Item[] => [
  {
    icon: "creditCard",
    name: L("Paid the local way", "Betalt på lokal måte"),
    line: L(
      "Cards, Apple Pay and Google Pay everywhere, and Klarna, MobilePay, iDEAL, Bancontact, BLIK or SEPA where shoppers expect them.",
      "Kort, Apple Pay og Google Pay overalt, og Klarna, MobilePay, iDEAL, Bancontact, BLIK eller SEPA der kundene venter dem.",
    ),
  },
  {
    icon: "clock",
    name: L("Charge when you send", "Belast når du sender"),
    line: L("Hold the card at checkout and charge it when the order is sent, or by hand.", "Reserver kortet i kassen og belast det når bestillingen sendes, eller for hånd."),
  },
  {
    icon: "wallet",
    name: L("Payouts that add up", "Utbetalinger som stemmer"),
    line: L("Each payout matched to its orders, with the fees Stripe really took.", "Hver utbetaling avstemt mot bestillingene, med gebyrene Stripe faktisk tok."),
  },
  {
    icon: "shieldCheck",
    name: L("Disputes answered", "Innsigelser besvart"),
    line: L("When a payment is disputed, the evidence is gathered for you. You decide what to send.", "Når en betaling bestrides, samles bevisene for deg. Du bestemmer hva som sendes."),
  },
  {
    icon: "rotateCcw",
    name: L("Returns and exchanges", "Returer og bytter"),
    line: L(
      "Customers withdraw online within the 14 days, swap for another size, or take store credit as a gift card.",
      "Kundene angrer på nett innen de 14 dagene, bytter til en annen størrelse, eller tar tilgodelapp som gavekort.",
    ),
  },
];

const money = () =>
  k.list({
    title: L(`Money in, money back. ${quiet("Both in order.")}`, `Penger inn, penger tilbake. ${quiet("Begge i orden.")}`),
    under: [
      { text: L("Payments go to your own Stripe account.", "Betalingene går til din egen Stripe-konto."), bold: true },
      { text: L(" Your payouts go to your bank, and every refund goes back the way it came.", " Utbetalingene går til banken din, og hver refusjon går tilbake samme vei som den kom.") },
    ],
    items: MONEY(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with: the support desk (its AI answers from the order, its parcels and tracking, and passes refunds to the team, docs/support.md
// 2.2, src/lib/chat.ts), Customers and CRM (each order on the customer's timeline, D462 `order_placed`), Work and Books (a shop's payments,
// refunds and payouts post to the books in Norway, `entryOfPayment()`, `entryOfPayout()`). The AI manager: `mark_order_sent`,
// `send_draft_order`, `tell_customer_about_order`; `refund_order`, `cancel_order` and `change_order` always wait for a yes (NEVER_AUTOMATIC).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("“Where is my order?” is answered from the order and its tracking. Refunds go to your team.", "«Hvor er bestillingen min?» besvares ut fra bestillingen og sporingen. Refusjoner går til teamet ditt."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("Every order, return and review is on the customer's timeline.", "Hver bestilling, retur og anmeldelse ligger på kundens tidslinje."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
      {
        icon: "book",
        name: L("Work and Books", "Work og regnskap"),
        line: L("In Norway, payments, refunds and payouts post to your books as they happen.", "I Norge føres betalinger, refusjoner og utbetalinger i regnskapet etter hvert som de skjer."),
        href: "/work",
        link: L("See Work and Books", "Se Work og regnskap"),
      },
    ],
    ai: L(
      "It marks orders sent, sends draft orders and tells customers about theirs. A refund, a cancellation or a change always waits for your yes.",
      "Den merker bestillinger som sendt, sender utkast og forteller kundene om bestillingen deres. En refusjon, en kansellering eller en endring venter alltid på ditt ja.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Questions: whose money (Stripe Connect on the store's own account, D290 payouts for the store's own account), carriers without an agreement
// (the flat rate and methods work alone, D237; a carrier is the store's own agreement, D133), returns online (D153: two steps and an email as
// proof, the 14-day clock), the AI manager (NEVER_AUTOMATIC).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Who holds the money?", "Hvem har pengene?"),
        a: [
          { text: L("You do.", "Det har du."), bold: true },
          { text: L(" Payments go to your own Stripe account, set up from Flow, and payouts go to your bank.", " Betalingene går til din egen Stripe-konto, satt opp fra Flow, og utbetalingene går til banken din.") },
        ],
      },
      {
        q: L("Do I need a carrier agreement?", "Trenger jeg en avtale med en transportør?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(
              " Set your own rates and send as you do today. Connect a carrier when you want labels and live prices from your agreement.",
              " Sett dine egne priser og send som i dag. Koble til en transportør når du vil ha etiketter og priser fra avtalen din.",
            ),
          },
        ],
      },
      {
        q: L("Can customers return online?", "Kan kundene returnere på nett?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          {
            text: L(
              " They withdraw from their order in two steps and get an email as proof. You see the return in Returns and refund it there.",
              " De angrer fra bestillingen i to steg og får en e-post som bevis. Du ser returen under Returer og refunderer den der.",
            ),
          },
        ],
      },
      {
        q: L("Can the AI refund an order?", "Kan KI-en refundere en bestilling?"),
        a: [
          { text: L("Only with your yes.", "Bare med ditt ja."), bold: true },
          { text: L(" A refund, a cancellation or a change to an order always waits for you, whatever else you let it do.", " En refusjon, en kansellering eller en endring av en bestilling venter alltid på deg, uansett hva annet du lar den gjøre.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: the store's sign-up and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Your first order. ${quiet("Ready when it comes.")}`, `Din første bestilling. ${quiet("Klar når den kommer.")}`),
    lead: [
      { text: L("Orders, payments and shipping come with every store.", "Bestillinger, betaling og frakt følger med hver butikk."), bold: true },
      { text: L(" 14 days free.", " 14 dager gratis.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the signature touch. With motion, once the window is in view (`[data-fx-in]`), the order's
// steps light one by one (grey to Paper, the dot to Indigo) as the bar fills, and the state comes in last.
const O = ".kf-order [data-fx-in] .content-start";
const STEP = 0.55;
const OWN = [
  `.kf-order .h-full.rounded-full{background:${PAPER}!important}`,
  `@keyframes kf-dim{from{color:${STONE}}}@keyframes kf-dot{from{background:${SEAM}}}@keyframes kf-bar{from{width:0}}@keyframes kf-on{from{opacity:0}}`,
  `@media (prefers-reduced-motion:no-preference){${O}>:nth-child(2) .h-full{animation:kf-bar ${(STEP * 7).toFixed(2)}s linear .5s both}`,
  `${O}>:nth-child(3) li{animation:kf-dim .3s both}${O}>:nth-child(3) li>span:last-child{animation:kf-dot .3s both}`,
  LIFE()
    .map((_, i) => `${O}>:nth-child(3) li:nth-child(${i + 1}),${O}>:nth-child(3) li:nth-child(${i + 1})>span:last-child{animation-delay:${(0.5 + STEP * (i + 1)).toFixed(2)}s}`)
    .join(""),
  `${O}>:nth-child(1) .justify-between>:last-child{animation:kf-on .5s ${(0.8 + STEP * 7).toFixed(2)}s both}}`,
];

function build() {
  return inkPageDoc({
    title: L("Orders, payments and shipping", "Bestillinger, betaling og frakt"),
    slug: "orders-and-shipping",
    seo: {
      title: L("Orders, payments and shipping | Kaizena Flow", "Bestillinger, betaling og frakt | Kaizena Flow"),
      description: L(
        "Orders, local payment methods, labels from your own carrier, tracking, returns and payouts that add up, in one place in Kaizena Flow.",
        "Bestillinger, lokale betalingsmåter, etiketter fra din egen transportør, sporing, returer og utbetalinger som stemmer, samlet i Kaizena Flow.",
      ),
    },
    rows: [hero(), stage(), orders(), shipping(), money(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const ordersAndShippingPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title) reads the same in Norwegian.
inkChecks("orders-and-shipping", ordersAndShippingPage, { sameInNb: 1 });

it("lights the order's life only in view, with the store's sign-up as its main action", () => {
  const page = JSON.stringify(ordersAndShippingPage());
  expect(page).toContain('"href":"/sign-up"');
  expect(page).not.toContain('"href":"#');
  expect(page).toContain('"trigger":"view"');
  expect(ordersAndShippingPage().css).toContain("prefers-reduced-motion:no-preference");
});
