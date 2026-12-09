// Drop shipping (`/selling-drop-shipping`, *Drop shipping* in the header's Sell column), made again in ink on 9 December 2026 from the site
// map (docs/site-pages/site-map.md, *The pages*), short and as built: suppliers, packing slips, tracking back to the customer.
//
// What changed: the live page was 699 words of promises in the future tense under a *Get Started* button (the owner's answer of 5 November,
// docs/drop-shipping.md 11.3, while it was not built). All of it is built now (D550, D551, D553, D556, D562), so this page says what works
// today and nothing is marked as coming. The site map named the AI manager's part as coming; the code has it (`list_supplier_orders`,
// `answer_supplier_order`, src/lib/owner-tools.ts and src/server/supply-tools.ts, with their eval recording), so it is named here as it
// is; docs/drop-shipping.md 10, step 5, still says it waits. Not found, and so not said: a workflow trigger for supplier orders. Its
// signature touch: one order's journey in its window, from the store to the supplier to the *Shipped* email, its steps lighting one after
// another as the window comes into view (never with reduced motion; the page reads fully without it). Every line's source is beside it.
import { expect, it } from "vitest";

import { SEAM } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { readyRun, startLink } from "./sell-parts";

const k = inkSite("selling-drop-shipping");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. The store stays the seller in every text (docs/rules/admin/commerce.md, Drop shipping); supplier orders are sent by the
// five-minute job and the tracking comes back as the store's own shipped email (`sendShipped()`, D551).
const hero = () =>
  k.hero({
    title: L(`Sell it. ${quiet("Your supplier sends it.")}`, `Selg det. ${quiet("Leverandøren sender det.")}`),
    lead: [
      { text: L("Your suppliers' products, sold in your store and sent in your name.", "Leverandørenes produkter, solgt i butikken din og sendt i ditt navn."), bold: true },
      { text: L(" Each order reaches the supplier by itself, and the tracking comes back to your customer.", " Hver ordre når leverandøren av seg selv, og sporingen kommer tilbake til kunden.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: order 1042, a mug from the store's own shelf and a blanket from a supplier (own stock always first, `routingOrder()`;
// two parcels, each with its tracking, docs/drop-shipping.md 4.4). The supplier order waits 30 minutes (4.2), then goes by email with the
// store's packing slip as a PDF and a link to the supplier's page (4.3, `/supply/{token}`), where the supplier types the tracking; the
// customer gets the store's own shipped email (4.4). The menu is the admin's (*Leverandører*, inventory.nb.ts). An illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Orders", "Ordrer"),
        side: [L("Orders", "Ordrer"), L("Suppliers", "Leverandører"), L("Products", "Produkter"), L("Customers", "Kunder")],
        parts: [
          { kind: "title", title: L("Order 1042", "Ordre 1042"), aside: L("Shipped", "Sendt"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "store",
            title: L("From your shelf", "Fra din egen hylle"),
            half: true,
            boxed: true,
            items: [
              { text: L("Mug · 1", "Krus · 1"), tone: "neutral" },
              { text: L("Your own stock goes first", "Din egen beholdning går først"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "truck",
            title: L("From Nordic Wool", "Fra Nordic Wool"),
            half: true,
            boxed: true,
            items: [
              { text: L("Wool blanket · 1", "Ullpledd · 1"), tone: "neutral" },
              { text: L("Packed and sent by the supplier", "Pakket og sendt av leverandøren"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "activity",
            title: L("The blanket's journey", "Pleddets reise"),
            items: [
              { text: L("10:00 Paid in your store", "10.00 Betalt i butikken din"), tone: "accent" },
              { text: L("10:30 Sent to Nordic Wool with your packing slip", "10.30 Sendt til Nordic Wool med pakkseddelen din"), tone: "accent" },
              { text: L("Next day: Nordic Wool adds the tracking", "Neste dag: Nordic Wool legger inn sporingen"), tone: "accent" },
              { text: L("Your customer gets the Shipped email from you", "Kunden får e-posten om at pakken er sendt, fra deg"), tone: "accent" },
            ],
          },
        ],
        alt: L(
          "An order in Kaizena Flow split between the store's own shelf and a supplier: the supplier gets the order with the store's packing slip half an hour after payment, adds the tracking, and the customer gets the store's Shipped email.",
          "En ordre i Kaizena Flow delt mellom butikkens egen hylle og en leverandør: leverandøren får ordren med butikkens pakkseddel en halvtime etter betaling, legger inn sporingen, og kunden får butikkens e-post om at pakken er sendt.",
        ),
        // The journey lights when the window comes into view (the builder's waypoint marks it `data-fx-in`, src/app/motion.css).
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-drop" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What watches each order. A raised band.
const WATCH = (): Item[] => [
  // `routingOrder()`, `allocate()`: own stock always goes first; a supplier gets only its own lines.
  {
    icon: "package",
    name: L("Your own stock first", "Din egen beholdning først"),
    line: L("A supplier gets only what you can't send yourself.", "En leverandør får bare det du ikke kan sende selv."),
  },
  // docs/drop-shipping.md 4.2: the wait before sending, 30 minutes unless changed (0 to 24 hours); a cancellation in it cancels the order.
  {
    icon: "clock",
    name: L("Time to change your mind", "Tid til å ombestemme seg"),
    line: L(
      "An order waits 30 minutes before it goes, or the time you choose, so a quick cancellation never reaches the supplier.",
      "En ordre venter 30 minutter før den går, eller den tiden du velger, så en rask avbestilling aldri når leverandøren.",
    ),
  },
  // 4.5 and 4.6: a late supplier reminded once, the owner told once; a line the supplier cannot send waits for the owner, nothing refunded by
  // itself.
  {
    icon: "bell",
    name: L("Late or missing, you hear", "Sent eller mangler, du får vite"),
    line: L(
      "A late supplier is reminded and you're told. A line they can't send waits for you, and nothing is refunded by itself.",
      "En leverandør som er sent ute, får en påminnelse, og du får beskjed. En linje de ikke kan sende, venter på deg, og ingenting refunderes av seg selv.",
    ),
  },
  // The store stays the seller in every text (contract, VAT, invoices, withdrawal, refunds); what the store owes each supplier at cost
  // (docs/drop-shipping.md 6; paying it stays outside Flow).
  {
    icon: "shieldCheck",
    name: L("You stay the seller", "Du er fortsatt selgeren"),
    line: L("Customers buy from you and see only your store. What you owe each supplier is listed at cost.", "Kundene kjøper fra deg og ser bare butikken din. Det du skylder hver leverandør, står oppført til kostpris."),
    href: "/orders-and-shipping",
    link: L("See orders and shipping", "Se ordrer og frakt"),
  },
];

const watch = () =>
  k.band({
    title: L(`Every order watched. ${quiet("Until it's on its way.")}`, `Hver ordre fulgt. ${quiet("Til den er på vei.")}`),
    under: [
      { text: L("You don't forward emails or copy addresses.", "Du videresender ikke e-post eller kopierer adresser."), bold: true },
      { text: L(" Flow sends each order, follows it, and tells you only when something needs you.", " Flow sender hver ordre, følger den, og sier fra bare når noe trenger deg.") },
    ],
    facts: WATCH(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Works with: the support chat answering a signed-in customer's parcel question from the order, tracking included, whoever sent it
// (`order_details`, docs/support.md 2.2); an order becoming a task (docs/projects.md P8.3a). The AI manager: `list_supplier_orders` (late and
// refused ones under `attention`) and `answer_supplier_order` (send again or cancel), which needs the owner's approval (src/lib/owner-tools.ts).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("A customer asks where the blanket is, and the chat answers with its tracking, whoever sent it.", "En kunde spør hvor pleddet er, og chatten svarer med sporingen, uansett hvem som sendte det."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
      {
        icon: "listChecks",
        name: L("Projects", "Prosjekter"),
        line: L("An order becomes a task for your team with one press, linked back to it.", "En ordre blir en oppgave for teamet ditt med ett trykk, med lenke tilbake til den."),
        href: "/projects",
        link: L("See Projects", "Se Prosjekter"),
      },
    ],
    ai: L(
      "Ask which supplier orders are late or refused. Sending one again or cancelling it waits for your yes.",
      "Spør hvilke leverandørordrer som er forsinket eller avvist. Å sende en på nytt eller avbryte den venter på ditt ja.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Questions: the supplier's page with no account, or the supplier API (`/api/supply/v1`, D553); suppliers outside the EU (11.2: customs
// and import VAT as for any goods from outside the EU; the estimate adds the supplier's dispatch days, 1 to 30); paying the supplier (6:
// stays outside Flow).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Does my supplier need an account?", "Trenger leverandøren en konto?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(
              " They get an email with your packing slip and a page where they add the tracking. A supplier with its own system can use the supplier API.",
              " De får en e-post med pakkseddelen din og en side der de legger inn sporingen. En leverandør med eget system kan bruke leverandør-API-et.",
            ),
          },
        ],
      },
      {
        q: L("Can my supplier be outside the EU?", "Kan leverandøren være utenfor EU?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          {
            text: L(
              " Customs and import VAT apply as for any goods from outside the EU, and the delivery time shown adds the days the supplier needs to send.",
              " Toll og importmva. gjelder som for alle varer fra utenfor EU, og leveringstiden som vises, legger til dagene leverandøren trenger for å sende.",
            ),
          },
        ],
      },
      {
        q: L("How do I pay my suppliers?", "Hvordan betaler jeg leverandørene?"),
        a: [
          { text: L("As you do today.", "Slik du gjør i dag."), bold: true },
          { text: L(" Flow shows what you owe each one at cost, as a list and a file. The paying happens outside Flow.", " Flow viser hva du skylder hver av dem til kostpris, som en liste og en fil. Selve betalingen skjer utenfor Flow.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The end: a supplier is a name, an email and a country, then the variants it sends are marked (src/server/suppliers.ts); the plans.
const end = () =>
  k.end({
    title: L(`Add your first supplier. ${quiet("Mark what they send.")}`, `Legg inn den første leverandøren. ${quiet("Merk hva de sender.")}`),
    lead: [{ text: L("A name, an email and a country, then the products they send for you.", "Et navn, en e-post og et land, og så produktene de sender for deg."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the journey: its lines as a timeline, the dot first and a hairline joining the dots. As the
// window comes into view each step lights in turn, from grey to the window's accent. Never with reduced motion.
const J = ".kf-drop .content-start>:nth-child(4) li";
const V = ".kf-drop [data-fx-in] .content-start>:nth-child(4) li";
const OWN = [
  `${J}{flex-direction:row-reverse;justify-content:flex-end;position:relative;border-color:transparent!important}`,
  `${J}:not(:last-child)::after{content:"";position:absolute;left:3.5px;top:calc(50% + 7px);height:calc(100% - 14px);width:1px;background:${SEAM}}`,
  `@keyframes kf-step{from{opacity:.35}}@keyframes kf-lit{from{background:var(--muted)}}`,
  `@media (prefers-reduced-motion:no-preference){${V}{animation:kf-step .5s ease .4s both}${V}>span{animation:kf-lit .5s ease .4s both}`,
  [2, 3, 4].map((n) => `${V}:nth-child(${n}),${V}:nth-child(${n})>span{animation-delay:${(0.4 + (n - 1) * 0.9).toFixed(1)}s}`).join("") + "}",
];

function build() {
  return inkPageDoc({
    title: L("Drop shipping", "Direktelevering"),
    slug: "selling-drop-shipping",
    seo: {
      title: L("Drop shipping: suppliers send in your name | Kaizena Flow", "Direktelevering fra leverandører | Kaizena Flow"),
      description: L(
        "Sell your suppliers' products in your own store. Orders reach them by themselves, your own stock goes first, and tracking comes back. 14 days free.",
        "Selg leverandørenes produkter i din egen butikk. Ordrene når dem av seg selv, egen beholdning går først, og sporingen kommer tilbake. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), watch(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const sellingDropShippingPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title) reads the same in Norwegian.
inkChecks("selling-drop-shipping", sellingDropShippingPage, { sameInNb: 1 });

it("says what is built, with nothing marked as coming, and lights the journey only in view", () => {
  const page = JSON.stringify(sellingDropShippingPage());
  expect(page.toLowerCase()).not.toMatch(/coming|will be|kommer snart/);
  expect(page).toContain('"trigger":"view"');
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/orders-and-shipping", "/support-desk", "/projects", "/pricing"]) expect(page).toContain(`"href":"${href}"`);
});
