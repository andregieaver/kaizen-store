// Customers and CRM (`/crm`, *Customers and CRM* in the header's Run column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): shopper accounts, the customer list, each customer's timeline, segments and leads. Customer
// Accounts (`/customer-accounts`, which redirects here at Part 3) joins it: accounts without a password, saved addresses and the shopper's
// own data are this page's now.
//
// What changed: the live `/crm` page (sitemap/raw/crm.md) described none of what is built (no accounts, timeline, segments or leads). This
// page shows one customer as the team sees her: her page in the window, then her timeline drawn down the page as you scroll, each event coming
// in on an Indigo line as it reaches the screen (the builder's waypoint marks it `data-fx-in`; never with reduced motion, and the page reads
// fully without it). Its main action is the store's sign-up (`/sign-up`): customers come with every store (the Customers area, D366), not as
// an extension of their own. Held back: Find companies (D893, Kaizena Flow's own store only) and the email automation flows (their own page).
// Leads and filed email need Deals and contracts (D475, D476); the page names them under that pair, never as every store's.
import { expect, it } from "vitest";

import { INDIGO, SEAM, STONE, px } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { pad } from "./parts";

const k = inkSite("crm");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Accounts (D365, D304), the list (D366, D603), the timeline (D462) and segments (D296), with every store.
const hero = () =>
  k.hero({
    title: L(`Know every customer. ${quiet("Everything they did, on one page.")}`, `Kjenn hver kunde. ${quiet("Alt de har gjort, på én side.")}`),
    lead: [
      { text: L("Accounts, the customer list and a timeline for each person.", "Kontoer, kundelisten og en tidslinje for hver person."), bold: true },
      {
        text: L(
          " Shoppers sign in without a password, your team sees every order, chat and email in order, and segments sort people for you.",
          " Kundene logger inn uten passord, teamet ditt ser hver bestilling, chat og e-post i rekkefølge, og segmenter sorterer folk for deg.",
        ),
      },
    ],
    // The docs portal's article on accounts and customers (content/docs/owners/customers/customer-accounts.en.md).
    link: { text: L("Read how customer accounts work", "Les hvordan kundekontoer virker"), href: "https://docs.kaizenaflow.com/owners/customers/customer-accounts" },
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The window: one customer's page (D366: details, notes, tags; D713: the segments they are in now, `segmentsOfPerson()`; their orders).
// The Customers menu is the admin's own (Customers, Customer groups, Companies, Leads; Segments under marketing, D296). The figures and the
// name are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Customers", "Kunder"),
        side: [L("Customers", "Kunder"), L("Customer groups", "Kundegrupper"), L("Segments", "Segmenter"), L("Companies", "Bedrifter"), L("Leads", "Leads")],
        parts: [
          { kind: "title", title: L("Maria Berg", "Maria Berg"), aside: L("Signs in with a code", "Logger inn med kode"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "shoppingBag",
            title: L("Orders", "Bestillinger"),
            half: true,
            boxed: true,
            items: [
              { text: L("#1042 · Sent", "#1042 · Sendt"), tone: "accent" },
              { text: L("#988 · Delivered", "#988 · Levert"), tone: "neutral" },
              { text: L("#931 · Delivered", "#931 · Levert"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "users",
            title: L("Segments", "Segmenter"),
            half: true,
            boxed: true,
            items: [
              { text: L("Bought twice or more", "Har kjøpt to ganger eller mer"), tone: "accent" },
              { text: L("Reads the newsletter", "Leser nyhetsbrevet"), tone: "accent" },
              { text: L("Lives in Norway", "Bor i Norge"), tone: "accent" },
            ],
          },
          {
            kind: "rows",
            icon: "clipboardList",
            title: L("Notes", "Notater"),
            items: [
              { text: L("Prefers delivery to her shop on weekdays.", "Vil helst ha levering til butikken sin på hverdager."), tone: "neutral" },
              { text: L("Tagged Wholesale after her first large order.", "Merket Grossist etter den første store bestillingen."), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A customer's page in Kaizena Flow: her orders, the segments she is in now, and the team's notes.",
          "En kundes side i Kaizena Flow: bestillingene hennes, segmentene hun er med i nå, og teamets notater.",
        ),
      }),
    ],
    { className: "kf-crm" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. The signature touch: her timeline (D462, `TIMELINE_KIND_OF`, the customers catalogue's own words: *Order #{label}*, *Started a
// conversation* with *In the chat*, *Email sent*, *Return {label}*, *Reviewed {label}* with *{rating} of 5 stars*, *Note* with *By {author}*),
// newest first as the admin shows it. Each event is a line of its own that comes in as it reaches the screen, on a line that draws down.
const EVENTS = (): { icon: string; title: string; when: string }[] => [
  { icon: "clipboardList", title: L("Note", "Notat"), when: L("Today · By Ola: prefers delivery to her shop", "I dag · Skrevet av Ola: vil ha levering til butikken") },
  { icon: "star", title: L("Reviewed Stoneware mug", "Anmeldte Steintøykopp"), when: L("2 December · 5 of 5 stars", "2. desember · 5 av 5 stjerner") },
  { icon: "rotateCcw", title: L("Return R-218", "Retur R-218"), when: L("29 November · One mug, broken on the way", "29. november · Én kopp, knust underveis") },
  { icon: "messageCircle", title: L("Started a conversation", "Startet en samtale"), when: L("28 November · In the chat", "28. november · I chatten") },
  { icon: "mail", title: L("Email sent", "E-post sendt"), when: L("26 November · Your order is on its way", "26. november · Bestillingen din er på vei") },
  { icon: "shoppingBag", title: L("Order #1042", "Ordre #1042"), when: L("25 November · Three items", "25. november · Tre varer") },
];

const event = (e: { icon: string; title: string; when: string }) => {
  const n = k.named(e.icon, e.title, 18);
  return {
    ...n,
    className: "kf-name kf-tl",
    items: n.items.map((item) => ({ ...item, description: e.when })),
    style: pad(0, 0, 16),
    motion: { enter: { effect: "fade-up", trigger: "view", speed: "fast" } },
    typography: { ...n.typography, body: { color: STONE, size: px(15), weight: 400 } },
  };
};

const timeline = () =>
  k.list({
    title: L(`Everything she did. ${quiet("In order, on one page.")}`, `Alt hun har gjort. ${quiet("I rekkefølge, på én side.")}`),
    under: [
      { text: L("Orders, chats, emails, returns, reviews and notes, newest first.", "Bestillinger, chatter, e-poster, returer, anmeldelser og notater, nyeste først."), bold: true },
      {
        text: L(
          " Bookings, quotes, deals and invoices join them where you use those parts. Each person on your team sees only what their role may open.",
          " Bookinger, tilbud, avtaler og fakturaer kommer med der du bruker de delene. Hver person i teamet ser bare det rollen deres kan åpne.",
        ),
      },
    ],
    blocks: EVENTS().map(event),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Accounts for shoppers (Customer Accounts' page joins here): a code by email, no password (src/lib/messages/en.ts: "We will send you a
// one-time code, so you need no password."); up to 20 saved addresses (D304); their data to download or the account to delete (D162, the
// account's privacy page); optional, required or off (D365, `ACCOUNT_MODES`).
const ACCOUNTS = (): Item[] => [
  {
    icon: "lock",
    name: L("No password to forget", "Ingen passord å glemme"),
    line: L("Shoppers sign in with a one-time code sent to their email.", "Kundene logger inn med en engangskode sendt til e-posten deres."),
  },
  {
    icon: "mapPin",
    name: L("Addresses saved", "Adresser lagret"),
    line: L("Up to 20 addresses, with one for delivery and one for billing ready at checkout.", "Opptil 20 adresser, med én for levering og én for fakturering klar i kassen."),
  },
  {
    icon: "shieldCheck",
    name: L("Their data, theirs", "Deres data, deres"),
    line: L("From their account, shoppers download what you hold about them or delete the account.", "Fra kontoen sin laster kundene ned det du har om dem, eller sletter kontoen."),
  },
  {
    icon: "user",
    name: L("Your choice", "Ditt valg"),
    line: L("Make accounts optional, required before checkout, or turn them off.", "Gjør kontoer valgfrie, påkrevd før kassen, eller slå dem av."),
  },
];

const accounts = () =>
  k.band({
    title: L(`Accounts shoppers like. ${quiet("Without a password.")}`, `Kontoer kundene liker. ${quiet("Uten passord.")}`),
    under: [
      { text: L("Every order joins the shopper's account.", "Hver bestilling havner på kundens konto."), bold: true },
      { text: L(" They follow their orders and keep their addresses in one place.", " De følger bestillingene sine og har adressene sine på ett sted.") },
    ],
    facts: ACCOUNTS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Finding and sorting people: the list (D603, D834: a hundred a page, *Tag everyone the search finds*), segments (D296: rules matched each
// time they are read, never a stored list; D380: named by a code or a campaign), groups and companies (D108, D321), import and merge (D366:
// the import never sets a password or subscribes anyone; a merge shows what moves first, the docs' *Show what moves*).
const SORT = (): Item[] => [
  {
    icon: "users",
    name: L("The customer list", "Kundelisten"),
    line: L("Search by name or email, filter by tag, and tag everyone the search finds in one go.", "Søk etter navn eller e-post, filtrer på etikett, og merk alle søket finner på én gang."),
  },
  {
    icon: "listChecks",
    name: L("Segments", "Segmenter"),
    line: L(
      "Describe people by what they bought, how often and where they live. A segment counts again each time you look, and newsletters, codes and campaigns can use it.",
      "Beskriv folk etter hva de har kjøpt, hvor ofte og hvor de bor. Et segment telles på nytt hver gang du ser på det, og nyhetsbrev, koder og kampanjer kan bruke det.",
    ),
  },
  {
    icon: "briefcase",
    name: L("Customer groups and companies", "Kundegrupper og bedrifter"),
    line: L("Give a group its own prices, and let a company's people buy on one account.", "Gi en gruppe egne priser, og la folkene i en bedrift kjøpe på én konto."),
  },
  {
    icon: "rotateCcw",
    name: L("Import and merge", "Import og sammenslåing"),
    line: L(
      "Bring customers in from a CSV file, such as Shopify's export. Nobody is subscribed to your emails by it. Two accounts for one person merge after you see what moves.",
      "Hent inn kunder fra en CSV-fil, for eksempel eksporten fra Shopify. Ingen blir meldt på e-postene dine av det. To kontoer for én person slås sammen etter at du har sett hva som flyttes.",
    ),
  },
];

const sorting = () =>
  k.list({
    title: L(`Find anyone. ${quiet("Sort everyone.")}`, `Finn hvem som helst. ${quiet("Sorter alle.")}`),
    under: [
      { text: L("One list holds everyone with an account or a paid order.", "Én liste har alle med en konto eller en betalt bestilling."), bold: true },
      { text: L(" Guests who bought are there too, one person per email address.", " Gjester som har kjøpt, er også med, én person per e-postadresse.") },
    ],
    items: SORT(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Works with: the support desk (each conversation on the timeline, D462 `conversation_started`), email marketing (segments in
// newsletters and flows, D296, D297, D767), deals and contracts (the leads inbox reads quote requests, questions, chats and new
// subscribers, D475; email filed on the timeline, D476; both while Deals is on). The AI manager: `list_customers`, `customer_timeline`,
// `count_segment`, `customer_insights` read; `tag_customer` and `save_segment` change, waiting for a yes at the default level (`levelOf()`).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("Every chat and support email lands on the customer's timeline.", "Hver chat og e-post til kundestøtte havner på kundens tidslinje."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("Send a newsletter or a flow to a segment, counted again the moment it goes.", "Send et nyhetsbrev eller en flyt til et segment, telt på nytt idet det sendes."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
      {
        icon: "briefcase",
        name: L("Deals and contracts", "Avtaler og kontrakter"),
        line: L(
          "Quote requests, questions, chats and new subscribers wait in one Leads list, and your team's emails file onto the timeline.",
          "Tilbudsforespørsler, spørsmål, chatter og nye abonnenter venter i én liste under Leads, og teamets e-poster arkiveres på tidslinjen.",
        ),
        href: "/deals",
        link: L("See deals and contracts", "Se avtaler og kontrakter"),
      },
    ],
    ai: L(
      "Ask who your best customers are or what someone bought. It can tag people or save a segment, and asks you first.",
      "Spør hvem de beste kundene dine er, eller hva noen har kjøpt. Den kan merke folk eller lagre et segment, og spør deg først.",
    ),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. Questions: a separate tool (D366: Customers with every store), moving in (the import, D366), Google sign-in (customer-accounts.en.md:
// only an existing account with the same email, nothing kept from Google), who sees what (D462 `visibleKinds()`, roles), a person's data
// (D162 and Privacy requests, customer-accounts.en.md).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Is the CRM a separate product?", "Er CRM et eget produkt?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          {
            text: L(
              " Customers, accounts, the timeline and segments come with every store. Deals and contracts adds pipelines, leads and signed contracts on top.",
              " Kunder, kontoer, tidslinjen og segmenter følger med hver butikk. Avtaler og kontrakter legger til salgsløp, leads og signerte kontrakter.",
            ),
          },
        ],
      },
      {
        q: L("Can I bring my customers from another platform?", "Kan jeg ta med kundene fra en annen plattform?"),
        a: [
          { text: L("Yes, from a CSV file.", "Ja, fra en CSV-fil."), bold: true },
          {
            text: L(
              " Check the file first, then import it. A row finds its customer by email, and nobody gets a password or a newsletter from it.",
              " Sjekk filen først, og importer den så. En rad finner kunden sin på e-postadressen, og ingen får passord eller nyhetsbrev av det.",
            ),
          },
        ],
      },
      {
        q: L("Who on my team sees what?", "Hvem i teamet ser hva?"),
        a: [
          { text: L("Each role sees what it may open.", "Hver rolle ser det den har tilgang til."), bold: true },
          { text: L(" A timeline never shows more than the pages it comes from would show that person.", " En tidslinje viser aldri mer enn sidene den henter fra, ville vist den personen.") },
        ],
      },
      {
        q: L("What if a customer asks for their data?", "Hva om en kunde ber om dataene sine?"),
        a: [
          { text: L("They can get it themselves.", "De kan hente dem selv."), bold: true },
          {
            text: L(
              " From their account they download a copy or delete the account. A request sent to you is handled under Privacy requests.",
              " Fra kontoen sin laster de ned en kopi eller sletter kontoen. En forespørsel sendt til deg håndteres under Personvernforespørsler.",
            ),
          },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 8. The end: the store's sign-up and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Every customer. ${quiet("One page each.")}`, `Hver kunde. ${quiet("Én side hver.")}`),
    lead: [
      { text: L("Customers come with your store from the first order.", "Kundene følger med butikken fra første bestilling."), bold: true },
      { text: L(" 14 days free.", " 14 dager gratis.") },
    ],
  });

// The page's own CSS: the look (inkCss), then the signature touch. Each event of the timeline sits on a line; with motion, the Indigo line
// draws down each event as it comes into view (`[data-fx-in]`, set by the builder's waypoint), and stays drawn. Without motion it is drawn.
const OWN = [
  `.kf-tl{position:relative;margin:0!important}`,
  `.kf-tl::before,.kf-tl::after{content:"";position:absolute;left:9px;top:32px;bottom:-20px;width:2px;background:${SEAM}}`,
  `.kf-tl::after{background:${INDIGO};transform-origin:top}.kf-tl:last-child::before,.kf-tl:last-child::after{display:none}`,
  `@media (prefers-reduced-motion:no-preference){.kf-tl::after{transform:scaleY(0);transition:transform 1.1s cubic-bezier(.4,0,.2,1) .25s}.kf-tl[data-fx-in]::after{transform:none}}`,
];

function build() {
  return inkPageDoc({
    title: L("Customers and CRM", "Kunder og CRM"),
    slug: "crm",
    seo: {
      title: L("Customers and CRM: accounts and timelines | Kaizena Flow", "Kunder og CRM: kontoer og tidslinjer | Kaizena Flow"),
      description: L(
        "Shopper accounts without a password, one list of every customer, a timeline of all they did, and segments that sort people for you.",
        "Kundekontoer uten passord, én liste over alle kunder, en tidslinje over alt de har gjort, og segmenter som sorterer folk for deg.",
      ),
    },
    rows: [hero(), stage(), timeline(), accounts(), sorting(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const crmPage = () => k.bilingual(build);

// Maria Berg, Leads (the admin's word in Norwegian too), and Kaizena Flow (the window's side title) read the same in Norwegian.
inkChecks("crm", crmPage, { sameInNb: 3 });

it("draws the timeline only in view, with the store's sign-up as its main action", () => {
  const page = JSON.stringify(crmPage());
  expect(page).toContain('"href":"/sign-up"');
  expect(page).not.toContain('"href":"#');
  expect(page.match(/"trigger":"view"/g)?.length).toBe(6);
  expect(crmPage().css).toContain("prefers-reduced-motion:no-preference");
});
