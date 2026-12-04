/**
 * A Christmas calendar on a store's page (D928, `AdventSection`): its heading and words, the doors' names for screen readers, the
 * "No peeking" notes, the reveal and the shopper's progress. Not in `t()`: only a page with a calendar loads them (`adventText()`, so the
 * store layout's catalogue stays within its budget), and the server hands the calendar its words as plain strings (D212). Written by
 * hand in nb, sv, da and en; another language's come from its AI translation, key by key (`ui:advent.*`).
 */
export const nbAdvent = {
  title: "Åpne en luke hver dag",
  text: "Bak hver luke venter et produkt til en pris som bare gjelder den dagen. Kom tilbake i morgen for neste overraskelse.",
  dates: (first: string, last: string) => `${first} til ${last}`,
  lastDoor: "Julaften",
  openMe: "Åpne meg",
  findToday: "Finn dagens luke",
  soundOn: "Lyd på",
  soundOff: "Lyd av",
  yours: "Din kalender",
  ofDoors: "av 24 luker åpnet",
  nextDoor: "Neste luke åpner om",
  opensOn: (date: string) => `Første luke åpner ${date}.`,
  over: "Kalenderen er over. Takk for at du åpnet lukene med oss!",
  stayOpen: "Åpne luker forblir åpne. Prisen bak hver luke gjelder bare den dagen.",
  doorOpen: "Luke {door}, åpnet: {name}",
  doorToday: "Luke {door}, dagens luke. Åpne den",
  doorEmpty: "Luke {door}, åpnet",
  doorTomorrow: "Luke {door}, åpner i morgen",
  doorLater: "Luke {door}, åpner om {days} dager",
  peekTomorrow: "Luke {door} åpner i morgen. Ingen tjuvkikking!",
  peekLater: "Luke {door} åpner om {days} dager. Ingen tjuvkikking!",
  todayOnly: "Luke {door} · Bare i dag",
  openedOn: "Luke {door} · {date}",
  endsIn: "Dagens pris slutter om",
  usualPrice: "Dagsprisen bak denne luken er over. Den er fortsatt din til vanlig pris.",
  greeting: "God jul! Ingenting å kjøpe bak denne luken, bare varme ønsker fra oss.",
  back: "Tilbake til kalenderen",
  counted: "Du har åpnet {count} av 24 luker på riktig dag.",
  takenOff: "Dagens pris trekkes fra i handlekurven.",
  earlier: "Tidligere luker",
  later: "Senere luker",
};
