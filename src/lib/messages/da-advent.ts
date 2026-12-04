/**
 * A Christmas calendar on a store's page (D928, `AdventSection`): its heading and words, the doors' names for screen readers, the
 * "No peeking" notes, the reveal and the shopper's progress. Not in `t()`: only a page with a calendar loads them (`adventText()`, so the
 * store layout's catalogue stays within its budget), and the server hands the calendar its words as plain strings (D212). Written by
 * hand in nb, sv, da and en; another language's come from its AI translation, key by key (`ui:advent.*`).
 */
export const daAdvent = {
  title: "Åbn en låge hver dag",
  text: "Bag hver låge venter et produkt til en pris, der kun gælder den dag. Kom tilbage i morgen for næste overraskelse.",
  dates: (first: string, last: string) => `${first} til ${last}`,
  lastDoor: "Juleaften",
  openMe: "Åbn mig",
  findToday: "Find dagens låge",
  soundOn: "Lyd til",
  soundOff: "Lyd fra",
  yours: "Din kalender",
  ofDoors: "af 24 låger åbnet",
  nextDoor: "Næste låge åbner om",
  opensOn: (date: string) => `Første låge åbner ${date}.`,
  over: "Kalenderen er slut. Tak fordi du åbnede lågerne med os!",
  stayOpen: "Åbnede låger forbliver åbne. Prisen bag hver låge gælder kun den dag.",
  doorOpen: "Låge {door}, åbnet: {name}",
  doorToday: "Låge {door}, dagens låge. Åbn den",
  doorEmpty: "Låge {door}, åbnet",
  doorTomorrow: "Låge {door}, åbner i morgen",
  doorLater: "Låge {door}, åbner om {days} dage",
  peekTomorrow: "Låge {door} åbner i morgen. Ingen kiggen!",
  peekLater: "Låge {door} åbner om {days} dage. Ingen kiggen!",
  todayOnly: "Låge {door} · Kun i dag",
  openedOn: "Låge {door} · {date}",
  endsIn: "Dagens pris slutter om",
  usualPrice: "Dagsprisen bag denne låge er slut. Den er stadig din til normal pris.",
  greeting: "Glædelig jul! Intet at købe bag denne låge, kun varme ønsker fra os.",
  back: "Tilbage til kalenderen",
  counted: "Du har åbnet {count} af 24 låger på den rigtige dag.",
  takenOff: "Dagens pris trækkes fra i kurven.",
  earlier: "Tidligere låger",
  later: "Senere låger",
};
