import { describe, expect, it } from "vitest";

import { BOX_KINDS, BOX_RULES_MAX, BOX_WIDTH, boxCss, boxMark, boxOf, ownBoxCss } from "./part-css";
import { siteBoxSchema } from "./theme-schema";
import { boxTabValue as themeTabValue, cleanBox, withBoxTab as withThemeTab } from "./site-box-tab";
import { templateSettings, THEME_TEMPLATE_KEYS } from "./theme";

const CAT = "0b6f4c1e-3f7a-4c5e-9a1d-2b3c4d5e6f70";

describe("a boxed site (D1051)", () => {
  it("writes nothing where nothing is boxed", () => {
    expect(boxCss(undefined)).toBe("");
    expect(boxCss({ boxed: false })).toBe("");
    expect(boxCss({ boxed: false, rules: [{ kind: "article", boxed: false }] })).toBe("");
  });

  it("boxes the whole site, the header over the page too, at its width and outside colour", () => {
    const css = boxCss({ boxed: true, width: 1100, outside: "#eeeeee" });
    expect(css).toContain(":root{--kz-box:1100px;--kz-box-outside:#eeeeee}");
    expect(css).toMatch(/\nbody\{--kz-box:1100px;max-width:var\(--kz-box,1280px\);margin-inline:auto;width:100%\}/);
    expect(css).toContain("body [data-header-wrap]{max-width:var(--kz-box,1280px);margin-inline:auto}");
    expect(css).toContain("html{background:var(--kz-box-outside");
  });

  it("lays exceptions over the site, a category's more specific than a kind's", () => {
    const css = boxCss({
      boxed: true,
      rules: [
        { term: CAT, boxed: true, width: 900 },
        { kind: "product", boxed: false },
      ],
    });
    const kind = css.indexOf('body:has([data-box-kind="product"]) [data-header-wrap]{max-width:none');
    const term = css.indexOf(`html:root body:has([data-box-terms~="${CAT}"]){--kz-box:900px`);
    expect(kind).toBeGreaterThan(0);
    // Written after the kinds' and one `:root` heavier, so it wins over them.
    expect(term).toBeGreaterThan(kind);
  });

  it("boxes only the exceptions' pages where the site is not boxed", () => {
    const css = boxCss({ boxed: false, rules: [{ kind: "article", boxed: true }] });
    expect(css).not.toMatch(/\nbody\{/);
    expect(css).toContain('body:has([data-box-kind="article"]){max-width:var(--kz-box,1280px)');
  });

  it("writes only checked values: a bad colour, id or kind is left out, a width kept within bounds", () => {
    const css = boxCss({
      boxed: true,
      width: 99999,
      outside: "red;}body{x:y",
      rules: [{ term: '"]{} body{', boxed: true }, { kind: "x" as never, boxed: true }],
    });
    expect(css).toContain("--kz-box:3200px");
    expect(css).not.toContain("red");
    expect(css).not.toContain("x:y");
    expect(css.split("\n")).toHaveLength(4);
  });

  it("a page's own choice is the heaviest", () => {
    expect(ownBoxCss(undefined)).toBe("");
    expect(ownBoxCss({ boxed: false })).toContain("html:root:root body:has([data-box-own]),html:root:root body:has([data-box-own]) [data-header-wrap]{max-width:none");
    expect(ownBoxCss({ boxed: true, width: 1000 })).toContain("html:root:root body:has([data-box-own]){--kz-box:1000px;");
  });

  it("marks a page with its kind, its terms and its own choice", () => {
    expect(boxMark("page")).toEqual({ "data-box-kind": "page" });
    expect(boxMark("product", [CAT.toUpperCase(), "not-an-id"], { boxed: true })).toEqual({
      "data-box-kind": "product",
      "data-box-terms": CAT,
      "data-box-own": "",
    });
  });

  it("is kept by the Theme tab, and a tab from before it leaves it as it was", () => {
    const settings = templateSettings(THEME_TEMPLATE_KEYS[0]);
    const boxed = withThemeTab(settings, { ...themeTabValue(settings), box: { boxed: true, width: 1200 } });
    expect(boxed.layout.box).toEqual({ boxed: true, width: 1200 });
    expect(themeTabValue(boxed).box).toEqual({ boxed: true, width: 1200 });
    const { box: _box, ...older } = themeTabValue(boxed);
    void _box;
    expect(withThemeTab(boxed, older).layout.box).toEqual({ boxed: true, width: 1200 });
    expect(withThemeTab(boxed, { ...older, box: null }).layout.box).toBeUndefined();
    expect(cleanBox({ boxed: false, rules: [] })).toBeUndefined();
  });

  it("accepts an exception naming a kind or a term, never both or neither", () => {
    expect(siteBoxSchema.safeParse({ boxed: true, rules: [{ kind: "page", boxed: false }] }).success).toBe(true);
    expect(siteBoxSchema.safeParse({ boxed: true, rules: [{ term: CAT, boxed: false }] }).success).toBe(true);
    expect(siteBoxSchema.safeParse({ boxed: true, rules: [{ boxed: false }] }).success).toBe(false);
    expect(siteBoxSchema.safeParse({ boxed: true, rules: [{ kind: "page", term: CAT, boxed: false }] }).success).toBe(false);
    expect(siteBoxSchema.safeParse({ boxed: true, outside: "red" }).success).toBe(false);
  });

  it("checks a box with the same bounds part-css.ts keeps", () => {
    const rules = Array.from({ length: BOX_RULES_MAX }, () => ({ kind: BOX_KINDS[3], boxed: true }));
    expect(siteBoxSchema.safeParse({ boxed: true, width: BOX_WIDTH.min, rules }).success).toBe(true);
    expect(siteBoxSchema.safeParse({ boxed: true, width: BOX_WIDTH.max }).success).toBe(true);
    expect(siteBoxSchema.safeParse({ boxed: true, width: BOX_WIDTH.max + 1 }).success).toBe(false);
    expect(siteBoxSchema.safeParse({ boxed: true, width: BOX_WIDTH.min - 1 }).success).toBe(false);
    expect(siteBoxSchema.safeParse({ boxed: true, rules: [...rules, rules[0]] }).success).toBe(false);
    for (const kind of BOX_KINDS) expect(siteBoxSchema.safeParse({ boxed: true, rules: [{ kind, boxed: false }] }).success).toBe(true);
  });

  it("gives the canvas the box the site's rules give a page, in their order", () => {
    const site = { boxed: true, width: 1100, outside: "#eeeeee", rules: [{ kind: "product" as const, boxed: false }, { term: CAT, boxed: true, width: 900 }] };
    expect(boxOf(undefined, "page", [])).toBeNull();
    expect(boxOf(site, "page", [])).toEqual({ width: 1100, outside: "#eeeeee" });
    expect(boxOf(site, "product", [])).toBeNull();
    // A category's exception wins over its kind's; the page's own wins over both.
    expect(boxOf(site, "product", [CAT])).toEqual({ width: 900, outside: "#eeeeee" });
    expect(boxOf(site, "product", [CAT], { boxed: false })).toBeNull();
    expect(boxOf(site, "page", [], { boxed: true })).toEqual({ width: 1100, outside: "#eeeeee" });
    // Not boxed, an exception boxes its pages at the site's width or 1280, and an odd width is held in bounds.
    expect(boxOf({ boxed: false, rules: [{ kind: "article", boxed: true }] }, "article", [])).toEqual({ width: BOX_WIDTH.fallback, outside: undefined });
    expect(boxOf({ boxed: true, width: 99999 }, "page", [])).toEqual({ width: BOX_WIDTH.max, outside: undefined });
  });
});
