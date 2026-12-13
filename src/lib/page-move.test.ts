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
    expect(pageMoveCss(undefined, true)).toBe(pageMoveCss("fade", true));
    expect(pageMoveCss(undefined, true)).toContain("@keyframes kzi{from{opacity:0}}");
    expect(pageMoveCss("rise", true)).toContain("@keyframes kzi{from{opacity:0;translate:0 28px}}");
    expect(pageMoveCss("zoom", true)).toContain("@keyframes kzi{from{opacity:0;scale:.96}}");
    for (const choice of ["fade", "rise", "zoom"] as const) {
      expect(pageMoveCss(choice, true)).toContain("::view-transition-old(.kzp){animation-duration:.15s}");
      expect(pageMoveCss(choice, true)).toContain("::view-transition-new(.kzp){animation:kzi ");
    }
  });

  it("keeps the header, the bottom bar and an open drawer above the pages, the product's picture moving among them", () => {
    const css = pageMoveCss(undefined, true);
    // Over the name and class React gives the cart drawer as it comes in with its slot's template.
    expect(css).toContain(
      "[data-hiding-header],[data-default-bar],dialog{view-transition-name:match-element!important;view-transition-class:kzc!important}",
    );
    // Only the card under the pointer: two pictures of one name would stop the move.
    expect(css).toContain(".kzg,.product-card:hover .product-card-image{view-transition-name:kzm;view-transition-class:kzc}");
    expect(css).toContain(".store-page:has(.product-card:hover) .kzg{view-transition-name:none}");
    expect(css).toContain("::view-transition-group(.kzc){z-index:2}::view-transition-new(.kzc){animation:none}");
    // Kaizena Flow's site shows no product cards: no rule for their pictures.
    expect(pageMoveCss(undefined, false)).not.toContain("kzm");
    expect(pageMoveCss(undefined, false)).toContain("::view-transition-group(.kzc)");
  });

  it("names nothing for less motion, nor anything at all where the theme says None", () => {
    // `:root` weighs as much as the header's and the drawer's rule, both `!important`, and comes after it.
    const none = ":root,:root *{view-transition-name:none!important}";
    expect(pageMoveCss(undefined, true).endsWith(`@media(prefers-reduced-motion){${none}}`)).toBe(true);
    expect(pageMoveCss("none", true)).toBe(none);
  });

  it("stays short, as every byte is on every page", () => {
    expect(pageMoveCss(undefined, true).length).toBeLessThanOrEqual(600);
    expect(pageMoveCss("rise", true).length).toBeLessThanOrEqual(620);
    expect(pageMoveCss("rise", false).length).toBeLessThanOrEqual(460);
  });
});
