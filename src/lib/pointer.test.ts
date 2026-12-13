import { describe, expect, it } from "vitest";

import { HOVER_EFFECTS, PART_CURSOR_IDS, type PartMotion } from "./motion";
import { motionNeeds, partFx } from "./motion-attrs";
import { setCursor, setHoverEffect, tidy } from "./motion-edit";
import { partMotionSchema } from "./motion-schema";
import type { PageBlock, PageRow } from "./page-content";
import { CURSOR_CSS } from "./pointer-cursor";
import { SITE_CURSORS, templateSettings, themeAttributes } from "./theme";
import { themeSettingsSchema } from "./theme-schema";

const heading = (motion?: PartMotion): PageBlock => ({ id: "h", type: "heading", text: "Hi", level: 2, ...(motion && { motion }) }) as PageBlock;
const row = (blocks: PageBlock[]): PageRow => ({ id: "r", type: "row", layout: "1", columns: [{ id: "c", blocks }] });

describe("a part's cursor (D968)", () => {
  it("is kept by every motion edit and taken away with the site's", () => {
    const motion = setCursor(undefined, "play");
    expect(motion).toEqual({ cursor: "play" });
    expect(tidy({ ...motion, hover: undefined })).toEqual({ cursor: "play" });
    expect(setHoverEffect(motion, "lift")).toEqual({ cursor: "play", hover: { effect: "lift" } });
    expect(setCursor(motion, undefined)).toBeUndefined();
  });

  it("is a name from the list, and nothing else passes", () => {
    for (const cursor of PART_CURSOR_IDS) expect(partMotionSchema.parse({ cursor })).toEqual({ cursor });
    expect(partMotionSchema.safeParse({ cursor: "url(evil.png)" }).success).toBe(false);
    expect(partMotionSchema.parse({})).toBeUndefined();
  });

  it("is a mark on the part that starts the runtime, and the canvas carries it too", () => {
    expect(partFx({ cursor: "arrow" }, "block").attrs).toEqual({ "data-fx-cursor": "arrow" });
    expect(partFx({ cursor: "zoom" }, "block", { preview: true }).attrs).toEqual({ "data-fx-cursor": "zoom" });
    expect(motionNeeds([row([heading({ cursor: "drag" })])]).js).toBe(true);
    expect(motionNeeds([row([heading()])]).js).toBe(false);
  });
});

describe("moving with the pointer (D968)", () => {
  it("is a pointer hover effect for columns, components and texts, which needs the runtime", () => {
    expect(HOVER_EFFECTS.follow).toMatchObject({ group: "Pointer", targets: ["column", "block", "text"] });
    expect(partFx({ hover: { effect: "follow", intensity: "strong" } }, "block")).toEqual({
      attrs: { "data-fx-hover": "follow" },
      style: { "--fx-hk": 1.6 },
    });
    expect(partFx({ hover: { effect: "follow" } }, "row").attrs).toEqual({});
    expect(motionNeeds([row([heading({ hover: { effect: "follow" } })])]).js).toBe(true);
  });
});

describe("the site's own cursor (D968)", () => {
  it("is a theme choice the <html> carries, and the browser's when none is chosen", () => {
    const settings = templateSettings("minimal");
    expect(themeAttributes(settings)["data-kz-cursor"]).toBeUndefined();
    for (const cursor of Object.keys(SITE_CURSORS)) {
      const chosen = themeSettingsSchema.parse({ ...settings, cursor });
      expect(themeAttributes(chosen)["data-kz-cursor"]).toBe(cursor);
    }
    expect(themeSettingsSchema.safeParse({ ...settings, cursor: "crosshair" }).success).toBe(false);
  });

  it("hides the browser's cursor only while it is drawn, and never over a field, a dialog or a popover", () => {
    // The marks the script sets on <html> are the only way the browser's cursor goes.
    for (const rule of CURSOR_CSS.split("}").filter((r) => r.includes("cursor: none"))) {
      expect(rule).toMatch(/html\[data-kz-cur-(live|parts)\]:not\(:has\(:is\(:modal, :popover-open\)\)\)/);
    }
    expect(CURSOR_CSS).toContain("textarea");
    expect(CURSOR_CSS).toContain("cursor: text");
    expect(CURSOR_CSS).toContain("html:has(:is(:modal, :popover-open)) [data-kz-cur] { display: none; }");
    // It never catches a click.
    expect(CURSOR_CSS).toMatch(/\[data-kz-cur\] \{[^}]*pointer-events: none/);
    // The dot and the ring take the page's text colour: a halo of its background keeps them seen over a dark picture.
    expect(CURSOR_CSS).toMatch(/\[data-kz-cur="dot"\] \{[^}]*box-shadow: 0 0 0 1\.5px var\(--kz-halo\)/);
    expect(CURSOR_CSS).toMatch(/\[data-kz-cur="ring"\] \{[^}]*box-shadow: 0 0 0 1px var\(--kz-halo\)/);
  });

  it("draws a sign for each part cursor that has one", () => {
    for (const sign of ["arrow", "play", "drag", "zoom"]) expect(CURSOR_CSS).toContain(`[data-sign="${sign}"] { --kz-sign: url("data:image/svg+xml,`);
  });
});
