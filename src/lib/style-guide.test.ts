import { describe, expect, it } from "vitest";
import { colourValue, designTokens, dimension, readingLevel, readingPairs, shownSets, tokenFile, tokenName, tokensCss } from "./style-guide";
import { templateSettings, themeCss, type ThemeSettings } from "./theme";

const minimal = (): ThemeSettings => templateSettings("minimal");

describe("the style guide's facts (D976)", () => {
  it("names each reading pair's contrast, rounded down, and its WCAG level", () => {
    const pairs = readingPairs({ ...minimal().light, muted: "#767676", accent: "#ffffff", accentText: "#f0f0f0" });
    expect(pairs.map((p) => p.key)).toEqual(["textOnBackground", "mutedOnBackground", "textOnSurface", "textOnAccent"]);
    expect(pairs[0]).toMatchObject({ text: "#171717", on: "#ffffff", level: "AAA" });
    // #767676 on white is 4.54:1: AA, written 4.5 and never rounded up past what it is.
    expect(pairs[1]).toMatchObject({ ratio: 4.5, level: "AA" });
    expect(pairs[3].level).toBe("low");
    expect([readingLevel(7), readingLevel(6.99), readingLevel(4.5), readingLevel(3), readingLevel(2.9)]).toEqual(["AAA", "AA", "AA", "large", "low"]);
  });

  it("shows both colour sets where the site follows the device or the visitor chooses, else the one it uses", () => {
    expect(shownSets({ mode: "auto", visitorSwitch: false })).toEqual(["light", "dark"]);
    expect(shownSets({ mode: "light", visitorSwitch: true })).toEqual(["light", "dark"]);
    expect(shownSets({ mode: "dark", visitorSwitch: false })).toEqual(["dark"]);
  });
});

describe("the theme's tokens (D976)", () => {
  it("writes the colours of both sets in the token format, each with the site's variable", () => {
    const tokens = designTokens(minimal(), "Demo") as Record<string, Record<string, Record<string, unknown>>>;
    expect(tokens.color.light.text).toEqual({
      $type: "color",
      $value: { colorSpace: "srgb", components: [0.0902, 0.0902, 0.0902], hex: "#171717" },
      $description: "var(--foreground)",
    });
    expect(Object.keys(tokens.color.dark)).toEqual(["background", "surface", "text", "muted", "border", "accent", "accentText"]);
    expect(colourValue("#FF8000")).toEqual({ colorSpace: "srgb", components: [1, 0.502, 0], hex: "#ff8000" });
  });

  it("writes the corners, width and screen sizes as dimensions, and the picture's shape as width over height", () => {
    const settings: ThemeSettings = { ...minimal(), corners: { cards: "large", fields: "none" }, productCards: { ...minimal().productCards, image: "portrait" } };
    const tokens = JSON.parse(JSON.stringify(designTokens(settings, "Demo")));
    expect(tokens.radius.card.$value).toEqual({ value: 1, unit: "rem" });
    expect(tokens.radius.field.$value).toEqual({ value: 0, unit: "px" });
    expect(tokens.radius.button.$value).toEqual({ value: 9999, unit: "px" });
    expect(tokens.size.content.$value).toEqual({ value: 64, unit: "rem" });
    expect(tokens.size.screen.md.$value).toEqual({ value: 768, unit: "px" });
    expect(tokens.size.cardPicture.$value).toBe(0.75);
    expect(designTokens({ ...settings, layout: { ...settings.layout, maxWidth: 1180 } }, "Demo")).toMatchObject({ size: { content: { $value: { value: 1180, unit: "px" } } } });
  });

  it("keeps the saved colours under names the format allows, and the hover's timing", () => {
    const settings: ThemeSettings = {
      ...minimal(),
      library: { colours: [{ id: "a", name: "Havblå {dyp}", color: "#123456" }, { id: "b", name: "!!", color: "#abcdef" }], gradients: [] },
      hover: { duration: 320, ease: "snappy" },
    };
    const tokens = JSON.parse(JSON.stringify(designTokens(settings, "Demo")));
    expect(Object.keys(tokens.color.saved)).toEqual(["havbla-dyp", "colour-2"]);
    expect(tokens.motion.hover).toEqual({ duration: { $type: "duration", $value: { value: 320, unit: "ms" } }, easing: { $type: "cubicBezier", $value: [0.22, 1, 0.36, 1] } });
    expect(JSON.parse(JSON.stringify(designTokens(minimal(), "Demo"))).motion.hover).toEqual({ duration: { $type: "duration", $value: { value: 200, unit: "ms" } } });
  });

  it("writes what the theme's elements set for their text, and leaves out what the format cannot hold", () => {
    const settings: ThemeSettings = {
      ...minimal(),
      elements: {
        h1: { typography: { text: { size: { value: 56, unit: "px" }, weight: 800, lineHeight: { value: 1.1, unit: "" }, letterSpacing: { value: -1, unit: "px" } } } },
        h2: { typography: { text: { size: { value: 4, unit: "vw" } } } },
      },
    } as ThemeSettings;
    const tokens = JSON.parse(JSON.stringify(designTokens(settings, "Demo")));
    expect(tokens.typography.h1).toEqual({
      fontWeight: { $type: "fontWeight", $value: 800 },
      fontSize: { $type: "dimension", $value: { value: 56, unit: "px" } },
      lineHeight: { $type: "number", $value: 1.1 },
      letterSpacing: { $type: "dimension", $value: { value: -1, unit: "px" } },
    });
    expect(tokens.typography.h2).toBeUndefined();
    expect(JSON.parse(JSON.stringify(designTokens(minimal(), "Demo"))).typography).toBeUndefined();
  });

  it("reads the theme's lengths as px or rem only", () => {
    expect([dimension("0"), dimension("0.375rem"), dimension("12px"), dimension("50%"), dimension("1e3px")]).toEqual([
      { value: 0, unit: "px" },
      { value: 0.375, unit: "rem" },
      { value: 12, unit: "px" },
      null,
      null,
    ]);
  });

  it("gives the site's variables as a sheet for :root, and file names from the site's name", () => {
    const settings = minimal();
    const css = tokensCss(settings, "Kaffe & Co */ evil");
    expect(css.startsWith("/* Kaffe & Co  evil: the theme's variables")).toBe(true);
    expect(css).toContain(themeCss(settings, ":root"));
    expect(css.match(/\*\//g)).toHaveLength(1 + (themeCss(settings, ":root").match(/\*\//g)?.length ?? 0));
    expect(tokenFile("Kaffe & Co", "tokens.json")).toBe("kaffe-co-tokens.json");
    expect(tokenFile("☕", "variables.css")).toBe("theme-variables.css");
    expect(tokenName("Ærlig Ørret på Åsen", "x")).toBe("aerlig-orret-pa-asen");
  });
});
