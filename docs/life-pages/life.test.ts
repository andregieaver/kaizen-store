// The Life kit's languages (life.ts): a page built in English with a translation for each language that has a table, a missing line
// refused, an amount written as each language writes it.
import { describe, expect, it } from "vitest";

import { cash, inkPageDoc, lifePage, t, type LifeKit } from "./life";

const build = (k: LifeKit) =>
  inkPageDoc({
    title: t("Plans"),
    slug: "kit-check",
    seo: { title: t("The plans"), description: t("What each plan includes.") },
    rows: [k.end({ title: t("Start with today."), lead: [{ text: t("Costs {amount}.", { amount: cash(19, 199) }) }] })],
    css: "",
  });

const NB = { Plans: "Planer", "The plans": "Planene", "What each plan includes.": "Hva hver plan har.", "Start with today.": "Start med i dag.", "Costs {amount}.": "Koster {amount}.", "Start free": "Start gratis", "See the plans and prices": "Se planer og priser" };

describe("lifePage", () => {
  it("is English alone without tables", () => {
    expect(lifePage("kit-check", build, {}).translations).toEqual({});
  });

  it("saves a language's texts by the English page's ids, its amounts in its own currency", () => {
    const page = lifePage("kit-check", build, { "nb-NO": NB });
    const nb = page.translations["nb-NO"];
    expect(nb["seo.title"]).toBe("Planene");
    expect(Object.values(nb)).toContain("Start gratis");
    expect(JSON.stringify(nb)).toContain("Koster 199 kr.");
    expect(JSON.stringify(page.rows)).toContain("Costs €19.");
  });

  it("refuses a language that lacks a line", () => {
    const short = Object.fromEntries(Object.entries(NB).filter(([en]) => en !== "Start free"));
    expect(() => lifePage("kit-check", build, { "nb-NO": short })).toThrow(/nb-NO has no translation for 1 lines/);
  });
});

describe("cash", () => {
  it("writes euro with cents for English", () => {
    let written = "";
    lifePage("kit-check", (k) => {
      written ||= cash(1234.5, 12345);
      return build(k);
    }, {});
    expect(written).toBe("€1,234.50");
  });
});
