// The Christmas calendar (`/christmas-calendar`), made again in ink on 9 December 2026 from the approved site map (docs/site-pages/site-map.md,
// *The pages*: "24 doors, a day price each, nothing early. Linked from Campaigns, not the menu"). The first version (3 December, the sand
// shape of parts.ts) said four looks; the calendar has twelve and three layouts since (D929, D930).
//
// Every line is built; its source is beside it (D928 to D931, docs/rules/admin/website.md *A Christmas calendar*, src/lib/advent.ts,
// src/lib/admin-messages/advent-settings.{en,nb}.ts for the owner's words, src/lib/messages/{en,nb}-advent.ts for the shopper's). Its one
// moment: in the window the doors open one after another up to today's, which waits with its ring, and not one door after it moves (the
// page's CSS, never with reduced motion). The doors are numbered by a CSS counter: the preview's calendar draws plain cells.
//
// Held back: Kaizena Flow's own site has no calendar (a store's page with its shop on only; the platform sells plans, not goods,
// docs/platform-parity.md), so the page says *your store*. The text link is the demo shop's calendar, live since 3 December 2026, in
// Norwegian only (the demo shop has no English market), which the English link says.
import { expect, it } from "vitest";

import { INK, PAPER, STONE } from "./ink";
import { inkChecks } from "./ink-check";
import { inkCss, inkPageDoc, inkSite, quiet } from "./ink-rows";

const k = inkSite("christmas-calendar");
const { L } = k;

/** The demo shop's calendar (published in the demo store, `{slug}.kaizenstore.site`, src/lib/paths.ts). */
const DEMO = "https://demo.kaizenstore.site/no/julekalender";

const hero = () =>
  k.hero({
    title: L(`A door a day until Christmas. ${quiet("Not one early.")}`, `En luke om dagen til jul. ${quiet("Ikke én før tiden.")}`),
    lead: [
      // A store's page or article with its shop on (partFeature() "shop"), exactly 24 doors, each a product or a greeting.
      { text: L("A Christmas calendar on any page of your store.", "En julekalender på hvilken som helst side i butikken din."), bold: true },
      // saveAdventPrices(): a day price is a percentage campaign for the door's day.
      { text: L(" Put a product behind each of 24 doors, each at its own price on its day.", " Legg et produkt bak hver av 24 luker, hvert til sin egen pris på sin dag.") },
    ],
    link: { text: L("Open our demo calendar, in Norwegian", "Åpne demokalenderen vår"), href: DEMO },
  });

// The calendar as a shopper sees it on 9 December: doors 1 to 8 opened, door 9 today's, the rest to come. Its heading is the shopper's
// default (`title`), the door's note `openedOn`, `takenOff`, `doorTomorrow` and `doorLater` (en-advent.ts, nb-advent.ts). The product and
// its percent are an illustration (D916).
const stage = () =>
  k.stage(
    [
      k.win({
        bar: L("Christmas calendar", "Julekalender"),
        parts: [
          { kind: "title", title: L("Open a door every day", "Åpne en luke hver dag"), aside: L("1 to 24 December", "1. til 24. desember"), asideTone: "neutral" },
          { kind: "heatmap", weeks: 4, on: [0, 1, 2, 3, 4, 5, 6, 7] },
          {
            kind: "rows",
            icon: "gift",
            title: L("Door 9 · 9 December", "Luke 9 · 9. desember"),
            half: true,
            boxed: true,
            items: [
              { text: L("Wool scarf, 20 % off on its day", "Ullskjerf, 20 % rabatt på dagen sin"), tone: "accent" },
              { text: L("Today's price is taken off in your cart", "Dagens pris trekkes fra i handlekurven"), tone: "success" },
            ],
          },
          {
            kind: "rows",
            icon: "lock",
            title: L("No peeking", "Ingen tjuvkikking"),
            half: true,
            boxed: true,
            items: [
              { text: L("Door 10, opens tomorrow", "Luke 10, åpner i morgen"), tone: "neutral" },
              { text: L("Door 11, opens in 2 days", "Luke 11, åpner om 2 dager"), tone: "neutral" },
            ],
          },
        ],
        alt: L(
          "A Christmas calendar of 24 numbered doors on 9 December: doors 1 to 8 opened, door 9 waiting to be opened with a wool scarf at 20 % off for the day, and doors 10 to 24 still shut.",
          "En julekalender med 24 nummererte luker 9. desember: luke 1 til 8 er åpnet, luke 9 venter med et ullskjerf til 20 % rabatt for dagen, og luke 10 til 24 er fortsatt lukket.",
        ),
      }),
    ],
    { className: "kf-doors" },
  );

// Setting it up in the builder (advent-settings.en.ts): the doors, the day prices, the first day, the order.
const setup = () =>
  k.list({
    title: L(`Fill the doors once. ${quiet("They open by themselves.")}`, `Fyll lukene én gang. ${quiet("De åpner seg selv.")}`),
    under: [
      // adventAnswer(): door n opens at midnight on day n in the store's time zone.
      { text: L("Each door opens at midnight on its day, in your store's time zone.", "Hver luke åpner ved midnatt på sin dag, i butikkens tidssone."), bold: true },
      { text: L(" There is nothing to do each morning.", " Du har ingenting å gjøre hver morgen.") },
    ],
    items: [
      // `fill`, `fillHint`: "Puts your products behind the empty doors, one each, in your list's order."
      {
        icon: "gift",
        name: L("A product behind each door", "Et produkt bak hver luke"),
        line: L("Pick one for each door, or fill the empty doors with your products in one go.", "Velg ett for hver luke, eller fyll de tomme lukene med produktene dine på én gang."),
      },
      // `pricesHint`: each day price becomes a campaign that runs only on its door's day, so the cart takes it off (saveAdventPrices()).
      {
        icon: "percent",
        name: L("A day price", "En dagspris"),
        line: L("Set a percent off for a door. It runs from midnight to midnight on that door's day, and the cart takes it off.", "Sett en prosentrabatt for en luke. Den gjelder fra midnatt til midnatt på lukens dag, og handlekurven trekker den fra."),
      },
      // `none`: "No product: a Christmas greeting"; one product may sit behind several doors (the demo calendar has that).
      {
        icon: "heart",
        name: L("Or a greeting", "Eller en hilsen"),
        line: L("Any door can hold a Christmas greeting instead, and one product can sit behind several doors.", "Hvilken som helst luke kan ha en julehilsen i stedet, og ett produkt kan ligge bak flere luker."),
      },
      // `start`, `startHint`: empty starts on 1 December each year.
      {
        icon: "calendarDays",
        name: L("Your first day", "Din første dag"),
        line: L("It starts on 1 December each year, or on a day you choose, and the 24 doors follow day by day.", "Den starter 1. desember hvert år, eller på en dag du velger, og de 24 lukene følger dag for dag."),
      },
      // `inOrder`, `inOrderHint`: off, the numbers are mixed as on a real calendar, with a big door 24.
      {
        icon: "star",
        name: L("Mixed, or in order", "Blandet, eller i rekkefølge"),
        line: L("The numbers are mixed as on a real calendar, with a big door 24, or set in number order.", "Numrene er blandet som på en ekte kalender, med en stor luke 24, eller satt i nummerrekkefølge."),
      },
    ],
  });

// No peeking (D928): the page holds the frame and numbers only; /api/shop/advent answers no door after today's by the store's clock.
const peeking = () =>
  k.band({
    title: L(`Tomorrow stays a surprise. ${quiet("For everyone.")}`, `I morgen forblir en overraskelse. ${quiet("For alle.")}`),
    under: [
      { text: L("What is behind a door still to come never leaves our servers.", "Det som ligger bak en luke som ikke har åpnet, forlater aldri serverne våre."), bold: true },
      { text: L(" So nobody finds it early, however they try.", " Så ingen finner det før tiden, uansett hvordan de prøver.") },
    ],
    facts: [
      // adventAnswer() counts by the store's zone, never the shopper's clock.
      { icon: "clock", name: L("Your clock, not theirs", "Din klokke, ikke deres"), line: L("Changing a computer's clock opens nothing.", "Å endre klokken på en datamaskin åpner ingenting.") },
      // peekTomorrow, peekLater: "Door {door} opens tomorrow. No peeking!"
      { icon: "lock", name: L("No peeking", "Ingen tjuvkikking"), line: L("A door still to come says when it opens, and nothing more.", "En luke som ikke har åpnet, sier når den åpner, og ingenting mer.") },
      // The calendar shows a day price only while its campaign runs for that product in the market; dayPriceMinor() in code.
      { icon: "shoppingCart", name: L("The price holds", "Prisen holder"), line: L("A door shows its day price only while the cart charges it.", "En luke viser dagsprisen bare mens handlekurven tar den.") },
      // `kf-advent:*` in the shopper's browser only, never on the server; the API reads and sets no cookie.
      { icon: "user", name: L("No account needed", "Ingen konto trengs"), line: L("The doors a shopper opened are kept in their own browser.", "Lukene en kunde har åpnet, lagres i kundens egen nettleser.") },
    ],
  });

// The looks, layouts and the moment (D929, D930, D928; advent-settings.en.ts `looks`, `layoutHints`, `sound`).
const looks = () =>
  k.list({
    title: L(`Dressed for your store. ${quiet("A little magic behind every door.")}`, `Kledd for butikken din. ${quiet("Litt magi bak hver luke.")}`),
    under: [
      { text: L("Today's door asks to be opened.", "Dagens luke ber om å bli åpnet."), bold: true },
      { text: L(" Then it swings open, sparks fly and the product appears with its day price and Add to cart.", " Så svinger den opp, gnistene flyr og produktet kommer fram med dagsprisen og Legg i handlekurven.") },
    ],
    items: [
      // ADVENT_LOOKS: night, gilded, frost, workshop, hygge, gingerbread, market, riviera, neon, candy, paper, theme.
      {
        icon: "paintbrush",
        name: L("Twelve looks", "Tolv utseender"),
        line: L("From Winter night and Gingerbread to Riviera and Electric, or your own theme's colours.", "Fra Vinternatt og Pepperkake til Riviera og Elektrisk, eller temaets egne farger."),
      },
      // ADVENT_LAYOUTS with layoutHints: all 24 doors at once, today's door in the middle, a row to swipe through.
      {
        icon: "calendar",
        name: L("Three layouts", "Tre oppsett"),
        line: L("All 24 doors at once, today's door in the middle, or a row to swipe through.", "Alle 24 lukene på en gang, dagens luke i midten, eller en rad å sveipe gjennom."),
      },
      // `snow`, `sound`, `soundHint`: the bell stays off until a shopper turns it on; the owner can take it away.
      {
        icon: "snowflake",
        name: L("Snow and a bell", "Snø og en bjelle"),
        line: L("Falling snow if you like, and a bell that stays off until a shopper turns it on.", "Snøfall om du vil, og en bjelle som er av til kunden slår den på."),
      },
      // findToday, ofDoors, nextDoor, endsIn, stayOpen.
      {
        icon: "clock",
        name: L("Come back tomorrow", "Kom tilbake i morgen"),
        line: L("Shoppers find today's door in one tap, see how many they opened and when the next one opens.", "Kundene finner dagens luke med ett trykk, ser hvor mange de har åpnet og når neste åpner."),
      },
      // The doors' names for screen readers (doorOpen, doorToday ...); reduced motion stills the snow, creak, sparks and swing.
      {
        icon: "eye",
        name: L("Calm for those who ask", "Rolig for dem som ber om det"),
        line: L("Every door is named for screen readers, and reduced motion stills every animation.", "Hver luke har et navn for skjermlesere, og redusert bevegelse stanser alle animasjoner."),
      },
      // Shopper words hand-written in en, nb, sv and da; another language's from its AI translation (`ui:advent.*`).
      {
        icon: "globe",
        name: L("In your shoppers' language", "På kundenes språk"),
        line: L("Written by hand in English, Norwegian, Swedish and Danish, and translated for your other languages.", "Skrevet for hånd på engelsk, norsk, svensk og dansk, og oversatt til de andre språkene dine."),
      },
    ],
  });

const works = () =>
  k.worksWith({
    pairs: [
      // saveAdventPrices(): one campaign a door, named "Christmas calendar, door {door}" (`campaignName`), under Campaigns to change or end.
      {
        icon: "tag",
        name: L("Campaigns and ads", "Kampanjer og annonser"),
        line: L("Each door's day price is a campaign of its own, listed with your other sales.", "Hver lukes dagspris er en egen kampanje, oppført sammen med de andre salgene dine."),
        href: "/campaigns",
        link: L("See campaigns and ads", "Se kampanjer og annonser"),
      },
      // D367: a campaign and a code combine as the owner chooses; where they do not, the shopper gets whichever saves more.
      {
        icon: "percent",
        name: L("Discounts and offers", "Rabatter og tilbud"),
        line: L("A door's day price meets your codes as any sale does, and the shopper gets whichever saves more.", "En lukes dagspris møter kodene dine som ethvert salg, og kunden får det som sparer mest."),
        href: "/discounts",
        link: L("See discounts and offers", "Se rabatter og tilbud"),
      },
    ],
    // list_campaigns (src/lib/owner-tools.ts): each campaign's orders and what it has given.
    ai: L(
      "Ask it how the doors did. Each day price is a campaign, with the orders it got and what it gave.",
      "Spør den hvordan lukene gjorde det. Hver dagspris er en kampanje, med bestillingene den fikk og hva den ga.",
    ),
  });

const questions = () =>
  k.questions({
    items: [
      // adventAnswer() answers doors 1 to today only.
      {
        q: L("Can shoppers open a door early?", "Kan kundene åpne en luke før tiden?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" A door opens at midnight on its day, in your store's time zone, and not a moment before.", " En luke åpner ved midnatt på sin dag, i butikkens tidssone, og ikke et øyeblikk før.") },
        ],
      },
      // usualPrice: "This door's day price has ended. It is still yours at the usual price."
      {
        q: L("What happens after a door's day?", "Hva skjer etter lukens dag?"),
        a: [
          { text: L("The door stays open.", "Luken forblir åpen."), bold: true },
          { text: L(" The product is still behind it, at its usual price.", " Produktet ligger fortsatt bak den, til vanlig pris.") },
        ],
      },
      // `none`, the demo calendar (one product behind several doors).
      {
        q: L("Do I need 24 products?", "Trenger jeg 24 produkter?"),
        a: [
          { text: L("No.", "Nei."), bold: true },
          { text: L(" One product can sit behind several doors, and any door can hold a greeting.", " Ett produkt kan ligge bak flere luker, og hvilken som helst luke kan ha en hilsen.") },
        ],
      },
      // `title`, `text`, `wordsHint`: empty shows our words in the shopper's language; ADVENT_PARTS hide (`justDoors`).
      {
        q: L("Can I write my own words?", "Kan jeg skrive mine egne ord?"),
        a: [
          { text: L("Yes.", "Ja."), bold: true },
          { text: L(" Write your own heading and words above the doors, or show just the calendar.", " Skriv din egen overskrift og tekst over lukene, eller vis bare kalenderen.") },
        ],
      },
      // A store's page or article with the online shop on (partFeature() "shop"), from the page builder.
      {
        q: L("Where can I add it?", "Hvor kan jeg legge den til?"),
        a: [
          { text: L("To any page or article of your store.", "På hvilken som helst side eller artikkel i butikken din."), bold: true },
          { text: L(" Add a Christmas calendar in the page builder. Your online shop needs to be on.", " Legg til en julekalender i sidebyggeren. Nettbutikken din må være slått på.") },
        ],
      },
    ],
  });

const end = () =>
  k.end({
    title: L("Open the first door.", "Åpne den første luken."),
    lead: [
      { text: L("Pick the products and the day prices, then publish.", "Velg produktene og dagsprisene, og publiser."), bold: true },
      { text: L(" The doors open by themselves until Christmas Eve.", " Lukene åpner seg selv fram til julaften.") },
    ],
  });

// The page's own CSS. The preview's calendar is 4 weeks of 7 plain cells: shown as 24 numbered doors in rows of six (a counter numbers
// them; cells 25 to 28 are hidden). Doors 1 to 8 are opened (the accent), door 9 is today's with a ring, and 10 to 24 wait, dimmed. With
// motion, doors 1 to 9 open one after another, once; nothing after today's moves.
const DOORS = ".kf-doors .content-start>:nth-child(2)>div";
const OPEN = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const PAGE_CSS = inkCss(
  `${DOORS}{grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:8px!important;counter-reset:door}`,
  `${DOORS}>span{display:flex;align-items:flex-end;aspect-ratio:3/2;padding:6px 8px;border-radius:8px!important;counter-increment:door;font-size:13px;font-weight:600;line-height:1;color:${STONE}}`,
  `@media (max-width:640px){${DOORS}>span{aspect-ratio:1}}`,
  `${DOORS}>span::before{content:counter(door)}${DOORS}>span:nth-child(n+25){display:none}`,
  `${DOORS}>span:nth-child(-n+8){color:${INK}}${DOORS}>span:nth-child(9){box-shadow:inset 0 0 0 2px ${PAPER};color:${PAPER}}`,
  `${DOORS}>span:nth-child(n+10){opacity:.6}`,
  `@media (prefers-reduced-motion:no-preference){@keyframes kf-door{0%{opacity:.25;transform:scale(.9)}100%{opacity:1;transform:none}}`,
  OPEN.map((n) => `${DOORS}>span:nth-child(${n}){animation:kf-door .5s ease-out ${(0.8 + n * 0.22).toFixed(2)}s both}`).join(""),
  `}`,
);

function build() {
  return inkPageDoc({
    title: L("Christmas calendar", "Julekalender"),
    slug: "christmas-calendar",
    seo: {
      title: L("Christmas calendar for your store: Kaizena Flow", "Julekalender for butikken din: Kaizena Flow"),
      description: L(
        "Put a product behind each of 24 doors, each at its own price on its day. Doors open at midnight in your store's time zone, never early.",
        "Legg et produkt bak hver av 24 luker, hvert til sin egen pris på sin dag. Lukene åpner ved midnatt i butikkens tidssone, aldri før.",
      ),
    },
    rows: [hero(), stage(), setup(), peeking(), looks(), works(), questions(), end()],
    css: PAGE_CSS,
  });
}

export const christmasCalendarPage = () => k.bilingual(build);

inkChecks("christmas-calendar", christmasCalendarPage);

it("opens the doors up to today's only, and only with motion allowed", () => {
  expect(PAGE_CSS).toContain("@media (prefers-reduced-motion:no-preference){@keyframes kf-door");
  expect(PAGE_CSS).toContain(`${DOORS}>span:nth-child(9){animation`);
  expect(PAGE_CSS).not.toContain(`${DOORS}>span:nth-child(10){animation`);
  expect(JSON.stringify(christmasCalendarPage())).toContain(DEMO);
});
