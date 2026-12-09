// Move from Shopify (`/move-your-store/move-from-shopify`), made again on 9 December 2026 from the approved site map
// (docs/site-pages/site-map.md, *The pages*: "The three steps, what moves, the 14 days of catch-up. Touch: the three steps lighting in
// turn as the counts fill"). Trimmed, and linked back up to *Move your store* once (*Links between pages*).
//
// What changed: the live guide is long and in the old look; the new one is the three presses, what comes over, the 14 days after and four
// questions. Its one moment: in Moving in's window the three presses light in turn, Connect and Copy in the AI manager's Indigo as the
// counts of what has come over fill beside them, and *Move my shop* waits last in the owner's Saffron (the page's CSS, never with reduced
// motion; the page reads whole without it).
//
// Every line is built and live: the Shopify mover (D445, docs/moving-from-shopify.md, *What is built*, steps 1 to 9c; one shop moved on
// production, `commerce.shop_moves`, read 9 December 2026). Held back: the logo, metafields and reviews (left for later, step 9c's note),
// a full copy kept for 90 days (step 7c: not built), and turning discount codes on by itself on move day (they come switched off; the
// move's steps do not switch them on, `src/server/shopify-move.ts`).
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { INDIGO, INK, MIST } from "./ink";
import { badLinks, claimsInEveryText, linksOf, sameInNorwegian } from "./switch-parts";

const k = inkSite("move-from-shopify");
const { L } = k;

const hero = () =>
  k.hero({
    title: L(`Move from Shopify. ${quiet("In three presses.")}`, `Flytt fra Shopify. ${quiet("Med tre trykk.")}`),
    lead: [
      // D445 3 and 4: Connect Shopify, Copy my shop, Move my shop.
      { text: L("Connect, copy, move.", "Koble til, kopier, flytt."), bold: true },
      // docs/moving-from-shopify.md 16: Shopify is only read; nobody is emailed before Move (Step 7a, *Emails*).
      {
        text: L(
          " Your Shopify store sells as before while Kaizena Flow copies it, and nobody gets an email until you move.",
          " Shopify-butikken din selger som før mens Kaizena Flow kopierer den, og ingen får e-post før du flytter.",
        ),
      },
    ],
    link: { text: L("Every way to move your store", "Alle måter å flytte butikken på"), href: "/move-your-store" },
  });

// The touch: Settings → Moving in, the three presses (moving.en.ts `connect`, `copy`, `move`) beside what the copy brought (`COPY_FEEDS`).
// The figures are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Moving in", "Flytt inn"),
        side: [L("Moving in", "Flytt inn"), L("Products", "Produkter"), L("Customers", "Kunder"), L("Orders", "Ordrer")],
        parts: [
          { kind: "title", title: L("Moving from Shopify", "Flytter fra Shopify"), aside: L("Shopify keeps selling", "Shopify selger videre"), asideTone: "neutral", asidePill: true },
          {
            kind: "checklist",
            title: L("Three presses", "Tre trykk"),
            mark: "box",
            half: true,
            boxed: true,
            divided: true,
            items: [
              { text: L("Connect Shopify", "Koble til Shopify"), done: true },
              { text: L("Copy my shop", "Kopier butikken min"), done: true },
              { text: L("Move my shop", "Flytt butikken min"), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "package",
            title: L("Here in your new store", "Her i den nye butikken"),
            half: true,
            boxed: true,
            items: [
              { text: L("312 products", "312 produkter"), tone: "accent" },
              { text: L("24 collections, as categories", "24 kolleksjoner, som kategorier"), tone: "accent" },
              { text: L("2,180 customers", "2 180 kunder"), tone: "accent" },
              { text: L("940 past orders", "940 tidligere ordrer"), tone: "accent" },
              { text: L("18 gift cards", "18 gavekort"), tone: "accent" },
              { text: L("650 old links", "650 gamle lenker"), tone: "accent" },
            ],
          },
        ],
        alt: L(
          "Moving in, in Kaizena Flow: Shopify connected and copied, the move waiting for the owner's yes, and what has come over: products, collections, customers, past orders, gift cards and old links.",
          "Flytt inn i Kaizena Flow: Shopify koblet til og kopiert, flyttingen som venter på eierens ja, og det som er kommet over: produkter, kolleksjoner, kunder, tidligere ordrer, gavekort og gamle lenker.",
        ),
      }),
    ],
    { className: "kf-ship" },
  );

// The three presses, a real sequence, so numbered (the brief's one exception).
const presses = () =>
  k.band({
    title: L(`Three presses. ${quiet("You choose when.")}`, `Tre trykk. ${quiet("Du velger når.")}`),
    under: [{ text: L("Every press can be pressed again without harm.", "Hvert trykk kan trykkes igjen uten skade.") }],
    facts: [
      {
        icon: "plug",
        name: L("1. Connect Shopify", "1. Koble til Shopify"),
        // 4.2: the shop's address, then Shopify's own approval page; section 16: nothing is written to Shopify.
        line: L("Paste your store's address and say yes on Shopify's own page. Nothing changes there.", "Lim inn adressen til butikken og si ja på Shopifys egen side. Ingenting endres der."),
      },
      {
        icon: "package",
        name: L("2. Copy my shop", "2. Kopier butikken min"),
        // 4.4: the new store, ready to look at behind a password, while Shopify keeps selling.
        line: L("Everything is copied into your new store, behind a password, for you to look at and change.", "Alt kopieres inn i den nye butikken, bak et passord, så du kan se på den og endre den."),
      },
      {
        icon: "truck",
        name: L("3. Move my shop", "3. Flytt butikken min"),
        // Step 7a: the catch-up, the old links, the store opens; now or at a chosen time (*Choose a time*).
        line: L("What's new on Shopify comes over, your old links point here and your store opens. Now, or at a time you choose.", "Det som er nytt i Shopify kommer over, de gamle lenkene peker hit og butikken åpner. Nå, eller når du velger."),
      },
    ],
  });

// What comes over (docs/moving-from-shopify.md 5.1, steps 1 to 8).
const comes = () =>
  k.list({
    title: L(`Your whole store comes. ${quiet("Not only the products.")}`, `Hele butikken blir med. ${quiet("Ikke bare produktene.")}`),
    under: [{ text: L("Read from Shopify, written by Flow's own tools, so it works here as if you made it here.", "Lest fra Shopify og skrevet av Flows egne verktøy, så det virker her som om du laget det her.") }],
    items: [
      {
        icon: "package",
        name: L("Products and collections", "Produkter og kolleksjoner"),
        // The product import (D165, D384): variants and pictures, `/products/{handle}` redirected; step 5: collections as categories.
        line: L("With their variants and pictures, collections as categories, and each old address leading to its product.", "Med varianter og bilder, kolleksjoner som kategorier, og hver gamle adresse til sitt produkt."),
      },
      {
        icon: "users",
        name: L("Customers and your email list", "Kunder og e-postlisten"),
        // Step 8: only SUBSCRIBED with a date becomes a subscriber, with Shopify's record kept.
        line: L("Only the people Shopify recorded as subscribed join your list, with the day they said yes.", "Bare de Shopify registrerte som abonnenter kommer på listen, med dagen de sa ja."),
      },
      {
        icon: "clipboardList",
        name: L("Past orders", "Tidligere ordrer"),
        // D384, D129: copied orders are history, never counted in sales.
        line: L("Your order history, kept apart from your new sales.", "Ordrehistorikken din, holdt atskilt fra det nye salget."),
      },
      {
        icon: "gift",
        name: L("Gift cards", "Gavekort"),
        // Step 8: the same balance, currency and expiry; a new code emailed on move day.
        line: L("The same balance, currency and expiry. Each holder is emailed a new code on move day.", "Samme saldo, valuta og utløpsdato. Hver eier får en ny kode på e-post på flyttedagen."),
      },
      {
        icon: "percent",
        name: L("Discount codes", "Rabattkoder"),
        // Step 5 part 2: basic codes, saved switched off.
        line: L("Saved switched off, for you to switch on when you're ready.", "Lagret avslått, så du slår dem på når du er klar."),
      },
      {
        icon: "book",
        name: L("Pages, blog posts and menus", "Sider, blogginnlegg og menyer"),
        // Step 5 part 1 (`htmlToRichText()`, never HTML) and D446 step 3 (their pictures, for Shopify's pages too).
        line: L("As Flow's own pages, with their pictures, to edit in the builder.", "Som Flows egne sider, med bildene, til å redigere i sidebyggeren."),
      },
      {
        icon: "paintbrush",
        name: L("Countries, shipping and your look", "Land, frakt og utseendet"),
        // Step 5 part 2: markets' countries, flat rates, the theme's colours and fonts as a theme in the library, not live.
        line: L("Your markets' countries, your shipping rates, and your colours and fonts as a theme to switch on.", "Landene i markedene dine, fraktsatsene, og fargene og skriftene dine som et tema du kan slå på."),
      },
    ],
  });

// The 14 days after (Step 7c, `MoveWatchCard`; Step 8 for the gift cards). The figures are an illustration (D916).
const after = () =>
  k.list({
    title: L(`Then 14 days of catch-up. ${quiet("Until you close Shopify.")}`, `Så 14 dager med oppfølging. ${quiet("Til du stenger Shopify.")}`),
    under: [
      // Step 7c: a daily look at new customers and orders on Shopify, copied here; *You can close Shopify now*.
      { text: L("Once a day, Flow looks for anything that still happened on Shopify and brings it over.", "Én gang om dagen ser Flow etter det som fortsatt skjedde i Shopify, og tar det med over."), bold: true },
      { text: L(" When all is well, it tells you that you can close Shopify, and how.", " Når alt er i orden, sier den at du kan stenge Shopify, og hvordan.") },
    ],
    blocks: [
      k.win({
        bar: L("Home", "Hjem"),
        parts: [
          { kind: "title", title: L("Your move", "Flyttingen din"), aside: L("Day 3 of 14", "Dag 3 av 14"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "calendarDays",
            title: L("Since you moved", "Siden du flyttet"),
            boxed: true,
            items: [
              { text: L("Your address leads here", "Adressen din fører hit"), tone: "success" },
              { text: L("Every old link works", "Alle gamle lenker virker"), tone: "success" },
              { text: L("2 new orders on Shopify, copied here", "2 nye ordrer i Shopify, kopiert hit"), tone: "accent" },
              { text: L("A gift card spent there, lowered here", "Et gavekort brukt der, satt ned her"), tone: "accent" },
            ],
          },
        ],
        alt: L(
          "The move's card on the store's home, day 3 of 14: the address leads here, every old link works, and two orders and a gift card spent on Shopify were brought over.",
          "Flyttekortet på butikkens hjem, dag 3 av 14: adressen fører hit, alle gamle lenker virker, og to ordrer og et gavekort brukt i Shopify er tatt med over.",
        ),
        settle: false,
      }),
    ],
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("What happens to my domain?", "Hva skjer med domenet mitt?"),
        a: [
          // Step 7b: where the DNS is kept is read; one sentence for the provider, Copy buttons, a check every 30 seconds; Domain Connect.
          { text: L("You point it here when you move.", "Du peker det hit når du flytter."), bold: true },
          {
            text: L(
              " Flow finds where its settings are kept and shows what to change, with a Copy button for each value, or does it in one press where your provider allows it.",
              " Flow finner hvor innstillingene ligger og viser hva du endrer, med en Kopier-knapp for hver verdi, eller gjør det med ett trykk der leverandøren tillater det.",
            ),
          },
        ],
      },
      {
        q: L("When do I close Shopify?", "Når stenger jeg Shopify?"),
        a: [
          // Step 7c, `closeReady()`: day 14, or sooner; the owner's own steps there; we never press anything on Shopify.
          { text: L("When Flow says you can.", "Når Flow sier at du kan."), bold: true },
          {
            text: L(
              " On day 14, or sooner once your address leads here and nothing new came in. You close it yourself; Flow never changes anything on Shopify.",
              " På dag 14, eller før når adressen fører hit og ingenting nytt har kommet inn. Du stenger den selv; Flow endrer aldri noe i Shopify.",
            ),
          },
        ],
      },
      {
        q: L("What doesn't come over?", "Hva blir ikke med?"),
        a: [
          // docs/moving-from-shopify.md 6.1: compare-at prices (never, 98/6/EC Art. 6a), Shopify Payments, apps, analytics history.
          { text: L("Compare-at prices, Shopify Payments, your apps and your visitor numbers.", "Sammenligningspriser, Shopify Payments, appene og besøkstallene dine."), bold: true },
          {
            text: L(
              " Your current prices come over; when you start a sale here, Flow shows the 30-day price the EU asks for.",
              " Dagens priser blir med; når du starter et salg her, viser Flow 30-dagersprisen EU krever.",
            ),
          },
        ],
      },
      {
        q: L("Can I undo it?", "Kan jeg angre?"),
        a: [
          // Step 9a: *Undo this copy*, before the first real order.
          { text: L("Yes, until your first real order.", "Ja, frem til den første ekte ordren."), bold: true },
          { text: L(" Undo this copy takes back what the move made and leaves what you made yourself.", " Angre denne kopien tar tilbake det flyttingen laget, og lar det du har laget selv bli værende.") },
        ],
      },
      {
        q: L("How does Flow compare with Shopify?", "Hvordan er Flow sammenlignet med Shopify?"),
        a: [
          { text: L("Line by line, from Shopify's own help pages.", "Linje for linje, fra Shopifys egne hjelpesider."), bold: true },
          { text: " " },
          { text: L("Flow or Shopify", "Flow eller Shopify"), href: "/compare/shopify" },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L(`Copy your store today. ${quiet("Move when you're happy.")}`, `Kopier butikken i dag. ${quiet("Flytt når du er fornøyd.")}`),
    lead: [{ text: L("14 days free, and Shopify keeps selling while you look around.", "14 dager gratis, og Shopify selger videre mens du ser deg om.") }],
  });

// The page's own CSS: a pressed step in Indigo (the preview draws a done box green and its words struck through), and the three presses
// lighting in turn while the counts arrive between them, Move last in Saffron (never with reduced motion).
const own = [
  `.kf-ship li>span[style*="22a04b"]{background:${INDIGO}!important;border-color:${INDIGO}!important;color:${INK}!important}`,
  `.kf-ship li .line-through{text-decoration:none;color:${MIST}}`,
  `@keyframes kf-in{from{opacity:0;transform:translateY(6px)}}@keyframes kf-on{from{opacity:.15;transform:scale(.6)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-ship .content-start>:nth-child(2) li>span.size-4{animation:kf-on .45s cubic-bezier(.2,.7,.2,1) both}`,
  [0.8, 2.6, 4.8].map((t, i) => `.kf-ship .content-start>:nth-child(2) li:nth-child(${i + 1})>span{animation-delay:${t}s}`).join(""),
  `.kf-ship .content-start>:nth-child(3) li{animation:kf-in .6s cubic-bezier(.2,.7,.2,1) both}`,
  [1.2, 1.6, 3, 3.4, 3.8, 4.2].map((t, i) => `.kf-ship .content-start>:nth-child(3) li:nth-child(${i + 1}){animation-delay:${t}s}`).join("") + "}",
];

function build() {
  return inkPageDoc({
    title: L("Move from Shopify", "Flytt fra Shopify"),
    slug: "move-your-store/move-from-shopify",
    seo: {
      title: L("Move from Shopify to Kaizena Flow", "Flytt fra Shopify til Kaizena Flow"),
      description: L(
        "Connect, copy, move: your products, customers, orders, email list, gift cards and old links come over while Shopify keeps selling.",
        "Koble til, kopier, flytt: produkter, kunder, ordrer, e-postliste, gavekort og gamle lenker blir med mens Shopify selger videre.",
      ),
    },
    rows: [hero(), stage(), presses(), comes(), after(), questions(), end()],
    css: inkCss(...own),
  });
}

export const moveFromShopifyPage = () => k.bilingual(build);

inkChecks("move-from-shopify", moveFromShopifyPage, { sameInNb: 1 });

it("links up to Move your store once, and to the comparison", () => {
  const page = moveFromShopifyPage();
  expect(linksOf(page)).toEqual(["/sign-up", "/move-your-store", "/compare/shopify", "/pricing"]);
  expect(badLinks(page)).toEqual([]);
  expect(claimsInEveryText(page as never)).toEqual([]);
  expect(sameInNorwegian(page as never)).toEqual(["Kaizena Flow"]);
});
