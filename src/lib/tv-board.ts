/**
 * The TV board (D1014, `docs/analytics.md` "TV board"): a store's day on a screen, for the shop floor, the office or a Black Friday war room.
 * What the board shows (`BoardFigures`), its looks, the pairing code a TV shows, and the board's small rules (milestones, the day's goal,
 * the race's order). Pure: the server reads the figures (`src/server/tv-board.ts`), the TV draws them (`src/components/tv/`).
 *
 * The board never holds a person's data: no name, email, address or account, only amounts, counts, countries, product titles and the names
 * of the store's own campaigns and messages.
 */

import { manifestIcons } from "./admin-sw";

/** The looks a TV can wear, the first the default. */
export const TV_THEMES = ["ink", "mission", "stadium", "daylight", "friday"] as const;
export type TvTheme = (typeof TV_THEMES)[number];
export const isTvTheme = (value: unknown): value is TvTheme => typeof value === "string" && (TV_THEMES as readonly string[]).includes(value);

/** Each look's typefaces, as `src/app/tv/tv.css` names them: installed (`installFonts()`) when a TV is given the look, linked by `/tv`. */
export const TV_FONTS: Record<TvTheme, readonly string[]> = {
  ink: ["Mona Sans", "Inter"],
  mission: ["Space Grotesk", "JetBrains Mono"],
  stadium: ["Barlow Condensed", "Doto"],
  daylight: ["Bricolage Grotesque", "Inter"],
  friday: ["Anton", "Inter"],
};

/** Each look's colours as the admin's picker shows them (the board's own are in `src/app/tv/tv.css`): the ground, the text and two data colours. */
export const TV_SWATCH: Record<TvTheme, { bg: string; text: string; one: string; two: string }> = {
  ink: { bg: "#0c0d12", text: "#f3f2ee", one: "#7ee0a8", two: "#c5c7d0" },
  mission: { bg: "#04080f", text: "#e2f7ff", one: "#38e1ff", two: "#7dff9a" },
  stadium: { bg: "#070707", text: "#ffeacc", one: "#ffb000", two: "#ff5a36" },
  daylight: { bg: "#f3efe6", text: "#1c1a15", one: "#2f5bff", two: "#ff6b2c" },
  friday: { bg: "#060606", text: "#fff6e0", one: "#ffd23f", two: "#ff3d8b" },
};

/** The languages the board speaks: the admin's (D312). */
export const TV_LANGS = ["en", "nb"] as const;
export type TvLang = (typeof TV_LANGS)[number];
export const isTvLang = (value: unknown): value is TvLang => value === "en" || value === "nb";

/** How often a TV asks for the board, and how long the server keeps one store's figures for every TV that asks (per instance). */
export const TV_REFRESH_MS = 5_000;
/** How long a code shown on a waiting TV can be typed. */
export const TV_CODE_MINUTES = 10;
/** A TV's name, as the admin lists it. */
export const TV_NAME_MAX = 60;

/**
 * A link to the board (D1020): `tvl_` and 43 base64url characters (32 random bytes), the whole access, put after the `#` of `/tv` so no
 * request line, log or Referer carries it; the TV page sends it in a header of its own (`TV_LINK_HEADER`). At most `TV_LINKS_MAX` an owner.
 */
export const TV_LINK = /^tvl_[A-Za-z0-9_-]{43}$/;
export const TV_LINK_HEADER = "x-tv-link";
export const TV_LINKS_MAX = 20;

/** The link's token from a page's `#…`, or null when it holds none. */
export function tvLinkOf(hash: string): string | null {
  const token = hash.replace(/^#/, "");
  return TV_LINK.test(token) ? token : null;
}

/** The address of a link: the TV page with the token after its `#`. */
export const tvLinkHref = (origin: string, token: string): string => `${origin.replace(/\/+$/, "")}/tv#${token}`;

/**
 * The board an app on a phone's home screen reopens (D1028): an installed app always starts at `/tv`, without the link's `#…` or a
 * member's `?store=`, so the page keeps the last board it was opened for (`TV_REMEMBERED`, on the device) and goes back to it when it starts
 * as an app with nothing in its address. A link's token, a store's own view (`?store=`, its look) or Kaizena Flow's (`?platform`); else null,
 * so a TV waiting for its code keeps nothing.
 */
export const TV_REMEMBERED = "kaizen_tv_board";
export function boardToRemember(hash: string, search: string): string | null {
  const link = tvLinkOf(hash);
  if (link) return `#${link}`;
  const params = new URLSearchParams(search);
  const store = params.get("store");
  const out = new URLSearchParams();
  if (store && /^[a-z0-9-]{1,64}$/.test(store)) out.set("store", store);
  else if (params.has("platform")) out.set("platform", "1");
  else return null;
  const theme = params.get("theme");
  if (isTvTheme(theme)) out.set("theme", theme);
  return `?${out.toString()}`;
}

/**
 * The manifest that makes `/tv` an app (D1028): opened full screen from the home screen, in the Ink look's colours, with Kaizena Flow's
 * icon. Its scope is `/tv` alone, so the app claims no other address of the site.
 */
export function tvManifest(favicon: { url: string; smallUrl: string } | null) {
  return {
    name: "Kaizena Flow TV board",
    short_name: "TV board",
    description: "Your day as it happens: sales, orders and visitors, live.",
    id: "/tv",
    start_url: "/tv",
    scope: "/tv",
    display: "fullscreen",
    background_color: "#0c0d12",
    theme_color: "#0c0d12",
    icons: manifestIcons(favicon),
  };
}

/** The stage's width on a screen standing upright (D1028): its panels one under another, zoomed to the screen's width, scrolling. */
export const TV_TALL_WIDTH = 600;

/** Six characters read off a TV across a room: no 0/O, 1/I/L. */
export const TV_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const TV_CODE = /^[A-HJKMNP-Z2-9]{6}$/;

/** A code as typed ("k7f 29q", "K7F-29Q") made into the code, or null when it cannot be one. */
export function normaliseTvCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return TV_CODE.test(code) ? code : null;
}

/** A code as the TV shows it, in two groups of three. */
export const showTvCode = (code: string): string => `${code.slice(0, 3)} ${code.slice(3)}`;

/** A code from random bytes (at least six): each byte picks a character. The bias of 256 % 31 is too small to matter for ten minutes. */
export function tvCodeFrom(bytes: Uint8Array): string {
  if (bytes.length < 6) throw new RangeError("A TV code needs six random bytes.");
  return Array.from(bytes.slice(0, 6), (b) => TV_CODE_ALPHABET[b % TV_CODE_ALPHABET.length]).join("");
}

// ---------------------------------------------------------------------------
// What the board shows
// ---------------------------------------------------------------------------

/** Sales of a span so far against the same span a year before, with a bar per day or month for both. */
export type PeriodCard = {
  minor: number;
  lastYearMinor: number;
  /** One bar per day (week, month) or month (year), this year's; a bar after today is 0. */
  bars: number[];
  lastYearBars: number[];
  /** How many of the bars have begun (today's included). */
  elapsed: number;
};

export type FunnelCounts = { browsing: number; product: number; cart: number; checkout: number };

export type PipelineCounts = {
  /** Paid parcels waiting to be packed and sent (the Orders list's *To send*). */
  toPack: number;
  /** Sent in the last `CARRIER_DAYS` days and not delivered, not out for delivery. */
  withCarrier: number;
  /** Out for delivery, or waiting at a pickup point. */
  outForDelivery: number;
  deliveredToday: number;
  /** A parcel the carrier could not deliver, sent back or had trouble with, or an order on hold. */
  needLook: number;
};

export type FeedKind = "order" | "sent" | "delivered" | "subscribed";

/** Something that just happened. Never a person: an order is its amount, country and first product's title. */
export type FeedEvent = {
  id: string;
  kind: FeedKind;
  at: string;
  minor?: number;
  country?: string | null;
  items?: number;
  title?: string;
};

export type RaceKind = "email" | "automation" | "flow" | "text" | "ad" | "sale";

/** One campaign in today's race: its sales without VAT in the main currency, each paid order counted once (`attributeOrder()`). */
export type RaceRow = { key: string; kind: RaceKind; label: string; minor: number; orders: number };

export type BoardFigures = {
  /** When the figures were read (ISO 8601), and the store's day they are for. */
  at: string;
  today: string;
  storeName: string;
  /** The store's time zone, for the board's clock. */
  timeZone: string;
  currency: string;
  /** Whether the store counts visits; without it the visitor figures are null, never 0. */
  counting: boolean;
  visitorsNow: number | null;
  funnel: FunnelCounts | null;
  /** Paid orders in the last `RECENT_MINUTES` minutes: the funnel's last step. */
  boughtRecently: number;
  day: {
    minor: number;
    orders: number;
    /** The same weekday a week ago, up to the same time of day. */
    lastWeekMinor: number;
    /** Sales per hour of the store's day. */
    hours: number[];
  };
  week: PeriodCard;
  month: PeriodCard;
  year: PeriodCard;
  /** Paid orders left out of the sums for want of an exchange rate. */
  unconverted: number;
  /** What today needs to keep the month's sales target, or null when the store set none. */
  dayGoalMinor: number | null;
  /** The parcels on their way; null while the store does not ship goods (Ship goods off, D1025), and the panel is left out. */
  pipeline: PipelineCounts | null;
  feed: FeedEvent[];
  list: {
    subscribers: number;
    /** Joined the list today. */
    today: number;
    /** The list's size at the end of each of the last `LIST_MONTHS` months, the last being now. */
    months: number[];
  };
  race: RaceRow[];
  /** The sales campaign ending soonest, while it runs and ends within `COUNTDOWN_DAYS`. */
  countdown: { name: string; endsAt: string } | null;
};

/** The funnel's last step counts the paid orders of this many minutes. */
export const RECENT_MINUTES = 30;
export const CARRIER_DAYS = 14;
export const LIST_MONTHS = 12;
export const COUNTDOWN_DAYS = 7;
export const FEED_SIZE = 12;
export const RACE_SIZE = 6;

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/**
 * The round amounts a day's sales are celebrated at, in major units of the currency: 1, 2 and 5 times each power of ten from 100. They thin
 * out as the day grows, so a quiet day still gets its first and Black Friday is not one long party.
 */
export function milestoneAt(major: number): number {
  if (!(major >= 100)) return 0;
  const power = 10 ** Math.floor(Math.log10(major));
  const lead = major / power;
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * power;
}

/** The milestone (major units) the day's sales passed between two readings, or null. Never on the first reading (`before` null). */
export function crossedMilestone(beforeMinor: number | null, nowMinor: number, digits: number): number | null {
  if (beforeMinor === null) return null;
  const scale = 10 ** digits;
  const reached = milestoneAt(Math.floor(nowMinor / scale));
  const had = milestoneAt(Math.floor(beforeMinor / scale));
  return reached > had ? reached : null;
}

/**
 * What today must sell to keep the month on its target: what is left of the target spread evenly over the days left, today's included.
 * Zero once the month has reached it; null without a target.
 */
export function dayGoal(input: { targetMinor: number | null; monthBeforeTodayMinor: number; daysLeft: number }): number | null {
  const { targetMinor, monthBeforeTodayMinor, daysLeft } = input;
  if (targetMinor === null || !(targetMinor > 0)) return null;
  const left = targetMinor - monthBeforeTodayMinor;
  if (left <= 0) return 0;
  return Math.round(left / Math.max(1, daysLeft));
}

/** Where a paid order of today is credited in the race: the message before it, else the campaign its visit came from, else the sale it used. */
export type OrderLead = {
  /** The message D761 credits the order to (`broadcast:{id}`, `automation:{kind}`, `flow:{flow}:{step}`, `text:{campaign}`), if any. */
  message: string | null;
  /** The visit's campaign tag (`utm_campaign`), empty when none. */
  campaign: string;
  /** The first sales campaign that reduced it, if any. */
  sale: { id: string; name: string } | null;
};

/** The race's key and kind for an order, or null when nothing led to it. */
export function attributeOrder(lead: OrderLead): { key: string; kind: RaceKind } | null {
  if (lead.message) {
    const sender = lead.message.slice(0, lead.message.indexOf(":"));
    const kind: RaceKind = sender === "broadcast" ? "email" : sender === "automation" ? "automation" : sender === "flow" ? "flow" : "text";
    return { key: lead.message, kind };
  }
  if (lead.campaign) return { key: `ad:${lead.campaign.toLowerCase()}`, kind: "ad" };
  if (lead.sale) return { key: `sale:${lead.sale.id}`, kind: "sale" };
  return null;
}

/** The race, most sales first (ties by orders, then name, so it never jumps for no reason), cut to `RACE_SIZE`. */
export function rankRace(rows: readonly RaceRow[]): RaceRow[] {
  return [...rows]
    .filter((row) => row.orders > 0)
    .sort((a, b) => b.minor - a.minor || b.orders - a.orders || a.label.localeCompare(b.label) || a.key.localeCompare(b.key))
    .slice(0, RACE_SIZE);
}

/** A change against a year (or a week) before, as a whole per cent; null when there is nothing to compare with. */
export function changePercent(now: number, before: number): number | null {
  if (!(before > 0)) return null;
  return Math.round(((now - before) / before) * 100);
}

/** The list's size at each month's end, from the size now and each month's joins less leaves (oldest first, this month last). */
export function listCurve(now: number, netByMonth: readonly number[]): number[] {
  const curve = new Array<number>(netByMonth.length);
  let size = now;
  for (let i = netByMonth.length - 1; i >= 0; i--) {
    curve[i] = Math.max(0, size);
    size -= netByMonth[i];
  }
  return curve;
}

// ---------------------------------------------------------------------------
// Kaizena Flow's own board (D1017)
// ---------------------------------------------------------------------------

/** What happened last on the platform today. Never a person or a store's name: a sign-up is its country, a payment its amount and kind. */
export type PlatformFeedEvent = {
  id: string;
  kind: "signup" | "opened" | "paid" | "plan" | "subscribed";
  at: string;
  country?: string | null;
  /** A payment: its amount before VAT, in its own currency, and what it paid for. */
  minor?: number;
  currency?: string;
  sale?: "plan" | "theme" | "domain" | "other";
  /** A change of plan, and the plan's name (Kaizena Flow's own product). */
  move?: "started" | "upgraded" | "downgraded" | "cancelled";
  plan?: string;
};

/** Today's sign-ups from one channel (and campaign, when it had one), each counted once by its first touch (D522). */
export type ChannelRaceRow = { key: string; channel: string; campaign: string; signUps: number };

export type PlatformFigures = {
  kind: "platform";
  at: string;
  /** Oslo's day the figures are for, and its time zone. */
  today: string;
  timeZone: string;
  /** The currency Kaizena Flow was paid most in: the sums are in it, payments in another are left out and counted. */
  currency: string;
  /** Whether Kaizena Flow's site counts visits; without it the visitor figures are null. */
  counting: boolean;
  visitorsNow: number | null;
  /** Today's way from a visit to a paying store, each step counted on its own today. */
  steps: { visitors: number | null; signedUp: number; storeMade: number; opened: number; startedPaying: number };
  day: { minor: number; payments: number; lastWeekMinor: number; hours: number[] };
  week: PeriodCard;
  month: PeriodCard;
  year: PeriodCard;
  unconverted: number;
  /** What today must sell to keep the month's sales target (Plans › Plan analytics), or null without one. */
  dayGoalMinor: number | null;
  plans: { mrrMinor: number; movedMinor: number; trialing: number; paying: number; late: number; cancelling: number; trialsEnding: number };
  feed: PlatformFeedEvent[];
  list: BoardFigures["list"];
  race: ChannelRaceRow[];
};

export const isPlatformFigures = (figures: TvFigures): figures is PlatformFigures => (figures as PlatformFigures).kind === "platform";

/** The channel race: most sign-ups first (ties by channel, then campaign, so it never jumps for no reason), cut to `RACE_SIZE`. */
export function rankChannels(rows: readonly ChannelRaceRow[]): ChannelRaceRow[] {
  return [...rows]
    .filter((row) => row.signUps > 0)
    .sort((a, b) => b.signUps - a.signUps || a.channel.localeCompare(b.channel) || a.campaign.localeCompare(b.campaign))
    .slice(0, RACE_SIZE);
}

// ---------------------------------------------------------------------------
// A website's board (D1023)
// ---------------------------------------------------------------------------

/** What happened last on a website today. Never a person: an enquiry is its kind and page, a won deal only that it was won, a course its title. */
export type SiteFeedEvent = {
  id: string;
  kind: "asked" | "subscribed" | "won" | "course" | "certificate";
  at: string;
  /** An enquiry: a message or a quote, and the page it was sent from. */
  form?: "message" | "quote";
  path?: string;
  /** A course started or completed: the course's title. */
  title?: string;
};

/** Today's visitors from one channel (and campaign, when it had one), and how many of them got in touch. */
export type VisitRaceRow = { key: string; channel: string; campaign: string; visitors: number; enquiries: number };

/** The board's middle panel, by what the store does: its deals (Deals), else its courses (Courses), else where today's visitors landed. */
export type SiteWork =
  | { kind: "deals"; open: number; wonToday: number; wonMonth: number; lostMonth: number }
  | { kind: "courses"; startedToday: number; startedMonth: number; certificatesToday: number; certificatesMonth: number }
  | { kind: "pages"; pages: { path: string; visitors: number }[] };

/**
 * The board of a store without a shop (D1023): a website's day in counts, never money. The week, month and year count visitors (a
 * `PeriodCard`'s `minor` is a count here), the flow runs from a visit to a lead, and the race is today's visitors by channel.
 */
export type SiteFigures = {
  kind: "site";
  at: string;
  today: string;
  storeName: string;
  timeZone: string;
  /** Whether the store counts visits; without it the visitor figures are null, never 0. */
  counting: boolean;
  visitorsNow: number | null;
  /** Today's visitors, the same weekday a week ago up to the same time of day, and visitors per hour of the store's day. */
  day: { visitors: number | null; lastWeek: number; hours: number[] };
  week: PeriodCard;
  month: PeriodCard;
  year: PeriodCard;
  /**
   * Today's way from a visit to a lead, each step counted on its own today: visitors, those who read more than one page, joined the list,
   * got in touch through a form, and the last step by what the store does (`last`): a deal won, a course started, or a new contact.
   */
  steps: { visitors: number | null; readOn: number | null; joined: number; asked: number; last: number };
  last: "won" | "started" | "contacts";
  work: SiteWork;
  feed: SiteFeedEvent[];
  list: BoardFigures["list"];
  race: VisitRaceRow[];
};

/** Whatever a TV can be shown: a store's board, Kaizena Flow's, or a website's. */
export type TvFigures = BoardFigures | PlatformFigures | SiteFigures;

export const isSiteFigures = (figures: TvFigures): figures is SiteFigures => (figures as SiteFigures).kind === "site";

/** How many landing pages the website board lists. */
export const PAGES_SIZE = 6;

/** The visitor race: most visitors first (ties by enquiries, channel, then campaign, so it never jumps for no reason), cut to `RACE_SIZE`. */
export function rankVisits(rows: readonly VisitRaceRow[]): VisitRaceRow[] {
  return [...rows]
    .filter((row) => row.visitors > 0)
    .sort((a, b) => b.visitors - a.visitors || b.enquiries - a.enquiries || a.channel.localeCompare(b.channel) || a.campaign.localeCompare(b.campaign))
    .slice(0, RACE_SIZE);
}

/** The website board's last step, by what the store does: Deals before Courses, and a new contact for any other site. */
export function siteLastStep(features: { deals: boolean; courses: boolean }): SiteFigures["last"] {
  return features.deals ? "won" : features.courses ? "started" : "contacts";
}

/** The visitor count a website celebrates between two readings, as a round number (100, 200, 500, 1,000 …), or null. Never on the first. */
export function crossedVisitors(before: number | null, now: number | null): number | null {
  if (before === null || now === null) return null;
  const reached = milestoneAt(now);
  return reached > milestoneAt(before) ? reached : null;
}
