import { describe, expect, it } from "vitest";

import { applyLayerMove, findLayer, flatLayers, layerDrop, layerPath, layerSpots, pageLayers, type Layer } from "./builder-layers";
import { LAYER_NAME_MAX, pageInput, type PageBlock, type PageColumn, type PageRow } from "./page-content";
import { newBlock, newColumnsBlock } from "./page-rows";

/** Layers (D978): the page as a tree, and where a layer dragged in it lands. */

let n = 0;
const id = () => `n${++n}`;
const heading = (bid: string, words = "Words"): PageBlock => ({ ...newBlock("heading", id), id: bid, text: words }) as PageBlock;
const text = (bid: string): PageBlock => ({ ...newBlock("richText", id), id: bid });
const column = (cid: string, blocks: PageBlock[] = [], extra: Partial<PageColumn> = {}): PageColumn => ({ id: cid, blocks, ...extra });
const row = (rid: string, columns: PageColumn[], extra: Partial<PageRow> = {}): PageRow => ({
  id: rid,
  type: "row",
  layout: String(columns.length) as PageRow["layout"],
  columns,
  ...extra,
});
const page = (rows: PageRow[]) => ({ title: "T", slug: "t", thumbnail: null, seo: { title: "", description: "" }, searchEngines: true, aiAssistants: true, categories: [], tags: [], rows });
const layer = (rows: PageRow[], lid: string) => findLayer(pageLayers(rows), lid)!;
const order = (rows: PageRow[]) => flatLayers(pageLayers(rows)).map(({ layer: each }) => each.id);
/** Drops `from` at `spot` of `to` and gives the page after, or null where nothing happens. */
const drop = (rows: PageRow[], from: string, to: string, spot: "before" | "after" | "inside") => {
  const move = layerDrop(rows, layer(rows, from), layer(rows, to), spot);
  return move ? applyLayerMove(rows, move, id) : null;
};

const nested = () => {
  const inner = newColumnsBlock("2", id);
  inner.id = "cols";
  inner.columns[0] = { ...inner.columns[0], id: "in1", blocks: [text("t-in1")] };
  inner.columns[1] = { ...inner.columns[1], id: "in2", blocks: [] };
  return inner;
};

const sample = (): PageRow[] => [
  row("r1", [column("c1", [heading("h1", "The first words"), text("t1")]), column("c2", [text("t2")])], { layerName: "Hero" }),
  row("r2", [column("c3", [nested(), text("t3")])], { visibility: { show: "never" } }),
  row("r3", [column("c4", [])], { visibility: { show: "signedIn" } }),
];

describe("the tree", () => {
  it("lists rows, their columns and components at every depth, in page order", () => {
    expect(order(sample())).toEqual(["r1", "c1", "h1", "t1", "c2", "t2", "r2", "c3", "cols", "in1", "t-in1", "in2", "t3", "r3", "c4"]);
  });

  it("numbers each among its own, keeps a given name and a component's first words", () => {
    const layers = pageLayers(sample());
    expect(layers.map((each) => [each.n, each.own])).toEqual([
      [1, "Hero"],
      [2, ""],
      [3, ""],
    ]);
    expect(layer(sample(), "c2").n).toBe(2);
    expect(layer(sample(), "h1")).toMatchObject({ type: "heading", words: "The first words", n: 1 });
  });

  it("marks what visitors do not see: hidden from all, or shown to some", () => {
    expect(layer(sample(), "r2")).toMatchObject({ hidden: true, some: false });
    expect(layer(sample(), "r3")).toMatchObject({ hidden: false, some: true });
    expect(layer(sample(), "r1")).toMatchObject({ hidden: false, some: false });
  });

  it("cuts long words with an ellipsis", () => {
    const rows = [row("r", [column("c", [heading("h", "a ".repeat(80))])])];
    expect(layer(rows, "h").words.length).toBeLessThanOrEqual(48);
    expect(layer(rows, "h").words.endsWith("…")).toBe(true);
  });

  it("gives the path down to a layer, outermost first", () => {
    expect(layerPath(pageLayers(sample()), "t-in1")).toEqual(["r2", "c3", "cols", "in1"]);
    expect(layerPath(pageLayers(sample()), "r1")).toEqual([]);
  });
});

describe("a layer's name", () => {
  it("is kept by the page's schema, trimmed, empty as none, and no longer than its limit", () => {
    const parsed = pageInput.parse(page([row("r", [column("c", [], { layerName: "  Left  " })], { layerName: "" })]));
    expect(parsed.rows[0].layerName).toBeUndefined();
    expect(parsed.rows[0].columns[0].layerName).toBe("Left");
    expect(pageInput.safeParse(page([row("r", [column("c")], { layerName: "x".repeat(LAYER_NAME_MAX + 1) })])).success).toBe(false);
  });
});

describe("where a dragged layer can go", () => {
  const rows = sample();
  const spots = (from: string, to: string) => layerSpots(layer(rows, from), layer(rows, to));

  it("a row among rows; a column beside columns or into a row or Columns component; a component beside components, into a column or between rows", () => {
    expect(spots("r1", "r2")).toEqual(["before", "after"]);
    expect(spots("r1", "c3")).toEqual([]);
    expect(spots("c1", "c3")).toEqual(["before", "after"]);
    expect(spots("c1", "r2")).toEqual(["inside"]);
    expect(spots("c1", "cols")).toEqual(["inside"]);
    expect(spots("t1", "t3")).toEqual(["before", "after"]);
    expect(spots("t1", "c4")).toEqual(["inside"]);
    expect(spots("t1", "r3")).toEqual(["before", "after"]);
  });

  it("nowhere inside itself", () => {
    expect(spots("cols", "in1")).toEqual([]);
    expect(spots("cols", "t-in1")).toEqual([]);
    expect(spots("c3", "in2")).toEqual([]);
    expect(spots("r1", "r1")).toEqual([]);
  });

  it("a component in a panel moves only within it, with the keys", () => {
    const faq = { ...newBlock("faq", id), id: "faq" } as Extract<PageBlock, { type: "faq" }>;
    faq.items = [{ ...faq.items[0], id: "q1", blocks: [text("in-panel")] }];
    const withPanel = [row("r", [column("c", [faq, text("t")])])];
    expect(layer(withPanel, "in-panel").inPanel).toBe(true);
    expect(layerSpots(layer(withPanel, "in-panel"), layer(withPanel, "t"))).toEqual([]);
    expect(layerSpots(layer(withPanel, "t"), layer(withPanel, "in-panel"))).toEqual([]);
  });
});

describe("a drop in the tree", () => {
  it("moves a row above or below another", () => {
    expect(drop(sample(), "r1", "r3", "after")!.map((r) => r.id)).toEqual(["r2", "r3", "r1"]);
    expect(drop(sample(), "r1", "r3", "before")!.map((r) => r.id)).toEqual(["r2", "r1", "r3"]);
    expect(drop(sample(), "r3", "r1", "before")!.map((r) => r.id)).toEqual(["r3", "r1", "r2"]);
    // Where it already is: nothing.
    expect(drop(sample(), "r1", "r2", "before")).toBeNull();
  });

  it("moves a component above or below another, in its own column and into another", () => {
    expect(order(drop(sample(), "h1", "t1", "after")!).slice(0, 4)).toEqual(["r1", "c1", "t1", "h1"]);
    expect(drop(sample(), "h1", "t1", "before")).toBeNull();
    const across = drop(sample(), "t2", "h1", "before")!;
    expect(across[0].columns[0].blocks.map((b) => b.id)).toEqual(["t2", "h1", "t1"]);
    expect(across[0].columns[1].blocks).toEqual([]);
  });

  it("puts a component last in a column it is dropped into, a nested column's too", () => {
    expect(drop(sample(), "h1", "c4", "inside")![2].columns[0].blocks.map((b) => b.id)).toEqual(["h1"]);
    const into = drop(sample(), "t1", "in2", "inside")!;
    expect(order(into)).toContain("t1");
    expect(layerPath(pageLayers(into), "t1")).toEqual(["r2", "c3", "cols", "in2"]);
  });

  it("gives a component dropped between rows a row of its own", () => {
    const moved = drop(sample(), "t2", "r1", "before")!;
    expect(moved).toHaveLength(4);
    expect(moved[0].columns[0].blocks.map((b) => b.id)).toEqual(["t2"]);
    expect(moved[1].id).toBe("r1");
  });

  it("moves a column beside another, within its row and into another row", () => {
    expect(drop(sample(), "c1", "c2", "after")![0].columns.map((c) => c.id)).toEqual(["c2", "c1"]);
    expect(drop(sample(), "c2", "c1", "after")).toBeNull();
    const across = drop(sample(), "c2", "c4", "after")!;
    expect(across[0].columns.map((c) => c.id)).toEqual(["c1"]);
    expect(across[2].columns.map((c) => c.id)).toEqual(["c4", "c2"]);
  });

  it("moves a column into a row or a Columns component, last in its last line", () => {
    const intoRow = drop(sample(), "c2", "r3", "inside")!;
    expect(intoRow[2].columns.map((c) => c.id)).toEqual(["c4", "c2"]);
    const intoColumns = drop(sample(), "c4", "cols", "inside")!;
    expect(layerPath(pageLayers(intoColumns), "c4")).toEqual(["r2", "c3", "cols"]);
  });

  it("leaves a page the schema takes", () => {
    for (const rows of [drop(sample(), "c2", "c4", "after"), drop(sample(), "t2", "r1", "before"), drop(sample(), "t1", "in2", "inside")]) {
      expect(pageInput.safeParse(page(rows!)).success).toBe(true);
    }
  });

  it("does nothing where the kinds do not go together", () => {
    const rows = sample();
    expect(layerDrop(rows, layer(rows, "r1"), layer(rows, "c3"), "inside")).toBeNull();
    expect(layerDrop(rows, layer(rows, "t1"), layer(rows, "c4"), "before")).toBeNull();
    expect(layerDrop(rows, layer(rows, "c1") as Layer, layer(rows, "t3"), "after")).toBeNull();
  });
});
