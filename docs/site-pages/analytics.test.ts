// Analytics (`/analytics`), a new page of 9 December 2026 from the approved site map (docs/site-pages/site-map.md, *The pages*: "Overview,
// live, reports, profit, cohorts, heatmaps and recordings, A/B tests, the morning briefing. Touch: the morning briefing's numbers arriving
// one by one"). Analytics was shipped and sought but never described: the menu's *Marketing & Analytics* had no analytics page.
//
// Every line is built; its source is beside it (D148, D152, D345, D348, D395, D415, D416, D656; docs/rules/admin/marketing.md; the owners'
// guides content/docs/owners/analytics/*.en.md; the briefing's words in src/lib/admin-messages/staff-emails.{en,nb}.ts `summary`). Its one
// moment: in the briefing the day's figures arrive one after another, then what the analytics found (the page's CSS, once, never with
// reduced motion; without it every figure shows).
//
// Held back: *Visiting companies* (Kaizena Flow's own store only), money figures in the window (the claims filter keeps amounts off a
// page; the briefing's net sales and profit are named, not shown), and Kaizena Flow's own analytics, which are its house store's.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("analytics");
const { L } = k;

// The guide for owners on the docs portal (content/docs/owners/analytics/analytics.*.md).
const GUIDE = () => L("https://docs.kaizenaflow.com/owners/analytics/analytics", "https://docs.kaizenaflow.com/no/owners/analytics/analytics");

const hero = () =>
  k.hero({
    title: L(`Know how your store did. ${quiet("Before you open it.")}`, `Vit hvordan butikken gikk. ${quiet("Før du åpner den.")}`),
    lead: [
      // docs/analytics.md: one definition per figure, counted in code from paid orders (analytics_overview).
      { text: L("Sales, profit, customers and visits, each worked out one way and the same everywhere.", "Salg, fortjeneste, kunder og besøk, hver regnet ut på én måte og lik overalt."), bold: true },
      // The briefing (D348): daily or weekly, at the hour chosen, on the store's clock.
      { text: L(" A briefing by email, at the hour you choose, says what changed and what waits for you.", " En statusrapport på e-post, til timen du velger, sier hva som endret seg og hva som venter på deg.") },
    ],
    link: { text: L("Read how analytics works", "Les hvordan analysen fungerer"), href: GUIDE() },
  });

// The briefing email as staff get it (`summary`: headingDay, paidOrders with `before`, toSend, returnsRequested, supportWaiting, found,
// targets with targetLine). The figures and findings are an illustration (D916); the findings are kinds the alerts know (stock running out
// within a week; yesterday the best day in 90 days).
const figure = (title: string, aside: string) => ({ kind: "title", title, aside, asideTone: "accent", half: true, boxed: true });
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Your daily briefing", "Din daglige statusrapport"),
        parts: [
          { kind: "title", title: L("Your day", "Dagen din"), aside: L("Yesterday, 8 December", "I går, 8. desember"), asideTone: "neutral" },
          figure(L("Paid orders", "Betalte bestillinger"), L("37 (before: 29)", "37 (før: 29)")),
          figure(L("Orders to send", "Bestillinger som skal sendes"), "5"),
          figure(L("Returns requested", "Meldte returer"), "2"),
          figure(L("Waiting in support", "Venter i kundeservice"), "3"),
          {
            kind: "rows",
            icon: "activity",
            title: L("What the analytics found", "Det analysene fant"),
            half: true,
            boxed: true,
            items: [
              { text: L("Yesterday was the best day in 90 days", "I går var den beste dagen på 90 dager"), tone: "success" },
              { text: L("Wool scarf runs out within a week", "Ullskjerf går tom innen en uke"), tone: "warning" },
            ],
          },
          {
            kind: "rows",
            icon: "award",
            title: L("Your targets", "Målene dine"),
            half: true,
            boxed: true,
            items: [
              { text: L("Orders this month: 412 of 500", "Bestillinger denne måneden: 412 av 500"), tone: "accent" },
              { text: L("Conversion: 2.4 % of 2.5 %", "Konvertering: 2,4 % av 2,5 %"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A daily briefing from Kaizena Flow: 37 paid orders against 29 the day before, 5 orders to send, 2 returns requested and 3 conversations waiting, what the analytics found, and the month's targets.",
          "En daglig statusrapport fra Kaizena Flow: 37 betalte bestillinger mot 29 dagen før, 5 bestillinger som skal sendes, 2 meldte returer og 3 samtaler som venter, det analysene fant, og månedens mål.",
        ),
      }),
    ],
    { className: "kf-brief" },
  );

// The pages (content/docs/owners/analytics/analytics.en.md: the Overview, Live, Profit, Look deeper).
const pages = () =>
  k.list({
    title: L(`Every figure in one place. ${quiet("And why it moved.")}`, `Alle tallene på ett sted. ${quiet("Og hvorfor de endret seg.")}`),
    under: [
      // *Are we making money?*: twelve figures; *Why did sales change?*.
      { text: L("Twelve figures for any period, each beside the one before.", "Tolv tall for hvilken som helst periode, hvert ved siden av forrige periode."), bold: true },
      { text: L(" Then what changed, split into traffic, conversion and the average order.", " Så hva som endret seg, delt i trafikk, konvertering og gjennomsnittlig bestilling.") },
    ],
    items: [
      // Live: read again every 10 seconds; visitors in the last 5 minutes, carts in use, checkouts in progress.
      {
        icon: "radio",
        name: L("Live", "Akkurat nå"),
        line: L("Visitors now, today's orders, carts in use and checkouts under way, updated every 10 seconds.", "Besøkende nå, dagens bestillinger, handlekurver i bruk og kasser som pågår, oppdatert hvert 10. sekund."),
      },
      // Profit: contribution profit, Finance, profit on each order (D415); costs and estimated fees in Analytics settings.
      {
        icon: "wallet",
        name: L("Profit", "Fortjeneste"),
        line: L("Profit on each order and over time, from your products' costs and the fees you enter, marked where it is estimated.", "Fortjeneste på hver bestilling og over tid, ut fra produktenes kostpris og gebyrene du legger inn, merket der den er anslått."),
      },
      // Customers: new and returning, lifetime value, groups (VIP, Loyal ... Lost) and cohorts.
      {
        icon: "users",
        name: L("Customers", "Kunder"),
        line: L("New and returning customers, lifetime value, groups from loyal to lost, and cohorts by first month.", "Nye og tilbakevendende kunder, livstidsverdi, grupper fra lojale til tapte, og kohorter etter første måned."),
      },
      // Products and Inventory: what sells and earns; stock value, days left, what has not sold for 90 days.
      {
        icon: "package",
        name: L("Products and stock", "Produkter og lager"),
        line: L("What sells, what earns and what comes back, how long stock lasts and what has not sold for 90 days.", "Hva som selger, hva som tjener og hva som kommer tilbake, hvor lenge lageret varer og hva som ikke har solgt på 90 dager."),
      },
      // Marketing: channels with CAC and ROAS from the ad spend entered; discounts and campaigns.
      {
        icon: "tag",
        name: L("Marketing", "Markedsføring"),
        line: L("Each channel's visits, orders and sales, and what a new customer cost once you enter your ad spend.", "Hver kanals besøk, bestillinger og salg, og hva en ny kunde kostet når du legger inn annonsekostnaden."),
      },
      // Speed: four figures as Google defines them, measured in visitors' browsers, 20 page loads at least.
      {
        icon: "zap",
        name: L("Speed", "Hastighet"),
        line: L("How fast your pages load for real visitors, on phones and computers, with what to look at first.", "Hvor raskt sidene lastes for ekte besøkende, på mobil og datamaskin, med hva du bør se på først."),
      },
    ],
  });

// Reports, targets, alerts and the briefing (content/docs/owners/analytics/reports-targets-and-alerts.en.md; D345, D348, D395, D416).
const reports = () =>
  k.list({
    title: L(`Reports that come to you. ${quiet("With the next step ready.")}`, `Rapporter som kommer til deg. ${quiet("Med neste steg klart.")}`),
    under: [
      { text: L("Open a ready report or build your own, and have it emailed when you like.", "Åpne en ferdig rapport eller lag din egen, og få den på e-post når du vil."), bold: true },
      { text: L(" Every table downloads as a file.", " Hver tabell kan lastes ned som en fil.") },
    ],
    items: [
      // D348: daily (yesterday) or weekly (the last seven days), the day and hour on the store's clock; a quiet period sends nothing.
      {
        icon: "mail",
        name: L("The briefing", "Statusrapporten"),
        line: L("Daily or weekly, at your hour: orders, net sales and profit beside the period before. A quiet day sends nothing.", "Daglig eller ukentlig, til din time: bestillinger, nettosalg og fortjeneste ved siden av forrige periode. En stille dag sender ingenting."),
      },
      // D416: Prepare reorder, Create campaign, Ask the AI manager; nothing happens from the email itself.
      {
        icon: "check",
        name: L("One press to act", "Ett trykk for å handle"),
        line: L("A finding opens its next step prepared, such as a reorder or a campaign. Nothing is sent until you press.", "Et funn åpner neste steg ferdig forberedt, som et innkjøp eller en kampanje. Ingenting sendes før du trykker."),
      },
      // *Needs you today*: urgent first; alert emails once a day after 20:00, good news never emailed.
      {
        icon: "bell",
        name: L("Alerts", "Varsler"),
        line: L("Falling conversion, stock running out or a costly channel, most urgent first, and by email if you like.", "Fallende konvertering, lager som tar slutt eller en dyr kanal, det viktigste først, og på e-post om du vil."),
      },
      // Targets and the forecast: the last eight weeks, a likely range, always marked as an estimate.
      {
        icon: "award",
        name: L("Targets and a forecast", "Mål og prognose"),
        line: L("Set monthly targets, and see where the month is heading with a likely range.", "Sett månedlige mål, og se hvor måneden er på vei med et sannsynlig spenn."),
      },
      // D395: a saved report emailed on a schedule.
      {
        icon: "calendarDays",
        name: L("Reports on a schedule", "Rapporter etter plan"),
        line: L("Save a report and have it emailed to your team every day, week or month, with the whole table attached.", "Lagre en rapport og få den sendt til teamet ditt hver dag, uke eller måned, med hele tabellen vedlagt."),
      },
    ],
  });

// Heatmaps, recordings and A/B tests (D656, docs/rules/admin/marketing.md *Heatmaps and recordings*; D148 *A/B tests of pages*).
const behaviour = () =>
  k.list({
    title: L(`See how pages are used. ${quiet("Then test a better one.")}`, `Se hvordan sidene brukes. ${quiet("Og test en bedre.")}`),
    under: [
      { text: L("Heatmaps show where visitors click, scroll and give up.", "Varmekart viser hvor besøkende klikker, scroller og gir opp."), bold: true },
      { text: L(" A test shows whether a change does better.", " En test viser om en endring gjør det bedre.") },
    ],
    items: [
      // page-heat-read.ts: clicks, dead and rage clicks, scroll depth; a figure below its minimum volume is left out.
      {
        icon: "eye",
        name: L("Heatmaps", "Varmekart"),
        line: L("Clicks, clicks that lead nowhere and how far people scroll, on a picture of each page.", "Klikk, klikk som ikke fører noe sted og hvor langt folk scroller, på et bilde av hver side."),
      },
      // Recordings: owner only, after four confirmations; never what is typed, the cart, checkout or account (cookieRecordings); kept 30 days.
      {
        icon: "video",
        name: L("Recordings", "Opptak"),
        line: L("For visitors who allow it, never what they type or their cart and checkout. Only the owner watches.", "For besøkende som tillater det, aldri det de skriver eller handlekurven og kassen. Bare eieren ser på."),
      },
      // D148: statistics consent only; at least 14 days before a verdict (start_experiment), only in verdictOf()'s plain words.
      {
        icon: "listChecks",
        name: L("A/B tests", "A/B-tester"),
        line: L("Test a new version of a page with visitors who allow statistics. It gives a verdict only after 14 days.", "Test en ny versjon av en side med besøkende som tillater statistikk. Den gir et svar først etter 14 dager."),
      },
    ],
  });

// Trust (docs/analytics.md; analytics_overview: a figure that cannot be known is not given as zero; *Count visits*).
const trust = () =>
  k.band({
    title: L(`Figures you can trust. ${quiet("Even the missing ones.")}`, `Tall du kan stole på. ${quiet("Også de som mangler.")}`),
    under: [
      { text: L("A figure that can't be known says what is missing, never zero.", "Et tall som ikke kan vites, sier hva som mangler, aldri null."), bold: true },
      { text: L(" Such as product costs, or visits before counting was on.", " For eksempel kostpriser, eller besøk før tellingen var slått på.") },
    ],
    facts: [
      // All arithmetic in code; the AI repeats figures it was given (analytics_overview, explain_change; the briefing's note states no figure).
      { icon: "bot", name: L("Sums in code", "Regnet i kode"), line: L("The AI manager repeats the figures, and never makes one.", "KI-sjefen gjentar tallene, og lager aldri et selv.") },
      // *Count visits*: no cookies, nothing stored in the browser, a hashed id that changes every day.
      { icon: "shieldCheck", name: L("Visits without cookies", "Besøk uten informasjonskapsler"), line: L("Counted with no cookie and no banner, and never followed from day to day.", "Telt uten informasjonskapsel og uten banner, og aldri fulgt fra dag til dag.") },
      // Each alert kind needs enough orders or visits first; *Why did sales change?* says when a change may be chance.
      { icon: "info", name: L("Chance said plainly", "Tilfeldigheter sagt rett ut"), line: L("With few orders, it says a change may be chance.", "Med få bestillinger sier den at en endring kan være tilfeldig.") },
      // *Who sees what*: Analytics Can view; Can change to enter spend and download.
      { icon: "users", name: L("Who sees what", "Hvem som ser hva"), line: L("Choose which roles in your team open analytics.", "Velg hvilke roller i teamet som kan åpne analysen.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // D303: campaign figures, CAC and ROAS with spend (docs/analytics.md *Campaign*).
      {
        icon: "tag",
        name: L("Campaigns and ads", "Kampanjer og annonser"),
        line: L("Each campaign's visits, orders and new customers, beside what you spent on it.", "Hver kampanjes besøk, bestillinger og nye kunder, ved siden av det du brukte på den."),
        href: "/campaigns",
        link: L("See campaigns and ads", "Se kampanjer og annonser"),
      },
      // D416: Create campaign, for returning customers at a high: a marketing email from the thank-you template; D761 orders after messages.
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("When returning customers are at a high, one press prepares an email to thank them.", "Når tilbakevendende kunder er på topp, forbereder ett trykk en e-post for å takke dem."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
      // D148: a version is a page edited in the builder from its test.
      {
        icon: "paintbrush",
        name: L("Page builder", "Sidebygger"),
        line: L("A test's new version is a page you change in the builder.", "En tests nye versjon er en side du endrer i byggeren."),
        href: "/page-builder",
        link: L("See the page builder", "Se sidebyggeren"),
      },
    ],
    // analytics_overview, explain_change, page_behaviour, suggest_experiments (src/lib/owner-tools.ts); start_experiment needs the owner's approval.
    ai: L(
      "Ask why sales changed or where visitors give up. It answers from your figures, and starts a test only on your yes.",
      "Spør hvorfor salget endret seg eller hvor besøkende gir opp. Den svarer ut fra tallene dine, og starter en test bare når du sier ja.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // *Count visits*: no cookies, nothing stored in the visitor's browser, so it shows no cookie banner.
      {
        q: L("Do I need a cookie banner to count visits?", "Trenger jeg et informasjonskapselbanner for å telle besøk?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" Visits are counted without cookies. Mention the counting in your privacy policy.", " Besøk telles uten informasjonskapsler. Nevn tellingen i personvernerklæringen din.") },
        ],
      },
      // Counted visits deleted after 25 months; recordings kept 30 days (cookieRecordings).
      {
        q: L("How long are visits kept?", "Hvor lenge lagres besøk?"),
        a: [
          { text: L("Counted visits for 25 months.", "Talte besøk i 25 måneder."), bold: true },
          { text: L(" Recordings are kept for 30 days.", " Opptak lagres i 30 dager.") },
        ],
      },
      // Tables have Download CSV; reports download and are emailed (D345, D395).
      {
        q: L("Can I take the figures elsewhere?", "Kan jeg ta med tallene andre steder?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Every table downloads as a CSV file, and a saved report can be emailed on a schedule.", " Hver tabell kan lastes ned som en CSV-fil, og en lagret rapport kan sendes på e-post etter plan.") },
        ],
      },
      // D303: Google Analytics loads only once a visitor agrees in the cookie banner (TRACKING_TOOL_NAMES).
      {
        q: L("Can I use Google Analytics as well?", "Kan jeg bruke Google Analytics i tillegg?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Add it, and it loads only for visitors who agree in your cookie banner.", " Legg det til, så lastes det bare for besøkende som sier ja i informasjonskapselbanneret.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Get your first briefing tomorrow.", "Få din første statusrapport i morgen."),
    lead: [
      { text: L("Choose daily or weekly and the hour.", "Velg daglig eller ukentlig og timen."), bold: true },
      { text: L(" The figures are counted from your first order.", " Tallene telles fra din første bestilling.") },
    ],
  });

// The page's own CSS: the briefing's four figures arrive one after another, then what the analytics found and the targets, once.
// Without motion everything shows at once.
const FIGURES = [2, 3, 4, 5].map((n) => `.kf-brief .content-start>:nth-child(${n}) [data-kz-text=meta]`);
const AFTER = [6, 7].map((n) => `.kf-brief .content-start>:nth-child(${n}) li`);
export const PAGE_CSS = inkCss(
  `@media (prefers-reduced-motion:no-preference){@keyframes kf-in{0%{opacity:0;transform:translateY(4px)}100%{opacity:1;transform:none}}`,
  FIGURES.map((sel, i) => `${sel}{animation:kf-in .45s ease-out ${(1 + i * 0.55).toFixed(2)}s both}`).join(""),
  `${AFTER.join(",")}{animation:kf-in .5s ease-out 3.4s both}`,
  `}`,
);

function build() {
  return inkPageDoc({
    title: L("Analytics", "Analyse"),
    slug: "analytics",
    seo: {
      title: L("Analytics and reports: Kaizena Flow", "Analyse og rapporter: Kaizena Flow"),
      description: L(
        "Sales, profit, customers and visits worked out one way, a daily briefing by email, heatmaps, recordings and A/B tests.",
        "Salg, fortjeneste, kunder og besøk regnet ut på én måte, en daglig statusrapport på e-post, varmekart, opptak og A/B-tester.",
      ),
    },
    rows: [hero(), stage(), pages(), reports(), behaviour(), trust(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const analyticsPage = () => k.bilingual(build);

inkChecks("analytics", analyticsPage, { sameInNb: 3 });

it("brings the briefing's figures in one by one, only with motion allowed", () => {
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-in");
  expect(JSON.stringify(analyticsPage())).toContain("kf-stage kf-brief");
});
