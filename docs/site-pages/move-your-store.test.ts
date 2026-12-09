// Move your store (`/move-your-store`), made again on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "What moves, what keeps running, the free move for any platform, links to both guides. Touch: the old shop keeps taking orders
// while products and customers stream across"). The hub of *Switch*.
//
// What changed: the live page is 61 words, says the move is free, and links to neither of its two guides (site-map.md, *Thin doors, rich
// rooms*). The new page says what moves and what keeps running, links down to both guides (*Links between pages*: hubs link to every
// child), and offers the free move from any other platform by email, the one way to ask for it today (the live page's own promise; there
// is no form for it in the product). Its one moment: two windows side by side, the old store still taking orders at the left while the
// new store fills at the right, and the move waiting for the owner's yes in Saffron (the page's CSS, never with reduced motion).
//
// Every line is built: Settings → Moving in (`src/app/admin/(gated)/[store]/settings/moving/page.tsx`), the Shopify mover (D445,
// docs/moving-from-shopify.md, *What is built*) and the WooCommerce mover (D446, docs/moving-from-woocommerce.md, *As built*), their copy's
// parts (`COPY_FEEDS`, src/lib/shopify-copy.ts). Held back: moving from Wix, Squarespace and other platforms by itself (D447 to D451,
// docs/moving-from-other-platforms.md: a plan, nothing built), so the page offers the free move by hand for those, as the live page does.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { INDIGO } from "./ink";
import { SUPPORT, badLinks, claimsInEveryText, linksOf, sameInNorwegian } from "./switch-parts";

const k = inkSite("move-your-store");
const { L } = k;

const SHOPIFY = "/move-your-store/move-from-shopify";
const WOO = "/move-your-store/move-from-woocommerce";

const hero = () =>
  k.hero({
    title: L(`Move your store to Kaizena Flow. ${quiet("The old one keeps selling.")}`, `Flytt nettbutikken til Kaizena Flow. ${quiet("Den gamle selger videre.")}`),
    lead: [
      // D445 and D446: Connect, Copy my shop, Move my shop, for Shopify and WooCommerce alike (moving.en.ts, `connect`, `copy`, `move`).
      { text: L("Shopify and WooCommerce stores move in three presses.", "Butikker på Shopify og WooCommerce flytter med tre trykk."), bold: true },
      // The live page's promise (sitemap/raw/move-your-store.md: "we offer to move your store for you - free of charge").
      { text: L(" From any other platform, we move it for you, free.", " Fra alle andre plattformer flytter vi den for deg, gratis.") },
    ],
    link: { text: L("Ask us to move your store", "Be oss flytte butikken din"), href: SUPPORT },
  });

// The touch: the old store at the left keeps taking orders (it is only read, never changed: moving.en.ts `intro`), while the new store
// at the right fills with what the copy brings (`COPY_FEEDS`), and *Move my shop* waits for the owner (Step 7a). The figures are an
// illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Your old store", "Den gamle butikken din"),
        parts: [
          { kind: "title", title: L("Orders", "Ordrer"), aside: L("Still selling", "Selger fortsatt"), asideTone: "neutral", asidePill: true },
          {
            kind: "rows",
            icon: "shoppingBag",
            title: L("Today", "I dag"),
            boxed: true,
            items: [1043, 1044, 1045, 1046].map((n) => ({ text: L(`Order ${n} · paid`, `Ordre ${n} · betalt`), tone: "neutral" })),
          },
        ],
        alt: L("The old store's orders today, still coming in while the store moves.", "Den gamle butikkens ordrer i dag, som fortsatt kommer inn mens butikken flytter."),
        extra: { className: "kf-old" },
      }),
      k.win({
        bar: L("Moving in", "Flytt inn"),
        parts: [
          { kind: "title", title: L("Your new store", "Den nye butikken din"), aside: L("Copied", "Kopiert"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "package",
            title: L("Here so far", "Her så langt"),
            boxed: true,
            items: [
              { text: L("312 products, with their pictures", "312 produkter, med bildene"), tone: "accent" },
              { text: L("2,180 customers", "2 180 kunder"), tone: "accent" },
              { text: L("940 past orders", "940 tidligere ordrer"), tone: "accent" },
              { text: L("18 gift cards, new codes on move day", "18 gavekort, nye koder på flyttedagen"), tone: "accent" },
              { text: L("650 old links lead here", "650 gamle lenker fører hit"), tone: "accent" },
            ],
          },
          { kind: "checklist", title: L("Waiting for your yes", "Venter på ditt ja"), mark: "box", boxed: true, items: [{ text: L("Move my shop", "Flytt butikken min"), done: false }] },
        ],
        alt: L(
          "The new store in Kaizena Flow with what has been copied so far: products, customers, past orders, gift cards and old links, and the move waiting for the owner's yes.",
          "Den nye butikken i Kaizena Flow med det som er kopiert så langt: produkter, kunder, tidligere ordrer, gavekort og gamle lenker, og flyttingen som venter på eierens ja.",
        ),
        extra: { className: "kf-new" },
      }),
    ],
    { className: "kf-hub", wide: true },
  );

// The three ways in: the two guides (hubs link to every child) and the free move by hand from anywhere else.
const ways = () =>
  k.band({
    title: L(`Where are you moving from? ${quiet("Each way is free.")}`, `Hvor flytter du fra? ${quiet("Alle veier er gratis.")}`),
    under: [{ text: L("Pick your platform for the steps, or let us do it.", "Velg plattformen din for stegene, eller la oss gjøre det.") }],
    facts: [
      {
        icon: "shoppingBag",
        name: "Shopify",
        // D445: Connect Shopify, Copy my shop, Move my shop; Shopify is only read until the owner closes it himself (section 16).
        line: L("Connect, copy and move. Shopify sells as before until you press Move.", "Koble til, kopier og flytt. Shopify selger som før til du trykker Flytt."),
        href: SHOPIFY,
        link: L("Move from Shopify", "Flytt fra Shopify"),
      },
      {
        icon: "plug",
        name: "WooCommerce",
        // D446, *The one question*: Everything, or Only the shop (WordPress keeps its pages and blog).
        line: L("Move everything, or keep WordPress for your pages and blog.", "Flytt alt, eller behold WordPress for sidene og bloggen."),
        href: WOO,
        link: L("Move from WooCommerce", "Flytt fra WooCommerce"),
      },
      {
        icon: "headphones",
        name: L("Anywhere else", "Alle andre"),
        // Moving in's file imports (products, customers, past orders, old links) and the old shop's link check from its sitemap (D384);
        // done for the owner by hand, free (the live page). Moving from Wix or Squarespace by itself is a plan (D447 to D451).
        line: L("We move it for you, free: products, customers, past orders and your old links.", "Vi flytter den for deg, gratis: produkter, kunder, tidligere ordrer og de gamle lenkene."),
        href: SUPPORT,
        link: L("Write to us", "Skriv til oss"),
      },
    ],
  });

// What comes over, from either mover (`COPY_FEEDS`; docs/moving-from-shopify.md 5.1, docs/moving-from-woocommerce.md 5).
const comes = () =>
  k.list({
    title: L(`Everything comes with you. ${quiet("Nothing stops while it does.")}`, `Alt blir med deg. ${quiet("Ingenting stopper mens det skjer.")}`),
    under: [
      // Moving in's intro (moving.en.ts): the old shop is only read, and sells as before until the move.
      { text: L("Your old store is only read, never changed.", "Den gamle butikken blir bare lest, aldri endret."), bold: true },
      { text: L(" It keeps selling while your new one fills.", " Den selger videre mens den nye fylles.") },
    ],
    items: [
      {
        icon: "package",
        name: L("Products", "Produkter"),
        // The product import (D165, D384): variants, pictures, categories; the old product address redirected or kept (WooCommerce's slug).
        line: L("With their variants, pictures and categories. Their old links lead to them.", "Med varianter, bilder og kategorier. De gamle lenkene fører til dem."),
      },
      {
        icon: "users",
        name: L("Customers and your email list", "Kunder og e-postlisten"),
        // Step 8 (src/lib/shopify-subscribers.ts) and D446 step 2a: only a recorded yes with its date becomes a subscriber.
        line: L("Your list brings only the people who said yes, with the day they said it.", "Listen tar bare med dem som sa ja, med dagen de sa det."),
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
        // Step 8 (src/server/shopify-gift-cards.ts) and D446 step 2b: same balance and expiry, a new code emailed on move day.
        line: L("The same balance and expiry, with a new code emailed to each holder on move day.", "Samme saldo og utløpsdato, med en ny kode sendt på e-post til hver eier på flyttedagen."),
      },
      {
        icon: "book",
        name: L("Pages, blog posts and menus", "Sider, blogginnlegg og menyer"),
        // Step 5 part 1 (Shopify) and D446 step 3 (WordPress, with *Everything*): pages and posts with their pictures, menus.
        line: L("With their pictures, so your site comes too.", "Med bildene, så nettstedet blir med også."),
      },
      {
        icon: "globe",
        name: L("Your address", "Adressen din"),
        // Step 7b: *Point it here*, read where the DNS is kept, one press where the provider allows it (Domain Connect, D315).
        line: L("Your domain points here when you move, in one press where your provider allows it.", "Domenet ditt peker hit når du flytter, med ett trykk der leverandøren tillater det."),
      },
    ],
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("Does my old store stop selling while I move?", "Slutter den gamle butikken å selge mens jeg flytter?"),
        a: [
          // Step 7a (the catch-up at Move) and Step 7c (a daily look for 14 days).
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(
              " It sells as before until you press Move my shop. Then what's new there is copied first, and for 14 days we look once a day for orders that still come in there.",
              " Den selger som før til du trykker Flytt butikken min. Da kopieres det som er nytt der først, og i 14 dager ser vi én gang om dagen etter ordrer som fortsatt kommer inn der.",
            ),
          },
        ],
      },
      {
        q: L("Will my customers get emails while I set up?", "Får kundene mine e-post mens jeg setter opp?"),
        a: [
          // docs/moving-from-shopify.md 16 and Step 7a, *Emails*: nothing is emailed before Move; gift cards' new codes on move day (Step 8).
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(" Nobody is emailed while you copy and check. On move day, gift card holders get their new code.", " Ingen får e-post mens du kopierer og sjekker. På flyttedagen får de som har gavekort, den nye koden sin."),
          },
        ],
      },
      {
        q: L("Can I undo it?", "Kan jeg angre?"),
        a: [
          // Step 9a: *Undo this copy*, only before the first real order.
          { text: L("Yes, until your first real order.", "Ja, frem til den første ekte ordren."), bold: true },
          { text: L(" Undo this copy takes back what the move made and leaves what you made yourself.", " Angre denne kopien tar tilbake det flyttingen laget, og lar det du har laget selv bli værende.") },
        ],
      },
      {
        q: L("What stays behind?", "Hva blir igjen?"),
        a: [
          // docs/moving-from-shopify.md 6.1 and docs/moving-from-woocommerce.md 6.1: apps or plugins, the payment account, visitor numbers.
          { text: L("Your apps, your payment account and your visitor numbers.", "Appene, betalingskontoen og besøkstallene dine."), bold: true },
          {
            text: L(" You connect payments here, and we list your apps with what Flow has in their place.", " Du kobler til betaling her, og vi lister appene dine med det Flow har i stedet."),
          },
        ],
      },
      {
        q: L("How does Flow compare with what I use now?", "Hvordan er Flow sammenlignet med det jeg bruker nå?"),
        a: [
          { text: L("Line by line, from each platform's own help pages.", "Linje for linje, fra hver plattforms egne hjelpesider."), bold: true },
          { text: " " },
          { text: L("Compare platforms", "Sammenlign plattformer"), href: "/compare" },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L(`Start with 14 days free. ${quiet("Move when you're ready.")}`, `Start med 14 dager gratis. ${quiet("Flytt når du er klar.")}`),
    lead: [
      // Step 7a: *Move my shop*, or *Choose a time* up to 30 days ahead.
      { text: L("Set up your new store, copy the old one into it, and move when you are happy, now or at a time you choose.", "Sett opp den nye butikken, kopier den gamle inn i den, og flytt når du er fornøyd, nå eller når du velger.") },
    ],
  });

// The page's own CSS: the two windows side by side from a tablet up, joined by a dashed Indigo line; the old store's orders come in one
// by one while the new store's rows arrive, then the move's Saffron box (never with reduced motion; the page reads whole without it).
const own = [
  `@media (min-width:768px){.kf-hub{display:grid!important;grid-template-columns:1fr 1fr;gap:56px;align-items:start}`,
  `.kf-hub::after{content:"";position:absolute;left:50%;top:50%;width:40px;border-top:2px dashed ${INDIGO};transform:translateX(-50%);opacity:.7}}`,
  `@keyframes kf-in{from{opacity:0;transform:translateY(6px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-hub li{animation:kf-in .6s cubic-bezier(.2,.7,.2,1) both}`,
  [1, 2, 3, 4].map((n) => `.kf-old li:nth-child(${n}){animation-delay:${(0.4 + (n - 1) * 1.1).toFixed(1)}s}`).join(""),
  [1, 2, 3, 4, 5].map((n) => `.kf-new .content-start>:nth-child(2) li:nth-child(${n}){animation-delay:${(0.9 + (n - 1) * 0.6).toFixed(1)}s}`).join(""),
  `.kf-new .content-start>:nth-child(3) li{animation-delay:4s}}`,
];

function build() {
  return inkPageDoc({
    title: L("Move your store", "Flytt nettbutikken"),
    slug: "move-your-store",
    seo: {
      title: L("Move your store to Kaizena Flow", "Flytt nettbutikken til Kaizena Flow"),
      description: L(
        "Move from Shopify or WooCommerce in three presses while your old store keeps selling. From any other platform, we move it for you, free.",
        "Flytt fra Shopify eller WooCommerce med tre trykk mens den gamle butikken selger videre. Fra andre plattformer flytter vi den for deg, gratis.",
      ),
    },
    rows: [hero(), stage(), ways(), comes(), questions(), end()],
    css: inkCss(...own),
  });
}

export const moveYourStorePage = () => k.bilingual(build);

inkChecks("move-your-store", moveYourStorePage, { sameInNb: 2 });

it("links down to both guides, and only to final addresses", () => {
  const page = moveYourStorePage();
  expect(linksOf(page)).toEqual(expect.arrayContaining([SHOPIFY, WOO, "/compare", "/sign-up", "/pricing", SUPPORT]));
  expect(badLinks(page)).toEqual([]);
  expect(claimsInEveryText(page as never)).toEqual([]);
  expect(sameInNorwegian(page as never)).toEqual(["Shopify", "WooCommerce"]);
});
