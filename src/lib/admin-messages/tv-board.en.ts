import type { Widen } from "./common.en";

/**
 * The TV board's words (D1014), in English: Analytics → TV board, where a TV is connected with its code, named, given a look and let go.
 * Only the server reads them (`SERVER_AREAS`), on that page and in its actions; the board's own words are `src/lib/tv-words.ts`.
 */
export const tvBoardEn = {
  back: "Live",
  title: "TV board",
  description: "Your store's day on a TV in the office or the shop: sales against the goal, visitors in each buying step, orders on their way, the email list and the campaigns, all live.",
  phone: { lead: "Your store's day, live on a TV." },
  showOnTv: "Show on a TV",
  openHere: "Open the board here",
  connectTitle: "Connect a TV",
  connectLead: "On the TV's browser, open kaizenaflow.com/tv. It shows a code: type it here and pick a look.",
  code: "Code on the TV",
  look: "Look",
  looks: {
    ink: { name: "Ink", what: "Calm and dark, for every day" },
    mission: { name: "Mission control", what: "Cyan on deep blue, like a control room" },
    stadium: { name: "Stadium", what: "Big and loud, a scoreboard" },
    daylight: { name: "Daylight", what: "Light, for a bright shop floor" },
    friday: { name: "Black Friday", what: "Black and hot, for sale days" },
  },
  connect: "Connect",
  customise: "Customise",
  name: "Name",
  nameHelp: "So you know which TV is which, such as Office or Shop floor.",
  language: "Language on the TV",
  languages: { en: "English", nb: "Norsk" },
  connected: "{name} is connected. It shows the board in a few seconds.",
  badCode: "No TV is waiting with that code. Check the code on the TV: it changes every 10 minutes.",
  tooMany: "Too many tries for now. Wait a while and try again.",
  yours: "Your TVs",
  none: "No TV is connected yet.",
  seen: "{look} · seen {time}",
  notSeen: "{look} · not seen yet",
  change: "Change",
  save: "Save",
  saved: "Saved. The TV shows it in a few seconds.",
  gone: "That TV is no longer connected.",
  disconnect: "Disconnect",
  disconnected: "{name} is disconnected. It shows a new code.",
  privacy: "The board shows figures only: never a customer's name, email or address. Anyone who can see the TV can see your sales.",
  /** A link to the board (D1020): any screen that opens it shows the board, with no code, until it is turned off. */
  link: {
    title: "Show it on any screen",
    lead: "A link that opens the board in any browser, with no code: for a monitor, a screen player or a colleague's screen. Anyone who has the link sees the board's figures until you turn it off.",
    make: "Make a link",
    word: "Link",
    made: "{name} is ready: copy it below and open it on any screen.",
    tooMany: "You have {max} links. Turn one off to make another.",
    yours: "Your links",
    address: "Address of {name}",
    copy: "Copy link",
    copied: "Copied",
    open: "Open",
    turnOff: "Turn off",
    turnedOff: "{name} is turned off. A screen that opens it now says it has ended.",
  },
  /** Platform › Plans › TV board (D1017): Kaizena Flow's own board, of plan sales and sign-ups. */
  platform: {
    back: "Plan analytics",
    description: "Kaizena Flow's day on a TV in the office: plan sales against the goal, the way from a visit to a paying store, the plans, the email list and the sign-ups by channel, all live.",
    phoneLead: "Kaizena Flow's day, live on a TV.",
    privacy: "The board shows figures only: never a store's or a person's name. Anyone who can see the TV can see Kaizena Flow's sales.",
  },
  /** A store without a shop (D1023): a website's board. */
  site: {
    back: "Traffic",
    description: "Your site's day on a TV in the office: visitors against last week, the way from a visit to a lead, your deals, courses or most visited pages, the email list and visitors by channel, all live.",
    phoneLead: "Your site's day, live on a TV.",
  },
};

export type TvBoardMessages = Widen<typeof tvBoardEn>;
