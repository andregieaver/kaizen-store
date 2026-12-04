import { describe, expect, it } from "vitest";

import { ADVENT_CSS } from "./advent-css";
import {
  ADVENT_DAYS,
  ADVENT_IN_VIEW,
  ADVENT_LAYOUTS,
  ADVENT_LOOKS,
  ADVENT_MIXED,
  ADVENT_PARTS,
  ADVENT_SPANS,
  dayPriceMinor,
  daysUntil,
  doorPlaces,
  doorShows,
  doorState,
  flowSides,
  rowDoors,
} from "./advent";
import { adventDay, adventStart, doorDate } from "./advent-days";
import catalogue from "./fonts/google-fonts.json";
import { ADVENT_LOOK_FONTS, blockFonts, pageBlockSchema, type PageBlock } from "./page-content";
import { newBlock } from "./page-rows";

describe("a Christmas calendar's doors (D928)", () => {
  it("mixes the 24 doors once each, and the doors that take more room fill five rows of six exactly", () => {
    expect([...ADVENT_MIXED].sort((a, b) => a - b)).toEqual(Array.from({ length: ADVENT_DAYS }, (_, i) => i + 1));
    const cells = doorPlaces().reduce((sum, place) => sum + (place.span === "big" ? 4 : place.span ? 2 : 1), 0);
    expect(cells).toBe(30);
    expect(doorPlaces().find((place) => place.day === 24)).toEqual({ day: 24, span: ADVENT_SPANS[24], finish: "gold" });
  });

  it("in a line (a coverflow or a carousel, D930), runs 1 to 24 with no two neighbours alike", () => {
    const places = doorPlaces(false, true);
    expect(places.map((place) => place.day)).toEqual(Array.from({ length: ADVENT_DAYS }, (_, i) => i + 1));
    expect(places.every((place) => place.span === null)).toBe(true);
    for (let i = 1; i < places.length; i++) expect(places[i].finish, `doors ${i} and ${i + 1}`).not.toBe(places[i - 1].finish);
    expect(new Set(places.map((place) => place.finish))).toEqual(new Set([0, 1, 2, 3, "gold"]));
  });

  it("in number order, runs 1 to 24 with no door larger than another", () => {
    const places = doorPlaces(true);
    expect(places.map((place) => place.day)).toEqual(Array.from({ length: ADVENT_DAYS }, (_, i) => i + 1));
    expect(places.every((place) => place.span === null)).toBe(true);
  });

  it("gives neighbours different finishes, mostly, and uses every one of a look's four", () => {
    const places = doorPlaces();
    const same = places.slice(1).filter((place, i) => place.finish === places[i].finish).length;
    expect(same).toBeLessThan(4);
    for (const order of [doorPlaces(), doorPlaces(true)]) {
      for (const finish of [0, 1, 2, 3]) expect(order.filter((place) => place.finish === finish).length, `finish ${finish}`).toBeGreaterThanOrEqual(5);
    }
    // In order the doors are four rows of six: no door matches the one beside it or the one below it.
    const grid = doorPlaces(true);
    const touching = grid.flatMap((place, i) => [i % 6 < 5 ? grid[i + 1] : undefined, grid[i + 6]].map((next) => [place, next] as const));
    expect(touching.filter(([place, next]) => next && next.finish === place.finish).map(([place]) => place.day)).toEqual([]);
  });
});

describe("which door is today's", () => {
  it("starts on 1 December of the year it is, or the owner's own first day", () => {
    expect(adventStart(undefined, "2026-12-03")).toBe("2026-12-01");
    expect(adventStart(undefined, "2027-01-10")).toBe("2027-12-01");
    expect(adventStart("2026-11-28", "2026-12-03")).toBe("2026-11-28");
    expect(adventStart("not a day", "2026-12-03")).toBe("2026-12-01");
  });

  it("counts calendar days from the first: below 1 before it, above 24 after the last", () => {
    expect(adventDay("2026-12-01", "2026-11-30")).toBe(0);
    expect(adventDay("2026-12-01", "2026-12-01")).toBe(1);
    expect(adventDay("2026-12-01", "2026-12-24")).toBe(24);
    expect(adventDay("2026-12-01", "2026-12-25")).toBe(25);
    // Across the end of a month and a change of clocks alike.
    expect(adventDay("2026-10-20", "2026-11-02")).toBe(14);
    expect(doorDate("2026-11-28", 5)).toBe("2026-12-02");
  });

  it("shows a door only on its day or after, never before", () => {
    expect(doorShows(3, 3)).toBe(true);
    expect(doorShows(2, 3)).toBe(true);
    expect(doorShows(4, 3)).toBe(false);
    expect(doorShows(1, 0)).toBe(false);
    expect(doorShows(25, 30)).toBe(false);
    expect([doorState(2, 3), doorState(3, 3), doorState(4, 3)]).toEqual(["open", "today", "locked"]);
    expect([daysUntil(4, 3), daysUntil(10, 3), daysUntil(1, -2)]).toEqual([1, 7, 3]);
  });
});

describe("a door's day price", () => {
  it("takes the percent off in code, rounded to the nearest minor unit, at most 90 % and never below zero", () => {
    expect(dayPriceMinor(24_900, 25)).toBe(18_675);
    expect(dayPriceMinor(999, 33)).toBe(669);
    expect(dayPriceMinor(1000, 0)).toBe(1000);
    expect(dayPriceMinor(1000, undefined)).toBe(1000);
    expect(dayPriceMinor(1000, 100)).toBe(100);
    expect(dayPriceMinor(1000, -5)).toBe(1000);
  });
});

describe("the calendar in the page model", () => {
  let n = 0;
  const nextId = () => `advent-${++n}`;

  it("starts with 24 empty doors and passes the schema", () => {
    const block = newBlock("advent", nextId);
    expect(block.type).toBe("advent");
    expect(pageBlockSchema.safeParse(block).success).toBe(true);
  });

  it("holds exactly 24 doors, each a product or none", () => {
    const block = newBlock("advent", nextId);
    if (block.type !== "advent") throw new Error("not a calendar");
    expect(pageBlockSchema.safeParse({ ...block, doors: block.doors.slice(1) }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, doors: block.doors.map((door, i) => (i === 0 ? { productId: "not an id" } : door)) }).success).toBe(false);
    const product = "8f0c1c4e-6a0b-4c55-9a8e-2d5b8f1d2a11";
    const campaign = "2b8e7f61-6a4d-4f0e-8c3a-7d9e1b2c3d44";
    const filled = { ...block, doors: block.doors.map((door, i) => (i === 4 ? { productId: product, campaignId: campaign } : door)), look: "candy", start: "2026-11-28", inOrder: true };
    expect(pageBlockSchema.safeParse(filled).success).toBe(true);
    expect(pageBlockSchema.safeParse({ ...block, look: "disco" }).success).toBe(false);
    for (const look of ADVENT_LOOKS.filter((look) => look !== "night")) expect(pageBlockSchema.safeParse({ ...block, look }).success, look).toBe(true);
    expect(pageBlockSchema.safeParse({ ...block, start: "28 November" }).success).toBe(false);
  });

  it("takes any layout but the grid's default, and hides only the parts it knows, down to the doors alone (D930)", () => {
    const block = newBlock("advent", nextId);
    if (block.type !== "advent") throw new Error("not a calendar");
    for (const layout of ADVENT_LAYOUTS.filter((layout) => layout !== "grid")) {
      for (const look of ADVENT_LOOKS) expect(pageBlockSchema.safeParse({ ...block, layout, look: look === "night" ? undefined : look }).success, `${layout} ${look}`).toBe(true);
    }
    expect(pageBlockSchema.safeParse({ ...block, layout: "grid" }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, layout: "spiral" }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, hide: [...ADVENT_PARTS] }).success).toBe(true);
    for (const part of ADVENT_PARTS) expect(pageBlockSchema.safeParse({ ...block, hide: [part] }).success, part).toBe(true);
    expect(pageBlockSchema.safeParse({ ...block, hide: ["doors"] }).success).toBe(false);
  });

  it("starts a coverflow or a carousel at door 1 or today's, and shows the doors the owner chose, whole numbers only (D931)", () => {
    const block = newBlock("advent", nextId);
    if (block.type !== "advent") throw new Error("not a calendar");
    expect(pageBlockSchema.safeParse({ ...block, layout: "coverflow", from: 1 }).success).toBe(true);
    expect(pageBlockSchema.safeParse({ ...block, from: 2 }).success).toBe(false);
    for (const layout of ["coverflow", "carousel"] as const) {
      for (const inView of ADVENT_IN_VIEW[layout].filter(Boolean)) expect(pageBlockSchema.safeParse({ ...block, layout, inView }).success, `${layout} ${inView}`).toBe(true);
    }
    for (const inView of [0, 2, 10, 4.5, "5"]) expect(pageBlockSchema.safeParse({ ...block, layout: "carousel", inView }).success, String(inView)).toBe(false);
  });

  it("counts a coverflow's doors either side and a carousel's doors in view from the one number, within each layout's own (D931)", () => {
    expect(flowSides(undefined)).toBe(3);
    expect(ADVENT_IN_VIEW.coverflow.map((inView) => 2 * flowSides(inView) + 1)).toEqual([...ADVENT_IN_VIEW.coverflow]);
    expect([3, 4, 6, 8].map(flowSides)).toEqual([2, 2, 2, 3]);
    expect(rowDoors(undefined)).toBeNull();
    expect(ADVENT_IN_VIEW.carousel.filter(Boolean).map(rowDoors)).toEqual([3, 4, 5]);
    expect([7, 9].map(rowDoors)).toEqual([5, 5]);
  });
});

describe("the calendar's looks", () => {
  let n = 0;
  const nextId = () => `look-${++n}`;

  it("installs the typeface of a look that has one with the page, as a block's own font, and no font for the others", () => {
    const block = newBlock("advent", nextId);
    if (block.type !== "advent") throw new Error("not a calendar");
    expect(blockFonts({ ...block, look: "gilded" } as PageBlock)).toEqual(["Cormorant Garamond"]);
    expect(blockFonts({ ...block, look: "frost" } as PageBlock)).toEqual(["Josefin Sans"]);
    expect(blockFonts({ ...block, look: "workshop" } as PageBlock)).toEqual(["Alfa Slab One"]);
    expect(blockFonts({ ...block, look: "hygge" } as PageBlock)).toEqual(["Jost"]);
    expect(blockFonts({ ...block, look: "gingerbread" } as PageBlock)).toEqual(["Fredoka"]);
    expect(blockFonts({ ...block, look: "market" } as PageBlock)).toEqual(["Bree Serif"]);
    expect(blockFonts({ ...block, look: "riviera" } as PageBlock)).toEqual(["Fraunces"]);
    expect(blockFonts({ ...block, look: "neon" } as PageBlock)).toEqual(["Unbounded"]);
    expect(blockFonts({ ...block, look: "candy" } as PageBlock)).toEqual([]);
    expect(blockFonts(block)).toEqual([]);
    const families = new Set((catalogue as [string, ...unknown[]][]).map(([family]) => family));
    for (const family of Object.values(ADVENT_LOOK_FONTS)) expect(families.has(family), family).toBe(true);
  });

  it("gives every look but the default its own colours, and each of its animations one name", () => {
    for (const look of ADVENT_LOOKS.filter((look) => look !== "night")) expect(ADVENT_CSS, look).toContain(`.kfa[data-look=${look}]{`);
    const names = [...ADVENT_CSS.matchAll(/@keyframes ([\w-]+)/g)].map((match) => match[1]);
    expect(names.length).toBe(new Set(names).size);
    for (const look of Object.keys(ADVENT_LOOK_FONTS)) {
      expect(ADVENT_CSS, look).toMatch(new RegExp(`\\.kfa\\[data-look=${look}\\]\\{[^}]*--kfa-font:`));
      expect(ADVENT_CSS, `${look} draws its numbers and heading in its typeface`).toContain(`.kfa[data-look=${look}] :is(.kfa-title,.kfa-num`);
    }
  });
});

describe("the calendar's stylesheet", () => {
  it("keeps every rule under its own prefix and stills the motion for those who ask", () => {
    const selectors = ADVENT_CSS.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "")
      .replace(/@(media|container)[^{]+\{/g, "")
      .match(/(^|\})\s*([^{}@]+)\{/g)
      ?.map((rule) => rule.replace(/^\}?\s*/, "").replace(/\{$/, "").trim())
      .filter(Boolean);
    expect(selectors?.length).toBeGreaterThan(20);
    for (const selector of selectors ?? []) {
      for (const part of selector.split(",")) expect(part.trim(), selector).toMatch(/^\.kfa/);
    }
    expect(ADVENT_CSS).toContain("prefers-reduced-motion:reduce");
    // A look's own motion (gold dust, sprinkles, glints, confetti) is drawn by a rule that outranks `.kfa-snow`, so the stilling wins by
    // `!important`, never by order.
    const still = ADVENT_CSS.slice(ADVENT_CSS.indexOf("prefers-reduced-motion:reduce"));
    expect(still).toMatch(/^[^}]*\.kfa-snow[^{]*\{animation:none!important\}/);
    // The coverflow's glide is set by a rule of more weight than the stilling's, so it too goes by `!important` (D930).
    expect(still).toMatch(/\.kfa-cf \.kfa-slot[^{]*\{transition:none!important\}/);
  });

  it("sizes the coverflow from the container and lets the carousel's row scroll and snap (D930)", () => {
    expect(ADVENT_CSS).toMatch(/\.kfa-cf\{--kfa-cf-w:[^;]+;--kfa-cf-x:/);
    expect(ADVENT_CSS).toMatch(/\.kfa-car\{[^}]*overflow-x:auto[^}]*scroll-snap-type:x mandatory/);
    expect(ADVENT_CSS).toContain(".kfa-car .kfa-slot{flex:none;");
  });

  it("fills a carousel's width with the doors in view, whole and snapped to their start, three at most on a phone (D931)", () => {
    expect(ADVENT_CSS).toContain(".kfa-car[data-n] .kfa-slot{width:calc((100% - (var(--kfa-n) - 1)*var(--kfa-g))/var(--kfa-n));scroll-snap-align:start}");
    const phone = ADVENT_CSS.slice(ADVENT_CSS.indexOf("@container (max-width:640px)"));
    expect(phone.slice(0, phone.indexOf("\n}"))).toContain(".kfa-car[data-n]{--kfa-n:min(var(--kfa-v),3)}");
  });
});
