// Campaigns and ads (`/campaigns`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The
// pages*: "Timed sales, ad feeds, results. A seasonal card for the Christmas calendar. Touch: a sale's timeline: badges appear and go on
// time").
//
// What changed: the live page (894 words, four products on one page) loses its offers' detail to *Discounts and offers* (`/discounts`) and
// its email to *Email marketing* (`/email-automation`); it keeps the sale on a timer, the ads (feeds, tags after consent, conversions
// from the server, Meta budgets within a limit) and what each campaign brought in, and gains one seasonal card for the Christmas calendar,
// which is linked from here only. The page's quiet closing link to `/compare` becomes the plans. Every line is built; its source is beside it
// (D114 to D116, D302, D303, D367, D585, docs/analytics.md *Campaign*, the campaign link maker in src/lib/admin-messages/reports.en.ts).
// Its one moment: a sale's timeline in the product's window, its time passing, and the products' badges appearing when the sale starts
// and going when it ends (the page's CSS, never with reduced motion; without it the sale is shown running).
//
// Held back: *Campaign pages on time* (scheduled publishing of a page, not found in the rules), and ad platforms beyond the four the code
// names.
import { expect, it } from "vitest";

import { GRAPHITE, INDIGO, PAPER, SEAM } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";
import { pad } from "./parts";

const k = inkSite("campaigns");
const { L } = k;

// The guide for owners on the docs portal (content/docs/owners/marketing/product-feeds-and-ads.*.md).
const GUIDE = () => L("https://docs.kaizenaflow.com/owners/marketing/product-feeds-and-ads", "https://docs.kaizenaflow.com/no/owners/marketing/product-feeds-and-ads");

const hero = () =>
  k.hero({
    title: L(`Sales that start on time. ${quiet("And ads that know your store.")}`, `Salg som starter i tide. ${quiet("Og annonser som kjenner butikken din.")}`),
    lead: [
      // D114: offers without a code for a time, announced on product pages and cards (`campaignNotices()`).
      { text: L("Set a sale's dates once, and its badges come and go by themselves.", "Sett datoene for et salg én gang, så kommer og går merkene av seg selv."), bold: true },
      // D302 (feeds), D303 (campaign figures).
      {
        text: L(" Your products go to Google, Meta, TikTok and Pinterest, and you see what each campaign brought in.", " Produktene dine går til Google, Meta, TikTok og Pinterest, og du ser hva hver kampanje ga."),
      },
    ],
    link: { text: L("Read how feeds and ads work", "Les hvordan feeder og annonser fungerer"), href: GUIDE() },
  });

// An automatic offer for a time (D114, the Discounts page's *Automatic* tab since D718), shown on the products it reaches; the progress
// bar is the sale's time passing. The figures are an illustration (D916).
const product = (name: string, inSale: boolean) => ({
  kind: "title",
  title: name,
  aside: inSale ? L("20 % off", "20 % rabatt") : L("Not in the sale", "Ikke med i salget"),
  asideTone: inSale ? "accent" : "neutral",
  asidePill: inSale,
  half: true,
  boxed: true,
});
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Discounts", "Rabatter"),
        side: [L("Discounts", "Rabatter"), L("Ads and conversions", "Annonser og konverteringer"), L("Product feeds", "Produktfeeder"), L("Marketing analytics", "Markedsanalyse")],
        parts: [
          { kind: "title", title: L("Winter sale", "Vintersalg"), aside: L("Friday 09:00 to Sunday 23:59", "Fredag kl. 09.00 til søndag kl. 23.59"), asideTone: "neutral" },
          { kind: "progress", value: 50 },
          product(L("Wool coat", "Ullkåpe"), true),
          product(L("Rain jacket", "Regnjakke"), true),
          product(L("Winter boots", "Vinterstøvler"), true),
          product(L("Wool socks", "Ullsokker"), false),
        ],
        alt: L(
          "A winter sale in Kaizena Flow from Friday morning to Sunday night: its time passing on a line, and the coats, the rain jacket and the boots showing 20 % off while it runs; the socks are not in the sale.",
          "Et vintersalg i Kaizena Flow fra fredag morgen til søndag kveld: tiden som går på en linje, og kåpen, regnjakken og støvlene med 20 % rabatt mens det pågår; sokkene er ikke med i salget.",
        ),
      }),
    ],
    { className: "kf-sale" },
  );

// Ads: feeds, tags, conversions from the server, budgets, links.
const ads = () =>
  k.list({
    title: L(`Ads where people scroll. ${quiet("With their consent.")}`, `Annonser der folk scroller. ${quiet("Med deres samtykke.")}`),
    under: [
      // D302: a feed item's price is the storefront's, with VAT, in the market's currency.
      { text: L("Every price in an ad is the price in your store.", "Hver pris i en annonse er prisen i butikken din."), bold: true },
      { text: L(" Each country gets its own feed, in its own language and currency.", " Hvert land får sin egen feed, på sitt eget språk og i sin egen valuta.") },
    ],
    items: [
      // FEED_CHANNELS (src/lib/feeds.ts): google, meta, tiktok, pinterest, openai; FEED_PROBLEMS gives each product left out its reason.
      {
        icon: "radio",
        name: L("Product feeds", "Produktfeeder"),
        line: L(
          "Your products for Google, Meta, TikTok and Pinterest, and one for ChatGPT's merchant programme. A product left out says why.",
          "Produktene dine for Google, Meta, TikTok og Pinterest, og én for ChatGPTs forhandlerprogram. Et produkt som er utelatt, sier hvorfor.",
        ),
      },
      // D303, TRACKING_TOOL_NAMES (src/lib/legal-facts.ts); no tag loads before the visitor's yes (`ConsentManager`).
      {
        icon: "shieldCheck",
        name: L("Tags after a yes", "Tagger etter et ja"),
        line: L(
          "Google Analytics, Google Tag Manager, Google Ads, Meta, TikTok and Pinterest load only once a visitor agrees in your cookie banner.",
          "Google Analytics, Google Tag Manager, Google Ads, Meta, TikTok og Pinterest lastes først når en besøkende sier ja i informasjonskapselbanneret ditt.",
        ),
      },
      // D303 I2, AD_PLATFORMS (src/lib/ad-payloads.ts): meta, ga4, tiktok, pinterest; begin_checkout and purchase, for consenting shoppers.
      {
        icon: "zap",
        name: L("Sales sent from our servers", "Salg sendt fra våre servere"),
        line: L(
          "Checkouts and purchases go to Meta, Google Analytics, TikTok and Pinterest from the server, for shoppers who allowed marketing.",
          "Kasser og kjøp går til Meta, Google Analytics, TikTok og Pinterest fra serveren, for kunder som har tillatt markedsføring.",
        ),
      },
      // D585: the owner's own Meta account; the store reads its spend and changes a daily budget within the monthly limit; Meta bills the owner.
      {
        icon: "wallet",
        name: L("Budgets within your limit", "Budsjetter innenfor grensen din"),
        line: L(
          "Connect your Meta ad account: Flow reads what it spends and changes a daily budget only within the monthly limit you set.",
          "Koble til annonsekontoen din hos Meta: Flow leser hva den bruker og endrer et dagsbudsjett bare innenfor månedsgrensen du setter.",
        ),
      },
      // *Make a campaign link* (src/lib/admin-messages/reports.en.ts `builderTitle`): the store's page, where it is posted, the campaign name.
      {
        icon: "plug",
        name: L("A link for every campaign", "En lenke for hver kampanje"),
        line: L("Make a tagged link for an ad, a post or an email, and its visits count as that campaign.", "Lag en merket lenke for en annonse, et innlegg eller en e-post, så telles besøkene som den kampanjen."),
      },
    ],
  });

// What each campaign brought (D303 I3, docs/analytics.md *Campaign*): sessions, orders, revenue, new customers, spend, CAC and ROAS (both only
// with spend); last visit or the first visit in 30 days (statistics consent); spend typed in or imported from a CSV.
const results = () =>
  k.list({
    title: L(`See what paid off. ${quiet("Campaign by campaign.")}`, `Se hva som lønte seg. ${quiet("Kampanje for kampanje.")}`),
    under: [
      { text: L("Visits, orders, sales and new customers for each campaign, beside what you spent on it.", "Besøk, bestillinger, salg og nye kunder for hver kampanje, ved siden av det du brukte på den."), bold: true },
      {
        text: L(
          " Add your spend, typed in or from a file, and you see what a new customer cost. Count by the last visit, or the first one within 30 days.",
          " Legg inn hva du brukte, skrevet inn eller fra en fil, så ser du hva en ny kunde kostet. Tell etter siste besøk, eller det første innen 30 dager.",
        ),
      },
    ],
    blocks: [
      k.win({
        frame: "card",
        bar: "",
        settle: false,
        parts: [
          { kind: "title", title: L("Campaigns this month", "Kampanjer denne måneden"), aside: L("Last visit", "Siste besøk"), asideTone: "accent", asidePill: true },
          {
            kind: "pairs",
            title: L("Spend and sales", "Kostnad og salg"),
            legendFirst: L("Spend", "Kostnad"),
            legendSecond: L("Sales", "Salg"),
            values: [
              [22, 78],
              [30, 64],
              [18, 41],
              [12, 52],
            ],
            caption: L("winter-sale on Meta, Google and TikTok, and the newsletter", "vintersalg på Meta, Google og TikTok, og nyhetsbrevet"),
          },
          {
            kind: "rows",
            icon: "activity",
            title: L("winter-sale on Meta", "vintersalg på Meta"),
            items: [
              { text: L("412 visits, 37 orders, 9 new customers", "412 besøk, 37 bestillinger, 9 nye kunder"), tone: "neutral" },
              { text: L("Return on ad spend: 3.5", "Avkastning på annonsekostnad: 3,5"), tone: "success" },
            ],
          },
        ],
        alt: L(
          "The month's campaigns in Kaizena Flow: spend beside sales for four campaigns, and one campaign's visits, orders, new customers and return on ad spend.",
          "Månedens kampanjer i Kaizena Flow: kostnad ved siden av salg for fire kampanjer, og én kampanjes besøk, bestillinger, nye kunder og avkastning på annonsekostnad.",
        ),
      }),
    ],
  });

// The seasonal card (site-map.md: the Christmas calendar is linked from Campaigns only). D928: 24 doors, a day price each, nothing early; the
// demo calendar's first nine doors open on 9 December (the heatmap's cells, an illustration).
const season = () => ({
  id: k.id(),
  type: "row",
  layout: "2",
  htmlId: "christmas",
  gap: 80,
  contentMax: 1200,
  align: "middle",
  style: pad(104, 24, 112),
  background: { type: "color", color: GRAPHITE },
  border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 1 } },
  at: { md: { gap: 40 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
  columns: [
    {
      id: k.id(),
      width: 50,
      blocks: [
        k.headline(L(`It's December. ${quiet("Open a door a day.")}`, `Det er desember. ${quiet("Åpne en luke om dagen.")}`), { size: 40 }),
        k.under([
          { text: L("A Christmas calendar on any page of your store.", "En julekalender på hvilken som helst side i butikken."), bold: true },
          { text: L(" 24 doors, a day price behind each, and no door opens early.", " 24 luker, en dagspris bak hver, og ingen luke åpner før tiden.") },
        ]),
        k.smallLink(L("See the Christmas calendar", "Se julekalenderen"), "/christmas-calendar", { style: { margin: { top: 16, left: 0, right: 0, bottom: 0 } } }),
      ],
    },
    {
      id: k.id(),
      width: 50,
      blocks: [
        k.win({
          frame: "card",
          bar: "",
          settle: false,
          parts: [
            { kind: "title", title: L("Christmas calendar", "Julekalender"), aside: L("Door 9 opens today", "Luke 9 åpner i dag"), asideTone: "accent", asidePill: true },
            { kind: "heatmap", weeks: 4, on: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
          ],
          alt: L("A Christmas calendar of 24 doors with the first nine open, door 9 opening today.", "En julekalender med 24 luker der de ni første er åpne, og luke 9 åpner i dag."),
        }),
      ],
    },
  ],
});

const works = () =>
  k.worksWith({
    pairs: [
      // D352: a broadcast's `campaign` block holds the id; its offer is drawn by code for each reader's market.
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("A running sale goes into a newsletter as a block, with each reader's own price.", "Et pågående salg legges inn i et nyhetsbrev som en blokk, med hver lesers egen pris."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
      // D367: a campaign and a code combine as the owner chooses; where they do not, the shopper gets whichever saves more.
      {
        icon: "percent",
        name: L("Discounts and offers", "Rabatter og tilbud"),
        line: L("A sale and your codes work together as you choose, and where they can't, the shopper gets whichever saves more.", "Et salg og kodene dine virker sammen slik du velger, og der de ikke kan det, får kunden det som sparer mest."),
        href: "/discounts",
        link: L("See discounts and offers", "Se rabatter og tilbud"),
      },
    ],
    // create_campaign within the deepest discount (D309, the marketing area's level), set_ad_budget within the monthly limit (D585).
    ai: L(
      "It starts a sale within the deepest discount you allow, and changes a Meta budget only within your monthly limit.",
      "Den starter et salg innenfor den største rabatten du tillater, og endrer et Meta-budsjett bare innenfor månedsgrensen din.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // D114: given in the cart by `evaluateCampaigns()`, announced on product pages and cards.
      {
        q: L("Do shoppers need a code?", "Trenger kundene en kode?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" A sale is shown on product pages and taken off in the cart by itself while it runs.", " Et salg vises på produktsidene og trekkes fra i handlekurven av seg selv mens det pågår.") },
        ],
      },
      // D114 to D116: customer groups, a number of orders, signed-in customers, some countries.
      {
        q: L("Can a sale be for some customers only?", "Kan et salg gjelde bare noen kunder?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Limit it to customer groups, signed-in customers or some countries, or to a number of orders.", " Begrens det til kundegrupper, innloggede kunder eller noen land, eller til et antall bestillinger.") },
        ],
      },
      // D303: no tag before consent; nothing more sent once withdrawn.
      {
        q: L("Do the ad tags follow cookie consent?", "Følger annonsetaggene samtykket til informasjonskapsler?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" No tag loads until the visitor accepts it, and nothing more is sent once they withdraw.", " Ingen tagg lastes før den besøkende godtar den, og ingenting mer sendes når de trekker samtykket.") },
        ],
      },
      // D585: Kaizena Flow never pays for ads; the platform bills the owner as before.
      {
        q: L("Does Kaizena Flow pay for my ads?", "Betaler Kaizena Flow for annonsene mine?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Your ad platform bills you as before. Flow only reads the spend and changes a budget within your limit.", " Annonseplattformen fakturerer deg som før. Flow leser bare kostnaden og endrer et budsjett innenfor grensen din.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Start your first sale.", "Start ditt første salg."),
    lead: [
      { text: L("Pick the products, the percent and the dates.", "Velg produktene, prosenten og datoene."), bold: true },
      { text: L(" Flow starts it on time and ends it on time.", " Flow starter det i tide og avslutter det i tide.") },
    ],
  });

// The page's own CSS: the sale's window drawn on its line (Indigo), the time as a Paper mark moving along it, and the badges shown
// while the mark is inside the window. Without motion the mark rests inside the sale and every badge shows.
const BAR = ".kf-sale .content-start>:nth-child(2)>div";
const BADGE = [3, 4, 5].map((n) => `.kf-sale .content-start>:nth-child(${n}) [data-kz-text=meta]`).join(",");
// The seasonal card's calendar: the preview draws 4 weeks of 7 cells, shown as the calendar's 24 doors in rows of six.
const DOORS = "#christmas .content-start>:nth-child(2)>div";
export const PAGE_CSS = inkCss(
  `${DOORS}{grid-template-columns:repeat(6,minmax(0,1fr))!important}${DOORS}>span{aspect-ratio:3/2}${DOORS}>span:nth-child(n+25){display:none}`,
  `${BAR}{position:relative;overflow:visible!important;height:6px;margin:6px 0 10px}`,
  `${BAR}::before{content:"";position:absolute;inset:0 30% 0 30%;border-radius:9999px;background:${INDIGO};opacity:.55}`,
  `${BAR}>div{position:absolute;top:-6px;left:50%;width:2px!important;height:18px;border-radius:2px;background:${PAPER}!important}`,
  `@media (prefers-reduced-motion:no-preference){`,
  `@keyframes kf-time{0%{left:0}85%,100%{left:calc(100% - 2px)}}@keyframes kf-badge{0%,25%{opacity:0}28%,59%{opacity:1}62%,100%{opacity:0}}`,
  `${BAR}>div{animation:kf-time 10s linear 1s infinite both}${BADGE}{animation:kf-badge 10s linear 1s infinite both}}`,
);

function build() {
  return inkPageDoc({
    title: L("Campaigns and ads", "Kampanjer og annonser"),
    slug: "campaigns",
    seo: {
      title: L("Campaigns and ads: Kaizena Flow", "Kampanjer og annonser: Kaizena Flow"),
      description: L(
        "Sales that start and end on time, product feeds and ad tags for Google, Meta, TikTok and Pinterest, and what each campaign brought in.",
        "Salg som starter og slutter i tide, produktfeeder og annonsetagger for Google, Meta, TikTok og Pinterest, og hva hver kampanje ga.",
      ),
    },
    rows: [hero(), stage(), ads(), results(), season(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const campaignsPage = () => k.bilingual(build);

inkChecks("campaigns", campaignsPage, { sameInNb: 1 });

it("moves the sale's time and its badges together, only with motion allowed", () => {
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-time");
  const page = JSON.stringify(campaignsPage());
  expect(page).toContain("kf-stage kf-sale");
  expect(page).toContain('"href":"/christmas-calendar"');
});
