import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { SIZES } from "./breakpoints";
import type { PageRow } from "./page-content";
import { rowStyle, typographyRules } from "./part-css";
import { FLUID, fluidSize } from "./part-styles";
import { headingDefaultSize } from "./typography";

/** Sizes that scale with the screen (D970): a part's text sizes and spacing slide from their phone values to their computer values. */

/** What a slide gives at a screen `width` pixels wide (16 pixels a rem): its `calc()` worked out and held by its `clamp()`. */
function at(css: string, width: number): number {
  const match = /^clamp\(([\d.-]+)(px|rem), calc\(([\d.-]+)(?:px|rem) \+ ([\d.-]+) \* \(var\(--kz-vw, 1vw\) - ([\d.]+)px\)\), ([\d.-]+)(?:px|rem)\)$/.exec(css);
  if (!match) throw new Error(`not a slide: ${css}`);
  const unit = match[2] === "rem" ? 16 : 1;
  const [low, start, per, from, high] = [match[1], match[3], match[4], match[5], match[6]].map(Number);
  const value = start * unit + per * (width / 100 - from);
  return Math.min(high * unit, Math.max(low * unit, value));
}

describe("a size that slides", () => {
  it("is its phone value on a phone, its computer value on a computer, and between them in between", () => {
    const css = fluidSize(16, 32, "px");
    expect(at(css, FLUID.from)).toBeCloseTo(16, 2);
    expect(at(css, FLUID.to)).toBeCloseTo(32, 2);
    expect(at(css, (FLUID.from + FLUID.to) / 2)).toBeCloseTo(24, 1);
    expect(at(css, 320)).toBe(16);
    expect(at(css, 2560)).toBe(32);
  });

  it("keeps rem in rem, and slides down as well as up", () => {
    const css = fluidSize(2, 3, "rem");
    expect(css.startsWith("clamp(2rem, calc(2rem + ")).toBe(true);
    expect(at(css, FLUID.to)).toBeCloseTo(48, 2);
    const down = fluidSize(40, 10, "px");
    expect(at(down, FLUID.from)).toBeCloseTo(40, 2);
    expect(at(down, FLUID.to)).toBeCloseTo(10, 2);
  });

  it("is the one value where both are the same", () => {
    expect(fluidSize(24, 24, "px")).toBe("24px");
  });
});

const sides = (n: number) => ({ top: n, right: n, bottom: n, left: n });
const row = (extra: Partial<PageRow> = {}): PageRow => ({
  id: "r",
  type: "row",
  layout: "1",
  columns: [{ id: "c", blocks: [] }],
  style: { padding: sides(80) },
  at: { sm: { style: { padding: sides(20) } } },
  ...extra,
});
const boxAt = (r: PageRow) => {
  const rule = rowStyle(r).rules.find((x) => "sizes" in x && Object.keys(x.sizes.xl).some((k) => k.startsWith("padding")));
  if (!rule || !("sizes" in rule)) throw new Error("no box rule");
  return rule.sizes;
};

describe("a part whose sizes scale with the screen", () => {
  it("slides each side of its spacing that differs from phone to computer, at every size", () => {
    expect(boxAt(row()).xl["padding-top"]).toBe("80px");
    expect(boxAt(row()).sm["padding-top"]).toBe("20px");
    const sliding = boxAt(row({ fluid: true }));
    for (const size of SIZES) expect(sliding[size]["padding-top"]).toBe(fluidSize(20, 80, "px"));
  });

  it("slides a side that is set on one end only from or to nothing, and leaves equal sides as they are", () => {
    const sliding = boxAt(row({ fluid: true, style: { padding: { top: 40, right: 16, bottom: 0, left: 16 } }, at: { sm: { style: { padding: { top: 8, right: 16, bottom: 24, left: 16 } } } } }));
    expect(sliding.xl["padding-top"]).toBe(fluidSize(8, 40, "px"));
    expect(sliding.xl["padding-bottom"]).toBe(fluidSize(24, 0, "px"));
    expect(sliding.xl["padding-right"]).toBe("16px");
  });

  it("slides a heading's size between its level's phone and computer sizes where none is set", () => {
    const heading = { id: "h", type: "heading", text: "Hei", level: 1, fluid: true } as const;
    const [text] = typographyRules(heading);
    if (!("sizes" in text)) throw new Error("no sizes");
    const small = parseFloat(headingDefaultSize(1, "sm"));
    const large = parseFloat(headingDefaultSize(1, "xl"));
    expect(small).not.toBe(large);
    for (const size of SIZES) expect(text.sizes[size]["font-size"]).toBe(fluidSize(small, large, "rem"));
    const [still] = typographyRules({ ...heading, fluid: undefined });
    if (!("sizes" in still)) throw new Error("no sizes");
    expect(still.sizes.xl["font-size"]).toBe(headingDefaultSize(1, "xl"));
  });

  it("slides a set size between pixels and rem, and leaves sizes in per cent, em or vw stepping", () => {
    const set = (xl: { value: number; unit: "px" | "rem" | "em" }, sm: { value: number; unit: "px" | "rem" | "em" }) => {
      const heading = { id: "h", type: "heading", text: "Hei", level: 2, fluid: true, typography: { text: { size: xl } }, at: { sm: { typography: { text: { size: sm } } } } } as const;
      const [text] = typographyRules(heading);
      if (!("sizes" in text)) throw new Error("no sizes");
      return text.sizes;
    };
    expect(set({ value: 64, unit: "px" }, { value: 32, unit: "px" }).md["font-size"]).toBe(fluidSize(32, 64, "px"));
    expect(set({ value: 4, unit: "rem" }, { value: 32, unit: "px" }).xl["font-size"]).toBe(fluidSize(32, 64, "px"));
    const em = set({ value: 3, unit: "em" }, { value: 2, unit: "em" });
    expect([em.xl["font-size"], em.sm["font-size"]]).toEqual(["3em", "2em"]);
  });
});
