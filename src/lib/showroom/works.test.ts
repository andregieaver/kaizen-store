import { describe, expect, it } from "vitest";

import { CURVED, STROKE } from "./glsl/works";
import { labelType, plaqueWords, printed } from "./textures";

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

  it("stand as they are where they fit", () => {
    const words = set("Boats at Rest", ["Arthur Wesley Dow", "Oil on canvas, 1895"]);
    expect(words.map(({ text }) => text)).toEqual(["Boats at Rest", "Arthur Wesley Dow", "Oil on canvas, 1895"]);
    expect(words.map(({ font }) => size(font))).toEqual([25, 20, 18]);
    expect(words.map(({ font }) => font.split(" ")[0])).toEqual(["600", "400", "400"]);
  });

  it("are set a little smaller rather than broken, so that the year stays with what the work is made of", () => {
    const words = set("The Coiffure", ["Mary Cassatt", "Color aquatint and drypoint, 1890\u201391"]);
    expect(words.map(({ text }) => text)).toEqual(["The Coiffure", "Mary Cassatt", "Color aquatint and drypoint, 1890\u201391"]);
    expect(size(words[2].font)).toBeLessThan(18);
    expect(size(words[2].font)).toBeGreaterThan(15.1);
  });

  it("need no third line where a type a little smaller saves it", () => {
    const words = set("Skyline", ["Piet Mondrian", "Watercolor, ink and pencil on laid paper mounted on board, 1899"]);
    expect(words.map(({ text }) => text)).toHaveLength(4);
    expect(size(words[2].font)).toBeCloseTo(size(words[3].font), 6);
    expect(size(words[2].font)).toBeLessThan(18);
  });

  it("are broken into even lines, and never leave a year alone", () => {
    const words = set("The Bay of Marseille, Seen from L\u2019Estaque", ["Paul Cezanne", "Oil on canvas mounted on a composition board, 1885"]).map(({ text }) => text);
    expect(words[0].length).toBeGreaterThan(15);
    expect(words[1].length).toBeGreaterThan(15);
    expect(words.at(-1)).toMatch(/^\S.*board, 1885$/);
    expect(Math.abs(words.at(-1)!.length - words.at(-2)!.length)).toBeLessThan(12);
  });

  it("take a good grotesque where the store has no typeface of its own", () => {
    expect(labelType("sans-serif")).toBe('"Helvetica Neue", Inter, Roboto, "Segoe UI", sans-serif');
    expect(labelType("Arial, sans-serif")).toContain("Helvetica Neue");
    expect(labelType('"Fraunces", serif')).toBe('"Fraunces", serif');
  });

  it("go on in the next line where one is too long for the card, and lose nothing", () => {
    const long = "Colour aquatint and drypoint on laid paper, 1890 to 1891";
    const words = set("Woman Bathing", ["Mary Cassatt", long]);
    expect(words.length).toBeGreaterThan(3);
    expect(words.slice(2).map(({ text }) => text).join(" ")).toBe(long);
    for (const { text, font } of words) expect(text.length * 0.5 * size(font)).toBeLessThanOrEqual(276);
  });

  it("are set smaller where a card would be too full, and stay on it", () => {
    const words = set("The Wave off the Coast of Kanagawa, seen from the sea", ["Katsushika Hokusai, also known as Iitsu", "Woodblock print, ink and colour on paper, about 1831", "Demo store 2", "\u20ac 240"]);
    expect(size(words[0].font)).toBeLessThan(25);
    expect(size(words.at(-1)!.font)).toBeGreaterThan(11);
    for (const { at } of words) expect(at).toBeLessThanOrEqual(186);
  });
});
