// Appointments (`/selling-appointments`, *Appointments* in the header's Sell column), made again in ink on 9 December 2026 from the site map
// (docs/site-pages/site-map.md, *The pages*): staff and their hours, services, classes, deposits and reminders.
//
// What changed: the live page was the feature pages' sand template and repeated the stays page's payments block nearly word for word; that
// block is written once now (`bookingPayments()`, sell-parts.ts) and framed here for the appointment, where customers may also move a
// booking. Its signature touch: a salon's day in two columns, one per person, where a time is held while the customer pays (a dashed
// outline) and then booked (solid, in the window's accent), with the confirmation and the reminder arriving under it; it plays once as the
// window comes into view (never with reduced motion; the page reads fully without it). Every line is built today; its source is beside it.
// Held back: nothing the site map asks for is missing.
import { expect, it } from "vitest";

import { INDIGO } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { bookingPayments, readyRun, startLink } from "./sell-parts";

const k = inkSite("selling-appointments");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Appointments and classes (D65, D67), staff with hours (src/lib/opening-hours.ts), deposits (D66), reminders
// (`booking_reminder_hours`).
const hero = () =>
  k.hero({
    title: L(`Sell your time. ${quiet("Your calendar fills itself.")}`, `Selg tiden din. ${quiet("Kalenderen fyller seg selv.")}`),
    lead: [
      { text: L("Haircuts, treatments, lessons and classes, booked online with your staff.", "Klipp, behandlinger, timer og kurs, booket på nett hos de ansatte."), bold: true },
      { text: L(" Take a deposit if you like, and the reminders go out on their own.", " Ta depositum om du vil, og påminnelsene går ut av seg selv.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: a salon's Thursday, one column per person (*Staff and hours*). The 11:00 is held under a lock while Ida pays the
// deposit (`hold_booking`, docs/rules/admin/commerce.md, Bookings), then booked; the confirmation carries a calendar file and the reminder
// goes before the appointment (`booking_reminder_hours`). The menu is the admin's (*Kalender*, *Ansatte og åpningstider*,
// src/lib/admin-messages/nav.nb.ts). The names and times are an illustration (D916); the held time's outline is the page's CSS.
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Calendar", "Kalender"),
        side: [L("Calendar", "Kalender"), L("Staff and hours", "Ansatte og åpningstider"), L("Orders", "Ordrer"), L("Customers", "Kunder")],
        parts: [
          { kind: "title", title: L("Thursday", "Torsdag"), aside: L("Booked online", "Booket på nett"), asideTone: "accent", asidePill: true },
          // One column per person (a board's cards cannot be translated: their keys run past the translation's 120 characters, so the columns
          // are two lists side by side).
          {
            kind: "rows",
            icon: "user",
            title: "Maja",
            half: true,
            boxed: true,
            items: [
              { text: L("09:00 Colour · Sofie", "09.00 Farge · Sofie"), tone: "neutral" },
              { text: L("11:00 Cut and wash · Ida", "11.00 Klipp og vask · Ida"), tone: "accent" },
              { text: L("13:30 Highlights · Nora", "13.30 Striper · Nora"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "user",
            title: "Jonas",
            half: true,
            boxed: true,
            items: [
              { text: L("10:00 Cut · Emil", "10.00 Klipp · Emil"), tone: "neutral" },
              { text: L("12:00 Beard trim · Ola", "12.00 Skjeggstuss · Ola"), tone: "neutral" },
              { text: L("14:00 Cut and wash · Lars", "14.00 Klipp og vask · Lars"), tone: "neutral" },
            ],
          },
          {
            kind: "rows",
            icon: "calendarDays",
            title: L("Ida's booking", "Idas bestilling"),
            items: [
              { text: L("11:00 held while Ida pays the deposit", "11.00 holdt av mens Ida betaler depositum"), tone: "accent" },
              { text: L("Paid: booked, with a calendar file for her", "Betalt: booket, med en kalenderfil til henne"), tone: "accent" },
              { text: L("A reminder before she comes", "En påminnelse før hun kommer"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A salon's Thursday in Kaizena Flow, one column for each hairdresser: a time at 11:00 held while the customer pays her deposit, then booked, with a calendar file for her and a reminder before she comes.",
          "En salongs torsdag i Kaizena Flow, én kolonne for hver frisør: en time klokka 11 holdt av mens kunden betaler depositum, så booket, med en kalenderfil til henne og en påminnelse før hun kommer.",
        ),
        // The booking plays when the window comes into view (the builder's waypoint marks it `data-fx-in`, src/app/motion.css).
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-salon" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What an appointment can be.
const ITEMS = (): Item[] => [
  // Opening hours per person with exceptions for seasons and dates (src/lib/opening-hours.ts, `staff_hours`).
  {
    icon: "users",
    name: L("Staff and their hours", "Ansatte og åpningstidene deres"),
    line: L("Each person's own opening hours, with exceptions for seasons and single dates.", "Hver persons egne åpningstider, med unntak for sesonger og enkeltdatoer."),
  },
  // `appointment_settings`: a length of 5 to 720 minutes, buffers, the step between start times, minimum notice, up to 730 days ahead.
  {
    icon: "clock",
    name: L("Length, breaks and notice", "Lengde, pauser og varsel"),
    line: L(
      "From 5 minutes to 12 hours, with time between bookings, the notice you need, and booking up to two years ahead.",
      "Fra 5 minutter til 12 timer, med tid mellom bestillingene, varselet du trenger, og booking opptil to år fram.",
    ),
  },
  // D67: classes by seats; the picker shows the seats left (`seatsLeft`, appointment-picker) and a full class cannot be booked.
  {
    icon: "usersRound",
    name: L("Classes with seats", "Kurs med plasser"),
    line: L("Customers see how many seats are left, and a full class can't be booked.", "Kundene ser hvor mange plasser som er igjen, og et fullt kurs kan ikke bookes."),
  },
  // `hold_booking` under a lock: a time is held while the customer pays, so it is never booked twice.
  {
    icon: "shieldCheck",
    name: L("Never booked twice", "Aldri booket to ganger"),
    line: L("A time is held while the customer pays, so two people can't take the same one.", "En time holdes av mens kunden betaler, så to personer kan ikke ta den samme."),
  },
  // The confirmation with a calendar file (`bookings.sequence` carried by it), the reminder (`booking_reminder_hours`), staff notices (D238).
  {
    icon: "bell",
    name: L("Reminders and notices", "Påminnelser og varsler"),
    line: L("A confirmation with a calendar file, a reminder before they come, and a notice to your team.", "En bekreftelse med kalenderfil, en påminnelse før de kommer, og et varsel til teamet ditt."),
  },
  // D65: an appointment is a product in the store, in the same cart and checkout as everything else.
  {
    icon: "shoppingBag",
    name: L("Products in the same checkout", "Produkter i samme kasse"),
    line: L("An appointment is a product in your store, so the shampoo goes in the same cart as the haircut.", "En timeavtale er et produkt i butikken din, så sjampoen havner i samme handlekurv som klippen."),
  },
];

const items = () =>
  k.list({
    title: L(`Your day, in order. ${quiet("Nobody booked twice.")}`, `Dagen din, i orden. ${quiet("Ingen booket to ganger.")}`),
    under: [
      { text: L("Customers pick the service, the person and the time.", "Kundene velger tjenesten, personen og tiden."), bold: true },
      { text: L(" Your calendar shows the week, and you mark a no-show from it.", " Kalenderen viser uken, og du markerer en uteblivelse rett fra den.") },
    ],
    items: ITEMS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Paying and cancelling: the block both booking pages share (sell-parts.ts), framed for the appointment; customers may also move one
// (`move_booking()`, docs/rules/admin/commerce.md, Bookings).
const payments = () =>
  bookingPayments(k, {
    title: L(`Paid before they come. ${quiet("Or when they do.")}`, `Betalt før de kommer. ${quiet("Eller når de gjør det.")}`),
    lead: L("All at booking, a deposit, or everything at the appointment.", "Alt ved bestilling, et depositum, eller alt ved timen."),
    at: { en: "at the appointment", nb: "ved timen" },
    moves: true,
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: a booking on the customer's timeline (`booking_made`, src/lib/customer-timeline.ts); a booking paid online is a paid order,
// which can start a flow (`order.paid`, src/lib/flow-triggers.ts). The AI manager: `list_bookings`, `booking_resources`, and
// `cancel_booking`, which waits for the owner's yes (src/lib/owner-tools.ts).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("Each booking is on the customer's timeline, beside their orders and messages.", "Hver bestilling ligger på kundens tidslinje, ved siden av ordrene og meldingene."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
      {
        icon: "mail",
        name: L("Email marketing", "E-postmarkedsføring"),
        line: L("A booking paid online can start a flow of emails, as any paid order can.", "En booking betalt på nett kan starte en flyt av e-poster, slik alle betalte ordrer kan."),
        href: "/email-automation",
        link: L("See email marketing", "Se e-postmarkedsføring"),
      },
    ],
    ai: L("Ask what's booked today or who is free on Friday. A cancellation it prepares waits for your yes.", "Spør hva som er booket i dag eller hvem som er ledig fredag. En avbestilling den gjør klar, venter på ditt ja."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: moving (`selfServiceOpen()`; the editor: "Later, they contact you."), no-shows (`markNoShow()`, the fee less the deposit),
// and stays and rentals (D69).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Can customers move their own booking?", "Kan kundene flytte bestillingen selv?"),
        a: [
          { text: L("Yes, until the hours before that you set.", "Ja, fram til timene før som du setter."), bold: true },
          { text: L(" After that, they contact you.", " Etter det tar de kontakt med deg.") },
        ],
      },
      {
        q: L("What about no-shows?", "Hva med dem som ikke møter?"),
        a: [
          { text: L("Mark them from the calendar.", "Marker dem i kalenderen."), bold: true },
          { text: L(" With a deposit, the no-show fee is charged to the card they saved, less the deposit already paid.", " Med depositum belastes gebyret kortet de lagret, minus depositumet som alt er betalt.") },
        ],
      },
      {
        q: L("Can I rent out rooms or equipment too?", "Kan jeg leie ut rom eller utstyr også?"),
        a: [
          { text: L("Yes, by the night, the day or the hour.", "Ja, per natt, dag eller time."), bold: true },
          { text: L(" Cabins, rooms, bikes or kayaks, in the same store. ", " Hytter, rom, sykler eller kajakker, i den samme butikken. ") },
          { text: L("See stays and rentals", "Se opphold og utleie"), href: "/selling-bookings" },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Let them book you. ${quiet("Even while you sleep.")}`, `La dem booke deg. ${quiet("Også mens du sover.")}`),
    lead: [{ text: L("Add a service, how long it takes and who does it.", "Legg inn en tjeneste, hvor lang tid den tar og hvem som utfører den."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the salon's day. Ida's 11:00 in Maja's column is booked (an outline in the window's accent); as
// the window comes into view it is first held (dashed) while the lines under it arrive. Never with reduced motion.
const T = ".kf-salon .content-start>:nth-child(2) li:nth-child(2)";
const R = ".kf-salon [data-fx-in] .content-start>:nth-child(4) li";
const OWN = [
  `${T}{outline:1px solid ${INDIGO};outline-offset:-1px;border-radius:6px;padding-inline:8px}`,
  `@keyframes kf-hold{0%,70%{outline-style:dashed}}@keyframes kf-in{from{opacity:0;transform:translateY(6px)}}`,
  `@media (prefers-reduced-motion:no-preference){.kf-salon [data-fx-in] .content-start>:nth-child(2) li:nth-child(2){animation:kf-hold 2.4s linear .4s both}`,
  `${R}{animation:kf-in .5s cubic-bezier(.2,.7,.2,1) .8s both}${R}:nth-child(2){animation-delay:2.3s}${R}:nth-child(3){animation-delay:3s}}`,
];

function build() {
  return inkPageDoc({
    title: L("Appointments", "Timeavtaler"),
    slug: "selling-appointments",
    seo: {
      title: L("Appointments and classes booked online | Kaizena Flow", "Timeavtaler og kurs booket på nett | Kaizena Flow"),
      description: L(
        "Sell appointments and classes with your staff's own hours, deposits, reminders and a calendar that is never booked twice. 14 days free.",
        "Selg timeavtaler og kurs med de ansattes egne åpningstider, depositum, påminnelser og en kalender som aldri bookes dobbelt. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), items(), payments(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const sellingAppointmentsPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title), Maja and Jonas (names) read the same in Norwegian.
inkChecks("selling-appointments", sellingAppointmentsPage, { sameInNb: 3 });

it("holds a time while the customer pays, and shares the payments block with stays", () => {
  const page = JSON.stringify(sellingAppointmentsPage());
  expect(page).toContain('"title":"Maja"');
  expect(page).toContain("cancel or move it");
  expect(page).toContain('"trigger":"view"');
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/selling-bookings", "/crm", "/email-automation", "/pricing"]) expect(page).toContain(`"href":"${href}"`);
});
