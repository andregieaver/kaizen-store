// The Christmas Calendar page (`/christmas-calendar`), made on 3 December 2026 for the page builder's Christmas calendar (D928), in the
// shape of the feature pages the owner published on 5 November 2026 (docs/site-design.md 6.11): the hero, three cards, three feature rows,
// three highlighted cards, questions and the main action. Every line is something built; its source is beside it (D928,
// docs/rules/admin/website.md "A Christmas calendar", src/lib/advent.ts, src/server/advent.ts, src/components/advent-calendar.tsx).
// Checked by `checkPage()` (parts.ts).
import { expect, it } from "vitest";

import { TURN_A, TURN_B, card, cardsRow, checkPage, endRow, featureRow, hero, highlightRow, questionsRow } from "./parts";

/** The demo shop's calendar, live in production since 3 December 2026 (Norwegian: the demo shop has no English market). */
const DEMO = "https://demo.kaizenstore.site/no/julekalender";

const faq: { q: string; bold: string; rest: string }[] = [
  // adventAnswer() answers doors 1 to today only, counted in the store's time zone; a door to come is never read (D928, No peeking).
  {
    q: "Can shoppers open a door early?",
    bold: "No.",
    rest: "A door opens at midnight on its day, in your store's time zone. Until then, what is behind it never leaves our servers.",
  },
  // The day price is a campaign for that product, midnight to midnight (saveAdventPrices()); after it, usualPrice's words.
  {
    q: "What does a shopper pay?",
    bold: "The door's day price, on its day.",
    rest: "The cart takes the percent off for that day. Afterwards the product is still behind its door, at its usual price.",
  },
  // A door holds a product or none (a greeting); nothing stops one product behind several doors (the demo calendar has that).
  {
    q: "Do I need 24 products?",
    bold: "No.",
    rest: "The same product can sit behind several doors, and any door can hold a Christmas greeting instead.",
  },
  // Customise: the first day (`start`), doors in number order (`inOrder`), snow and the bell.
  {
    q: "Does it have to start on 1 December?",
    bold: "No.",
    rest: "Choose another first day under Customise, and the 24 doors follow day by day.",
  },
  // What a shopper opened and the bell are kept in their browser only (localStorage); the API reads and sets no cookie.
  {
    q: "Does a shopper need an account?",
    bold: "No.",
    rest: "The doors they opened are remembered in their own browser, so nothing about them is stored with us.",
  },
  // The shopper's words are written by hand in en, nb, sv and da (src/lib/messages/*-advent.ts); the heading and words can be the owner's.
  {
    q: "Which languages does it speak?",
    bold: "English, Norwegian, Swedish and Danish,",
    rest: "written by hand. You can also write your own heading and words above the doors.",
  },
  // A store's page or article with the online shop on (partFeature() "shop"); the builder's Insert menu.
  {
    q: "Where can I add it?",
    bold: "To any page or article of your store.",
    rest: "Open the page builder, add a Christmas calendar and pick your products. Your online shop needs to be on.",
  },
];

function christmasCalendarPage() {
  const rows = [
    hero({
      eyebrow: "Christmas Calendar",
      title: "A Little Magic Behind Every Door",
      bold: "Give shoppers a reason to come back every day in December.",
      rest: "Put a product behind each of 24 doors, each at its own price for that day.",
      anchor: { text: "See how it works", href: "#calendar" },
      claims: ["24 doors, one a day", "Day prices the cart charges", "No peeking"],
    }),
    // The builder asks for a product per door with "Fill the empty doors", a percent off if the member may write marketing, and publishes
    // with the page. Customise holds the first day and the doors in number order (the default places big, wide and tall doors mixed).
    cardsRow({
      htmlId: "calendar", eyebrow: "How it works", title: "Ready in minutes, fun all December", tone: "light-color", background: TURN_A,
      bold: "Add it to any page of your store.", rest: "Pick the products, set the day prices and publish. The doors open by themselves.",
      cards: [
        card("Pick", "the products", "Choose a product for each door,", "or fill the empty doors in one click.", ["24 doors to fill", "One product on several doors", "A Christmas greeting on any door"]),
        card("Price", "each day", "Set a percent off for each door.", "It lasts from midnight to midnight on that door's day.", ["Saved as a campaign for its day", "Taken off in the cart", "Each one listed under Campaigns"]),
        card("Publish", "and relax", "Each door opens at midnight", "in your store's time zone, so there is nothing to do each morning.", ["Starts on 1 December, or a day you choose", "Big, wide and tall doors, mixed", "Or every door in number order"]),
      ],
    }),
    // The magic (D928): today's door creaks until opened, then swings, sparks fly, the bell rings if turned on, and the reveal shows the
    // day price, a countdown and Add to cart. Snow and the string of lights; opened doors stay open with the product showing.
    featureRow({
      eyebrow: "Christmas magic", title: "Every door is a little moment", tone: "dark-color", background: TURN_B,
      bold: "Today's door creaks until it is opened.", rest: "Then it swings open, sparks fly and the product appears with its day price.",
      lines: [
        "A glowing door that asks to be opened",
        "Sparks, and a bell for shoppers who turn the sound on",
        "Falling snow and twinkling lights",
        "A countdown to the end of the day's price",
        "Add to cart straight from the door",
        "Opened doors stay open, showing what was inside",
      ],
    }),
    // No peeking: the page's HTML holds only the frame and the numbers; /api/shop/advent answers doors 1 to today by the store's clock,
    // never the shopper's. A door to come shakes with its note (peekTomorrow, peekLater); Find today's door; the progress and next door.
    featureRow({
      eyebrow: "No peeking", title: "Tomorrow stays a surprise", tone: "light-color", background: TURN_A, listFirst: true,
      bold: "A door opens only on its day.", rest: "What is behind a door still to come is never sent to the shopper's browser, so nobody finds it early.",
      lines: [
        "Doors open at midnight in your store's time zone",
        "Changing the computer's clock does not help",
        "A door still to come shakes and says: no peeking!",
        "Find today's door with one tap",
        "Each shopper sees how many doors they have opened",
        "A countdown to the next door",
      ],
    }),
    // Day prices (D928, D524): a campaign for the product on its day, shown against commerce.prior_price's lowest of 30 days, applied
    // by the cart without a code; a campaign switched off or deleted under Campaigns takes the day price away.
    featureRow({
      eyebrow: "Fair prices", title: "Day prices that hold in the cart", tone: "dark-color", background: TURN_B,
      bold: "Each door's price is a real campaign for that day,", rest: "so the cart charges exactly what the door shows, for every shopper.",
      lines: [
        "A percent off one product, for one day",
        "Shown with the lowest of the last 30 days, as EU rules ask",
        "Taken off in the cart, no code needed",
        "After its day, the product is back at its usual price",
        "Every day price under Campaigns, to change or switch off",
      ],
    }),
    // Four looks (night, candy, paper, theme); the doors' names for screen readers (doorOpen, doorToday, ...), reduced motion; the demo.
    highlightRow([
      { eyebrow: "Four looks", title: "Dressed for your store", bold: "Winter night, candy cane, kraft paper,", rest: "or your own theme's colours, so the calendar fits right in." },
      { eyebrow: "For everyone", title: "Easy on every screen", bold: "Made for phones as well as big screens.", rest: "Every door is named for screen readers, and reduced motion stills every animation." },
      { eyebrow: "See it live", title: "Open a door yourself", bold: "Our demo shop has a calendar running,", rest: "in Norwegian, with today's door ready to open.", link: { text: "Open the demo calendar", href: DEMO } },
    ]),
    questionsRow(faq),
    endRow({ eyebrow: "Ready?", title: "Open the First Door", bold: "Make this December the month shoppers come back every day.", rest: "Add a Christmas calendar to your store in minutes." }),
  ];
  return {
    title: "Christmas Calendar",
    slug: "christmas-calendar",
    seo: {
      title: "Christmas calendar for your shop | Kaizena Flow",
      description: "Put a product behind each of 24 doors, each at its own price for that day. Doors open at midnight, with snow, sparks and a bell. No peeking.",
    },
    rows,
    tags: [],
    categories: [],
    thumbnail: null,
    aiAssistants: true,
    searchEngines: true,
  };
}

it("builds the Christmas Calendar page as the editor would save it", () => {
  const checked = checkPage("christmas-calendar", christmasCalendarPage());
  expect(checked.errors).toEqual([]);
  expect(checked.slugProblem).toBeNull();
  expect(checked.blocking).toBe(0);
  expect(checked.claims).toEqual([]);
  expect(checked.seo[0]).toBeLessThan(60);
  expect(checked.seo[1]).toBeLessThan(160);
});
