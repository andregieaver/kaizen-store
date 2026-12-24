import { describe, expect, it } from "vitest";

import { CURVED, STROKE } from "./glsl/works";
import { labelType, plaqueWords, printed, signType, spread } from "./textures";

/** A few lines of the shader's language made into the browser's own, one number where the shader has two. */
function run(words: string, names: string[], gives: string): (...values: number[]) => number[] {
  const plain = words.replace(/\bvec2 /g, "let ");
  const made = new Function("dot", ...names, `${plain}\nreturn [${gives}];`);
  return (...values) => made((a: number, b: number) => a * b, ...values) as number[];
}

describe("a work seen closer than its file is fine (D1080)", () => {
  const curved = run(CURVED, ["t"], "w0, w1, w2, w3");
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);

  it("shows the file's own dots where they are, and never lighter or darker for being drawn larger", () => {
    curved(0).forEach((share, i) => expect(share).toBeCloseTo(i === 1 ? 1 : 0, 9));
    curved(1).forEach((share, i) => expect(share).toBeCloseTo(i === 2 ? 1 : 0, 9));
    for (const t of steps) expect(curved(t).reduce((all, share) => all + share, 0)).toBeCloseTo(1, 9);
  });

  it("keeps an even passage from one colour to another even", () => {
    for (const t of steps) expect(curved(t).reduce((all, share, i) => all + share * (i - 1), 0)).toBeCloseTo(t, 9);
  });
});

describe("the relief a painting is given from its own picture (D1080)", () => {
  const lean = (c: number) => run(STROKE, ["c"], "lean")(c)[0];

  it("comes from strokes: a hard edge between black and white, as in a print or a photograph, gives less than a brush does", () => {
    const edge = Math.log(1.05 / 0.05);
    expect(Math.abs(lean(edge))).toBeLessThan(Math.abs(lean(0.06)));
  });

  it("is low however strong the picture, and none where it is one colour", () => {
    for (let c = -4; c <= 4; c += 0.05) expect(Math.abs(lean(c))).toBeLessThan(0.19);
    expect(lean(0)).toBeCloseTo(0, 9);
  });

  it("leans away from the lighter side, which lies higher", () => {
    expect(lean(0.2)).toBeLessThan(0);
    expect(lean(-0.2)).toBeCloseTo(-lean(0.2), 9);
  });
});

describe("the words on a plaque (D1080)", () => {
  /** A pen that takes every letter for half as wide as its type is high. */
  const pen = () => {
    const g = { font: "", measureText: (text: string) => ({ width: text.length * 0.5 * size(g.font) }) as TextMetrics };
    return g;
  };
  const size = (font: string) => Number(/([\d.]+)px/.exec(font)![1]);
  const set = (title: string, lines: string[]) => plaqueWords(pen(), { title, lines }, printed(12), "sans-serif");

  it("stand as they are where they fit, and the year by itself", () => {
    const words = set("Boats at Rest", ["Arthur Wesley Dow", "Oil on canvas, 1895"]);
    expect(words.map(({ text }) => text)).toEqual(["Boats at Rest", "Arthur Wesley Dow", "Oil on canvas", "1895"]);
    expect(words.map(({ font }) => size(font))).toEqual([24, 19, 19, 19]);
    expect(words.map(({ font }) => font.split(" ")[0])).toEqual(["italic", "400", "400", "400"]);
  });

  it("part only a year from what stands before it, never a price or a size", () => {
    const lines = (...given: string[]) => set("Boats", given).slice(1).map(({ text }) => text);
    expect(lines("Color aquatint, 1890\u201391")).toEqual(["Color aquatint", "1890\u201391"]);
    expect(lines("Ink, colour, about 1831")).toEqual(["Ink, colour", "about 1831"]);
    expect(lines("42 \u00d7 59,4 cm", "Fra 12\u00a0490,00\u00a0kr")).toEqual(["42 \u00d7 59,4 cm", "Fra 12 490,00 kr"]);
    expect(lines("Ink, wash and chalk")).toEqual(["Ink, wash and chalk"]);
  });

  it("are set a little smaller rather than broken", () => {
    const words = set("The Coiffure", ["Mary Cassatt", "Soft-ground etching on wove paper, 1890"]);
    expect(words.map(({ text }) => text)).toEqual(["The Coiffure", "Mary Cassatt", "Soft-ground etching on wove paper", "1890"]);
    expect(size(words[2].font)).toBeLessThan(19);
    expect(size(words[2].font)).toBeGreaterThan(16.1);
    expect(size(words[3].font)).toBe(19);
  });

  it("are broken as a typesetter does: after a comma, into even lines, and with no small word left hanging", () => {
    const title = (text: string) => set(text, []).map((row) => row.text);
    expect(title("The Bay of Marseille, Seen from L\u2019Estaque")).toEqual(["The Bay of Marseille,", "Seen from L\u2019Estaque"]);
    expect(title("Under the Great Wave off Kanagawa")).toEqual(["Under the Great Wave", "off Kanagawa"]);
    const words = set("Skyline", ["Piet Mondrian", "Watercolor, ink and pencil on laid paper mounted on board, 1899"]);
    expect(words.map(({ text }) => text).slice(2)).toEqual(["Watercolor, ink and pencil", "on laid paper mounted on board", "1899"]);
    expect(size(words[2].font)).toBeCloseTo(size(words[3].font), 6);
  });

  it("slant the title in scripts that have italics, and make it heavier in the others", () => {
    const first = (title: string) => set(title, [])[0].font;
    for (const title of ["\u00c5rets f\u00f8rste sn\u00f8, nr. 3", "\u0420\u0430\u0441\u0441\u0432\u0435\u0442", "1917"]) expect(first(title)).toMatch(/^italic 400 /);
    for (const title of ["\u795e\u5948\u5ddd\u6c96\u6d6a\u88cf", "\u05d1\u05d5\u05e7\u05e8"]) expect(first(title)).toMatch(/^600 /);
  });

  it("take a printer's typeface where the store has none of its own", () => {
    expect(labelType("sans-serif")).toBe('"Times New Roman", Times, serif');
    expect(labelType("Arial, sans-serif")).toContain("Times");
    expect(labelType('"Fraunces", serif')).toBe('"Fraunces", serif');
  });

  it("go on in the next line where one is too long for the card, and lose nothing", () => {
    const long = "Colour aquatint and drypoint on laid paper, 1890 to 1891";
    const words = set("Woman Bathing", ["Mary Cassatt", long]);
    expect(words.length).toBeGreaterThan(3);
    expect(words.slice(2).map(({ text }) => text).join(" ")).toBe(long.replace(", 1890", " 1890"));
    for (const { text, font } of words) expect(text.length * 0.5 * size(font)).toBeLessThanOrEqual(276);
  });

  it("are set smaller where a card would be too full, and stay on it", () => {
    const words = set("The Wave off the Coast of Kanagawa, seen from the sea", ["Katsushika Hokusai, also known as Iitsu", "Woodblock print, ink and colour on paper, about 1831", "Demo store 2", "\u20ac 240"]);
    expect(size(words[0].font)).toBeLessThan(24);
    expect(size(words.at(-1)!.font)).toBeGreaterThan(11);
    for (const { at } of words) expect(at).toBeLessThanOrEqual(186);
  });
});

describe("the store's name on the wall, cut from film (D1080)", () => {
  it("is set in the store's own typeface, and only without one in a sign-maker's", () => {
    expect(signType('"Fraunces", serif')).toBe('"Fraunces", serif');
    expect(signType("Arial Narrow, sans-serif")).toBe("Arial Narrow, sans-serif");
    for (const font of ["serif", "sans-serif", "ui-sans-serif, system-ui, sans-serif", '"Times New Roman", Times, serif', "Arial"]) expect(signType(font)).toMatch(/^"Helvetica Neue"/);
  });

  it("has the small line's letters apart, but not those of a script that joins them", () => {
    expect(spread("To 1920", true).replaceAll("\u200a", "")).toBe("TO 1920");
    expect(spread("To 1920", true).length).toBeGreaterThan(spread("To 1920", false).length);
    expect(spread("معرض الشتاء", true)).toBe("معرض الشتاء");
  });
});
