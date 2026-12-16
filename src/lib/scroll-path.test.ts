import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_PATH, SCROLL_WAYPOINTS, WAYPOINT_IDS, type PartMotion } from "./motion";
import { motionNeeds, partFx } from "./motion-attrs";
import { setScrollEffect } from "./motion-edit";
import { PATH_PRESETS_IN, PATH_PRESETS_OUT, leanPose, patchPath, pathOf, presetOf, waypointsAfter } from "./motion-path";
import { PATH_CSS, drawPathSheet } from "./motion-path-css";
import { partMotionSchema } from "./motion-schema";
import { waypointShare } from "./motion-waypoint-share";
import type { PageRow } from "./page-content";
import { hasScrollPath } from "./part-css";

/**
 * Scroll paths (D961): a part moved, faded, scaled, turned and blurred between two waypoints by the scroll, and back on the way up;
 * with a way out between two more. Drawn by CSS scroll timelines (`fx-s-path-in`, `fx-s-path-out` in `PATH_CSS`, which rides with the
 * pages that have a path), by the runtime's shares where CSS has none.
 */

const css = PATH_CSS;
const stylesheet = readFileSync(join(process.cwd(), "src/app/motion.css"), "utf8");
const path = (scroll: NonNullable<PartMotion["scroll"]>["path"], extra: PartMotion = {}): PartMotion => ({
  ...extra,
  scroll: { effect: "path", path: scroll },
});

describe("a scroll path on the page", () => {
  it("draws the user's example: in from the right, fading in and growing to its size, between coming into view and the middle", () => {
    const fx = partFx(path({ in: { x: 160, scale: 80, opacity: 0 } }), "block");
    expect(fx.attrs).toEqual({ "data-fx-scroll": "path", "data-fx-wp": "enters centre" });
    expect(fx.style).toEqual({ "--fx-range": "cover 0% cover 50%", "--fx-tx": "160px", "--fx-ts": 0.8, "--fx-to": 0 });
  });

  it("draws a path without numbers as the default one", () => {
    expect(partFx({ scroll: { effect: "path" } }, "row")).toEqual(partFx(path(DEFAULT_PATH), "row"));
  });

  it("names its waypoints as the scroll timeline's range, and its way out with its own range, poses and attribute", () => {
    const fx = partFx(
      path({ in: { y: 40 }, from: "inside", to: "leaves", out: { rotate: 10, blur: 4 }, outFrom: "leaves", outTo: "gone" }),
      "column",
    );
    expect(fx.attrs).toEqual({ "data-fx-scroll": "path", "data-fx-out": "", "data-fx-wp": "inside leaves leaves gone" });
    expect(fx.style).toMatchObject({
      "--fx-range": "entry 100% exit 0%",
      "--fx-orange": "exit 0% cover 100%",
      "--fx-ty": "40px",
      "--fx-ur": "10deg",
      "--fx-uf": "blur(4px)",
    });
  });

  it("leaves out a way out that moves nothing, and every channel that is the part's own", () => {
    const fx = partFx(path({ in: { x: 0, scale: 100, opacity: 100 }, out: {} }), "block");
    expect(fx.attrs).not.toHaveProperty("data-fx-out");
    expect(Object.keys(fx.style)).toEqual(["--fx-range"]);
  });

  it("eases smoothly unless set, the way out running the curve backwards; even keeps pace with the scroll", () => {
    expect(partFx(path({ in: { x: 10 } }), "block").style).not.toHaveProperty("--fx-sease");
    const bounce = partFx(path({ in: { x: 10 }, out: { y: -10 }, ease: "bounce" }), "block").style;
    expect(bounce).toMatchObject({ "--fx-sease": "cubic-bezier(0.34,1.56,0.64,1)", "--fx-oease": "cubic-bezier(0.36,0,0.66,-0.56)" });
    expect(partFx(path({ in: { x: 10 }, ease: "even" }), "block").style).toMatchObject({ "--fx-sease": "linear" });
  });

  it("decides how the part comes in: its entrance is not drawn, and it waits for no waypoint", () => {
    const fx = partFx(path(DEFAULT_PATH, { enter: { effect: "fade-up" }, hover: { effect: "lift" } }), "block");
    expect(fx.attrs).not.toHaveProperty("data-fx-enter");
    expect(fx.attrs).toMatchObject({ "data-fx-hover": "lift", "data-fx-scroll": "path" });
    // A child with a path takes no entrance from a parent that staggers its children either.
    const child = partFx(path(DEFAULT_PATH), "block", { parentEnter: { effect: "fade" }, parentStagger: 80, index: 1 });
    expect(child.attrs).not.toHaveProperty("data-fx-c");
    const rows: PageRow[] = [
      { id: "a", type: "row", layout: "1", columns: [{ id: "c", blocks: [] }] },
      { id: "b", type: "row", layout: "1", columns: [{ id: "d", blocks: [] }], motion: path(DEFAULT_PATH, { enter: { effect: "fade" } }) },
    ];
    expect(motionNeeds(rows)).toEqual({ js: true, view: false, any: true, css: true });
  });
});

describe("the stylesheet", () => {
  it("draws a path in from its pose and out to the way out's, every channel reset so a path never takes a parent's numbers", () => {
    expect(css).toMatch(/\[data-fx-scroll="path"\]\[data-fx-scroll\]\{[^}]*--fx-sn:fx-s-path-in;/);
    expect(css).toMatch(/\[data-fx-scroll="path"\]\[data-fx-out\]\{--fx-so:fx-s-path-out\}/);
    for (const channel of ["x", "y", "s", "o", "r", "f"]) {
      expect(css).toContain(`--fx-t${channel}:`);
      expect(css).toContain(`--fx-u${channel}:`);
    }
    expect(css).toMatch(/@keyframes fx-s-path-in\{from\{[^}]*translate:var\(--fx-tx\) var\(--fx-ty\);/);
    expect(css).toMatch(/@keyframes fx-s-path-out\{to\{[^}]*filter:var\(--fx-uf\)\}/);
  });

  it("gives a path's part four animation slots, the way out after the way in and holding only forwards; every other part keeps three", () => {
    expect(css).toContain("animation-name:var(--fx-en),var(--fx-sn-on),var(--fx-so-on),var(--fx-fn);");
    expect(css).toContain("animation-fill-mode:backwards,both,forwards,both;");
    expect(css).toContain("animation-timeline:auto,var(--fx-tl),var(--fx-tl),auto;");
    expect(css).toContain("animation-play-state:running,paused,paused,running;");
    const lists = (text: string) =>
      [...text.matchAll(/(?<![(\w-])animation-(?:name|duration|timing-function|delay|fill-mode|iteration-count|direction|play-state|timeline|range):([^;}]*)/g)].map(
        (list) => {
          let top = list[1];
          while (/\([^()]*\)/.test(top)) top = top.replace(/\([^()]*\)/g, "_");
          return top.split(",").length;
        },
      );
    expect(lists(css).length).toBeGreaterThan(10);
    expect(new Set(lists(css))).toEqual(new Set([4]));
    expect(new Set(lists(stylesheet.replace(/\/\*[\s\S]*?\*\//g, "")))).toEqual(new Set([3]));
    // Not in the stylesheet every page loads: its budget (`e2e/performance.spec.ts`) pays for paths only where a page has one.
    expect(stylesheet).not.toMatch(/fx-s-path|--fx-so/);
  });

  it("weighs more than motion.css's rules for every part, whichever sheet comes first, and moves only where motion is welcome", () => {
    for (const rule of css.matchAll(/(?:^|[{}\n])([^{}@\n][^{}]*)\{/g)) {
      if (/^(?:from|to)$/.test(rule[1])) continue;
      expect(rule[1], rule[1]).toMatch(/^\[data-fx-scroll="path"\]\[data-fx-(?:scroll|out)\]/);
    }
    expect(css.startsWith("@layer components{@media (prefers-reduced-motion:no-preference){")).toBe(true);
    expect(css.endsWith("}}")).toBe(true);
  });

  it("rides with a page only where a part on it has a path, however deep the part", () => {
    const row = (motion?: PartMotion, inner?: PartMotion): PageRow => ({
      id: "r",
      type: "row",
      layout: "1",
      motion,
      columns: [{ id: "c", blocks: [{ id: "b", type: "columns", layout: "1", columns: [{ id: "n", blocks: [{ id: "h", type: "heading", text: "Hi", motion: inner }] }] } as never] }],
    });
    expect(hasScrollPath([row()])).toBe(false);
    expect(hasScrollPath([row({ scroll: { effect: "parallax" } })])).toBe(false);
    expect(hasScrollPath([row(path(DEFAULT_PATH))])).toBe(true);
    expect(hasScrollPath([row(undefined, path(DEFAULT_PATH))])).toBe(true);
    expect(hasScrollPath([], [{ id: "g", type: "heading", text: "Hi", motion: path(DEFAULT_PATH) } as never])).toBe(true);
  });

  it("is drawn once in a document the canvas draws it into", () => {
    const appended: { attrs: Record<string, string>; textContent: string }[] = [];
    const doc = {
      querySelector: () => (appended.length ? appended[0] : null),
      createElement: () => {
        const el = { attrs: {} as Record<string, string>, textContent: "", setAttribute: (k: string, v: string) => (el.attrs[k] = v) };
        return el;
      },
      head: { append: (el: (typeof appended)[number]) => appended.push(el) },
    } as unknown as Document;
    drawPathSheet(doc);
    drawPathSheet(doc);
    expect(appended).toHaveLength(1);
    expect(appended[0].textContent).toBe(PATH_CSS);
    expect(appended[0].attrs).toHaveProperty("data-kz-path");
  });

  it("knows every waypoint's range", () => {
    for (const range of Object.values(SCROLL_WAYPOINTS)) expect(range).toMatch(/^(cover|entry|exit) \d+%$/);
  });
});

describe("waypoints where CSS has no scroll timelines", () => {
  it("are shares of the part's pass, in order, from its height and the screen's", () => {
    expect(WAYPOINT_IDS.map((point) => waypointShare(point, 200, 800))).toEqual([0, 0.2, 0.5, 0.8, 1]);
    // Taller than the screen: fully in view is the screen full of it.
    expect(WAYPOINT_IDS.map((point) => waypointShare(point, 1200, 800))).toEqual([0, 0.4, 0.5, 0.6, 1]);
    expect(waypointShare("elsewhere", 100, 100)).toBeUndefined();
  });
});

describe("editing a scroll path", () => {
  it("starts as the default path, keeps no intensity, and goes with its numbers when another effect is chosen", () => {
    const chosen = setScrollEffect({ scroll: { effect: "parallax", intensity: "strong" } }, "path");
    expect(chosen).toEqual({ scroll: { effect: "path", path: DEFAULT_PATH } });
    const own = patchPath(chosen, { in: { y: 30 } });
    expect(setScrollEffect(own, "path")).toEqual(own);
    expect(setScrollEffect(own, "fade-scroll")).toEqual({ scroll: { effect: "fade-scroll" } });
  });

  it("keeps waypoints in order going down the page, and the way out after the way in", () => {
    const start = setScrollEffect(undefined, "path");
    expect(pathOf(patchPath(start, { from: "leaves" }))).toMatchObject({ from: "leaves", to: "gone" });
    expect(pathOf(patchPath(start, { to: "enters" }))).toMatchObject({ to: "inside" });
    const out = patchPath(start, { out: PATH_PRESETS_OUT.up, to: "leaves" });
    expect(pathOf(out)).toMatchObject({ to: "leaves" });
    expect(pathOf(out).outFrom).toBeUndefined();
    expect(pathOf(patchPath(start, { out: PATH_PRESETS_OUT.up, outFrom: "enters" })).outFrom).toBe("centre");
    // Arriving as it is gone leaves no way out.
    expect(pathOf(patchPath(out, { to: "gone" })).out).toBeUndefined();
  });

  it("stores only what differs, and keeps a way out whose numbers are all the part's own while it is being set", () => {
    const start = setScrollEffect(undefined, "path");
    expect(pathOf(patchPath(start, { from: "enters", to: "centre", ease: "smooth" }))).toEqual(DEFAULT_PATH);
    expect(pathOf(patchPath(start, { out: { opacity: 100 } })).out).toEqual({});
    expect(leanPose({ x: 2000, scale: 100, opacity: 40.4, rotate: Number.NaN })).toEqual({ x: 1000, opacity: 40 });
    expect(leanPose({ scale: 100 })).toBeUndefined();
  });

  it("knows a preset by its numbers", () => {
    expect(presetOf(PATH_PRESETS_IN, { x: 160, scale: 90, opacity: 0 })).toBe("right");
    expect(presetOf(PATH_PRESETS_IN, { x: 160, scale: 90, opacity: 0, rotate: 0 })).toBe("right");
    expect(presetOf(PATH_PRESETS_IN, { x: 161, opacity: 0 })).toBeNull();
    expect(waypointsAfter("centre")).toEqual(["leaves", "gone"]);
    expect(waypointsAfter("centre", true)).toEqual(["centre", "leaves", "gone"]);
  });
});

describe("a scroll path as stored", () => {
  const parse = (motion: unknown) => partMotionSchema.safeParse(motion);
  it("takes poses within their limits and waypoints in order", () => {
    expect(
      parse(path({ in: { x: -1000, y: 1000, scale: 300, opacity: 0, rotate: -360, blur: 40 }, from: "inside", to: "gone" })).success,
    ).toBe(true);
    expect(parse(path({ in: { blur: 41 } })).success).toBe(false);
    expect(parse(path({ in: { x: 1.5 } })).success).toBe(false);
    expect(parse(path({ from: "centre", to: "centre" })).success).toBe(false);
    expect(parse(path({ out: {}, outFrom: "gone" })).success).toBe(false);
    expect(parse({ scroll: { effect: "path", path: { ease: "wobbly" } } }).success).toBe(false);
  });

  it("is kept on save, and a path is no other effect's", () => {
    const parsed = parse(path({ in: { x: 40 }, out: { opacity: 0 }, ease: "even" }));
    expect(parsed.success && parsed.data).toEqual(path({ in: { x: 40 }, out: { opacity: 0 }, ease: "even" }));
  });
});
