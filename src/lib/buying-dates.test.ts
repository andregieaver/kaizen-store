import { describe, expect, it } from "vitest";

import { blockDates, buyingSentence, buyingState, doorDates, momentWords, nextChange, withinDates } from "./buying-dates";
import { daShowroom } from "./messages/da-showroom";
import { enShowroom } from "./messages/en-showroom";
import { nbShowroom } from "./messages/nb-showroom";
import { svShowroom } from "./messages/sv-showroom";

const FROM = "2026-12-20T17:00:00.000Z";
const UNTIL = "2026-12-23T17:00:00.000Z";
const at = (moment: string) => Date.parse(moment);

describe("the dates a showroom's works can be bought between (D1053)", () => {
  it("lets a product without dates be bought, and one with dates only while they hold", () => {
    expect(withinDates(null)).toBe(true);
    expect(withinDates(undefined)).toBe(true);
    expect(withinDates({ open: true, opens: null, until: UNTIL })).toBe(true);
    expect(withinDates({ open: false, opens: FROM, until: null })).toBe(false);
  });

  it("are a showroom's own only where it hangs chosen works: dates on a room of every product hold nothing", () => {
    const works = { categories: ["c1"], tags: [] };
    expect(blockDates({ ...works })).toBeNull();
    expect(blockDates({ ...works, buyFrom: FROM })).toEqual({ from: FROM, until: null });
    expect(blockDates({ categories: [], tags: ["t1"], buyUntil: UNTIL })).toEqual({ from: null, until: UNTIL });
    expect(blockDates({ ...works, buyFrom: FROM, buyUntil: UNTIL })).toEqual({ from: FROM, until: UNTIL });
    expect(blockDates({ categories: [], tags: [], buyFrom: FROM, buyUntil: UNTIL })).toBeNull();
  });

  it("are open from the first moment on and before the last, as the database compares them", () => {
    const dates = { from: FROM, until: UNTIL };
    expect(buyingState(dates, at(FROM) - 1)).toBe("before");
    expect(buyingState(dates, at(FROM))).toBe("open");
    expect(buyingState(dates, at(UNTIL) - 1)).toBe("open");
    expect(buyingState(dates, at(UNTIL))).toBe("ended");
    expect(buyingState({ from: null, until: UNTIL }, 0)).toBe("open");
    expect(buyingState({ from: FROM, until: null }, at(UNTIL) + 1)).toBe("open");
    expect(buyingState({ from: null, until: null }, 0)).toBe("open");
  });

  it("tell a door when to look again: at the next date, and never once both have passed", () => {
    const dates = { from: FROM, until: UNTIL };
    expect(nextChange(dates, at(FROM) - 1)).toBe(at(FROM));
    expect(nextChange(dates, at(FROM))).toBe(at(UNTIL));
    expect(nextChange(dates, at(UNTIL))).toBeNull();
    expect(nextChange({ from: null, until: null }, 0)).toBeNull();
  });
});

describe("a moment as a shopper reads it", () => {
  it("is the day in full and the time on the store's own clock, with the zone's name", () => {
    expect(momentWords(FROM, "en-GB", "Europe/Oslo")).toBe("20 December 2026 at 18:00 CET");
    expect(momentWords(FROM, "nb-NO", "Europe/Oslo")).toBe("20. desember 2026 kl. 18:00 CET");
    // A summer day is on summer time, and another store's clock says its own hour.
    expect(momentWords("2026-06-20T16:00:00.000Z", "en-GB", "Europe/Oslo")).toBe("20 June 2026 at 18:00 CEST");
    expect(momentWords(FROM, "en-GB", "Europe/London")).toBe("20 December 2026 at 17:00 GMT");
  });

  it("is nothing for what is not a moment, and UTC in English where the zone or the language is not known", () => {
    expect(momentWords(null, "en-GB", "Europe/Oslo")).toBe("");
    expect(momentWords("soon", "en-GB", "Europe/Oslo")).toBe("");
    expect(momentWords(FROM, "en-GB", "Mars/Olympus")).toBe("20 December 2026 at 17:00 UTC");
  });
});

describe("what a shopper is told of a product's dates", () => {
  const say = (dates: Parameters<typeof buyingSentence>[0]) => buyingSentence(dates, enShowroom, "en-GB", "Europe/Oslo");

  it("is when it opens, or that it is no longer for sale, in place of the button", () => {
    expect(say({ open: false, opens: FROM, until: null })).toBe("Can be bought from 20 December 2026 at 18:00 CET");
    expect(say({ open: false, opens: null, until: null })).toBe("No longer for sale");
  });

  it("is the last moment to buy while it can be bought, and nothing where nothing ends or there are no dates", () => {
    expect(say({ open: true, opens: null, until: UNTIL })).toBe("Can be bought until 23 December 2026 at 18:00 CET");
    expect(say({ open: true, opens: null, until: null })).toBe("");
    expect(say(null)).toBe("");
    expect(say(undefined)).toBe("");
  });

  it("has every sentence in each hand-written language, with the place the moment goes", () => {
    for (const words of [enShowroom, nbShowroom, svShowroom, daShowroom]) {
      for (const key of ["buyFrom", "buyUntil", "worksFrom", "worksUntil"] as const) expect(words[key], key).toContain("{date}");
      for (const key of ["buyEnded", "worksEnded"] as const) expect(words[key], key).not.toContain("{");
    }
    expect(buyingSentence({ open: false, opens: FROM, until: null }, nbShowroom, "nb-NO", "Europe/Oslo")).toBe("Kan kjøpes fra 20. desember 2026 kl. 18:00 CET");
  });
});

describe("what a showroom's door says of its own dates", () => {
  it("has a sentence for each side of them, the moment already written, for the door to choose by the visitor's clock", () => {
    const door = doorDates({ from: FROM, until: UNTIL }, enShowroom, "en-GB", "Europe/Oslo");
    expect(door).toEqual({
      from: FROM,
      until: UNTIL,
      before: "The works can be bought from 20 December 2026 at 18:00 CET",
      open: "The works can be bought until 23 December 2026 at 18:00 CET",
      ended: "The works are no longer for sale",
    });
    expect(door[buyingState(door, at(FROM) - 1)]).toBe(door.before);
    expect(door[buyingState(door, at(FROM))]).toBe(door.open);
    expect(door[buyingState(door, at(UNTIL))]).toBe(door.ended);
  });

  it("says nothing while the works can be bought with no end", () => {
    const door = doorDates({ from: FROM, until: null }, enShowroom, "en-GB", "Europe/Oslo");
    expect(door.open).toBe("");
    expect(door[buyingState(door, at(UNTIL))]).toBe("");
  });
});
