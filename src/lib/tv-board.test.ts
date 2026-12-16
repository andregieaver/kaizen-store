import { describe, expect, it } from "vitest";

import {
  attributeOrder,
  boardToRemember,
  changePercent,
  crossedMilestone,
  crossedVisitors,
  dayGoal,
  isTvLang,
  isTvTheme,
  listCurve,
  milestoneAt,
  normaliseTvCode,
  rankChannels,
  rankRace,
  rankVisits,
  RACE_SIZE,
  showTvCode,
  siteLastStep,
  TV_CODE,
  TV_CODE_ALPHABET,
  tvCodeFrom,
  tvLinkHref,
  tvLinkOf,
  tvManifest,
  type ChannelRaceRow,
  type RaceRow,
  type VisitRaceRow,
} from "./tv-board";

describe("the TV's code (D1014)", () => {
  it("reads a code as typed, in any case and with spaces or a dash", () => {
    expect(normaliseTvCode("k7f 29q")).toBe("K7F29Q");
    expect(normaliseTvCode(" K7F-29Q ")).toBe("K7F29Q");
    expect(normaliseTvCode("K7F29Q")).toBe("K7F29Q");
  });

  it("refuses what cannot be a code: the wrong length, characters a TV never shows, or no text", () => {
    expect(normaliseTvCode("K7F29")).toBeNull();
    expect(normaliseTvCode("K7F29QA")).toBeNull();
    for (const confusable of ["0", "O", "1", "I", "L"]) expect(normaliseTvCode(`K7F29${confusable}`)).toBeNull();
    expect(normaliseTvCode(null)).toBeNull();
    expect(normaliseTvCode(123456)).toBeNull();
  });

  it("makes codes only of the alphabet, and every one passes the check", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    for (let start = 0; start < 250; start++) {
      const code = tvCodeFrom(bytes.slice(start, start + 6));
      expect(code).toMatch(TV_CODE);
      expect([...code].every((c) => TV_CODE_ALPHABET.includes(c))).toBe(true);
    }
    expect(new Set(TV_CODE_ALPHABET).size).toBe(TV_CODE_ALPHABET.length);
    expect(() => tvCodeFrom(new Uint8Array(5))).toThrow(RangeError);
  });

  it("shows a code in two groups of three", () => {
    expect(showTvCode("K7F29Q")).toBe("K7F 29Q");
  });

  it("knows its looks and languages", () => {
    expect(isTvTheme("friday")).toBe(true);
    expect(isTvTheme("neon")).toBe(false);
    expect(isTvLang("nb")).toBe(true);
    expect(isTvLang("sv")).toBe(false);
  });
});

describe("the day's celebrations", () => {
  it("celebrates 1, 2 and 5 times each power of ten from 100", () => {
    expect(milestoneAt(99)).toBe(0);
    expect(milestoneAt(100)).toBe(100);
    expect(milestoneAt(199)).toBe(100);
    expect(milestoneAt(200)).toBe(200);
    expect(milestoneAt(499)).toBe(200);
    expect(milestoneAt(500)).toBe(500);
    expect(milestoneAt(1_000)).toBe(1_000);
    expect(milestoneAt(73_400)).toBe(50_000);
    expect(milestoneAt(1_000_000)).toBe(1_000_000);
  });

  it("names the milestone passed between two readings, never on the first and never twice", () => {
    expect(crossedMilestone(null, 50_000_00, 2)).toBeNull();
    expect(crossedMilestone(99_00, 100_00, 2)).toBe(100);
    expect(crossedMilestone(100_00, 150_00, 2)).toBeNull();
    expect(crossedMilestone(4_900_00, 5_100_00, 2)).toBe(5_000);
    // A jump past several says the highest.
    expect(crossedMilestone(150_00, 2_500_00, 2)).toBe(2_000);
    // A currency without minor units counts in its own units.
    expect(crossedMilestone(9_900, 10_100, 0)).toBe(10_000);
    // A refund that takes the day back below one does not celebrate it.
    expect(crossedMilestone(1_000_00, 990_00, 2)).toBeNull();
  });

  it("spreads what is left of the month's target over the days left", () => {
    expect(dayGoal({ targetMinor: 100_000, monthBeforeTodayMinor: 40_000, daysLeft: 10 })).toBe(6_000);
    expect(dayGoal({ targetMinor: 100_000, monthBeforeTodayMinor: 100_000, daysLeft: 3 })).toBe(0);
    expect(dayGoal({ targetMinor: 100_000, monthBeforeTodayMinor: 120_000, daysLeft: 3 })).toBe(0);
    expect(dayGoal({ targetMinor: null, monthBeforeTodayMinor: 0, daysLeft: 3 })).toBeNull();
    expect(dayGoal({ targetMinor: 0, monthBeforeTodayMinor: 0, daysLeft: 3 })).toBeNull();
    expect(dayGoal({ targetMinor: 100, monthBeforeTodayMinor: 0, daysLeft: 0 })).toBe(100);
  });
});

describe("the campaign race: each order once", () => {
  const nothing = { message: null, campaign: "", sale: null };

  it("credits the message before the order first", () => {
    expect(attributeOrder({ ...nothing, message: "broadcast:b1", campaign: "spring", sale: { id: "s1", name: "Sale" } })).toEqual({ key: "broadcast:b1", kind: "email" });
    expect(attributeOrder({ ...nothing, message: "automation:abandoned_cart" })).toEqual({ key: "automation:abandoned_cart", kind: "automation" });
    expect(attributeOrder({ ...nothing, message: "flow:f1:s2" })).toEqual({ key: "flow:f1:s2", kind: "flow" });
    expect(attributeOrder({ ...nothing, message: "text:t1" })).toEqual({ key: "text:t1", kind: "text" });
  });

  it("then the visit's campaign, one key whatever its case, then the sale", () => {
    expect(attributeOrder({ ...nothing, campaign: "Black-Friday", sale: { id: "s1", name: "Sale" } })).toEqual({ key: "ad:black-friday", kind: "ad" });
    expect(attributeOrder({ ...nothing, sale: { id: "s1", name: "Sale" } })).toEqual({ key: "sale:s1", kind: "sale" });
    expect(attributeOrder(nothing)).toBeNull();
  });

  it("ranks by sales, then orders, then name, and keeps the top rows that sold", () => {
    const row = (key: string, minor: number, orders: number, label = key): RaceRow => ({ key, kind: "ad", label, minor, orders });
    const ranked = rankRace([row("a", 100, 1), row("b", 300, 2), row("c", 300, 3), row("d", 0, 0), row("e", 100, 1, "0")]);
    expect(ranked.map((r) => r.key)).toEqual(["c", "b", "e", "a"]);
    const many = Array.from({ length: 10 }, (_, i) => row(`k${i}`, i * 10 + 10, 1));
    expect(rankRace(many)).toHaveLength(RACE_SIZE);
    expect(rankRace(many)[0].key).toBe("k9");
  });
});

describe("the board's comparisons and the list", () => {
  it("says a change in whole per cent, and nothing without a before", () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(100, 0)).toBeNull();
  });

  it("draws the list's size at each month's end back from the size now", () => {
    expect(listCurve(100, [5, 10, 20])).toEqual([70, 80, 100]);
    expect(listCurve(3, [10, -2, 5])).toEqual([0, 0, 3]);
  });
});

describe("Kaizena Flow's race of sign-ups by channel (D1017)", () => {
  const row = (channel: string, campaign: string, signUps: number): ChannelRaceRow => ({ key: `${channel}:${campaign}`, channel, campaign, signUps });

  it("ranks by today's sign-ups, leaves out a channel with none, and settles a tie by channel then campaign so the order holds still", () => {
    const ranked = rankChannels([row("referral", "", 3), row("paid_social", "black-week", 9), row("direct", "", 0), row("email", "b", 3), row("email", "a", 3)]);
    expect(ranked.map((r) => r.key)).toEqual(["paid_social:black-week", "email:a", "email:b", "referral:"]);
  });

  it("shows at most the race's size", () => {
    const many = Array.from({ length: 10 }, (_, i) => row(`c${i}`, "", i + 1));
    expect(rankChannels(many)).toHaveLength(RACE_SIZE);
    expect(rankChannels(many)[0].channel).toBe("c9");
  });
});

describe("a link to the board (D1020)", () => {
  const token = `tvl_${"Ab9_-".repeat(8)}abc`;

  it("is read from the page's #, and nothing else is", () => {
    expect(token).toHaveLength(47);
    expect(tvLinkOf(`#${token}`)).toBe(token);
    expect(tvLinkOf(token)).toBe(token);
    // Empty, a TV's own secret with no prefix, one character short, a character base64url has not, or more after it: none is a link.
    for (const hash of ["", "#", `#${token.slice(4)}`, `#${token.slice(0, -1)}`, `#${token.slice(0, -1)}+`, `#${token}x`, `#${token}&store=x`]) {
      expect(tvLinkOf(hash)).toBeNull();
    }
  });

  it("puts the token after the # of /tv, so no request line carries it", () => {
    expect(tvLinkHref("https://kaizenaflow.com", token)).toBe(`https://kaizenaflow.com/tv#${token}`);
    expect(tvLinkHref("http://localhost:3000//", token)).toBe(`http://localhost:3000/tv#${token}`);
    expect(new URL(tvLinkHref("https://kaizenaflow.com", token)).pathname).toBe("/tv");
  });
});

describe("a website's board (D1023)", () => {
  const row = (channel: string, campaign: string, visitors: number, enquiries = 0): VisitRaceRow => ({
    key: `${channel}:${campaign}`,
    channel,
    campaign,
    visitors,
    enquiries,
  });

  it("races today's visitors by channel, the most first, ties by who got in touch, then by name; a channel with none is left out", () => {
    const ranked = rankVisits([row("referral", "", 3), row("paid_social", "black-week", 9), row("direct", "", 0), row("email", "b", 3, 1), row("email", "a", 3)]);
    expect(ranked.map((r) => r.key)).toEqual(["paid_social:black-week", "email:b", "email:a", "referral:"]);
    expect(rankVisits(Array.from({ length: 10 }, (_, i) => row(`c${i}`, "", i + 1)))).toHaveLength(RACE_SIZE);
  });

  it("ends the flow with what the store does: a deal won before a course started, else a new contact", () => {
    expect(siteLastStep({ deals: true, courses: true })).toBe("won");
    expect(siteLastStep({ deals: false, courses: true })).toBe("started");
    expect(siteLastStep({ deals: false, courses: false })).toBe("contacts");
  });

  it("celebrates a round count of visitors once, never on the first reading or without counting", () => {
    expect(crossedVisitors(null, 150)).toBeNull();
    expect(crossedVisitors(90, null)).toBeNull();
    expect(crossedVisitors(99, 100)).toBe(100);
    expect(crossedVisitors(100, 180)).toBeNull();
    expect(crossedVisitors(180, 230)).toBe(200);
    expect(crossedVisitors(480, 1_020)).toBe(1_000);
    expect(crossedVisitors(40, 60)).toBeNull();
  });
});

describe("the board on a phone's home screen (D1028)", () => {
  const token = `tvl_${"a".repeat(43)}`;

  it("remembers a link's token, a store's view with its look, or Kaizena Flow's, and nothing for a TV waiting for its code", () => {
    expect(boardToRemember(`#${token}`, "")).toBe(`#${token}`);
    expect(boardToRemember("", "?store=demo-shop&theme=stadium")).toBe("?store=demo-shop&theme=stadium");
    expect(boardToRemember("", "?platform=1&theme=nope")).toBe("?platform=1");
    expect(boardToRemember("", "")).toBeNull();
    expect(boardToRemember("#not-a-link", "?store=Bad Store")).toBeNull();
    // A link wins over the address's query, as the page asks with the link alone.
    expect(boardToRemember(`#${token}`, "?store=demo-shop")).toBe(`#${token}`);
  });

  it("makes /tv an app of its own: full screen, starting inside its scope, which is /tv alone", () => {
    const manifest = tvManifest({ url: "https://cdn.example/icon.png", smallUrl: "https://cdn.example/icon-64.png" });
    expect(manifest).toMatchObject({ id: "/tv", start_url: "/tv", scope: "/tv", display: "fullscreen" });
    expect(manifest.icons.some((icon) => icon.sizes === "512x512")).toBe(true);
    expect(tvManifest(null).icons).toHaveLength(1);
  });
});
