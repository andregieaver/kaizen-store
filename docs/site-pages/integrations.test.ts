// Integrations (`/integrations`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The pages*:
// "Payments, shipping, accounting, marketing, AI assistants, Zapier, webhooks and the API, each labelled native or through Zapier. Touch: one
// event, *Order paid*, travelling to a Slack message, an invoice and a label"). The live page was one list of 22 cards, every one marked Free.
//
// Now a directory in groups (the cards component's filters, D916), each connection labelled as it connects today: *Built in* (connected in
// the admin), *Through Zapier*, or *Coming*. Coming is what is built but cannot be connected in production yet, because Kaizena Flow's own
// app at that partner is not set up (its keys are not among the production environment's variables, read 9 December): Mollie
// (`MOLLIE_CLIENT_ID`, src/server/mollie.ts), Tripletex (`TRIPLETEX_CONSUMER_TOKEN`), Fiken (`FIKEN_CLIENT_ID`), eBay (`EBAY_CLIENT_ID`),
// Canva (`CANVA_CLIENT_ID`, src/lib/env.ts) and Figma (its plugin is not published: figma-plugin/manifest.json's id is a stand-in). Every line's
// source is beside it. Its one moment: an *Order paid* event runs down three lines to a Slack message, an invoice and a label (an HTML
// component, the front page's octopus's way; still without motion).
//
// Held back: Sendcloud (`SENDCLOUD_PARTNER_ID` not set), the Instagram feed (`INSTAGRAM_APP_ID` not set), posting to social channels (the
// Social media page's), Peppol e-invoices (sent only once an access point is connected, docs/rules/admin/integrations.md *E-invoices*), inRiver
// (being built, D925), and "Free" on every card (what a connection costs is the plan's: `/pricing`).
import { expect, it } from "vitest";

import { CARDS_CSS, frameHtml, label, say, wideRow, GRAPHITE, INDIGO, PAPER, SEAM, STONE } from "./batch-b-kit";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("integrations");
const { L, id } = k;

const hero = () =>
  k.hero({
    title: L(`Connect the tools you use. ${quiet("From payments to parcels.")}`, `Koble til verktøyene du bruker. ${quiet("Fra betaling til pakker.")}`),
    lead: [
      { text: L("Payments, carriers, accounting and your own systems, connected to Kaizena Flow.", "Betaling, transportører, regnskap og dine egne systemer, koblet til Kaizena Flow."), bold: true },
      { text: L(" Each one below says how it connects today.", " Hver av dem under sier hvordan den kobles til i dag.") },
    ],
    // The developer docs (the docs portal, D442; the header's Docs).
    link: { text: L("Read the developer docs", "Les utviklerdokumentasjonen"), href: "https://docs.kaizenaflow.com/developers" },
  });

// The moment: `order.paid` (EVENTS, src/lib/integrations.ts: "A shopper paid, or a subscription renewed") goes to Slack as a message (D101,
// `slackMessage()`: never a shopper's email, phone or address), becomes the order's invoice (`issueWaitingInvoices()`, the five-minute job;
// VAT by the buyer's country, docs/rules/admin/commerce.md *Invoices*) and waits as a label to book with the store's own carrier agreement
// (`bookCarrierDelivery()`, the order page and *Book labels*, D458). The order and its figures are an illustration.
const DESTINATIONS = [
  { tag: ["Slack", "Slack"], title: ["#orders", "#ordrer"], line: ["Order 1042 is paid: two wool scarves.", "Ordre 1042 er betalt: to ullskjerf."] },
  { tag: ["Invoice", "Faktura"], title: ["Invoice 1042", "Faktura 1042"], line: ["Issued with the VAT of the buyer's country.", "Utstedt med mva. for kjøperens land."] },
  { tag: ["Label", "Fraktetikett"], title: ["PostNord, pickup point", "PostNord, hentested"], line: ["Ready to book on your own agreement.", "Klar til å bestille på din egen avtale."] },
] as const;

export function orderPaidHtml(): string {
  const css = [
    ".flow{display:grid;grid-template-columns:minmax(220px,300px) minmax(80px,1fr) minmax(260px,360px);align-items:stretch;max-width:1000px;margin:0 auto}",
    `.card{background:${GRAPHITE};border:1px solid ${SEAM};border-radius:14px;padding:18px 20px;box-shadow:0 30px 60px -30px rgba(5,6,9,.8)}`,
    ".from{align-self:center}",
    `.tag{display:inline-block;font-size:12px;font-weight:600;color:${STONE};letter-spacing:.02em;margin-bottom:6px}`,
    `.big{font-size:26px;font-weight:600;line-height:1.1}.mid{font-size:17px;font-weight:600}`,
    `.line{font-size:14px;line-height:1.5;margin-top:4px}`,
    `.pill{display:inline-flex;align-items:center;gap:6px;margin-top:12px;font-size:13px;color:${PAPER};border:1px solid ${SEAM};border-radius:999px;padding:4px 10px}`,
    `.pill i{width:7px;height:7px;border-radius:50%;background:${INDIGO};display:block}`,
    ".to{display:grid;grid-template-rows:repeat(3,1fr);gap:14px}",
    ".wires{position:relative;min-height:300px}svg{position:absolute;inset:0;display:block;width:100%;height:100%;overflow:visible}",
    `.wire{fill:none;stroke:#4a4d5c;stroke-width:1.25;vector-effect:non-scaling-stroke}`,
    `.run{fill:none;stroke:${INDIGO};stroke-width:2.5;stroke-linecap:round;vector-effect:non-scaling-stroke;stroke-dasharray:.14 2;stroke-dashoffset:.14;opacity:0}`,
    ".rail{display:none}",
    // A phone: the event over its three ends, joined by a hairline.
    `@media (max-width:680px){.flow{grid-template-columns:1fr;max-width:400px}.wires{display:none}.rail{display:block;width:1px;height:28px;background:${SEAM};margin:0 auto}.to{gap:12px}}`,
    "@media (prefers-reduced-motion:no-preference){",
    ".ready .end{opacity:0;transform:translateX(-10px)}",
    ".go .end{transition:opacity .5s ease,transform .5s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d);opacity:1;transform:none}",
    ".go .run{animation:run 1.1s cubic-bezier(.45,0,.2,1) var(--r) both}",
    "@keyframes run{0%{opacity:1;stroke-dashoffset:.14}85%{opacity:1}100%{opacity:0;stroke-dashoffset:-1}}}",
  ].join("");
  const wires = [50, 150, 250]
    .map((y, i) => {
      const d = `M0 150 C45 150, 55 ${y}, 100 ${y}`;
      const r = `style="--r:${(0.4 + i * 0.35).toFixed(2)}s"`;
      return `<path class="wire" pathLength="1" d="${d}"/><path class="run" pathLength="1" d="${d}" ${r}/>`;
    })
    .join("");
  const ends = DESTINATIONS.map(
    (e, i) =>
      `<div class="card end" style="--d:${(1.2 + i * 0.35).toFixed(2)}s">${say(e.tag[0], e.tag[1], "tag")}<div>${say(e.title[0], e.title[1], "d mid")}</div>${say(e.line[0], e.line[1], "line", "div")}</div>`,
  ).join("");
  const body =
    `<div class="flow" ${label(
      "An Order paid event in Kaizena Flow travelling to three places: a message in Slack, the order's invoice, and a shipping label ready to book.",
      "En hendelse, Bestilling betalt, i Kaizena Flow som går til tre steder: en melding i Slack, fakturaen for ordren og en fraktetikett klar til å bestille.",
    )}>` +
    `<div class="card from">${say("When", "Når", "tag")}<div>${say("Order paid", "Bestilling betalt", "d big")}</div>` +
    `${say("Order 1042, two items, paid by card.", "Ordre 1042, to varer, betalt med kort.", "line", "div")}<span class="pill"><i></i>${say("Sent to 3 places", "Sendt til 3 steder")}</span></div>` +
    `<div class="wires"><svg viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true">${wires}</svg></div><div class="rail"></div>` +
    `<div class="to">${ends}</div></div>`;
  return frameHtml(css, body);
}

const stage = () =>
  k.stage(
    [
      {
        id: id(),
        type: "html",
        title: L("An Order paid event travelling to Slack, an invoice and a label", "En hendelse, Bestilling betalt, som går til Slack, en faktura og en fraktetikett"),
        html: orderPaidHtml(),
      },
    ],
    { className: "kf-flow", wide: true },
  );

// How a card says it connects: words for the three states, the badge on each.
const BUILT = () => L("Built in", "Innebygd");
const ZAPIER = () => L("Through Zapier", "Gjennom Zapier");
const COMING = () => L("Coming", "Kommer");

type Entry = { icon: string; title: string; text: string; badge: string; group: string; href?: string; link?: string };

const ENTRIES = (): Entry[] => {
  const pay = L("Payments", "Betaling");
  const ship = L("Shipping", "Frakt");
  const books = L("Accounting", "Regnskap");
  const sell = L("Selling and marketing", "Salg og markedsføring");
  const crm = L("Customers and CRM", "Kunder og CRM");
  const auto = L("Automation", "Automatisering");
  const ai = L("AI assistants", "KI-assistenter");
  const dev = L("Developers", "Utviklere");
  const design = L("Design tools", "Designverktøy");
  return [
    // PAYMENT_PROVIDERS stripe (src/lib/payment-providers.ts), on the store's connected account (Stripe Connect, docs/rules/admin/commerce.md);
    // the methods are PAYMENT_METHODS' words (src/lib/admin-messages/payments.en.ts, `kinds`).
    {
      icon: "creditCard",
      title: "Stripe",
      badge: BUILT(),
      group: pay,
      text: L(
        "Cards, Apple Pay, Google Pay, Klarna, MobilePay, iDEAL, SEPA Direct Debit and more, on your own Stripe account.",
        "Kort, Apple Pay, Google Pay, Klarna, MobilePay, iDEAL, SEPA Direct Debit og mer, på din egen Stripe-konto.",
      ),
    },
    // Mollie (E2, src/server/mollie.ts; `connectIntro`): coming, `MOLLIE_CLIENT_ID` is not set in production.
    { icon: "wallet", title: "Mollie", badge: COMING(), group: pay, text: L("PayPal, Vipps, Swish and MobilePay through your own Mollie account.", "PayPal, Vipps, Swish og MobilePay gjennom din egen Mollie-konto.") },
    // The carriers (D133, each on the store's own agreement; src/lib/admin-messages/carriers.en.ts and .nb.ts, shortened).
    { icon: "truck", title: L("Posten and Bring", "Posten og Bring"), badge: BUILT(), group: ship, text: L("Home delivery, pickup points and the mailbox across the Nordics.", "Hjemlevering, hentesteder og postkassen i hele Norden.") },
    { icon: "truck", title: "PostNord", badge: BUILT(), group: ship, text: L("Parcels and letters in Sweden, Denmark, Norway and Finland, with pickup points.", "Pakker og brev i Sverige, Danmark, Norge og Finland, med hentesteder.") },
    { icon: "truck", title: "Helthjem", badge: BUILT(), group: ship, text: L("To the mailbox, the doormat or a service point across Norway.", "Til postkassen, dørmatta eller et utleveringssted i hele Norge.") },
    { icon: "truck", title: "Porterbuddy", badge: BUILT(), group: ship, text: L("Home delivery in a time window your shopper chooses, the same day too.", "Hjemlevering i et tidsvindu kunden velger, også samme dag.") },
    { icon: "package", title: "Instabox", badge: BUILT(), group: ship, text: L("Parcel lockers in Sweden, Norway and Denmark, open around the clock.", "Pakkebokser i Sverige, Norge og Danmark, åpne døgnet rundt.") },
    { icon: "plane", title: "DHL Express", badge: BUILT(), group: ship, text: L("Express parcels across Europe and the world, with customs papers.", "Ekspresspakker i hele Europa og verden, med tollpapirer.") },
    { icon: "truck", title: "DHL Paket", badge: BUILT(), group: ship, text: L("Parcels from Germany: to the door, a post office or a Paketshop.", "Pakker fra Tyskland: til døren, et postkontor eller en Paketshop.") },
    { icon: "truck", title: "UPS", badge: BUILT(), group: ship, text: L("Parcels by road and air, to the door or a UPS Access Point.", "Pakker på vei og med fly, til døren eller et UPS Access Point.") },
    { icon: "package", title: "nShift", badge: BUILT(), group: ship, text: L("Every carrier of your own agreements, through your nShift Delivery account.", "Alle transportørene i dine egne avtaler, gjennom nShift Delivery-kontoen din.") },
    // Our own ledger (B2, D478), the VAT return (B5, D496) and SAF-T (D497): Work and Books, Norway first.
    {
      icon: "book",
      title: L("Work and Books", "Work og regnskap"),
      badge: BUILT(),
      group: books,
      text: L("Books kept in Flow from your invoices, payments and payouts, with the VAT return and SAF-T for Norway.", "Regnskap ført i Flow fra fakturaer, betalinger og utbetalinger, med mva-meldingen og SAF-T for Norge."),
      href: "/work",
      link: L("See Work and Books", "Se Work og regnskap"),
    },
    // Tripletex (D453) and Fiken (D460): built, coming (`TRIPLETEX_CONSUMER_TOKEN`, `FIKEN_CLIENT_ID` not set in production).
    { icon: "book", title: "Tripletex", badge: COMING(), group: books, text: L("Your invoices and credit notes straight into Tripletex.", "Fakturaer og kreditnotaer rett inn i Tripletex.") },
    { icon: "book", title: "Fiken", badge: COMING(), group: books, text: L("Your invoices and credit notes straight into Fiken.", "Fakturaer og kreditnotaer rett inn i Fiken.") },
    // Product feeds (D302, FEED_CHANNELS; each price the storefront's, `storeFeed()`).
    { icon: "tag", title: L("Product feeds", "Produktfeeder"), badge: BUILT(), group: sell, text: L("Your products for Google, Meta, TikTok and Pinterest, each price as your store shows it.", "Produktene dine for Google, Meta, TikTok og Pinterest, hver pris slik butikken viser den.") },
    // Google reviews (the owner's own key, `google-reviews-settings.tsx`; builder words `googleReviews`).
    { icon: "star", title: L("Google reviews", "Google-anmeldelser"), badge: BUILT(), group: sell, text: L("Your rating and reviews on Google, shown on your pages.", "Vurderingen og anmeldelsene dine på Google, vist på sidene dine.") },
    // The WordPress plugin (D169; product page and cart, D170: paid for in the store's checkout).
    { icon: "globe", title: "WordPress", badge: BUILT(), group: sell, text: L("Your products and a cart on your WordPress site, paid for in your store's checkout.", "Produktene og en handlekurv på WordPress-siden din, betalt i butikkens kasse.") },
    // eBay (D555): built against eBay's documents, coming (`EBAY_CLIENT_ID` not set in production).
    { icon: "shoppingBag", title: "eBay", badge: COMING(), group: sell, text: L("Your products on eBay's European marketplaces, their orders handled here.", "Produktene dine på eBays europeiske markedsplasser, og ordrene håndtert her.") },
    // Moving in from Pipedrive (S7, D477, the owner's token; nothing written to Pipedrive).
    { icon: "usersRound", title: "Pipedrive", badge: BUILT(), group: crm, text: L("Your people, companies, deals and activities moved in from Pipedrive.", "Personer, selskaper, avtaler og aktiviteter flyttet inn fra Pipedrive.") },
    // HubSpot through Zapier (INTEGRATIONS zapier's summary, src/lib/integrations.ts).
    { icon: "users", title: "HubSpot", badge: ZAPIER(), group: crm, text: L("Your customers, orders and deals sent to HubSpot.", "Kunder, ordrer og avtaler sendt til HubSpot.") },
    // Zapier, Make and Slack (D41, D101): a webhook address pasted in the admin (INTEGRATIONS' steps).
    { icon: "zap", title: "Zapier", badge: BUILT(), group: auto, text: L("Orders, customers, subscriptions and deals sent on to the apps you use, such as Google Sheets.", "Ordrer, kunder, abonnementer og avtaler sendt videre til appene du bruker, som Google Sheets.") },
    { icon: "zap", title: "Make", badge: BUILT(), group: auto, text: L("Orders, customers, subscriptions and deals sent to your Make scenarios.", "Ordrer, kunder, abonnementer og avtaler sendt til Make-scenarioene dine.") },
    { icon: "messageCircle", title: "Slack", badge: BUILT(), group: auto, text: L("A message in your channel when an order is paid, sent, cancelled or refunded.", "En melding i kanalen din når en ordre er betalt, sendt, kansellert eller refundert.") },
    // Workflows (D356, ACTION_KINDS: tag, note, email staff, post to Slack, send a request, ask the AI manager, hold the order).
    {
      icon: "activity",
      title: L("Workflows", "Arbeidsflyter"),
      badge: BUILT(),
      group: auto,
      text: L("When something happens, tag it, tell your team, post to Slack, send it on or ask the AI manager.", "Når noe skjer: merk det, si fra til teamet, post i Slack, send det videre eller spør KI-sjefen."),
    },
    // The open owner MCP and Kaizena Flow's authorization server (D439).
    {
      icon: "bot",
      title: L("Claude and ChatGPT", "Claude og ChatGPT"),
      badge: BUILT(),
      group: ai,
      text: L("Connect your own AI assistant to your store, and it works with what you allow.", "Koble din egen KI-assistent til butikken, så jobber den med det du tillater."),
      href: "/store-manager",
      link: L("How the AI manager works", "Slik jobber KI-sjefen"),
    },
    // Events to an owner's own endpoints (D354, signed by `signWebhook()`).
    { icon: "plug", title: L("Your own endpoints", "Dine egne endepunkter"), badge: BUILT(), group: dev, text: L("Events sent to your own server, each signed so it can check they came from Flow.", "Hendelser sendt til din egen server, hver signert så den kan sjekke at de kom fra Flow.") },
    // The Admin API (D355): a token's scopes (`grants()`), each change audited with the token's name.
    { icon: "lock", title: "Admin API", badge: BUILT(), group: dev, text: L("Products, stock, orders, customers and discounts, with keys that do only what you allow.", "Produkter, lager, ordrer, kunder og rabatter, med nøkler som bare gjør det du tillater.") },
    // The storefront API (D362): only what a visitor of the token's market sees.
    { icon: "store", title: L("Storefront API", "Butikk-API"), badge: BUILT(), group: dev, text: L("A shop front of your own, with prices and stock read from your store.", "En egen butikkfront, med priser og lager lest fra butikken din.") },
    // Canva (D898 C1, `CANVA_CLIENT_ID` not set) and Figma (D898 F1 to F3, plugin not published): coming.
    { icon: "paintbrush", title: "Canva", badge: COMING(), group: design, text: L("Your pictures edited in your own Canva.", "Bildene dine redigert i din egen Canva.") },
    { icon: "paintbrush", title: "Figma", badge: COMING(), group: design, text: L("A Figma frame sent as a page draft, its styles as a look.", "En Figma-ramme sendt som sideutkast, stilene som et utseende.") },
  ];
};

const directory = () =>
  wideRow(id, {
    htmlId: "directory",
    head: [
      k.headline(L(`Every connection. ${quiet("And how it connects.")}`, `Alle koblingene. ${quiet("Og hvordan de kobles til.")}`)),
      k.under([
        { text: L("Built in: you connect it in your admin.", "Innebygd: du kobler den til i administrasjonen."), bold: true },
        // Coming: the partner's keys are not set (see the top of this file).
        {
          text: L(
            " Through Zapier: you paste one address from Zapier. Coming: built, and opened once our own app is set up with that partner.",
            " Gjennom Zapier: du limer inn én adresse fra Zapier. Kommer: bygget, og åpnes når vår egen app er satt opp hos partneren.",
          ),
        },
      ]),
    ],
    blocks: [
      {
        id: id(),
        type: "cards",
        marker: "icon",
        columns: 3,
        look: "boxed",
        filters: true,
        allLabel: L("All", "Alle"),
        items: ENTRIES().map((e) => ({
          id: id(),
          icon: e.icon,
          eyebrow: "",
          title: e.title,
          text: e.text,
          points: [],
          badge: e.badge,
          badgeTone: "neutral",
          group: e.group,
          linkLabel: e.link ?? "",
          href: e.href ?? "",
        })),
      },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // Payments and carriers above meet the order: paid, labelled, tracked (the orders page, docs/rules/admin/commerce.md).
      {
        icon: "package",
        name: L("Orders, payments and shipping", "Ordrer, betaling og frakt"),
        line: L("Payments and carriers connected here meet each order: paid, labelled and tracked.", "Betalinger og transportører koblet til her møter hver ordre: betalt, merket og sporet."),
        href: "/orders-and-shipping",
        link: L("See orders and shipping", "Se ordrer og frakt"),
      },
      // Our own ledger (D478) kept from the store's invoices and payouts.
      {
        icon: "book",
        name: L("Work and Books", "Work og regnskap"),
        line: L("Invoices, payments and payouts go straight into your own books.", "Fakturaer, betalinger og utbetalinger går rett inn i ditt eget regnskap."),
        href: "/work",
        link: L("See Work and Books", "Se Work og regnskap"),
      },
    ],
    // `draft_workflow` (D356): a workflow is saved off and switched on only once its test ran.
    ai: L(
      "Ask it for a workflow in a sentence, such as a Slack message for every large order. You test it and switch it on.",
      "Be den om en arbeidsflyt i én setning, som en Slack-melding for hver stor ordre. Du tester den og slår den på.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      {
        q: L("What is the difference between built in and through Zapier?", "Hva er forskjellen på innebygd og gjennom Zapier?"),
        a: [
          { text: L("Where it is connected.", "Hvor den kobles til."), bold: true },
          // INTEGRATIONS' steps: Zapier's Catch Hook address pasted in the admin.
          {
            text: L(
              " Built in is connected in your admin. Through Zapier, Flow sends to Zapier and Zapier carries it on to the app.",
              " Innebygd kobles til i administrasjonen. Gjennom Zapier sender Flow til Zapier, og Zapier bringer det videre til appen.",
            ),
          },
        ],
      },
      {
        q: L("Do my customers' details end up in Slack?", "Havner kundenes opplysninger i Slack?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          // D101: `slackMessage()` never carries shoppers' emails, phones or addresses.
          { text: L(" A Slack message never carries a shopper's email, phone or address.", " En Slack-melding har aldri med en kundes e-post, telefon eller adresse.") },
        ],
      },
      {
        q: L("Can my developer connect our own system?", "Kan utvikleren vår koble til vårt eget system?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // D355 (scoped keys), D354 (signed events), D362 (storefront API).
          {
            text: L(" With the Admin API and its scoped keys, signed events to your own server, and the storefront API.", " Med Admin-API-et og nøkler med avgrenset tilgang, signerte hendelser til din egen server og butikk-API-et."),
          },
        ],
      },
      {
        q: L("Do I need my own carrier agreement?", "Trenger jeg min egen transportøravtale?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          // D133: each carrier on the store's own agreement and prices.
          { text: L(" Each carrier ships on your own agreement and its prices, connected in your shipping settings.", " Hver transportør sender på din egen avtale og dens priser, koblet til i fraktinnstillingene.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Connect your first tool today.", "Koble til det første verktøyet i dag."),
    lead: [
      { text: L("Start with payments and a carrier.", "Begynn med betaling og en transportør."), bold: true },
      // TRIAL_DAYS (D359, D420): 14.
      { text: L(" Flow is free for 14 days.", " Flow er gratis i 14 dager.") },
    ],
  });

export const PAGE_CSS = inkCss(...CARDS_CSS);

function build() {
  return inkPageDoc({
    title: L("Integrations", "Integrasjoner"),
    slug: "integrations",
    seo: {
      title: L("Integrations: Kaizena Flow", "Integrasjoner: Kaizena Flow"),
      description: L(
        "Stripe, carriers across Europe, Zapier, Make, Slack, workflows, AI assistants and the API, each labelled with how it connects today.",
        "Stripe, transportører i hele Europa, Zapier, Make, Slack, arbeidsflyter, KI-assistenter og API-et, hver merket med hvordan den kobles til i dag.",
      ),
    },
    rows: [hero(), stage(), directory(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const integrationsPage = () => k.bilingual(build);

inkChecks("integrations", integrationsPage, { sameInNb: 22 });

it("labels every connection, with the order-paid moment only with motion allowed", () => {
  const page = JSON.stringify(integrationsPage());
  expect(page).toContain("kf-stage kf-flow");
  const html = orderPaidHtml();
  expect(html).toContain("@media (prefers-reduced-motion:no-preference){");
  expect(html.length).toBeLessThan(50_000);
  const cards = ENTRIES();
  expect(cards.length).toBeLessThanOrEqual(30);
  expect(cards.every((c) => c.badge)).toBe(true);
});
