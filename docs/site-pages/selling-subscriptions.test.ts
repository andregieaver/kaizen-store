// Subscriptions (`/selling-subscriptions`, *Subscriptions* in the header's Sell column), made again in ink on 9 December 2026 from the site
// map (docs/site-pages/site-map.md, *The pages*): renewing options on a product, subscription boxes, plans with access to your own app, and
// the subscriber's own skip, pause and cancel.
//
// What changed: the live page was the feature pages' sand template (an eyebrow, rows of ticks that alternate sides, no picture) and said
// *shop*. This page shows one box being made instead. Its signature touch: a box's timeline in its window: the customer's list is there,
// the cutoff runs down, and the list becomes an order, charged when it is sent; it plays once as the window comes into view (never with
// reduced motion; the page reads fully without it). Every line is built today; its source is beside it. Held back: nothing the site map
// asks for is missing.
import { expect, it } from "vitest";

import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { readyRun, startLink } from "./sell-parts";

const k = inkSite("selling-subscriptions");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Renewals charged by Stripe (`PLAN_INTERVALS` week, month, year, src/lib/subscriptions.ts), boxes (D102), plans (D912).
const hero = () =>
  k.hero({
    title: L(`Sell it once. ${quiet("It renews by itself.")}`, `Selg det én gang. ${quiet("Det fornyes av seg selv.")}`),
    lead: [
      { text: L("Subscriptions on any product, weekly boxes and memberships.", "Abonnement på hvilket som helst produkt, ukentlige kasser og medlemskap."), bold: true },
      { text: L(" Your customers pause, skip or cancel on their own, and you see what comes in each month.", " Kundene setter på pause, hopper over eller avslutter selv, og du ser hva som kommer inn hver måned.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a subscription box (D102, `src/lib/standing-orders.ts`). A shopper's standing list on the store's delivery day
// becomes that delivery's order at the cutoff (days before at a time, `cutoffFor()`; `prepareDueDeliveries()` in the five-minute cron); the
// order is charged to the saved card when it is marked sent (`chargeDelivery()`), and a refused card is emailed a link to pay
// (`startDeliveryPayment()`). The window's title is the admin's own (*Abonnementskasser*, src/lib/admin-messages/nav.nb.ts); it has no menu,
// so the timeline has the width. The names and figures are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Subscription boxes", "Abonnementskasser"),
        parts: [
          { kind: "title", title: L("Friday's box", "Fredagskassen"), aside: L("Cutoff Wednesday 12:00", "Frist onsdag 12.00"), asideTone: "accent", asidePill: true },
          {
            kind: "rows",
            icon: "listChecks",
            title: L("Ida's list", "Idas liste"),
            boxed: true,
            items: [
              { text: L("Sourdough loaf · 1", "Surdeigsbrød · 1"), tone: "neutral" },
              { text: L("Eggs · 12", "Egg · 12"), tone: "neutral" },
              { text: L("Vegetables of the week · 1 bag", "Ukens grønnsaker · 1 pose"), tone: "neutral" },
              { text: L("Oat milk · 2", "Havremelk · 2"), tone: "neutral" },
            ],
          },
          // The cutoff running down (the page's CSS fills it as the window comes into view).
          { kind: "progress", value: 100 },
          {
            kind: "rows",
            icon: "package",
            title: L("At the cutoff", "Ved fristen"),
            boxed: true,
            items: [
              { text: L("Order 1043 made from the list", "Ordre 1043 laget fra listen"), tone: "accent" },
              { text: L("Charged when you mark it sent", "Belastet når du markerer den som sendt"), tone: "accent" },
              { text: L("A refused card gets a link to pay", "Et avvist kort får en lenke for å betale"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A subscription box in Kaizena Flow: a customer's list for Friday's delivery, the cutoff on Wednesday, and at the cutoff the list made into an order that is charged when it is sent.",
          "En abonnementskasse i Kaizena Flow: en kundes liste til fredagens levering, fristen onsdag, og ved fristen blir listen en ordre som belastes når den sendes.",
        ),
        // The timeline plays when the window comes into view (the builder's waypoint marks it `data-fx-in`, src/app/motion.css).
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-subs" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. Three ways to sell again and again.
const WAYS = (): Item[] => [
  // `PLAN_INTERVALS`, `MAX_PLANS` 5, `MAX_TRIAL_DAYS` 90, `MAX_MIN_CYCLES` 24 (src/lib/subscriptions.ts); the sign-up fee on the option (D911).
  {
    icon: "rotateCcw",
    name: L("A subscription on any product", "Abonnement på hvilket som helst produkt"),
    line: L(
      "Weekly, monthly or yearly, up to 5 options a product, with a free trial of up to 90 days, a sign-up fee or a minimum term.",
      "Ukentlig, månedlig eller årlig, opptil 5 valg per produkt, med gratis prøveperiode på opptil 90 dager, et oppstartsgebyr eller en bindingstid.",
    ),
  },
  // D102: a standing list per shopper on the store's delivery day, an order at the cutoff, charged when sent; deliveries skipped or paused
  // (`MAX_PAUSE_PERIODS` 3, the next rounds offered for skipping).
  {
    icon: "package",
    name: L("Subscription boxes", "Abonnementskasser"),
    line: L(
      "Customers keep a list for your delivery day and change it as they like. At the cutoff it becomes an order, charged when you send it.",
      "Kundene har en liste til leveringsdagen din og endrer den som de vil. Ved fristen blir den en ordre, belastet når du sender den.",
    ),
  },
  // Plans (D912, monthly or yearly) and the store's own apps (D922, D923: `access.granted`, `access.changed`, `access.ended`; the
  // `access.list` and `access.get` API).
  {
    icon: "lock",
    name: L("Memberships to your own app", "Medlemskap til din egen app"),
    line: L(
      "Sell monthly or yearly plans. Your app hears at once when someone's access starts, changes or ends.",
      "Selg månedlige eller årlige planer. Appen din får vite med en gang når noens tilgang starter, endres eller slutter.",
    ),
  },
];

const ways = () =>
  k.list({
    title: L(`Three ways to sell again. ${quiet("Each one on its own rhythm.")}`, `Tre måter å selge igjen. ${quiet("Hver i sin egen takt.")}`),
    under: [
      { text: L("A subscription is a product in your store.", "Et abonnement er et produkt i butikken din."), bold: true },
      { text: L(" It sits in the same cart and checkout as everything else you sell.", " Det ligger i den samme handlekurven og kassen som alt annet du selger.") },
    ],
    items: WAYS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. The subscriber in charge, and the owner's numbers. A raised band.
const CHARGE = (): Item[] => [
  // `allowedChanges()` (src/server/subscriptions.ts): cancel, take a cancellation back, pause, skip, unpause, change contents, from
  // `/subscription/{token}` with no account; a cancellation ends at the period's or commitment's end.
  {
    icon: "calendar",
    name: L("Pause, skip or cancel", "Pause, hopp over eller avslutt"),
    line: L("From their own page, with no account needed. A cancellation ends when the paid period does.", "Fra sin egen side, uten konto. En oppsigelse gjelder fra den betalte perioden er over."),
  },
  // `reminderDue()`: 3 days before a trial ends, 7 days before a renewal of a month or longer, none for weekly.
  {
    icon: "bell",
    name: L("A reminder first", "En påminnelse først"),
    line: L("3 days before a trial ends, and 7 days before a monthly or yearly renewal.", "3 dager før en prøveperiode slutter, og 7 dager før en månedlig eller årlig fornyelse."),
  },
  // Renewals through Stripe Connect, the store's own account (src/server/connect.ts).
  {
    icon: "creditCard",
    name: L("Paid to your account", "Betalt til din konto"),
    line: L("Each renewal is charged to the saved card through your own Stripe account.", "Hver fornyelse belastes det lagrede kortet gjennom din egen Stripe-konto."),
  },
  // D152: the analytics Subscriptions page (monthly recurring revenue, cancellations, failed renewals).
  {
    icon: "activity",
    name: L("What comes in", "Hva som kommer inn"),
    line: L("Monthly recurring revenue, cancellations and failed renewals, on one page.", "Månedlige faste inntekter, oppsigelser og mislykkede fornyelser, på én side."),
    href: "/analytics",
    link: L("See analytics", "Se analyse"),
  },
];

const charge = () =>
  k.band({
    title: L(`They stay in charge. ${quiet("You keep the customer.")}`, `De bestemmer selv. ${quiet("Du beholder kunden.")}`),
    under: [
      { text: L("A customer who can pause is a customer who stays.", "En kunde som kan ta pause, er en kunde som blir."), bold: true },
      { text: L(" Nothing is charged without a reminder they can act on.", " Ingenting belastes uten en påminnelse de kan handle på.") },
    ],
    facts: CHARGE(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: a new subscriber or a cancellation starting a flow (`subscription.started`, `subscription.cancelled`,
// src/lib/flow-triggers.ts); the support chat pausing a subscription once the customer presses Confirm (support-desk.test.ts, docs/support.md).
// The AI manager: `list_subscriptions` and `subscription_boxes` (src/lib/owner-tools.ts).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("A new subscriber or a cancellation can start a flow: a welcome, or a way back.", "En ny abonnent eller en oppsigelse kan starte en flyt: en velkomst, eller en vei tilbake."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
      {
        icon: "headphones",
        name: L("Support desk", "Kundestøtte"),
        line: L("A customer asks the chat to pause, and it does once they press Confirm.", "En kunde ber chatten om en pause, og den gjør det når kunden trykker Bekreft."),
        href: "/support-desk",
        link: L("See the support desk", "Se kundestøtten"),
      },
    ],
    ai: L("Ask how your subscriptions are doing, or what goes in this week's boxes.", "Spør hvordan det går med abonnementene, eller hva som skal i ukens kasser."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: Stripe only ("what only Stripe does (subscriptions, deposits, hosts, boxes, pay links) stays Stripe's", docs/rules/admin/commerce.md, Payment providers), a subscription or a box (D911, D102), a
// code on every renewal (the discount editor: "Keep the discount on every renewal of a subscription", discounts.en.ts), and plans (D912).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Do I need Stripe?", "Trenger jeg Stripe?"),
        a: [
          { text: L("Yes, for subscriptions.", "Ja, for abonnementer."), bold: true },
          { text: L(" Renewals go through Stripe, as boxes and deposits do. Your other orders can still be paid with Mollie.", " Fornyelser går gjennom Stripe, det samme gjør kasser og depositum. De andre ordrene kan fortsatt betales med Mollie.") },
        ],
      },
      {
        q: L("A subscription or a box: which do I need?", "Abonnement eller kasse: hva trenger jeg?"),
        a: [
          { text: L("A subscription renews one product on its own rhythm.", "Et abonnement fornyer ett produkt i sin egen takt."), bold: true },
          { text: L(" A box is a list the customer changes as they like, delivered on your delivery day.", " En kasse er en liste kunden endrer som de vil, levert på leveringsdagen din.") },
        ],
      },
      {
        q: L("Can a discount last for every renewal?", "Kan en rabatt gjelde ved hver fornyelse?"),
        a: [
          { text: L("Yes, if you choose.", "Ja, om du vil."), bold: true },
          { text: L(" Otherwise it only lowers the first payment. ", " Ellers senker den bare den første betalingen. ") },
          { text: L("See discounts and offers", "Se rabatter og tilbud"), href: "/discounts" },
        ],
      },
      {
        q: L("Can I sell access to something I've built?", "Kan jeg selge tilgang til noe jeg har laget?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" A plan tells your app when access starts, changes or ends, and your app can ask who has access.", " En plan forteller appen din når tilgangen starter, endres eller slutter, og appen kan spørre hvem som har tilgang.") },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Start with one product. ${quiet("Let it renew.")}`, `Start med ett produkt. ${quiet("La det fornye seg.")}`),
    lead: [{ text: L("Add a subscription option to something you already sell.", "Legg til et abonnementsvalg på noe du allerede selger."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the box's timeline, once the window is in view (`[data-fx-in]`): the list's lines arrive,
// the cutoff bar fills, then the order is made. Never with reduced motion.
const P = ".kf-subs [data-fx-in] .content-start>";
const OWN = [
  `@keyframes kf-in{from{opacity:0;transform:translateY(6px)}}@keyframes kf-fill{from{transform:scaleX(0)}}`,
  `@media (prefers-reduced-motion:no-preference){${P}:nth-child(2) li,${P}:nth-child(4) li{animation:kf-in .5s cubic-bezier(.2,.7,.2,1) both}`,
  [1, 2, 3, 4].map((n) => `${P}:nth-child(2) li:nth-child(${n}){animation-delay:${(0.3 + n * 0.25).toFixed(2)}s}`).join(""),
  `${P}:nth-child(3) .h-full{transform-origin:0 50%;animation:kf-fill 2s cubic-bezier(.45,0,.3,1) 1.6s both}`,
  [1, 2, 3].map((n) => `${P}:nth-child(4) li:nth-child(${n}){animation-delay:${(3.6 + n * 0.3).toFixed(1)}s}`).join("") + "}",
];

function build() {
  return inkPageDoc({
    title: L("Subscriptions", "Abonnementer"),
    slug: "selling-subscriptions",
    seo: {
      title: L("Subscriptions, boxes and memberships | Kaizena Flow", "Abonnementer, kasser og medlemskap | Kaizena Flow"),
      description: L(
        "Sell subscriptions on any product, weekly boxes and memberships. Customers pause, skip or cancel themselves. 14 days free.",
        "Selg abonnement på alle produkter, ukentlige kasser og medlemskap. Kundene tar pause, hopper over eller avslutter selv. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), ways(), charge(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const sellingSubscriptionsPage = () => k.bilingual(build);

inkChecks("selling-subscriptions", sellingSubscriptionsPage);

it("plays the box's timeline only in view, and links only to the site's final addresses", () => {
  const page = JSON.stringify(sellingSubscriptionsPage());
  expect(page).toContain('"trigger":"view"');
  expect(sellingSubscriptionsPage().css).toContain("prefers-reduced-motion:no-preference");
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/analytics", "/discounts", "/email-automation", "/support-desk", "/pricing"]) expect(page).toContain(`"href":"${href}"`);
});
