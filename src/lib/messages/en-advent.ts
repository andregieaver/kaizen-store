/**
 * A Christmas calendar on a store's page (D928, `AdventSection`): its heading and words, the doors' names for screen readers, the
 * "No peeking" notes, the reveal and the shopper's progress. Not in `t()`: only a page with a calendar loads them (`adventText()`, so the
 * store layout's catalogue stays within its budget), and the server hands the calendar its words as plain strings (D212). Written by
 * hand in nb, sv, da and en; another language's come from its AI translation, key by key (`ui:advent.*`).
 */
export const enAdvent = {
  title: "Open a door every day",
  text: "Behind each door is a product at a price that lasts just that day. Come back tomorrow for the next surprise.",
  dates: (first: string, last: string) => `${first} to ${last}`,
  lastDoor: "Christmas Eve",
  openMe: "Open me",
  findToday: "Find today's door",
  soundOn: "Sound on",
  soundOff: "Sound off",
  yours: "Your calendar",
  ofDoors: "of 24 doors opened",
  nextDoor: "Next door opens in",
  opensOn: (date: string) => `The first door opens on ${date}.`,
  over: "The calendar is over. Thank you for opening the doors with us!",
  stayOpen: "Opened doors stay open. Each door's price lasts only for its day.",
  doorOpen: "Door {door}, opened: {name}",
  doorToday: "Door {door}, today's door. Open it",
  doorEmpty: "Door {door}, opened",
  doorTomorrow: "Door {door}, opens tomorrow",
  doorLater: "Door {door}, opens in {days} days",
  peekTomorrow: "Door {door} opens tomorrow. No peeking!",
  peekLater: "Door {door} opens in {days} days. No peeking!",
  todayOnly: "Door {door} · Today only",
  openedOn: "Door {door} · {date}",
  endsIn: "Today's price ends in",
  usualPrice: "This door's day price has ended. It is still yours at the usual price.",
  greeting: "Merry Christmas! Nothing to buy behind this door, just our warm wishes.",
  back: "Back to the calendar",
  counted: "You have opened {count} of 24 doors on their day.",
  takenOff: "Today's price is taken off in your cart.",
  earlier: "Earlier doors",
  later: "Later doors",
};

export type AdventMessages = typeof enAdvent;
