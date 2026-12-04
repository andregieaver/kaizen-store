/**
 * A Christmas calendar on a store's page (D928, `AdventSection`): its heading and words, the doors' names for screen readers, the
 * "No peeking" notes, the reveal and the shopper's progress. Not in `t()`: only a page with a calendar loads them (`adventText()`, so the
 * store layout's catalogue stays within its budget), and the server hands the calendar its words as plain strings (D212). Written by
 * hand in nb, sv, da and en; another language's come from its AI translation, key by key (`ui:advent.*`).
 */
export const svAdvent = {
  title: "Öppna en lucka varje dag",
  text: "Bakom varje lucka väntar en produkt till ett pris som bara gäller den dagen. Kom tillbaka i morgon för nästa överraskning.",
  dates: (first: string, last: string) => `${first} till ${last}`,
  lastDoor: "Julafton",
  openMe: "Öppna mig",
  findToday: "Hitta dagens lucka",
  soundOn: "Ljud på",
  soundOff: "Ljud av",
  yours: "Din kalender",
  ofDoors: "av 24 luckor öppnade",
  nextDoor: "Nästa lucka öppnar om",
  opensOn: (date: string) => `Första luckan öppnar ${date}.`,
  over: "Kalendern är slut. Tack för att du öppnade luckorna med oss!",
  stayOpen: "Öppnade luckor förblir öppna. Priset bakom varje lucka gäller bara den dagen.",
  doorOpen: "Lucka {door}, öppnad: {name}",
  doorToday: "Lucka {door}, dagens lucka. Öppna den",
  doorEmpty: "Lucka {door}, öppnad",
  doorTomorrow: "Lucka {door}, öppnar i morgon",
  doorLater: "Lucka {door}, öppnar om {days} dagar",
  peekTomorrow: "Lucka {door} öppnar i morgon. Ingen tjuvkik!",
  peekLater: "Lucka {door} öppnar om {days} dagar. Ingen tjuvkik!",
  todayOnly: "Lucka {door} · Bara i dag",
  openedOn: "Lucka {door} · {date}",
  endsIn: "Dagens pris slutar om",
  usualPrice: "Dagspriset bakom den här luckan är slut. Den är fortfarande din till vanligt pris.",
  greeting: "God jul! Inget att köpa bakom den här luckan, bara varma önskningar från oss.",
  back: "Tillbaka till kalendern",
  counted: "Du har öppnat {count} av 24 luckor på rätt dag.",
  takenOff: "Dagens pris dras av i varukorgen.",
  earlier: "Tidigare luckor",
  later: "Senare luckor",
};
