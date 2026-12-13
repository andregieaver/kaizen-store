import { describe, expect, it } from "vitest";

import { WAITING } from "@/components/motion-runtime";

import { DRAWN_BLOCKS, MORE_SCROLL, SCROLL_EFFECTS, SCROLL_WITHOUT_INTENSITY, hasMotion } from "./motion";
import { partFx, rowRoll } from "./motion-attrs";
import { scrollOffered, setHold, tidy } from "./motion-edit";
import { MORE_CSS, drawMoreSheet } from "./motion-more-css";
import { partMotionSchema } from "./motion-schema";
import type { PageRow } from "./page-content";
import { MORE_SCROLL_NAMES, hasMoreMotion } from "./part-css";

/**
 * The scroll effects of D962 (`docs/scroll-effects.md`): light up as you read, grow to full screen, draw with scroll, scroll sideways, and a
 * row that holds while the next slides over it. Their CSS is a sheet of its own (`MORE_CSS`), carried only by pages that have one.
 */

const row = (motion: PageRow["motion"], columns = 3): PageRow =>
  ({ id: "r", columns: Array.from({ length: columns }, (_, i) => ({ id: `c${i}`, blocks: [] })), motion }) as unknown as PageRow;

describe("the catalogue", () => {
  it("names the four effects, and the part stylesheet knows the same four without reaching the catalogue", () => {
    expect([...MORE_SCROLL]).toEqual(["read", "unveil", "draw", "sideways"]);
    expect([...MORE_SCROLL_NAMES].sort()).toEqual([...MORE_SCROLL].sort());
    for (const id of MORE_SCROLL) expect(SCROLL_EFFECTS[id]).toBeDefined();
  });

  it("puts each on the parts it suits: a text lights up, a row scrolls sideways, a component draws", () => {
    expect(SCROLL_EFFECTS.read.targets).toEqual(["text"]);
    expect(SCROLL_EFFECTS.sideways.targets).toEqual(["row"]);
    expect(SCROLL_EFFECTS.draw.targets).toEqual(["block"]);
    expect(SCROLL_EFFECTS.unveil.targets).toEqual(["row", "column", "block"]);
  });

  it("offers Draw with scroll only on components with lines to draw", () => {
    const ids = (blockType: string) => scrollOffered({ kind: "block", blockType: blockType as never }).flatMap((g) => g.effects.map((e) => e.id));
    for (const type of DRAWN_BLOCKS) expect(ids(type)).toContain("draw");
    expect(ids("image")).not.toContain("draw");
    expect(ids("image")).toContain("unveil");
  });

  it("asks no amount of a sideways row", () => {
    expect(SCROLL_WITHOUT_INTENSITY).toContain("sideways");
    expect(partFx({ scroll: { effect: "sideways", intensity: "strong" } }, "row").style).toEqual({});
  });
});

describe("what a part carries", () => {
  it("lights up a text, fainter with a stronger amount, and not beside an entrance (both work on its words)", () => {
    expect(partFx({ scroll: { effect: "read", intensity: "strong" } }, "text")).toEqual({ attrs: { "data-fx-scroll": "read" }, style: { "--fx-sk": 1.6 } });
    const both = partFx({ enter: { effect: "words" }, scroll: { effect: "read" } }, "text");
    expect(both.attrs["data-fx-scroll"]).toBeUndefined();
    expect(partFx({ scroll: { effect: "read" } }, "block").attrs).toEqual({});
  });

  it("grows to full screen from the moment it appears until it is wholly in view (the runtime's waypoints where CSS has no timelines)", () => {
    expect(partFx({ scroll: { effect: "unveil" } }, "row").attrs).toEqual({ "data-fx-scroll": "unveil", "data-fx-wp": "enters inside" });
  });

  it("draws a component's lines", () => {
    expect(partFx({ scroll: { effect: "draw" } }, "block").attrs).toEqual({ "data-fx-scroll": "draw" });
  });
});

describe("a row that scrolls sideways or holds", () => {
  it("gives the row's outer box its count of columns, and nothing in a modal's panel", () => {
    expect(rowRoll(row({ scroll: { effect: "sideways" } }, 4))).toEqual({ outer: { attrs: { "data-fx-side": "" }, style: { "--fx-n": 4 } }, box: {} });
    expect(rowRoll(row({ scroll: { effect: "sideways" } }), true)).toEqual({ outer: { attrs: {}, style: {} }, box: {} });
  });

  it("holds a row: its outer box makes the room and its own box stays; scrolling sideways wins over holding", () => {
    expect(rowRoll(row({ hold: true }))).toEqual({ outer: { attrs: { "data-row-hold": "" }, style: {} }, box: { "data-fx-held": "" } });
    expect(rowRoll(row({ hold: true, scroll: { effect: "sideways" } })).outer.attrs).toEqual({ "data-fx-side": "" });
    expect(rowRoll(row(undefined))).toEqual({ outer: { attrs: {}, style: {} }, box: {} });
  });

  it("keeps a hold as motion: stored as true, taken away whole, counted as motion", () => {
    expect(setHold(undefined, true)).toEqual({ hold: true });
    expect(setHold({ hold: true }, false)).toBeUndefined();
    expect(tidy({ hold: true, scroll: { effect: "unveil" } })).toEqual({ scroll: { effect: "unveil" }, hold: true });
    expect(hasMotion({ motion: { hold: true } })).toBe(true);
    expect(partMotionSchema.parse({ hold: true })).toEqual({ hold: true });
    expect(partMotionSchema.safeParse({ hold: false }).success).toBe(false);
  });
});

describe("the sheet", () => {
  it("rides with a page only where a part has one of the effects or a row holds, nested ones too", () => {
    expect(hasMoreMotion([row({ scroll: { effect: "parallax" } })])).toBe(false);
    expect(hasMoreMotion([row({ hold: true })])).toBe(true);
    const nested = row(undefined);
    nested.columns[0].blocks = [{ id: "b", type: "columns", columns: [{ id: "n", blocks: [{ id: "h", type: "heading", motion: { scroll: { effect: "read" } } }] }] } as never];
    expect(hasMoreMotion([nested])).toBe(true);
    expect(hasMoreMotion([], [{ id: "s", type: "separator", motion: { scroll: { effect: "draw" } } } as never])).toBe(true);
  });

  it("draws every effect, defines every animation it names, and closes every brace", () => {
    for (const id of MORE_SCROLL) expect(MORE_CSS).toContain(`[data-fx-scroll="${id}"]`);
    const named = new Set([...MORE_CSS.matchAll(/animation(?:-name)?:\s*(fx-s-[\w-]+)/g)].map((m) => m[1]));
    named.add("fx-s-unveil");
    for (const name of named) expect(MORE_CSS).toContain(`@keyframes ${name}{`);
    expect(MORE_CSS.split("{").length).toBe(MORE_CSS.split("}").length);
  });

  it("moves only for people who have not asked for less: every animation is inside 'no preference'", () => {
    const outside = MORE_CSS.split("@media (prefers-reduced-motion:no-preference)")[0];
    expect(outside).not.toMatch(/animation/);
    // What is outside is a sideways row's strip to swipe, which needs no motion at all.
    expect(outside).toContain("scroll-snap-type:x mandatory");
  });

  it("keeps a sideways row's columns in one line on phones, where a row stacks them, and in the middle of the screen", () => {
    expect(MORE_CSS).toMatch(/\[data-fx-side\] \[data-row-grid\]\{display:flex;flex-direction:row;flex-wrap:nowrap/);
    expect(MORE_CSS).toMatch(/\[data-fx-side\] \[data-row-inner\]\{[^}]*flex:none/);
  });

  it("starts the runtime for a text that lights up and for a drawing to measure, even where CSS has scroll timelines", () => {
    // Written without quotes: the list is in every store page's first scripts (D968).
    expect(WAITING).toContain("[data-fx-scroll=read]");
    expect(WAITING).toContain("[data-fx-scroll=draw] svg");
  });

  it("names each effect's attribute twice in the components layer, to outweigh motion.css whichever comes first", () => {
    const layered = MORE_CSS.slice(MORE_CSS.indexOf("@layer components"));
    for (const id of ["read", "unveil", "draw", "sideways"]) expect(layered).toContain(`[data-fx-scroll="${id}"][data-fx-scroll]`);
  });

  it("is drawn once into a document drawn without React", () => {
    const appended: { attrs: Record<string, string>; text: string }[] = [];
    const doc = {
      querySelector: (selector: string) => (selector === "style[data-kz-more]" && appended.length > 0 ? {} : null),
      createElement: () => {
        const node = { attrs: {} as Record<string, string>, text: "", setAttribute: (k: string, v: string) => (node.attrs[k] = v) } as never as {
          attrs: Record<string, string>;
          text: string;
          setAttribute: (k: string, v: string) => void;
          textContent: string;
        };
        Object.defineProperty(node, "textContent", { set: (v: string) => (node.text = v) });
        return node;
      },
      head: { append: (node: { attrs: Record<string, string>; text: string }) => appended.push(node) },
    } as unknown as Document;
    drawMoreSheet(doc);
    drawMoreSheet(doc);
    expect(appended).toHaveLength(1);
    expect(appended[0].text).toBe(MORE_CSS);
  });
});
