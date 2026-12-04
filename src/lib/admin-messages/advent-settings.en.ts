import type { Widen } from "./common.en";

/**
 * A Christmas calendar's settings in the builder (D928), in a catalogue of their own: not handed down with the builder's words, they
 * arrive with the calendar's own products when its settings open (`adventChoicesAction()`), so the editor's first load carries only the
 * canvas's few words (`blocks.advent`). The day prices' campaign names and answers are read on the server (`saveAdventPrices()`).
 */
export const adventSettingsEn = {
  intro: "24 doors, one opening each day in your store's time zone. Put a product behind each door: shoppers see it only on its day, with Add to cart.",
  doors: "Behind the doors",
  doorDate: "Door {door} · {date}",
  none: "No product: a Christmas greeting",
  percentOff: "% off",
  percentHint: "% off is the door's day price, on its day only. Empty keeps the usual price.",
  fill: "Fill the empty doors",
  fillHint: "Puts your products behind the empty doors, one each, in your list's order.",
  noProducts: "Your shop has no products to sell yet. Add products first.",
  savePrices: "Save day prices",
  saving: "Saving …",
  pricesHint: "Each day price becomes a campaign that runs only on its door's day, so the cart takes it off. They are saved at once; publish the page to show them.",
  pricesAgain: "Changed the first day or a door's product? Save the day prices again.",
  needsMarketing: "Saving day prices needs access to marketing.",
  title: "Heading",
  text: "Words under it",
  textExample: "Behind each door is a product at a price that lasts just that day.",
  wordsHint: "Empty shows our words in the shopper's language.",
  look: "Look",
  looks: {
    night: "Winter night",
    gilded: "Gilded",
    frost: "Winter wonderland",
    workshop: "Santa's workshop",
    hygge: "Hygge",
    gingerbread: "Gingerbread",
    market: "Christmas market",
    riviera: "Riviera",
    neon: "Electric",
    candy: "Candy cane",
    paper: "Kraft paper",
    theme: "Your theme",
  },
  layout: "Layout",
  layouts: { grid: "Grid", coverflow: "Coverflow", carousel: "Carousel" },
  layoutHints: { grid: "All 24 doors at once", coverflow: "Today's door in the middle", carousel: "A row to swipe through" },
  show: "Show around the doors",
  parts: { words: "Heading and words", progress: "The shopper's progress", buttons: "Buttons", note: "Note under the doors" },
  partHints: {
    words: "The dates, the heading and the words under it",
    progress: "Doors opened and when the next one opens",
    buttons: "Find today's door, and Sound on",
    note: "Opened doors stay open …",
  },
  justDoors: "Just the calendar",
  showAll: "Show everything",
  customise: "Customise",
  start: "First day",
  startHint: "Empty starts on 1 December each year.",
  inOrder: "Doors in number order",
  inOrderHint: "Off, the numbers are mixed as on a real calendar, with a big door 24.",
  snow: "Falling snow",
  sound: "Let shoppers turn on a bell",
  soundHint: "It stays off until a shopper turns it on.",
  campaignName: "Christmas calendar, door {door}",
  saved: "Day prices saved for {count} doors.",
  savedNone: "No day prices are set: the doors show their usual prices.",
};

export type AdventSettingsMessages = Widen<typeof adventSettingsEn>;
