import { describe, expect, it } from "vitest";

import {
  alignParts,
  allParts,
  animationFiles,
  areaFromTracks,
  distanceLines,
  effectsUsed,
  EFFECT_SCRIPTS,
  evenOffsets,
  fromSrcset,
  movedArea,
  movePlace,
  nudgedSpacing,
  nudgeGridColumn,
  nudgePart,
  rulerMarks,
  snapMove,
  straight,
  weightGrade,
} from "./builder-precision";
import { pageInput, type PageBlock, type PageColumn, type PageRow } from "./page-content";
import { newBlock, newColumnsBlock } from "./page-rows";
import { SPACING_MAX } from "./part-styles";
import { spacingAt, valueAt } from "./responsive";
import { typographyValueAt } from "./typography";

/** The builder's precision tools (D977): nudges, moves by one place, aligning and spacing several, distances and a page's weight. */

let n = 0;
const id = () => `n${++n}`;
const text = (bid: string): PageBlock => ({ ...newBlock("richText", id), id: bid });
const picture = (bid: string, extra: Partial<PageBlock> = {}): PageBlock => ({ ...newBlock("image", id), id: bid, ...extra }) as PageBlock;
const column = (cid: string, blocks: PageBlock[] = [], extra: Partial<PageColumn> = {}): PageColumn => ({ id: cid, blocks, ...extra });
const row = (rid: string, columns: PageColumn[], extra: Partial<PageRow> = {}): PageRow => ({
  id: rid,
  type: "row",
  layout: String(columns.length) as PageRow["layout"],
  columns,
  ...extra,
});
const page = (rows: PageRow[]) => ({ title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows });
const valid = (rows: PageRow[]) => expect(pageInput.safeParse(page(rows)).success).toBe(true);
const blockOf = (rows: PageRow[], bid: string) => allParts(rows).find((p) => p.id === bid) as PageBlock;

describe("a nudge", () => {
  it("moves a part alone: the margin before it grows by what the margin after it loses", () => {
    expect(nudgedSpacing({}, 0, 1)).toEqual({ margin: { top: 1, right: 0, bottom: -1, left: 0 } });
    expect(nudgedSpacing({ margin: { top: 8, right: 0, bottom: 8, left: 0 }, padding: { top: 4, right: 4, bottom: 4, left: 4 } }, 10, -10)).toEqual({
      margin: { top: -2, right: -10, bottom: 18, left: 10 },
      padding: { top: 4, right: 4, bottom: 4, left: 4 },
    });
    // Back where it was: no margin at all.
    expect(nudgedSpacing({ margin: { top: 1, right: 0, bottom: -1, left: 0 } }, 0, -1)).toEqual({});
    // Never past the most a margin may be.
    expect(nudgedSpacing({ margin: { top: SPACING_MAX, right: 0, bottom: -SPACING_MAX, left: 0 } }, 0, 1)).toBeNull();
  });

  it("writes the size edited and keeps the larger sizes as they were, and the page stays valid", () => {
    const rows = [row("r", [column("c", [text("a"), text("b")])])];
    const down = nudgePart(rows, { kind: "block", id: "a" }, "xl", 0, 10);
    if (!("rows" in down)) throw new Error("refused");
    expect(spacingAt(blockOf(down.rows, "a"), "xl").margin).toEqual({ top: 10, right: 0, bottom: -10, left: 0 });
    valid(down.rows);
    const phone = nudgePart(down.rows, { kind: "block", id: "a" }, "sm", 0, -10);
    if (!("rows" in phone)) throw new Error("refused");
    expect(spacingAt(blockOf(phone.rows, "a"), "xl").margin).toEqual({ top: 10, right: 0, bottom: -10, left: 0 });
    expect(spacingAt(blockOf(phone.rows, "a"), "sm").margin ?? { top: 0, right: 0, bottom: 0, left: 0 }).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    valid(phone.rows);
  });

  it("moves rows and columns too, and leaves a centred picture's sideways place to its Position", () => {
    const rows = [row("r", [column("c", [picture("p", { align: "center" } as Partial<PageBlock>)])])];
    expect(nudgePart(rows, { kind: "block", id: "p" }, "xl", 1, 0)).toEqual({ refused: "positioned" });
    expect("rows" in nudgePart(rows, { kind: "block", id: "p" }, "xl", 0, 1)).toBe(true);
    expect("rows" in nudgePart(rows, { kind: "column", id: "c" }, "xl", 1, 0)).toBe(true);
    expect("rows" in nudgePart(rows, { kind: "row", id: "r" }, "xl", 0, -1)).toBe(true);
    expect(nudgePart(rows, { kind: "block", id: "gone" }, "xl", 0, 1)).toEqual({ refused: "missing" });
  });
});

describe("a column on a grid row", () => {
  const grid = [row("g", [column("a", [], { area: { x: 1, y: 1, w: 2, h: 1 } }), column("b")], { tracks: 4 })];

  it("moves a cell at a time and stays on the grid", () => {
    expect(movedArea({ x: 1, y: 1, w: 2, h: 1 }, 4, 1, 0, false)).toEqual({ x: 2, y: 1, w: 2, h: 1 });
    expect(movedArea({ x: 3, y: 1, w: 2, h: 1 }, 4, 1, 0, false)).toEqual({ x: 3, y: 1, w: 2, h: 1 });
    expect(movedArea({ x: 1, y: 1, w: 2, h: 1 }, 4, -1, -1, false)).toEqual({ x: 1, y: 1, w: 2, h: 1 });
  });

  it("grows and shrinks with Shift, never past the grid's edge nor under one cell", () => {
    expect(movedArea({ x: 2, y: 1, w: 2, h: 1 }, 4, 1, 1, true)).toEqual({ x: 2, y: 1, w: 3, h: 2 });
    expect(movedArea({ x: 2, y: 1, w: 3, h: 1 }, 4, 1, 0, true)).toEqual({ x: 2, y: 1, w: 3, h: 1 });
    expect(movedArea({ x: 2, y: 1, w: 1, h: 1 }, 4, -1, -1, true)).toEqual({ x: 2, y: 1, w: 1, h: 1 });
  });

  it("writes the area at the size edited; a column the grid places takes where it was drawn", () => {
    const moved = nudgeGridColumn(grid, "a", "xl", 1, 0, false, null)!;
    expect(valueAt(moved[0].columns[0], "area", "xl")).toEqual({ x: 2, y: 1, w: 2, h: 1 });
    valid(moved);
    expect(nudgeGridColumn(grid, "b", "xl", 0, 1, false, null)).toBeNull();
    const placed = nudgeGridColumn(grid, "b", "md", 0, 1, false, { x: 3, y: 1, w: 1, h: 1 })!;
    expect(valueAt(placed[0].columns[1], "area", "md")).toEqual({ x: 3, y: 2, w: 1, h: 1 });
    expect(valueAt(placed[0].columns[1], "area", "xl")).toBeUndefined();
    expect(nudgeGridColumn([row("r", [column("x")])], "x", "xl", 1, 0, false, null)).toBeNull();
  });

  it("reads a drawn column's cells from the grid's tracks", () => {
    // Four tracks of 100 pixels, 10 between.
    expect(areaFromTracks({ start: 0, end: 100 }, [100, 100, 100, 100], 10)).toEqual({ at: 1, span: 1 });
    expect(areaFromTracks({ start: 110, end: 320 }, [100, 100, 100, 100], 10)).toEqual({ at: 2, span: 2 });
    expect(areaFromTracks({ start: 330, end: 430 }, [100, 100, 100, 100], 10)).toEqual({ at: 4, span: 1 });
  });
});

describe("moving one place", () => {
  const rows = [row("r1", [column("c1", [text("a"), text("b"), text("c")]), column("c2")]), row("r2", [column("c3")])];

  it("moves a component in its column, a row among rows and a column in its line, and stops at the ends", () => {
    const down = movePlace(rows, { kind: "block", id: "a" }, 1);
    expect(down).toMatchObject({ moved: true, place: 2 });
    expect(down.rows[0].columns[0].blocks.map((b) => b.id)).toEqual(["b", "a", "c"]);
    expect(movePlace(rows, { kind: "block", id: "c" }, 1)).toMatchObject({ moved: false, place: 3 });
    expect(movePlace(rows, { kind: "block", id: "a" }, -1)).toMatchObject({ moved: false, place: 1 });

    const row2 = movePlace(rows, { kind: "row", id: "r2" }, -1);
    expect(row2.rows.map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(movePlace(rows, { kind: "row", id: "r2" }, 1).moved).toBe(false);

    const col = movePlace(rows, { kind: "column", id: "c1" }, 1);
    expect(col.rows[0].columns.map((c) => c.id)).toEqual(["c2", "c1"]);
    expect(movePlace(rows, { kind: "column", id: "c2" }, 1).moved).toBe(false);
  });

  it("moves a column of a Columns component among its own", () => {
    const inner = { ...newColumnsBlock("2", id), id: "cols" } as PageBlock & { columns: PageColumn[] };
    const [first, second] = inner.columns.map((c) => c.id);
    const nested = [row("r", [column("c", [inner])])];
    const moved = movePlace(nested, { kind: "column", id: first }, 1);
    expect(moved.moved).toBe(true);
    expect((blockOf(moved.rows, "cols") as typeof inner).columns.map((c) => c.id)).toEqual([second, first]);
  });
});

describe("several parts at once", () => {
  it("aligns each the way its own settings do: a picture by its Position, text by its text's alignment", () => {
    const rows = [row("r", [column("c", [text("t"), picture("p")])])];
    const done = alignParts(rows, [{ kind: "block", id: "t" }, { kind: "block", id: "p" }, { kind: "column", id: "c" }], "xl", "center");
    expect(done.count).toBe(3);
    expect(typographyValueAt(blockOf(done.rows, "t"), "text", "align", "xl")).toBe("center");
    expect((blockOf(done.rows, "p") as PageBlock & { align?: string }).align).toBe("center");
    valid(done.rows);
    const phone = alignParts(done.rows, [{ kind: "block", id: "t" }], "sm", "left");
    expect(typographyValueAt(blockOf(phone.rows, "t"), "text", "align", "sm")).toBe("left");
    expect(typographyValueAt(blockOf(phone.rows, "t"), "text", "align", "xl")).toBe("center");
  });

  it("spreads three or more evenly, the first and last staying", () => {
    // Heights 20, 20, 20; spaces 10 and 50: 30 each.
    expect(evenOffsets([{ top: 0, height: 20 }, { top: 30, height: 20 }, { top: 100, height: 20 }])).toEqual([0, 20, 0]);
    expect(evenOffsets([{ top: 0, height: 10 }, { top: 10, height: 10 }])).toEqual([0, 0]);
    expect(evenOffsets([{ top: 0, height: 10 }, { top: 15, height: 10 }, { top: 30, height: 10 }, { top: 90, height: 10 }])).toEqual([0, 15, 30, 0]);
  });
});

describe("distances", () => {
  const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });

  it("from a part to the edges of the part around it", () => {
    const lines = distanceLines(box(20, 30, 100, 50), box(0, 0, 200, 100));
    expect(lines.map((l) => l.value)).toEqual([30, 20, 20, 80]);
    // The same the other way round.
    expect(distanceLines(box(0, 0, 200, 100), box(20, 30, 100, 50)).map((l) => l.value)).toEqual([30, 20, 20, 80]);
  });

  it("between two parts apart, across and down", () => {
    expect(distanceLines(box(0, 0, 100, 50), box(0, 74, 100, 50))).toEqual([{ x1: 50, y1: 50, x2: 50, y2: 74, value: 24 }]);
    expect(distanceLines(box(0, 0, 100, 50), box(116, 10, 50, 50))).toEqual([{ x1: 100, y1: 30, x2: 116, y2: 30, value: 16 }]);
    expect(distanceLines(box(0, 0, 10, 10), box(20, 30, 10, 10)).map((l) => l.value)).toEqual([10, 20]);
  });

  it("between overlapping parts, each pair of edges apart", () => {
    expect(distanceLines(box(0, 0, 100, 100), box(50, 20, 100, 100)).map((l) => l.value)).toEqual([20, 20, 50, 50]);
  });

  it("numbers the rulers every hundred pixels", () => {
    expect(rulerMarks(350)).toEqual([0, 100, 200, 300]);
    expect(rulerMarks(100, 50)).toEqual([0, 50, 100]);
  });
});

describe("a page's weight", () => {
  it("names the scripts the page's effects bring", () => {
    const anim = { ...newBlock("animation", id), id: "an", vector: { kind: "lottie", url: "https://x/a.json", width: 1600, height: 900 } } as PageBlock;
    const clicked = { ...text("t"), motion: { click: { do: "toggle" } } } as PageBlock;
    const rows = [row("r", [column("c", [anim, clicked])])];
    expect(animationFiles(rows)).toEqual([{ url: "https://x/a.json", kind: "lottie", blockId: "an" }]);
    expect(effectsUsed(rows, false, false)).toEqual(["motion", "clicks", "lottie"]);
    expect(effectsUsed([row("r", [column("c", [text("x")])])], false, true)).toEqual(["motion", "cursor"]);
    expect(effectsUsed([row("r", [column("c", [text("x")])])], false, false)).toEqual([]);
    expect(Object.values(EFFECT_SCRIPTS).every((bytes) => bytes > 0)).toBe(true);
  });

  it("calls a page light, fair or heavy", () => {
    expect(weightGrade(800_000)).toBe("light");
    expect(weightGrade(1_000_001)).toBe("fair");
    expect(weightGrade(3_000_001)).toBe("heavy");
  });

  it("takes the file a browser takes from a srcset", () => {
    const set = "https://x/a-480.webp 480w, https://x/a-800.webp 800w, https://x/a.webp 1600w";
    expect(fromSrcset(set, 400)).toBe("https://x/a-480.webp");
    expect(fromSrcset(set, 801)).toBe("https://x/a.webp");
    expect(fromSrcset(set, 4000)).toBe("https://x/a.webp");
    expect(fromSrcset("https://x/a.webp", 400)).toBeNull();
  });
});

describe("snapping while dragging (D983)", () => {
  const box = { left: 100, top: 100, width: 200, height: 50 };
  const other = { left: 0, top: 300, width: 400, height: 100 };

  it("brings an edge or the middle onto another part's within reach, the nearest line winning", () => {
    // Its left edge 4 px past the other's middle (200): it snaps there.
    expect(snapMove(box, [other], 104, 0).dx).toBe(100);
    // Its right edge (300) 3 px short of the other's right (400): 97 becomes 100, the nearer line.
    expect(snapMove(box, [other], 97, 0).dx).toBe(100);
    // Nothing within reach: it goes where it is dragged.
    expect(snapMove(box, [other], 40, 0).dx).toBe(40);
    // Down too: its bottom (150 + 147) onto the other's top (300).
    expect(snapMove(box, [other], 0, 147).dy).toBe(150);
  });

  it("draws the lines it lies on across both parts, and none when dragged freely", () => {
    const snapped = snapMove(box, [other], 104, 0);
    expect(snapped.guides).toContainEqual({ axis: "x", at: 200, from: 100, to: 400 });
    const free = snapMove(box, [other], 104, 0, { free: true });
    expect(free.dx).toBe(104);
    expect(free.guides.filter((guide) => guide.axis === "x")).toEqual([]);
  });

  it("joins the lines two parts give at one place into one guide", () => {
    const below = { left: 100, top: 500, width: 100, height: 20 };
    const guides = snapMove(box, [other, below], 0, 0).guides.filter((guide) => guide.axis === "x" && guide.at === 100);
    expect(guides).toEqual([{ axis: "x", at: 100, from: 100, to: 520 }]);
  });

  it("keeps a drag straight along the axis it has gone furthest on", () => {
    expect(straight(30, -8)).toEqual([30, 0]);
    expect(straight(5, -8)).toEqual([0, -8]);
  });
});
