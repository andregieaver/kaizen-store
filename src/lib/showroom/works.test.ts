import { describe, expect, it } from "vitest";

import { CURVED, STROKE } from "./glsl/works";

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
