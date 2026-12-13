import { describe, expect, it } from "vitest";

import { TILE_MOVE_CSS } from "./grid-view";
import { MOVE_TARGET_CSS, pageMoveCss } from "./page-move";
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
    // Only the card under the pointer: two pictures of one name would stop the move. The gallery is named by the page that has it (D973).
    expect(css).toContain(".product-card:hover .product-card-image{view-transition-name:kzm;view-transition-class:kzc}");
    expect(css).not.toContain(".kzg");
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
    // 600 and 620 until the gallery's name and its letting go moved to the pages that have one (D973).
    expect(pageMoveCss(undefined, true).length).toBeLessThanOrEqual(530);
    expect(pageMoveCss("rise", true).length).toBeLessThanOrEqual(545);
    expect(pageMoveCss("rise", false).length).toBeLessThanOrEqual(460);
  });
});

describe("a card's picture and title moving into its page (D973)", () => {
  it("names only the card under the pointer, its picture and its title, as the page it opens names its own", () => {
    expect(TILE_MOVE_CSS).toContain("[data-item-id]:hover img{view-transition-name:kzm;view-transition-class:kzc}");
    expect(TILE_MOVE_CSS).toContain("[data-item-id]:hover [data-kz-text=title]{view-transition-name:kzt;view-transition-class:kzc}");
    expect(MOVE_TARGET_CSS).toContain(".kzg{view-transition-name:kzm}.kzh{view-transition-name:kzt}.kzg,.kzh{view-transition-class:kzc}");
  });

  it("lets the page's own picture and heading go while a card on it is under the pointer: two of one name would stop the move", () => {
    expect(MOVE_TARGET_CSS).toContain(":is(.product-card,[data-item-id]):hover");
    expect(MOVE_TARGET_CSS).toContain(" :is(.kzg,.kzh){view-transition-name:none}");
  });

  it("keeps the next page's names while the card that opened it is on the page left, hidden but still under the pointer", () => {
    // React hides the page left with an inline `display: none !important` and keeps it in the document (seen in Chromium, D973).
    expect(MOVE_TARGET_CSS).toContain(":hover:not([style*='display: none'] *))");
  });

  it("flies the title above the picture, which comes after it on the page and would cover it", () => {
    expect(MOVE_TARGET_CSS).toContain(":root::view-transition-group(kzt){z-index:3}");
    expect(pageMoveCss(undefined, true)).toContain("::view-transition-group(.kzc){z-index:2}");
  });

  it("moves nothing the theme's None or less motion turns off: its names are not important, theirs are", () => {
    for (const css of [TILE_MOVE_CSS, MOVE_TARGET_CSS]) expect(css).not.toContain("!important");
    expect(pageMoveCss("none", true)).toContain("view-transition-name:none!important");
  });

  it("brings a picture or heading no card brought in with the page, and lets a card with nowhere to go leave with it", () => {
    expect(MOVE_TARGET_CSS).toContain("::view-transition-new(kzm):only-child,::view-transition-new(kzt):only-child{animation:kzi .3s .08s both}");
    expect(pageMoveCss(undefined, true)).toContain("::view-transition-new(.kzp){animation:kzi .3s .08s both}");
    expect(TILE_MOVE_CSS).toContain("::view-transition-old(kzm):only-child,::view-transition-old(kzt):only-child{animation-duration:.15s}");
  });

  it("stays short: each is on the pages that have a grid or a page to move into", () => {
    expect(TILE_MOVE_CSS.length).toBeLessThanOrEqual(270);
    expect(MOVE_TARGET_CSS.length).toBeLessThanOrEqual(370);
  });
});
