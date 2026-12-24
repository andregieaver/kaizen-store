import { readFileSync, statSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { canSet, hasNoType, LABEL_FACE, LABEL_FILES, lacksBold } from "./label-type";
import { TYPE_BASE } from "./options";

/** A page's own fonts: which of them were asked for, by which words, and whether they come. */
interface Face { family: string; source: string; style: string; unicodeRange: string }
const page = { added: [] as Face[], here: false, comes: true, asked: [] as [string, string][] };
beforeEach(() => {
  Object.assign(page, { added: [], here: false, comes: true, asked: [] });
  vi.resetModules();
  vi.stubGlobal("FontFace", class { constructor(public family: string, public source: string, which: object) { Object.assign(this, which); } });
  vi.stubGlobal("document", {
    baseURI: "https://shop.example/en/gallery",
    fonts: {
      add: (face: Face) => page.added.push(face),
      check: () => page.here,
      load: (font: string, words: string) => {
        page.asked.push([font, words]);
        return page.comes ? Promise.resolve().then(() => (page.here = true)) : new Promise(() => undefined);
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("the typeface of a room's labels (D1080)", () => {
  it("is fetched from the page's own host, upright and italic, for a store that has none of its own", async () => {
    const { labelsCome, typeHere } = await import("./label-type");
    expect(typeHere("Pitcher")).toBe(false);
    expect(await labelsCome("ui-sans-serif, system-ui, sans-serif", "Pitcher kr 790")).toBe(true);
    expect(page.added.map(({ family, source }) => [family, source])).toEqual(LABEL_FILES.map(({ file }) => [LABEL_FACE, `url("https://shop.example${TYPE_BASE}${file}")`]));
    expect(page.asked).toEqual([[`400 20px "${LABEL_FACE}"`, "Pitcher kr 790"], [`italic 400 20px "${LABEL_FACE}"`, "Pitcher kr 790"]]);
    // It is there now: another room asks for nothing, and tells the page of nothing twice.
    expect(await labelsCome("sans-serif", "Moon jar")).toBe(true);
    expect([page.added.length, page.asked.length]).toEqual([LABEL_FILES.length, 2]);
  });

  it("is not fetched where the store has its own, where nothing is written, or where a letter is missing from it", async () => {
    const { labelsCome } = await import("./label-type");
    for (const [body, words] of [['"Fraunces", serif', "Pitcher"], ["sans-serif", " "], ["sans-serif", "\u0391\u03bc\u03c6\u03bf\u03c1\u03ad\u03b1\u03c2"], ["sans-serif", "Pitcher \u041a\u0443\u0432\u0448\u0438\u043d"]]) expect(await labelsCome(body, words)).toBe(false);
    expect(page.added).toEqual([]);
  });

  it("is not waited for longer than a moment", async () => {
    page.comes = false;
    const { labelsCome } = await import("./label-type");
    expect(await labelsCome("sans-serif", "Pitcher", 5)).toBe(false);
  });

  it("has every letter of the languages that are written in Latin ones, and says so of no other", () => {
    for (const words of ["Bl\u00e5b\u00e6r p\u00e5 \u00d8ya", "\u00c4rlig v\u00e5r", "Gr\u00fc\u00dfe aus K\u00f6ln", "L\u2019\u00c9t\u00e9 \u00e0 No\u00ebl, \u0152uvre", "El ni\u00f1o: \u00bfqu\u00e9?", "Za\u017c\u00f3\u0142\u0107 g\u0119\u015bl\u0105 ja\u017a\u0144", "\u010cesk\u00e1 \u0159eka", "\u0218tefan \u021a", "47 \u00d7 70 cm, 1892\u201393, kr 1\u00a0790 \u2605", ""]) expect(canSet(words), words).toBe(true);
    for (const words of ["\u0397 \u03b8\u03ac\u03bb\u03b1\u03c3\u03c3\u03b1", "\u041c\u043e\u0440\u0435", "\u6d6e\u4e16\u7d75", "Ti\u1ebfng Vi\u1ec7t"]) expect(canSet(words), words).toBe(false);
    // What the files are said to have is what those letters are.
    const ranges = LABEL_FILES.filter(({ style }) => style === "normal").flatMap(({ unicodeRange }) => unicodeRange.split(", ").map((range) => range.slice(2).split("-").map((v) => Number.parseInt(v, 16))));
    for (let code = 0x20; code < 0x2200; code += 1) {
      const letter = String.fromCodePoint(code), told = ranges.some(([from, to = from]) => code >= from && code <= to);
      if (/\p{L}/u.test(letter)) expect(canSet(letter), code.toString(16)).toBe(told);
    }
  });

  it("weighs less than forty kilobytes for most rooms, lies on our own host and has its licence beside it", () => {
    const weight = (range: string) => LABEL_FILES.filter(({ unicodeRange }) => unicodeRange.startsWith(range)).reduce((all, { file }) => all + statSync(`public${TYPE_BASE}${file}`).size, 0);
    expect(weight("U+0020")).toBeLessThan(40_000);
    expect(weight("U+0100")).toBeLessThan(21_000);
    for (const { file } of LABEL_FILES) expect(readFileSync(`public${TYPE_BASE}${file}`).subarray(0, 4).toString("latin1")).toBe("wOF2");
    expect(readFileSync(`public${TYPE_BASE}OFL.txt`, "utf8")).toMatch(/EB Garamond Project Authors[\s\S]*SIL OPEN FONT LICENSE Version 1\.1/);
  });

  it("is not taken for the store's own where a page names only the device's", () => {
    for (const none of ["sans-serif", "serif", "Arial, sans-serif", "ui-sans-serif, system-ui, sans-serif", "system-ui", '"Helvetica Neue"', '"Times New Roman", serif']) expect(hasNoType(none)).toBe(true);
    for (const own of ['"Fraunces", serif', '"Arial Narrow", sans-serif', "Georgia, serif"]) expect(hasNoType(own)).toBe(false);
  });

  it("is told of a store's own typeface that has no bold, whether its files say one weight or a range of them", () => {
    const faces = (...weights: string[]) => vi.stubGlobal("document", { fonts: new Set(weights.map((weight) => ({ family: '"Fraunces"', weight }))) });
    for (const [weights, lacks] of [[["400"], true], [["normal"], true], [["400", "500"], true], [["400", "700"], false], [["bold"], false], [["100 900"], false], [[], false]] as const) {
      faces(...weights);
      expect(lacksBold("Fraunces, serif"), weights.join()).toBe(lacks);
    }
    faces("400");
    expect(lacksBold('"Another", serif')).toBe(false);
  });
});
