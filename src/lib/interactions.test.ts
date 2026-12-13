import { describe, expect, it } from "vitest";

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import {
  DEFAULT_ON_LOOK,
  clickIntent,
  clickTargets,
  clicksOn,
  setClick,
  setGroup,
  setHidden,
  setLook,
  setRevealDo,
  setStartOn,
} from "./interaction-edit";
import type { PartMotion } from "./motion";
import { motionNeeds, partFx } from "./motion-attrs";
import { setEnterEffect, setHoverEffect, tidy } from "./motion-edit";
import { partMotionSchema } from "./motion-schema";
import { pageParts, pageRowSchema, type PageBlock, type PageRow } from "./page-content";
import { canvasHiddenCss, hasStates, lookDecl, partCss, stateRules } from "./part-css";
import { duplicateRow, partKind, partsIn } from "./page-rows";
import { STATE_CSS } from "./part-states-css";

const heading = (id: string, motion?: PartMotion): PageBlock => ({ id, type: "heading", text: id, level: 2, ...(motion && { motion }) }) as PageBlock;
const button = (id: string, motion?: PartMotion): PageBlock =>
  ({ id, type: "button", label: "Open", href: "#", ...(motion && { motion }) }) as PageBlock;
const row = (id: string, blocks: PageBlock[], motion?: PartMotion): PageRow => ({
  id,
  type: "row",
  layout: "1",
  columns: [{ id: `${id}-c`, blocks }],
  ...(motion && { motion }),
});

describe("interactions (D966): what is kept", () => {
  it("keeps looks, states and a click, and leaves empty ones out", () => {
    const motion = {
      states: { hover: { background: "#112233", scale: 105 }, on: { shadow: "lg" }, hidden: true, startOn: true, group: "tabs-1" },
      click: { do: "toggle", to: "b2" },
    };
    expect(partMotionSchema.parse(motion)).toEqual(motion);
    expect(partMotionSchema.parse({ states: { hover: {} } })).toBeUndefined();
    expect(partMotionSchema.parse({ states: {}, click: undefined })).toBeUndefined();
  });

  it("refuses a colour that is not #rrggbb, a group with spaces, an unknown action and an unknown shadow", () => {
    expect(partMotionSchema.safeParse({ states: { hover: { background: "red" } } }).success).toBe(false);
    expect(partMotionSchema.safeParse({ states: { hover: { background: "url(x)" } } }).success).toBe(false);
    expect(partMotionSchema.safeParse({ states: { group: "two words" } }).success).toBe(false);
    expect(partMotionSchema.safeParse({ click: { do: "explode" } }).success).toBe(false);
    expect(partMotionSchema.safeParse({ states: { on: { shadow: "huge" } } }).success).toBe(false);
    expect(partMotionSchema.safeParse({ states: { on: { scale: 900 } } }).success).toBe(false);
  });

  it("survives every other motion edit, which tidies the motion", () => {
    const motion: PartMotion = { states: { hidden: true }, click: { do: "replay" } };
    expect(tidy(motion)).toEqual(motion);
    expect(setEnterEffect(motion, "fade", { kind: "block", blockType: "heading" })).toMatchObject(motion);
    expect(setHoverEffect(motion, null)).toEqual(motion);
  });

  it("is kept on a page's content", () => {
    const rows = [row("r1", [button("b1", { click: { do: "toggle", to: "b2" } }), heading("b2", { states: { hidden: true } })])];
    const parsed = rows.map((r) => pageRowSchema.parse(r));
    expect(pageParts(parsed).map((part) => part.motion)).toContainEqual({ click: { do: "toggle", to: "b2" } });
    expect(pageParts(parsed).map((part) => part.motion)).toContainEqual({ states: { hidden: true } });
  });
});

describe("interactions (D966): on the page", () => {
  it("marks a part with what it does and what it is, a button keeping its own role", () => {
    const fx = partFx({ click: { do: "toggle", to: "b2" } }, "block");
    expect(fx.attrs).toMatchObject({ "data-kz-do": "toggle", "data-kz-to": "b2", role: "button", tabIndex: "0" });
    expect(partFx({ click: { do: "scroll", to: "r2" } }, "block", { control: true }).attrs).toEqual({ "data-kz-do": "scroll", "data-kz-to": "r2" });
    // The canvas chooses parts by a click: no role there.
    expect(partFx({ click: { do: "replay" } }, "row", { preview: true }).attrs).toEqual({ "data-kz-do": "replay" });
    expect(partFx({ states: { hidden: true, startOn: true, group: "faq" } }, "column").attrs).toEqual({
      "data-kz-hide": "",
      "data-kz-on": "",
      "data-kz-group": "faq",
    });
  });

  it("loads the click script only where a part has a click, and needs no runtime for a look", () => {
    expect(motionNeeds([row("r1", [button("b1", { click: { do: "toggle" } })])])).toMatchObject({ clicks: true, js: false });
    expect(motionNeeds([row("r1", [heading("h", { states: { hover: { scale: 110 } } })])])).toMatchObject({ js: false, any: true });
    expect(motionNeeds([row("r1", [heading("h")])]).clicks).toBeFalsy();
  });

  it("draws a look's colours, shadow and moves, leaving out what stays as it is", () => {
    expect(lookDecl({ background: "#ff0000", x: 10, scale: 110, opacity: 50, rotate: -5, blur: 2, shadow: "sm" })).toEqual({
      "background-color": "#ff0000",
      translate: "10px 0px",
      scale: "1.1",
      opacity: "0.5",
      rotate: "-5deg",
      filter: "blur(2px)",
      "box-shadow": expect.stringContaining("rgb("),
    });
    expect(lookDecl({ scale: 100, opacity: 100 })).toEqual({});
    expect(stateRules(undefined)).toEqual([]);
    expect(stateRules({ states: { hidden: true } })).toEqual([]);
  });

  it("puts the looks in the part's own stylesheet: pointed at or holding the keyboard, and switched on", () => {
    const css = partCss([row("r1", [heading("h1", { states: { hover: { color: "#123456" }, on: { background: "#abcdef" } } })])], "site", DEFAULT_BREAKPOINTS);
    expect(css).toMatch(/:is\(:hover,:has\(:focus-visible\)\)\{color:#123456!important\}/);
    expect(css).toMatch(/\[data-kz-on\]\{background-color:#abcdef!important\}/);
    expect(css).toContain("transition-duration:var(--kz-hover-dur,.3s)");
  });

  it("carries the state sheet only on pages with states or a click; a hidden part is hidden only while scripts run", () => {
    expect(hasStates([row("r1", [heading("h")])])).toBe(false);
    expect(hasStates([row("r1", [heading("h", { states: { hidden: true } })])])).toBe(true);
    expect(hasStates([], [button("b", { click: { do: "replay" } })])).toBe(true);
    expect(STATE_CSS).toContain("@media (scripting:enabled){[data-kz-hide]:not([data-kz-on]){display:none!important}}");
    expect(STATE_CSS).toMatch(/prefers-reduced-motion:no-preference/);
  });

  it("fades a hidden part on the canvas, or leaves it out with the switch", () => {
    const rows = [row("r1", [heading("h1", { states: { hidden: true } })])];
    expect(canvasHiddenCss(rows, DEFAULT_BREAKPOINTS, false)).toContain('[data-builder-id="h1"] > [class~="kz-h1"]{opacity:.4}');
    expect(canvasHiddenCss(rows, DEFAULT_BREAKPOINTS, true)).toContain('[data-builder-id="h1"]{display:none}');
  });
});

describe("interactions (D966): the builder's edits", () => {
  it("reads 'When clicked' back from a click", () => {
    expect(clickIntent(undefined)).toBe("none");
    expect(clickIntent({ do: "toggle" })).toBe("look");
    expect(clickIntent({ do: "toggle", to: "x" })).toBe("reveal");
    expect(clickIntent({ do: "show", to: "x" })).toBe("reveal");
    expect(clickIntent({ do: "scroll", to: "x" })).toBe("scroll");
    expect(clickIntent({ do: "replay" })).toBe("replay");
  });

  it("sets a click from what was chosen, waiting for a part where one is needed", () => {
    expect(setClick(undefined, "reveal")).toBeUndefined();
    expect(setClick(undefined, "reveal", "b2")).toEqual({ click: { do: "toggle", to: "b2" } });
    expect(setClick({ click: { do: "show", to: "b2" } }, "reveal", "b3")).toEqual({ click: { do: "show", to: "b3" } });
    expect(setClick(undefined, "scroll", "r2")).toEqual({ click: { do: "scroll", to: "r2" } });
    expect(setClick({ click: { do: "scroll", to: "r2" } }, "none")).toBeUndefined();
    expect(setClick(undefined, "replay")).toEqual({ click: { do: "replay" } });
    // Switching its look gives it a look to switch to, and keeps one it has.
    expect(setClick(undefined, "look")).toEqual({ click: { do: "toggle" }, states: { on: DEFAULT_ON_LOOK } });
    expect(setClick({ states: { on: { color: "#000000" } } }, "look")?.states?.on).toEqual({ color: "#000000" });
    expect(setRevealDo({ click: { do: "toggle", to: "b2" } }, "hide")).toEqual({ click: { do: "hide", to: "b2" } });
    expect(setRevealDo({ click: { do: "replay" } }, "hide")).toEqual({ click: { do: "replay" } });
  });

  it("changes looks and states, leaving nothing empty behind", () => {
    const looked = setLook(undefined, "hover", { scale: 110, background: "#ffffff" });
    expect(looked).toEqual({ states: { hover: { scale: 110, background: "#ffffff" } } });
    expect(setLook(setLook(looked, "hover", { scale: undefined }), "hover", { background: undefined })).toBeUndefined();
    expect(setHidden(setHidden(undefined, true), false)).toBeUndefined();
    expect(setStartOn(undefined, true)).toEqual({ states: { startOn: true } });
    expect(setGroup(undefined, " my tabs! ")).toEqual({ states: { group: "mytabs" } });
    expect(setGroup({ states: { group: "a" } }, "  ")).toBeUndefined();
  });

  it("offers every part but the one clicked and what it holds", () => {
    const rows = [row("r1", [button("b1"), heading("h1")]), row("r2", [heading("h2")])];
    const targets = clickTargets(rows, "r1-c");
    expect(targets.map((t) => t.id)).toEqual(["r1", "r2", "r2-c", "h2"]);
    expect(targets.find((t) => t.id === "h2")).toMatchObject({ kind: "block", row: 2, column: 1 });
    expect(clickTargets(rows, "b1").map((t) => t.id)).toContain("h1");
    expect(partKind(rows[0])).toBe("row");
    expect(partKind(rows[0].columns[0])).toBe("column");
    expect(partsIn(rows[0].columns[0]).map((p) => p.id)).toEqual(["r1-c", "b1", "h1"]);
  });

  it("knows which parts show a part, and a copied row's click acts on the copy's part", () => {
    const rows = [row("r1", [button("b1", { click: { do: "toggle", to: "h1" } }), heading("h1", { states: { hidden: true } })])];
    expect(clicksOn(rows, "h1").map((p) => p.id)).toEqual(["b1"]);
    let n = 0;
    const copied = duplicateRow(rows, "r1", () => `n${++n}`);
    const copy = pageParts([copied[1]]);
    const copyButton = copy.find((p) => "type" in p && p.type === "button");
    const copyHeading = copy.find((p) => "type" in p && p.type === "heading");
    expect(copyButton?.motion?.click).toEqual({ do: "toggle", to: copyHeading?.id });
    // The original still acts on its own.
    expect(copied[0].columns[0].blocks[0].motion?.click?.to).toBe("h1");
  });
});
