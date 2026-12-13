import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageRowSchema, type PageRow } from "./page-content";
import { picturesAtUrls, withSmallCopies } from "./page-images";
import { blockStyle, partCss, rowStyle } from "./part-css";
import { partStyleAt } from "./part-css.testing";
import { focusCss, pictureMark, pictureSizeAt, type PicturesAt } from "./part-styles";
import { mapTemplateMedia } from "./template-content";

/** A picture of its own per screen size, and its focal point (D971). */

const file = (name: string, width = 1600, height = 900) => ({ url: `https://cdn.example.com/${name}.webp`, width, height });
const WIDTHS = { sm: 400, md: 900, lg: 1100, xl: 1400 } as const;

describe("which picture a size shows", () => {
  it("is its own, else the next larger size's, else the main one", () => {
    const at: PicturesAt = { sm: file("phone"), lg: file("laptop") };
    expect(pictureSizeAt(at, "xl")).toBe("xl");
    expect(pictureSizeAt(at, "lg")).toBe("lg");
    expect(pictureSizeAt(at, "md")).toBe("lg");
    expect(pictureSizeAt(at, "sm")).toBe("sm");
    expect(pictureSizeAt(undefined, "sm")).toBe("xl");
    expect(pictureSizeAt({ md: file("tablet") }, "lg")).toBe("xl");
  });

  it("writes a focal point as where the picture is cut from, and nothing for the middle", () => {
    expect(focusCss({ x: 30, y: 70 })).toBe("30% 70%");
    expect(focusCss({ x: 50, y: 50 })).toBeUndefined();
    expect(focusCss(undefined)).toBeUndefined();
  });
});

const row = (background: unknown): PageRow =>
  pageRowSchema.parse({ id: "hero", type: "row", layout: "1", background, columns: [{ id: "c", blocks: [] }] }) as PageRow;

describe("a picture background by size", () => {
  it("keeps the pictures and focal points the schema allows, and none where no size has one", () => {
    const parsed = row({ type: "image", image: { ...file("main"), focus: { x: 20, y: 80 } }, overlay: null, atSize: { sm: { ...file("phone", 900, 1600), focus: { x: 50, y: 30 } } } });
    expect(parsed.background).toMatchObject({ image: { focus: { x: 20, y: 80 } }, atSize: { sm: { url: file("phone").url, focus: { x: 50, y: 30 } } } });
    const empty = row({ type: "image", image: file("main"), overlay: null, atSize: {} }).background;
    expect(empty?.type === "image" && empty.atSize).toBeUndefined();
    expect(() => row({ type: "image", image: { ...file("main"), focus: { x: 101, y: 0 } }, overlay: null })).toThrow();
  });

  it("shows each picture only at the sizes it is for", () => {
    const hero = row({ type: "image", image: file("main"), overlay: null, atSize: { sm: file("phone", 900, 1600), lg: file("laptop") } });
    const css = partCss([hero], "site", DEFAULT_BREAKPOINTS);
    const classes = rowStyle(hero).className.split(" ");
    const shown = (size: "xl" | "lg" | "md" | "sm", width: number) =>
      partStyleAt(css, classes, width, (s) => s.includes(`[data-kz-pic="${pictureMark("hero", size)}"]`)).display !== "none";
    expect([shown("xl", WIDTHS.xl), shown("lg", WIDTHS.xl), shown("sm", WIDTHS.xl)]).toEqual([true, false, false]);
    // Large's picture on Large and on Medium, which has none of its own.
    expect([shown("xl", WIDTHS.lg), shown("lg", WIDTHS.lg), shown("lg", WIDTHS.md), shown("xl", WIDTHS.md)]).toEqual([false, true, true, false]);
    expect([shown("xl", WIDTHS.sm), shown("lg", WIDTHS.sm), shown("sm", WIDTHS.sm)]).toEqual([false, false, true]);
    // One picture alone needs no rule.
    expect(rowStyle(row({ type: "image", image: file("main"), overlay: null })).rules.some((rule) => rule.selector.includes("data-kz-pic"))).toBe(false);
  });

  it("does the same for a picture component", () => {
    const block = { id: "pic", type: "image" as const, image: { ...file("main"), alt: "Skilt" }, caption: "", atSize: { sm: file("phone", 900, 1600) } };
    const rules = blockStyle(block, "site").rules.filter((rule) => rule.selector.includes("data-kz-pic"));
    expect(rules.map((rule) => rule.selector.split(" ").slice(1).join(" "))).toEqual([`[data-kz-pic="pic:xl"]`, `[data-kz-pic="pic:sm"]`]);
  });
});

describe("the files of a picture by size", () => {
  const hero = row({ type: "image", image: file("main"), overlay: null, atSize: { sm: file("phone", 900, 1600) } });
  const content = { title: "Side", slug: "side", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows: [hero] };

  it("are listed for the library and given their small copies", () => {
    expect(picturesAtUrls(content)).toEqual([file("phone").url]);
    const filled = withSmallCopies(content, (url) => url.replace(".webp", "-480.webp"));
    const background = filled.rows[0].background;
    expect(background?.type === "image" && background.atSize?.sm?.small).toBe("https://cdn.example.com/phone-480.webp");
  });

  it("come along with a saved part copied to another site, and a size whose file cannot leaves the larger size's picture", () => {
    const copied = mapTemplateMedia("row", hero, (url) => url.replace("cdn.example.com", "copy.example.com")) as PageRow;
    expect(copied.background?.type === "image" && copied.background.atSize?.sm?.url).toBe("https://copy.example.com/phone.webp");
    const without = mapTemplateMedia("row", hero, (url) => (url.includes("phone") ? null : url)) as PageRow;
    expect(without.background).toMatchObject({ type: "image", image: { url: file("main").url } });
    expect(without.background).not.toHaveProperty("atSize");
  });
});
