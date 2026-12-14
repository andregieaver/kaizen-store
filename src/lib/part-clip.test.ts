import { describe, expect, it } from "vitest";

import { ROWS_MAX, type PageBlock, type PageColumn, type PageRow } from "./page-content";
import { clipOf, pasteClip, readClip, type Clip } from "./part-clip";
import { newBlock, newColumnsBlock, partsIn } from "./page-rows";
import { withLock } from "./content-lock-edits";

/** The builder's clipboard (D980): what is copied, and where a paste puts it. */

let n = 0;
const id = () => `n${++n}`;
const heading = (bid: string, words = "Words"): PageBlock => ({ ...newBlock("heading", id), id: bid, text: words }) as PageBlock;
const column = (cid: string, blocks: PageBlock[] = []): PageColumn => ({ id: cid, blocks });
const row = (rid: string, columns: PageColumn[], extra: Partial<PageRow> = {}): PageRow => ({
  id: rid,
  type: "row",
  layout: String(columns.length) as PageRow["layout"],
  columns,
  ...extra,
});
const sample = (): PageRow[] => [
  row("r1", [column("c1", [heading("h1", "First"), heading("h2", "Second")]), column("c2", [heading("h3", "Third")])]),
  row("r2", [column("c3", [heading("h4", "Fourth")])]),
];
const STORE = { owner: "store-a", page: "page-1", kind: "page" as const };
const ids = (rows: PageRow[]) => rows.flatMap((each) => partsIn(each).map((part) => part.id));
const blocksOf = (rows: PageRow[], cid: string) =>
  rows.flatMap((each) => partsIn(each)).find((part): part is PageColumn => !("type" in part) && part.id === cid)!.blocks.map((block) => block.id);
const pasted = (rows: PageRow[], clip: Clip, at: Parameters<typeof pasteClip>[2], to: Parameters<typeof pasteClip>[3] = STORE) => {
  const result = pasteClip(rows, clip, at, to, id);
  if ("refused" in result) throw new Error(`refused: ${result.refused}`);
  return result;
};

describe("a clip", () => {
  it("is the part with whose page it came from, and is read back only as the page's schema takes it", () => {
    const clip = clipOf(sample(), { kind: "block", id: "h2" }, STORE)!;
    expect(clip).toMatchObject({ v: 1, owner: "store-a", page: "page-1", cut: false, part: { kind: "block", content: { id: "h2", text: "Second" } } });
    expect(readClip(JSON.stringify(clip))).toEqual(clip);
    expect(readClip(null)).toBeNull();
    expect(readClip("not json")).toBeNull();
    expect(readClip(JSON.stringify({ ...clip, v: 2 }))).toBeNull();
    expect(readClip(JSON.stringify({ ...clip, part: { kind: "block", content: { id: "x", type: "no-such-kind" } } }))).toBeNull();
    expect(clipOf(sample(), { kind: "block", id: "gone" }, STORE)).toBeNull();
  });
});

describe("a paste", () => {
  it("puts a component after the one chosen, as a copy with new ids", () => {
    const rows = sample();
    const result = pasted(rows, clipOf(rows, { kind: "block", id: "h1" }, STORE)!, { kind: "block", id: "h3" });
    expect(blocksOf(result.rows, "c2")).toEqual(["h3", result.id]);
    expect(result.id).not.toBe("h1");
    expect(ids(result.rows).filter((each) => each === "h1")).toHaveLength(1);
  });

  it("puts a component at the end of the column chosen, or in a row of its own after the row chosen", () => {
    const rows = sample();
    const clip = clipOf(rows, { kind: "block", id: "h4" }, STORE)!;
    expect(blocksOf(pasted(rows, clip, { kind: "column", id: "c1" }).rows, "c1")).toHaveLength(3);
    const own = pasted(rows, clip, { kind: "row", id: "r1" });
    expect(own.rows.map((each) => each.id).slice(0, 1)).toEqual(["r1"]);
    expect(own.rows).toHaveLength(3);
    expect(own.rows[1].columns[0].blocks[0].id).toBe(own.id);
  });

  it("puts a row after the row holding the part chosen, or at the page's end with nothing chosen", () => {
    const rows = sample();
    const clip = clipOf(rows, { kind: "row", id: "r2" }, STORE)!;
    const after = pasted(rows, clip, { kind: "block", id: "h2" });
    expect(after.rows.map((each) => each.id)).toEqual(["r1", after.id, "r2"]);
    const end = pasted(rows, clip, null);
    expect(end.rows.map((each) => each.id)).toEqual(["r1", "r2", end.id]);
  });

  it("puts a column beside the column chosen, and refuses a line already holding six", () => {
    const rows = sample();
    const clip = clipOf(rows, { kind: "column", id: "c3" }, STORE)!;
    const beside = pasted(rows, clip, { kind: "column", id: "c1" });
    expect(beside.rows[0].columns.map((each) => each.id)).toEqual(["c1", beside.id, "c2"]);
    const full = [row("wide", Array.from({ length: 6 }, (_, i) => column(`w${i}`)))];
    expect(pasteClip(full, clip, { kind: "column", id: "w2" }, STORE, id)).toEqual({ refused: "columns" });
  });

  it("puts a column in a Columns component beside the one chosen there", () => {
    const inner = newColumnsBlock("2", id);
    inner.id = "cols";
    inner.columns = [column("in1", [heading("h-in")]), column("in2")];
    const rows = [row("r1", [column("c1", [inner])])];
    const clip = clipOf(rows, { kind: "column", id: "in2" }, STORE)!;
    const result = pasted(rows, clip, { kind: "block", id: "h-in" });
    const holder = rows[0].columns[0].blocks[0].type === "columns" ? (result.rows[0].columns[0].blocks[0] as typeof inner) : null;
    expect(holder!.columns.map((each) => each.id)).toEqual(["in1", result.id, "in2"]);
  });

  it("refuses a row on a page that has its rows already", () => {
    const rows = Array.from({ length: ROWS_MAX }, (_, i) => row(`r${i}`, [column(`c${i}`)]));
    const clip = clipOf(rows, { kind: "row", id: "r0" }, STORE)!;
    expect(pasteClip(rows, clip, null, STORE, id)).toEqual({ refused: "rows" });
  });

  it("puts a cut part back on its own page with its ids, so it moves and keeps its translations; elsewhere it is a copy", () => {
    const rows = sample();
    const clip = clipOf(rows, { kind: "block", id: "h1" }, STORE, true)!;
    const without = rows.map((each) => ({ ...each, columns: each.columns.map((c) => ({ ...c, blocks: c.blocks.filter((b) => b.id !== "h1") })) }));
    const moved = pasted(without, clip, { kind: "block", id: "h4" });
    expect(moved.id).toBe("h1");
    expect(blocksOf(moved.rows, "c3")).toEqual(["h4", "h1"]);
    // Pasted again, it is on the page already: a copy.
    expect(pasted(moved.rows, clip, { kind: "block", id: "h4" }).id).not.toBe("h1");
    // On another page: a copy.
    expect(pasted(without, clip, null, { ...STORE, page: "page-2" }).id).not.toBe("h1");
  });

  it("lets go of the source's globals on another owner's page, and keeps them on its own", () => {
    const rows = [row("r1", [column("c1", [{ ...heading("h1"), global: "g-1" } as PageBlock])])];
    const clip = clipOf(rows, { kind: "block", id: "h1" }, STORE)!;
    const own = pasted(rows, clip, null);
    expect(own.rows[1].columns[0].blocks[0].global).toBe("g-1");
    const other = pasted(rows, clip, null, { owner: null, page: "platform-page", kind: "page" });
    expect(other.rows[1].columns[0].blocks[0].global).toBeUndefined();
  });

  it("refuses what the page's owner may not hold, as a save would", () => {
    // The domain search sells Kaizena Flow's own sign-up: only its pages hold it.
    const rows = [row("r1", [column("c1", [{ ...newBlock("domainSearch", id), id: "domains" }])])];
    const clip = clipOf(rows, { kind: "block", id: "domains" }, { owner: null, page: "platform-page" })!;
    const result = pasteClip(sample(), clip, null, STORE, id);
    expect(result).toMatchObject({ refused: "problem" });
    expect("problem" in result && result.problem).toBeTruthy();
  });

  it("refuses a second lock line, as a save would; the page's own gate is copied nowhere it already has one (D974)", () => {
    const locked = withLock(sample(), ["email"], id, "en");
    const gate = locked.find((each) => each.gate)!;
    const clip = clipOf(locked, { kind: "row", id: gate.id }, STORE)!;
    const result = pasteClip(locked, clip, { kind: "row", id: "r1" }, STORE, id);
    expect(result).toMatchObject({ refused: "problem" });
    // On a page without a lock, the gate goes in as its one lock line.
    expect(ids(pasted(sample(), clip, { kind: "row", id: "r1" }).rows).length).toBeGreaterThan(ids(sample()).length);
  });
});
