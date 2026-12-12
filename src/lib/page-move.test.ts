import { describe, expect, it } from "vitest";

import { pageMoveCss } from "./page-move";
import { morphName } from "./picture-sizes";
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
      expect(pageMoveCss(choice, true)).toContain("::view-transition-old(.kzp){animation:kzo ");
      expect(pageMoveCss(choice, true)).toContain("::view-transition-new(.kzp){animation:kzi ");
    }
  });

  it("keeps the header and the bottom bar still above the pages, the product's picture between them", () => {
    const css = pageMoveCss(undefined, true);
    expect(css).toContain("[data-hiding-header]{view-transition-name:kzh;view-transition-class:kzc}");
    expect(css).toContain("[data-default-bar]{view-transition-name:kzb;view-transition-class:kzc}");
    expect(css).toMatch(/::view-transition-group\(\.kzm\)\{[^}]*z-index:1\}/);
    expect(css).toContain("::view-transition-group(.kzc){animation:none;z-index:2}");
    // Kaizena Flow's site shows no product cards: no rule for their pictures.
    expect(pageMoveCss(undefined, false)).not.toContain(".kzm");
    expect(pageMoveCss(undefined, false)).toContain("::view-transition-group(.kzc)");
    // Clicks go to the page while it moves.
    expect(css).toContain("::view-transition{pointer-events:none}");
  });

  it("names nothing for less motion, nor anything at all where the theme says None", () => {
    const none = "*{view-transition-name:none!important}";
    expect(pageMoveCss(undefined, true)).toContain(`@media(prefers-reduced-motion:reduce){${none}}`);
    expect(pageMoveCss("none", true)).toBe(none);
  });

  it("names a product's picture the same wherever it is drawn, as a name CSS takes", () => {
    const name = morphName("0f8c2a9e-1b2c-4d5e-8f90-123456789abc");
    expect(name).toBe("p56789abc");
    expect(morphName("1f8c2a9e-1b2c-4d5e-8f90-123456789abc")).toBe(name);
    expect(name).toMatch(/^[a-z][a-z0-9]*$/);
  });
});
