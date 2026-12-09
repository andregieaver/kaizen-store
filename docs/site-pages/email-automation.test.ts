// Email marketing (`/email-automation`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md,
// *The pages*: "Newsletters and flows written from your own products, SMS. Touch: a flow whose steps light as one customer passes
// through"). The address stays; the page's name in the menu is *Email marketing*.
//
// What changed: the draft of 20 November (`EMAIL_AUTOMATION` in standalone-products.test.ts, the feature pages' sand shape, never
// published) becomes an ink page, and the email content that sat on Campaigns (templates, AI drafts, local prices, automations, cart
// reminders, sign-up forms) joins it, so Campaigns keeps timed sales and ads. Text messages are named as far as they are built (the
// store's own 46elks account, D565); texts inside flows wait for 46elks (docs/flows.md, slice 4) and are not claimed. Every line is built;
// its source is beside it (docs/rules/admin/marketing.md, D295 to D299, D352, D565, D727, D730, D761, D764, D767, docs/flows.md).
// Its one moment: in the product's window a welcome series is read as a story, and its steps light one after another as a customer
// passes through them (the page's CSS, never with reduced motion).
//
// Held back: open tracking (there is none, D297, which the page says as a virtue), an own sending domain for an account without a store,
// texts as a flow step, and any figure of allowances or prices (`/pricing` holds them).
import { expect, it } from "vitest";

import { INDIGO } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("email-automation");
const { L } = k;

// The guide for owners on the docs portal (content/docs/owners/marketing/email-marketing.*.md), the closest way to see it.
const GUIDE = () => L("https://docs.kaizenaflow.com/owners/marketing/email-marketing", "https://docs.kaizenaflow.com/no/owners/marketing/email-marketing");

const hero = () =>
  k.hero({
    title: L(`Emails that know your store. ${quiet("And send themselves.")}`, `E-poster som kjenner butikken din. ${quiet("Og sender seg selv.")}`),
    lead: [
      // D352: products, prices and offers drawn in by code for each reader's market and language; D297: per language.
      { text: L("Newsletters and flows written from your own products and customers.", "Nyhetsbrev og forløp skrevet ut fra dine egne produkter og kunder."), bold: true },
      // D295 (only subscribed addresses), D764 (the contact policy).
      { text: L(" Sent only to people who said yes, and never more often than you allow.", " Sendt bare til dem som har sagt ja, og aldri oftere enn du tillater.") },
    ],
    link: { text: L("Read how email marketing works", "Les hvordan e-postmarkedsføring fungerer"), href: GUIDE() },
  });

// The flow as its page reads it (D767, docs/flows.md slice 2: `storyLines()`, "When someone joins, the same day: Welcome. Three days
// later, if they have not ordered: our best sellers"), with a goal that ends it (an order, by default) and the Flows page's menu. The
// figures are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Flows", "Forløp"),
        side: [L("Flows", "Forløp"), L("Broadcasts", "Nyhetsbrev"), L("Email automations", "Automatiske e-poster"), L("Segments", "Segmenter"), L("Subscribers", "Abonnenter"), L("Text messages", "SMS")],
        parts: [
          { kind: "title", title: L("Welcome series", "Velkomstserie"), aside: L("On", "På"), asideTone: "success", asidePill: true },
          {
            kind: "checklist",
            title: L("When someone joins your list", "Når noen melder seg på listen din"),
            mark: "tick",
            divided: true,
            boxed: true,
            items: [
              { text: L("The same day: Welcome to Fjord Wool", "Samme dag: Velkommen til Fjord Ull"), done: false },
              { text: L("3 days later, if they haven't ordered: Our best sellers", "3 dager senere, hvis de ikke har bestilt: Bestselgerne våre"), done: false },
              { text: L("A week later: How to care for wool", "En uke senere: Slik steller du ull"), done: false },
              { text: L("Once they order: goal reached, and the flow ends", "Når de bestiller: målet er nådd, og forløpet slutter"), done: false },
            ],
          },
          {
            kind: "rows",
            icon: "users",
            title: L("This month", "Denne måneden"),
            half: true,
            boxed: true,
            items: [
              { text: L("48 joined the flow", "48 startet forløpet"), tone: "neutral" },
              { text: L("11 reached the goal", "11 nådde målet"), tone: "success" },
            ],
          },
          {
            kind: "rows",
            icon: "mail",
            title: L("Next out", "Neste ut"),
            half: true,
            boxed: true,
            items: [
              { text: L("Welcome, to 6 people today", "Velkommen, til 6 personer i dag"), tone: "accent" },
              { text: L("Our best sellers, tomorrow at 09:00", "Bestselgerne våre, i morgen kl. 09.00"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A welcome series in Kaizena Flow, read as a story: the same day a welcome, three days later the best sellers if the person has not ordered, a week later a care guide, and an order ends the flow. Beside it, how many joined and reached the goal this month, and the next emails out.",
          "En velkomstserie i Kaizena Flow, lest som en historie: samme dag en velkomst, tre dager senere bestselgerne hvis personen ikke har bestilt, en uke senere en stellguide, og en bestilling avslutter forløpet. Ved siden av: hvor mange som startet og nådde målet denne måneden, og de neste e-postene ut.",
        ),
      }),
    ],
    { className: "kf-flow" },
  );

// What it does, one kind of email a line.
const kinds = () =>
  k.list({
    title: L(`Every kind of email. ${quiet("From one place.")}`, `Alle slags e-poster. ${quiet("Fra ett sted.")}`),
    under: [
      // D297: a broadcast is written per language; D352: each reader's market and language.
      { text: L("Write it once in each of your languages.", "Skriv den én gang på hvert av språkene dine."), bold: true },
      { text: L(" Products, prices and offers are drawn in for each reader as your store shows them in their country.", " Produkter, priser og tilbud tegnes inn for hver leser slik butikken viser dem i deres land.") },
    ],
    items: [
      // D297 (blocks, everyone or a segment), D352 (product and offer blocks), M4.4 (each reader's own best hour).
      {
        icon: "mail",
        name: L("Newsletters", "Nyhetsbrev"),
        line: L(
          "Build one from blocks, add products and offers from your store, and send it to everyone on your list or a segment, at each reader's best hour if you like.",
          "Bygg det av blokker, legg til produkter og tilbud fra butikken, og send det til alle på listen eller et segment, til hver lesers beste tidspunkt om du vil.",
        ),
      },
      // D352: *Write with AI* chooses products only through read-only tools; the model never writes a price, discount or stock figure.
      {
        icon: "sparkles",
        name: L("Words from AI, facts from your store", "Ord fra KI, fakta fra butikken"),
        line: L("AI suggests the words. Prices and offers always come from your store, never from the AI.", "KI foreslår ordene. Priser og tilbud kommer alltid fra butikken, aldri fra KI-en."),
      },
      // D298 (welcome, after a purchase, win-back, back again), D653 (cross-sell and restock, picked by code), up to two follow-ups each.
      {
        icon: "zap",
        name: L("Automatic emails", "Automatiske e-poster"),
        line: L(
          "A welcome, a thank you after a purchase, a win-back, a note when an awaited product is back, and what goes with an order, each with up to two follow-ups.",
          "En velkomst, en takk etter et kjøp, en vinn-tilbake, beskjed når en etterlengtet vare er tilbake, og hva som passer til en bestilling, hver med opptil to oppfølginger.",
        ),
      },
      // D767, docs/flows.md: a trigger, emails, waits, yes-or-no branches and goals; read as a story; the canvas under Customise; tested first.
      {
        icon: "listChecks",
        name: L("Flows", "Forløp"),
        line: L(
          "Emails one after another, with waits, yes-or-no turns and a goal, read as a story. Customise opens the canvas, and each version is tested before it is switched on.",
          "E-poster etter hverandre, med ventetid, ja-eller-nei-valg og et mål, lest som en historie. Tilpass åpner lerretet, og hver versjon testes før den slås på.",
        ),
      },
      // D33 (cart reminders: three to start, a discount code if the owner adds one, a button that puts the cart back).
      {
        icon: "shoppingCart",
        name: L("Cart reminders", "Påminnelser om handlekurv"),
        line: L("Emails to shoppers who left at checkout, with a button that brings their cart back, and a code if you add one.", "E-poster til kunder som forlot kassen, med en knapp som henter handlekurven tilbake, og en kode hvis du legger til en."),
      },
      // D565: the store's own 46elks account, numbers that agreed at checkout, their daytime (09 to 20), a monthly cap, STOP stops it.
      {
        icon: "messageCircle",
        name: L("Text messages", "SMS"),
        line: L(
          "Offers by text to the numbers that agreed at checkout, through your own 46elks account, sent in their daytime and within the month's cap you set.",
          "Tilbud på SMS til numrene som sa ja i kassen, gjennom din egen 46elks-konto, sendt på dagtid hos dem og innenfor månedsgrensen du setter.",
        ),
      },
    ],
  });

// Consent and care: a raised band of four facts.
const care = () =>
  k.band({
    title: L(`Only to people who said yes. ${quiet("And never too often.")}`, `Bare til dem som har sagt ja. ${quiet("Og aldri for ofte.")}`),
    under: [
      // D295: the words agreed to, when and where; D297: every marketing email carries the subscriber's unsubscribe and List-Unsubscribe.
      { text: L("Each yes is kept with its words and its date.", "Hvert ja lagres med ordlyden og datoen."), bold: true },
      { text: L(" Every email can be stopped with one click.", " Hver e-post kan stoppes med ett klikk.") },
    ],
    facts: [
      // D295: a typed address waits for its link (`joinList()` with proof "link").
      { icon: "shieldCheck", name: L("Confirmed sign-ups", "Bekreftet påmelding"), line: L("A typed address joins once its owner presses the link in our email.", "En innskrevet adresse kommer med når eieren trykker på lenken i e-posten vår.") },
      // D764: at most 3 marketing messages a week, 20 hours apart, the owner's to change.
      { icon: "clock", name: L("Three a week at most", "Høyst tre i uken"), line: L("No one gets more than three marketing messages a week, 20 hours apart, unless you change it.", "Ingen får mer enn tre markedsføringsmeldinger i uken, med 20 timers mellomrom, med mindre du endrer det.") },
      // D730: held at 5 % bounces or 0.3 % spam reports over at least 100 sent.
      { icon: "bell", name: L("A guard on sending", "En vakt over utsendelsene"), line: L("Sending pauses by itself if too many emails bounce or are marked as spam.", "Utsendelsen stopper av seg selv hvis for mange e-poster kommer i retur eller merkes som søppelpost.") },
      // D297: never an open pixel; D761: each paid order once, for the latest message in the 7 days before it.
      { icon: "eye", name: L("Clicks, never opens", "Klikk, aldri åpninger"), line: L("We count who clicked and the orders that followed, with no tracking pixel in your emails.", "Vi teller hvem som klikket og bestillingene som fulgte, uten sporingspiksel i e-postene dine.") },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // docs/flows.md slice 4 part f: a support conversation ended or rated starts a flow (docs/extensions.md 3.1).
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("A conversation that ends or is rated can start a flow, such as a follow-up a few days later.", "En samtale som avsluttes eller får en vurdering kan starte et forløp, for eksempel en oppfølging noen dager senere."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
      // docs/flows.md slice 4 parts f and j: a deal made or won starts a flow; the goal Nurture business leads (docs/extensions.md 3.1).
      {
        icon: "briefcase",
        name: L("Deals and contracts", "Avtaler og kontrakter"),
        line: L("A deal made or won starts a flow, and business leads are followed up by email until they order.", "En avtale som opprettes eller vinnes starter et forløp, og bedriftskunder følges opp på e-post til de bestiller."),
        href: "/deals",
        link: L("See deals and contracts", "Se avtaler og kontrakter"),
      },
      // D761: orders after any message counted once; the Marketing analytics page's *Your emails and texts*.
      {
        icon: "activity",
        name: L("Analytics", "Analyse"),
        line: L("Orders after your emails and texts are counted once each, for the latest message the buyer got that week.", "Bestillinger etter e-postene og SMS-ene dine telles én gang hver, for den siste meldingen kjøperen fikk den uken."),
        href: "/analytics",
        link: L("See analytics", "Se analyse"),
      },
    ],
    // draft_broadcast and create_flow (src/lib/owner-tools.ts, docs/flows.md slice 5); send_broadcast is NEVER_AUTOMATIC (autopilot-autonomy.ts).
    ai: L(
      "Ask for a newsletter or a flow in one sentence. It drafts it from your products, and sending to your list always waits for your yes.",
      "Be om et nyhetsbrev eller et forløp i én setning. Den lager et utkast ut fra produktene dine, og utsending til listen venter alltid på ditt ja.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // SUBSCRIBE_SOURCES (src/lib/marketing-consent.ts): form, checkout, account, and moves from Shopify and WooCommerce (D445).
      {
        q: L("Where do my subscribers come from?", "Hvor kommer abonnentene mine fra?"),
        a: [
          { text: L("From your sign-up forms, checkout and customer accounts.", "Fra påmeldingsskjemaene, kassen og kundekontoene."), bold: true },
          { text: L(" Moving from Shopify or WooCommerce brings your subscribers along, with what they agreed to.", " Flytter du fra Shopify eller WooCommerce, blir abonnentene med, sammen med det de har sagt ja til.") },
        ],
      },
      // D297 (per language); docs/flows.md slice 2 part d (a language not written yet gets the store's first language).
      {
        q: L("Can I write in several languages?", "Kan jeg skrive på flere språk?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Each reader gets their own language, and one you haven't written yet gets your store's first language.", " Hver leser får sitt eget språk, og et språk du ikke har skrevet ennå, får butikkens første språk.") },
        ],
      },
      // D297: no open pixel; clicks kept per person 180 days (`email_clicks`).
      {
        q: L("Do you count opens?", "Teller dere åpninger?"),
        a: [
          { text: L("No, we count clicks.", "Nei, vi teller klikk."), bold: true },
          { text: L(" Reports show who clicked and the orders that followed each email.", " Rapportene viser hvem som klikket og bestillingene som fulgte hver e-post.") },
        ],
      },
      // M2.5, D868: version B's subject on part of the list, the winner called by the A/B engine, never by a model.
      {
        q: L("Can I try two subjects?", "Kan jeg prøve to emnelinjer?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Send two subjects to part of the list, and the one that does better goes to the rest.", " Send to emnelinjer til en del av listen, så går den som gjør det best til resten.") },
        ],
      },
      // D727: a store's own sending domain, its records written for you when Kaizena Flow keeps the domain.
      {
        q: L("Can emails come from my own domain?", "Kan e-postene komme fra mitt eget domene?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Add your domain, and if Flow keeps it for you, the records are set up for you.", " Legg til domenet ditt, og hvis Flow har det for deg, settes oppføringene opp for deg.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Send your first flow this week.", "Send ditt første forløp denne uken."),
    lead: [
      { text: L("Start from a goal, such as a welcome or a win-back.", "Start fra et mål, som en velkomst eller å vinne tilbake kunder."), bold: true },
      // EXTENSION_TRIAL_DAYS (src/lib/extensions.ts): 14.
      { text: L(" Email automation is free for 14 days.", " E-postautomatisering er gratis i 14 dager.") },
    ],
  });

// The page's own CSS: the flow's steps light one after another as a customer passes through them, then start again; the ticks are the
// AI manager's Indigo. Without motion every step reads at once.
const STEPS = [1, 2, 3, 4];
export const PAGE_CSS = inkCss(
  `.kf-flow .content-start>:nth-child(2) li svg{color:${INDIGO}!important}`,
  `@media (prefers-reduced-motion:no-preference){`,
  STEPS.map((n) => `@keyframes kf-s${n}{0%,${n * 14}%{opacity:.32}${n * 14 + 5}%,88%{opacity:1}96%,100%{opacity:.32}}`).join(""),
  STEPS.map((n) => `.kf-flow .content-start>:nth-child(2) li:nth-child(${n}){animation:kf-s${n} 9s ease-in-out 1s infinite both}`).join(""),
  `}`,
);

function build() {
  return inkPageDoc({
    title: L("Email marketing", "E-postmarkedsføring"),
    slug: "email-automation",
    seo: {
      title: L("Email marketing: Kaizena Flow", "E-postmarkedsføring: Kaizena Flow"),
      description: L(
        "Newsletters, automatic emails and flows written from your own products, sent only to people who said yes. Text messages too.",
        "Nyhetsbrev, automatiske e-poster og forløp skrevet ut fra dine egne produkter, sendt bare til dem som har sagt ja. SMS også.",
      ),
    },
    rows: [hero(), stage(), kinds(), care(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const emailMarketingPage = () => k.bilingual(build);

// Written as `email-marketing` in the temporary folder, so it never meets the old generator's `email-automation` file.
inkChecks("email-marketing", emailMarketingPage, { sameInNb: 1 });

it("lights the flow's steps one by one, only with motion allowed", () => {
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-s1");
  expect(JSON.stringify(emailMarketingPage())).toContain("kf-stage kf-flow");
});
