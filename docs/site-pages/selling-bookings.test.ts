// Stays and rentals (`/selling-bookings`, renamed *Stays and rentals* in the header's Sell column), made again in ink on 9 December 2026
// from the site map (docs/site-pages/site-map.md, *The pages*): nights, seasons, cleaning fees, the calendar shared with Airbnb, hosts.
//
// What changed: the live page was the feature pages' sand template and repeated the appointments page's payments block nearly word for
// word; that block is written once now (`bookingPayments()`, sell-parts.ts) and framed here for check-in. Its signature touch: a month's
// calendar for one cabin, the nights tinted by the seasons that price them (weekends lighter, the winter break deeper, in the AI
// manager's Indigo only as a tint) and the booked nights closed, from Airbnb and from the store's own site; the month fills in and then
// the booked nights close as the window comes into view (never with reduced motion; the page reads fully without it). Every line is built
// today; its source is beside it. Held back: nothing the site map asks for is missing.
import { expect, it } from "vitest";

import { INDIGO, MIST, SEAM, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet, type Item } from "./ink-rows";
import { bookingPayments, readyRun, startLink } from "./sell-parts";

const k = inkSite("selling-bookings");
const { L } = k;

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. The hero. Stays by the night, rentals by the day, half day or hour (D69); seasons (D70, `bookingPrice()`); calendars read from other
// sites (D68, `calendar_feeds`, src/server/calendar-sync.ts).
const hero = () =>
  k.hero({
    title: L(`Rent it out. ${quiet("Night by night, season by season.")}`, `Lei det ut. ${quiet("Natt for natt, sesong for sesong.")}`),
    lead: [
      { text: L("Cabins and rooms by the night, bikes and kayaks by the day or the hour.", "Hytter og rom per natt, sykler og kajakker per dag eller time."), bold: true },
      { text: L(" Seasons set the price, and your calendar stays in step with Airbnb and Booking.com.", " Sesongene setter prisen, og kalenderen holder takt med Airbnb og Booking.com.") },
    ],
    link: startLink(k),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. The signature touch: one cabin's February (2027, which starts on a Monday: four whole weeks, the app preview's calendar, D916). Seasons
// change a night's price by a percentage on dates that come back each year or on chosen weekdays, and overlapping ones multiply
// (`datePrice()`, src/lib/booking-prices.ts); a cleaning fee is the product's `booking_fee`, once per booking. Nights booked on Airbnb come in
// as blocks from its iCal calendar (D68, `resource_blocks`); the store's own bookings are held under a lock (`hold_booking`). The menu is the
// admin's (*Rooms and items*, *Rom og gjenstander*, src/lib/admin-messages/nav.nb.ts). The cells' tints and numbers are the page's CSS.
/** The booked nights, as the calendar's cells (0 is Monday 1 February): Airbnb's Friday to Sunday, and four nights booked on the site. */
const BOOKED = [4, 5, 6, 21, 22, 23, 24];

const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Rooms and items", "Rom og gjenstander"),
        side: [L("Rooms and items", "Rom og gjenstander"), L("Calendar", "Kalender"), L("Stays and rentals", "Opphold og utleie"), L("Hosts", "Verter")],
        parts: [
          { kind: "title", title: L("Fjord cabin · February", "Fjordhytta · februar"), aside: L("In step with Airbnb", "I takt med Airbnb"), asideTone: "accent", asidePill: true },
          { kind: "heatmap", weeks: 4, on: BOOKED, half: true, boxed: true },
          {
            kind: "rows",
            icon: "sun",
            title: L("Seasons and fees", "Sesonger og gebyrer"),
            half: true,
            boxed: true,
            items: [
              { text: L("Winter break · +30 %", "Vinterferie · +30 %"), tone: "accent" },
              { text: L("Friday and Saturday · +15 %", "Fredag og lørdag · +15 %"), tone: "accent" },
              { text: L("Cleaning fee · each booking", "Vaskegebyr · hver bestilling"), tone: "neutral" },
              { text: L("Airbnb · 3 nights closed here", "Airbnb · 3 netter stengt her"), tone: "neutral" },
              { text: L("Your site · 4 nights booked", "Nettstedet ditt · 4 netter bestilt"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "One cabin's February in Kaizena Flow: the nights tinted by season, weekends and the winter break priced higher, three nights closed by a booking on Airbnb and four booked on the store's own site, and a cleaning fee on each booking.",
          "Februar for én hytte i Kaizena Flow: nettene farget etter sesong, helger og vinterferien priset høyere, tre netter stengt av en bestilling på Airbnb og fire bestilt på butikkens eget nettsted, og et vaskegebyr på hver bestilling.",
        ),
        // The month fills in when the window comes into view (the builder's waypoint marks it `data-fx-in`, src/app/motion.css).
        extra: { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } },
      }),
    ],
    { className: "kf-stays" },
  );

// ---------------------------------------------------------------------------------------------------------------------------------
// 3. What a stay or a rental can be.
const ITEMS = (): Item[] => [
  // D69; check-in 15:00 and check-out 11:00 by default, the fewest and most nights (`minNights` 1, `maxNights` 28); capacity counted at the
  // busiest moment (`peakBusy()`, `commerce.resource_peak()`) and held under a lock, so a room is never booked twice.
  {
    icon: "house",
    name: L("Stays by the night", "Opphold per natt"),
    line: L(
      "Check-in and check-out times, the fewest and most nights, and every room counted so it's never booked twice.",
      "Tider for innsjekking og utsjekking, færrest og flest netter, og hvert rom telt så det aldri bookes to ganger.",
    ),
  },
  // D69: by the day, the half day or the hour, as many at once as the resource's capacity.
  {
    icon: "bike",
    name: L("Rentals by the day or hour", "Utleie per dag eller time"),
    line: L("Bikes, kayaks or a meeting room, by the day, the half day or the hour, as many at once as you have.", "Sykler, kajakker eller et møterom, per dag, halv dag eller time, så mange samtidig som du har."),
  },
  // D70: seasons from −90 to +500 percent, at most 20, on dates each year and chosen weekdays; `booking_fee` once per booking.
  {
    icon: "sun",
    name: L("Seasons and fees", "Sesonger og gebyrer"),
    line: L(
      "Raise or lower the price by a percentage on dates that come back each year or on chosen weekdays, and add a cleaning fee to each booking.",
      "Hev eller senk prisen med en prosent på datoer som kommer igjen hvert år eller på valgte ukedager, og legg et vaskegebyr på hver bestilling.",
    ),
  },
  // D68: other sites' iCal calendars read every 15 minutes (`SYNC_MINUTES`, src/server/calendar-sync.ts); each room's or item's own
  // calendar at `/api/calendar/{token}.ics`, whole days marked Booked or Blocked.
  {
    icon: "calendarDays",
    name: L("One calendar for every channel", "Én kalender for alle kanaler"),
    line: L(
      "Airbnb's and Booking.com's calendars are read every 15 minutes, and each room has a calendar address of its own for them to read back.",
      "Kalenderne fra Airbnb og Booking.com leses hvert 15. minutt, og hvert rom har en egen kalenderadresse de kan lese tilbake.",
    ),
  },
  // D71: hosts paid through their own Stripe accounts, the store's commission taken, each seeing only their own listings; the DAC7 report.
  {
    icon: "users",
    name: L("Other people's places", "Andres steder"),
    line: L(
      "Let hosts list their own stays in your store. They're paid to their own Stripe accounts, you keep your commission, and the DAC7 report is ready.",
      "La verter legge ut egne opphold i butikken din. De får betalt til egne Stripe-kontoer, du beholder provisjonen, og DAC7-rapporten er klar.",
    ),
  },
  // D65: the VAT category `accommodation` (the product editor's default for a stay), the country's reduced rate where it has one.
  {
    icon: "percent",
    name: L("The VAT for a stay", "Mva. for et opphold"),
    line: L("A stay takes the country's lower rate for accommodation, where it has one.", "Et opphold får landets lavere sats for overnatting, der det har en."),
  },
];

const items = () =>
  k.list({
    title: L(`Every night counted. ${quiet("Never booked twice.")}`, `Hver natt telt. ${quiet("Aldri booket to ganger.")}`),
    under: [
      { text: L("A stay or a rental is a product in your store.", "Et opphold eller en utleie er et produkt i butikken din."), bold: true },
      { text: L(" Guests pick their dates, see the whole price and pay in the same checkout as everything else.", " Gjestene velger datoer, ser hele prisen og betaler i den samme kassen som alt annet.") },
    ],
    items: ITEMS(),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Paying and cancelling: the block both booking pages share (sell-parts.ts), framed for check-in; stays and rentals are cancelled, never
// moved (docs/rules/admin/commerce.md, Bookings).
const payments = () =>
  bookingPayments(k, {
    title: L(`Paid your way. ${quiet("Cancelled by your rule.")}`, `Betalt slik du vil. ${quiet("Avbestilt etter din regel.")}`),
    lead: L("All at booking, a deposit, or everything at check-in.", "Alt ved bestilling, et depositum, eller alt ved innsjekking."),
    at: { en: "at check-in", nb: "ved innsjekking" },
    moves: false,
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 5. Works with: a booking on the guest's timeline (`booking_made`, src/lib/customer-timeline.ts); an order becoming a task (docs/projects.md
// P8.3a). The AI manager: `list_bookings` and `booking_resources` (src/lib/owner-tools.ts).
const works = () =>
  k.worksWith({
    pairs: [
      {
        icon: "users",
        name: L("Customers and CRM", "Kunder og CRM"),
        line: L("Each booking is on the guest's timeline, beside their orders and messages.", "Hver bestilling ligger på gjestens tidslinje, ved siden av ordrene og meldingene."),
        href: "/crm",
        link: L("See customers and CRM", "Se kunder og CRM"),
      },
      {
        icon: "listChecks",
        name: L("Projects", "Prosjekter"),
        line: L("A booking's order becomes a task with one press, such as cleaning before the next guest.", "Ordren for en bestilling blir en oppgave med ett trykk, som vask før neste gjest."),
        href: "/projects",
        link: L("See Projects", "Se Prosjekter"),
      },
    ],
    ai: L("Ask what's booked this weekend or which room is free, and it reads your calendar for you.", "Spør hva som er booket i helgen eller hvilket rom som er ledig, så leser den kalenderen for deg."),
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. Questions: the calendars (D68, `SYNC_MINUTES` 15), changing dates (cancelled, never moved; `selfServiceOpen()`), appointments (D66).
const questions = () =>
  k.questions({
    items: [
      {
        q: L("Does it work with Airbnb and Booking.com?", "Fungerer det med Airbnb og Booking.com?"),
        a: [
          { text: L("Yes, through their calendars.", "Ja, gjennom kalenderne deres."), bold: true },
          { text: L(" Nights booked there close here within 15 minutes, and they can read yours from its own address.", " Netter som bookes der, stenges her innen 15 minutter, og de kan lese din fra sin egen adresse.") },
        ],
      },
      {
        q: L("Can guests change their dates?", "Kan gjestene endre datoene?"),
        a: [
          { text: L("They cancel and book again.", "De avbestiller og booker på nytt."), bold: true },
          { text: L(" A stay or a rental is cancelled, never moved, until the hours before that you set.", " Et opphold eller en utleie avbestilles, flyttes aldri, fram til timene før som du setter.") },
        ],
      },
      {
        q: L("Can I sell appointments too?", "Kan jeg selge timeavtaler også?"),
        a: [
          { text: L("Yes, in the same store and checkout.", "Ja, i den samme butikken og kassen."), bold: true },
          { text: L(" Appointments are booked by the time slot, with your staff and their hours. ", " Timeavtaler bookes per tidspunkt, med de ansatte og åpningstidene deres. ") },
          { text: L("See appointments", "Se timeavtaler"), href: "/selling-appointments" },
        ],
      },
    ],
  });

// ---------------------------------------------------------------------------------------------------------------------------------
// 7. The end, and the plans (the kit's default link).
const end = () =>
  k.end({
    title: L(`Open your calendar. ${quiet("Let the nights fill.")}`, `Åpne kalenderen. ${quiet("La nettene fylles.")}`),
    lead: [{ text: L("Add your cabin, room or kayak with its seasons and fees.", "Legg inn hytta, rommet eller kajakken med sesonger og gebyrer."), bold: true }, readyRun(k)],
  });

// The page's own CSS: the look (inkCss), then the month. Each cell numbered (a counter), the weekend nights a light tint of Indigo, the
// winter break's week a deeper one, the booked nights closed: empty, outlined, their numbers struck. When the window comes into view the
// weeks fill in, then the booked nights close. Never with reduced motion.
const G = ".kf-stays .grid-cols-7>span";
const V = ".kf-stays [data-fx-in] .grid-cols-7>span";
const OWN = [
  `.kf-stays .grid-cols-7{counter-reset:d}${G}{counter-increment:d;display:flex;align-items:center;justify-content:center;font:500 12px Inter,ui-sans-serif,system-ui,sans-serif;color:${MIST}}${G}::after{content:counter(d)}`,
  `${G}:is(:nth-child(7n+5),:nth-child(7n+6)){background:color-mix(in srgb,${INDIGO} 18%,transparent)!important}${G}:nth-child(n+22){background:color-mix(in srgb,${INDIGO} 34%,transparent)!important}`,
  `${G}[style*="--accent"]{background:transparent!important;box-shadow:inset 0 0 0 1px ${SEAM};color:${STONE};text-decoration:line-through}`,
  `@keyframes kf-in{from{opacity:0;transform:translateY(4px)}}@keyframes kf-shut{from{opacity:0;transform:scale(.7)}}`,
  `@media (prefers-reduced-motion:no-preference){${V}{animation:kf-in .45s ease both}${V}:nth-child(n+8){animation-delay:.12s}${V}:nth-child(n+15){animation-delay:.24s}${V}:nth-child(n+22){animation-delay:.36s}`,
  `${V}[style*="--accent"]{animation:kf-shut .5s cubic-bezier(.2,.7,.2,1) 1.2s both}}`,
];

function build() {
  return inkPageDoc({
    title: L("Stays and rentals", "Opphold og utleie"),
    slug: "selling-bookings",
    seo: {
      title: L("Stays and rentals: book by night or day | Kaizena Flow", "Opphold og utleie: book per natt eller dag | Kaizena Flow"),
      description: L(
        "Rent out cabins, rooms and gear by the night, day or hour, with seasons, cleaning fees and a calendar in step with Airbnb. 14 days free.",
        "Lei ut hytter, rom og utstyr per natt, dag eller time, med sesonger, vaskegebyr og en kalender i takt med Airbnb. 14 dager gratis.",
      ),
    },
    rows: [hero(), stage(), items(), payments(), works(), questions(), end()],
    css: inkCss(...OWN),
  });
}

export const sellingBookingsPage = () => k.bilingual(build);

// Kaizena Flow (the window's side title) reads the same in Norwegian.
inkChecks("selling-bookings", sellingBookingsPage, { sameInNb: 1 });

it("draws the cabin's month with its booked nights, and shares the payments block with appointments", () => {
  const page = JSON.stringify(sellingBookingsPage());
  expect(page).toContain(`"on":${JSON.stringify(BOOKED)}`);
  expect(page).toContain("Free cancelling");
  expect(page).not.toContain("cancel or move it");
  expect(page).not.toContain('"href":"#');
  for (const href of ["/sign-up", "/get-started-fast", "/selling-appointments", "/crm", "/projects", "/pricing"]) expect(page).toContain(`"href":"${href}"`);
});
