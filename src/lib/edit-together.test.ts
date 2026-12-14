import { describe, expect, it } from "vitest";

import { changedSettings, spreadChange } from "./edit-together";
import type { PageBlock, PageRow } from "./page-content";
import { patchPart } from "./page-rows";

/** Edit together (D982): a change to the first of several chosen parts, laid on the others setting by setting. */

const heading = (id: string, extra: Record<string, unknown> = {}): PageBlock => ({ id, type: "heading", text: `Words of ${id}`, level: 2, ...extra }) as PageBlock;
const page = (blocks: PageBlock[]): PageRow[] => [{ id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks }] }];
const block = (rows: PageRow[], id: string) => rows[0].columns[0].blocks.find((each) => each.id === id) as unknown as Record<string, unknown>;
const H1 = { kind: "block" as const, id: "h1" };
const others = [{ kind: "block" as const, id: "h2" }, { kind: "block" as const, id: "h3" }];

describe("changed settings", () => {
  it("are the settings a change altered, a taken-away one as undefined, and per size each size's own", () => {
    expect(changedSettings({ a: 1, b: 2, at: { md: { x: 1 } } }, { a: 1, b: 3, c: 4, at: { md: { x: 2 }, sm: { y: 1 } } })).toEqual({ b: 3, c: 4, at: { md: { x: 2 }, sm: { y: 1 } } });
    expect(changedSettings({ a: 1 }, {})).toEqual({ a: undefined });
  });

  it("never include what a part says or what makes it itself", () => {
    expect(changedSettings({ text: "a", id: "x", htmlId: "top", layerName: "A", global: "g" }, { text: "b", id: "y", htmlId: "end", layerName: "B", global: "h" })).toEqual({});
  });
});

describe("a change spread", () => {
  it("lays what changed on the others, and leaves what they differ in that nobody touched", () => {
    const before = page([heading("h1", { level: 2 }), heading("h2", { level: 3, typography: { color: "#111111" } }), heading("h3")]);
    const after = patchPart(before, H1, { typography: { color: "#ff0000" } } as never);
    const spread = spreadChange(before, after, H1, others);
    expect(block(spread, "h2").typography).toEqual({ color: "#ff0000" });
    expect(block(spread, "h3").typography).toEqual({ color: "#ff0000" });
    // The level was not touched: each keeps its own; nor are their words.
    expect(block(spread, "h2").level).toBe(3);
    expect(block(spread, "h2").text).toBe("Words of h2");
  });

  it("takes a setting away from the others when it is taken away from the first", () => {
    const before = page([heading("h1", { radius: 8 }), heading("h2", { radius: 4 }), heading("h3")]);
    const after = patchPart(before, H1, { radius: undefined } as never);
    const spread = spreadChange(before, after, H1, others);
    expect(block(spread, "h2").radius).toBeUndefined();
  });

  it("leaves parts of another kind, and those gone from the page", () => {
    const before = page([heading("h1"), { id: "h2", type: "richText", doc: { type: "doc", content: [] } } as unknown as PageBlock]);
    const after = patchPart(before, H1, { radius: 12 } as never);
    const spread = spreadChange(before, after, H1, others);
    expect(block(spread, "h2").radius).toBeUndefined();
  });

  it("changes nothing more when the change was to the first part's words alone", () => {
    const before = page([heading("h1"), heading("h2")]);
    const after = page([heading("h1", { text: "New words" }), heading("h2")]);
    expect(spreadChange(before, after, H1, others)).toBe(after);
  });
});
