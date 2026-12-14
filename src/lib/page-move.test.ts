import { describe, expect, it } from "vitest";

import { pageMoveCss } from "./page-move";
import { templateSettings, themeAttributes } from "./theme";
import { themeSettingsSchema } from "./theme-schema";

describe("moving between pages (D965)", () => {
  const settings = templateSettings("minimal");

  it("keeps the choice to its closed list, in the theme's sheet rather than on the page", () => {
    expect(themeSettingsSchema.parse({ ...settings, pageMove: "zoom" }).pageMove).toBe("zoom");
    expect(themeSettingsSchema.parse(settings).pageMove).toBeUndefined();
    expect(themeSettingsSchema.safeParse({ ...settings, pageMove: "spin" }).success).toBe(false);
    expect(themeAttributes({ ...settings, pageMove: "rise" })).not.toHaveProperty("data-page-move");
  });

  it("fades when the theme says nothing, and starts the page coming in as the theme says", () => {
    expect(pageMoveCss(undefined)).toBe(pageMoveCss("fade"));
    expect(pageMoveCss(undefined)).toContain("@keyframes kzi{from{opacity:0}}");
    expect(pageMoveCss("rise")).toContain("@keyframes kzi{from{opacity:0;translate:0 28px}}");
    expect(pageMoveCss("zoom")).toContain("@keyframes kzi{from{opacity:0;scale:.96}}");
    for (const choice of ["fade", "rise", "zoom"] as const) {
      expect(pageMoveCss(choice)).toContain("::view-transition-old(.kzp){animation-duration:.15s}");
      expect(pageMoveCss(choice)).toContain("::view-transition-new(.kzp){animation:kzi ");
    }
  });

  it("keeps the header, the bottom bar and an open drawer above the pages, the product's picture moving among them", () => {
    const css = pageMoveCss(undefined);
    // Over the name and class React gives the cart drawer as it comes in with its slot's template.
    expect(css).toContain(
      "[data-hiding-header],[data-default-bar],dialog{view-transition-name:match-element!important;view-transition-class:kzc!important}",
    );
    expect(css).toContain("::view-transition-group(.kzc){z-index:2}::view-transition-new(.kzc){animation:none}");
  });

  it("moves the picture of the card under the pointer into the page it opens: a product's, a post's, a category's (D973)", () => {
    const css = pageMoveCss(undefined);
    // Only the card under the pointer, a product's card or any tile of a built grid: two pictures of one name would stop the move.
    expect(css).toContain(",:is(.product-card,[data-item-id]):hover img{view-transition-name:kzm;view-transition-class:kzc}");
    // The page's own picture (`kzg`), only while no card on its page is under the pointer; the page left, hidden, is a page of its own.
    expect(css).toContain(".kzq:not(:has(:is(.product-card,[data-item-id]):hover)) .kzg,");
  });

  it("names nothing for less motion, nor anything at all where the theme says None", () => {
    // `:root` weighs as much as the header's and the drawer's rule, both `!important`, and comes after it.
    const none = ":root,:root *{view-transition-name:none!important}";
    expect(pageMoveCss(undefined).endsWith(`@media(prefers-reduced-motion){${none}}`)).toBe(true);
    expect(pageMoveCss("none")).toBe(none);
  });

  it("stays short, as every byte is on every page", () => {
    // A store's 600 and 620 held when the cards of posts and categories joined (D973), then 592 and 612 with the page's mark `kzq`; the site
    // had 460 before it had them.
    expect(pageMoveCss(undefined).length).toBeLessThanOrEqual(592);
    expect(pageMoveCss("rise").length).toBeLessThanOrEqual(612);
  });
});
