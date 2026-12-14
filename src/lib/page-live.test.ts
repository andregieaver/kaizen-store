import { describe, expect, it } from "vitest";

import type { PageBlock, PageColumn, PageContent, PageRow } from "./page-content";
import { newPageContent } from "./page-content";
import { between, LiveDraft, pageHash, type Wire } from "./page-live";

const text = (id: string, words: string) => ({ id, type: "text", text: words }) as unknown as PageBlock;
const column = (id: string, blocks: PageBlock[]): PageColumn => ({ id, blocks });
const row = (id: string, columns: PageColumn[]): PageRow => ({ id, type: "row", layout: "1/2+1/2", columns }) as unknown as PageRow;

function page(): PageContent {
  return {
    ...newPageContent(),
    title: "Spring",
    rows: [
      row("r1", [column("c1", [text("b1", "Hello"), text("b2", "World")]), column("c2", [text("b3", "Third")])]),
      row("r2", [
        column("c3", [
          {
            id: "tabs",
            type: "tabs",
            items: [
              { id: "i1", title: "One", body: null, blocks: [text("b4", "In a tab")] },
              { id: "i2", title: "Two", body: null },
            ],
          } as unknown as PageBlock,
        ]),
      ]),
    ],
    translations: { nb: { "block.b1.text": "Hei" } },
  };
}

const BASE = "2026-12-14T10:00:00.000Z";

/** Blocks by id, wherever they are. */
function blocksOf(content: PageContent): Map<string, PageBlock & { text?: string }> {
  const out = new Map<string, PageBlock & { text?: string }>();
  const walk = (blocks: PageBlock[]) => {
    for (const block of blocks) {
      out.set(block.id, block);
      if (block.type === "columns") for (const c of block.columns) walk(c.blocks);
      if (block.type === "tabs") for (const item of block.items) walk(item.blocks ?? []);
    }
  };
  for (const r of content.rows) for (const c of r.columns) walk(c.blocks);
  return out;
}

const mapBlocks = (content: PageContent, change: (blocks: PageBlock[], column: string) => PageBlock[]): PageContent => ({
  ...content,
  rows: content.rows.map((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c, blocks: change(c.blocks, c.id) })) })),
});
const editText = (content: PageContent, id: string, words: string) =>
  mapBlocks(content, (blocks) => blocks.map((b) => (b.id === id ? ({ ...b, text: words } as unknown as PageBlock) : b)));
const removeBlock = (content: PageContent, id: string) => mapBlocks(content, (blocks) => blocks.filter((b) => b.id !== id));
const insertBlock = (content: PageContent, into: string, at: number, block: PageBlock) =>
  mapBlocks(content, (blocks, id) => (id === into ? [...blocks.slice(0, at), block, ...blocks.slice(at)] : blocks));
function moveBlock(content: PageContent, id: string, into: string, at: number): PageContent {
  const block = blocksOf(content).get(id);
  if (!block || !content.rows.some((r) => r.columns.some((c) => c.blocks.some((b) => b.id === id)))) return content;
  return insertBlock(removeBlock(content, id), into, at, block);
}
const order = (content: PageContent, columnId: string) =>
  content.rows.flatMap((r) => r.columns).find((c) => c.id === columnId)?.blocks.map((b) => b.id);

/** Two or more editors on one page, with what each has sent and not yet been heard by the others. */
function editors(names: string[], start = page()) {
  const peers = names.map((name) => ({ name, draft: new LiveDraft(name, start, BASE), inbox: [] as Wire[][] }));
  const change = (name: string, update: (content: PageContent) => PageContent, held?: Set<string>) => {
    const peer = peers.find((p) => p.name === name)!;
    const result = peer.draft.see(update(peer.draft.current), held);
    const sent = peer.draft.take();
    if (sent.length > 0) for (const other of peers) if (other !== peer) other.inbox.push(sent);
    return result;
  };
  const deliver = (name: string) => {
    const peer = peers.find((p) => p.name === name)!;
    for (const wires of peer.inbox.splice(0)) peer.draft.hear(wires);
    return peer.draft.merged(peer.draft.current);
  };
  const of = (name: string) => peers.find((p) => p.name === name)!.draft;
  return { peers, change, deliver, of };
}

describe("between", () => {
  it("makes places that sort between their neighbours, however many go in one gap", () => {
    let low: string | null = null;
    let high: string | null = null;
    const made: string[] = [];
    for (let i = 0; i < 200; i++) {
      const at = between(low, high);
      if (low !== null) expect(at > low).toBe(true);
      if (high !== null) expect(at < high).toBe(true);
      expect(at.endsWith("0")).toBe(false);
      made.push(at);
      // Always into the same gap, alternately from each side: the worst case for its length.
      if (i % 2 === 0) high = at;
      else low = at;
    }
    expect(Math.max(...made.map((m) => m.length))).toBeLessThan(120);
    expect(between(null, null)).toBe("i");
    expect(between("5", "6") > "5").toBe(true);
    expect(between("", "01") < "01").toBe(true);
  });
});

describe("LiveDraft", () => {
  it("gives the page back as it was when nothing changed", () => {
    const start = page();
    const draft = new LiveDraft("a", start, BASE);
    expect(draft.merged(start)).toBe(start);
    expect(draft.take()).toEqual([]);
  });

  it("sends only what changed, and the other editor's page becomes the same", () => {
    const { change, deliver, of } = editors(["a", "b"]);
    change("a", (c) => ({ ...editText(c, "b2", "Planet"), title: "Summer" }));
    const sent = of("a").state(false);
    expect(sent.map((w) => w[0]).sort()).toEqual(["n:b2", "r:title"]);
    const b = deliver("b");
    expect(b).toEqual(of("a").current);
    // What did not change is the very same object, so the canvas redraws one component.
    expect(b.rows[1]).toBe(page().rows[1] === b.rows[1] ? b.rows[1] : of("b").current.rows[1]);
    expect(blocksOf(b).get("b2")?.text).toBe("Planet");
  });

  it("reuses every unchanged part of the page it had", () => {
    const { change, deliver, of } = editors(["a", "b"]);
    const before = of("b").current;
    change("a", (c) => editText(c, "b3", "Changed"));
    const after = deliver("b");
    expect(after.rows[1]).toBe(before.rows[1]);
    expect(after.rows[0].columns[0]).toBe(before.rows[0].columns[0]);
    expect(after.rows[0].columns[1]).not.toBe(before.rows[0].columns[1]);
  });

  it("keeps both a move and an edit made at once to the same component", () => {
    const { change, deliver } = editors(["a", "b"]);
    change("a", (c) => moveBlock(c, "b1", "c2", 1));
    change("b", (c) => editText(c, "b1", "Hello there"));
    const a = deliver("a");
    const b = deliver("b");
    expect(a).toEqual(b);
    expect(order(a, "c2")).toEqual(["b3", "b1"]);
    expect(blocksOf(a).get("b1")?.text).toBe("Hello there");
  });

  it("keeps both components added at the same place at once, in the same order for both", () => {
    const { change, deliver } = editors(["a", "b"]);
    change("a", (c) => insertBlock(c, "c1", 1, text("x", "From a")));
    change("b", (c) => insertBlock(c, "c1", 1, text("y", "From b")));
    const a = deliver("a");
    const b = deliver("b");
    expect(a).toEqual(b);
    expect(order(a, "c1")).toEqual(["b1", "x", "y", "b2"]);
  });

  it("carries the components inside a tab and the texts in other languages", () => {
    const { change, deliver } = editors(["a", "b"]);
    change("a", (c) => {
      const tabs = blocksOf(c).get("tabs") as unknown as { items: { id: string; blocks?: PageBlock[] }[] };
      const items = tabs.items.map((item) => (item.id === "i2" ? { ...item, blocks: [text("b5", "New in two")] } : item));
      const next = mapBlocks(c, (blocks) => blocks.map((b) => (b.id === "tabs" ? ({ ...b, items } as unknown as PageBlock) : b)));
      return { ...next, translations: { nb: { "block.b1.text": "Hallo" }, sv: { "block.b2.text": "Värld" } } };
    });
    const b = deliver("b");
    const tabs = blocksOf(b).get("tabs") as unknown as { items: { id: string; blocks?: PageBlock[] }[] };
    expect(tabs.items[1].blocks?.map((x) => x.id)).toEqual(["b5"]);
    expect(b.translations).toEqual({ nb: { "block.b1.text": "Hallo" }, sv: { "block.b2.text": "Värld" } });
  });

  it("takes a row off with everything in it, and undoes that", () => {
    const { change, deliver, of } = editors(["a", "b"]);
    const before = of("a").current;
    change("a", (c) => ({ ...c, rows: c.rows.slice(1) }));
    expect(deliver("b").rows.map((r) => r.id)).toEqual(["r2"]);
    of("a").rebase(before);
    const back = of("a").take();
    of("b").hear(back);
    expect(of("b").merged(of("b").current)).toEqual(before);
  });

  it("leaves a part someone else is editing as it is", () => {
    const { change, of } = editors(["a", "b"]);
    const held = of("a").holding(["c1"]);
    expect([...held].sort()).toEqual(["b1", "b2", "c1"]);
    // A change that touches it is not made, all of it: the page stays as it was.
    const result = change("a", (c) => editText(editText(c, "b1", "Mine"), "b3", "Also mine"), held);
    expect(result.refused).toBe(true);
    const now = of("a").current;
    expect(blocksOf(now).get("b1")?.text).toBe("Hello");
    expect(blocksOf(now).get("b3")?.text).toBe("Third");
    expect(of("a").take()).toEqual([]);
    // Nor is the column around it taken off: what is in it would go too.
    const inside = of("a").holding(["b1"]);
    expect(change("a", (c) => ({ ...c, rows: c.rows.map((r) => ({ ...r, columns: r.columns.filter((col) => col.id !== "c1") })) }), inside).refused).toBe(true);
    expect(order(of("a").current, "c1")).toEqual(["b1", "b2"]);
    // What does not touch it is made.
    expect(change("a", (c) => editText(c, "b3", "Also mine"), held).refused).toBe(false);
    expect(blocksOf(of("a").current).get("b3")?.text).toBe("Also mine");
    // Nor can a component be put into it, or taken out of it.
    expect(change("a", (c) => insertBlock(c, "c1", 0, text("z", "No")), held).refused).toBe(true);
    expect(change("a", (c) => moveBlock(c, "b2", "c2", 0), held).refused).toBe(true);
    expect(order(of("a").current, "c1")).toEqual(["b1", "b2"]);
    // Moving a row past it is fine: the held row keeps its place.
    const rows = of("a").holding(["r1"]);
    expect(change("a", (c) => ({ ...c, rows: [c.rows[1], c.rows[0]] }), rows).refused).toBe(false);
    expect(of("a").current.rows.map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(of("a").state(false).map((w) => w[0])).not.toContain("p:r1");
  });

  it("undoes only this editor's own changes", () => {
    const { change, deliver, of } = editors(["a", "b"]);
    const before = of("a").current;
    change("a", (c) => ({ ...c, title: "Mine" }));
    change("b", (c) => editText(c, "b3", "Theirs"));
    deliver("a");
    const { content } = of("a").rebase(before);
    expect(content.title).toBe("Spring");
    expect(blocksOf(content).get("b3")?.text).toBe("Theirs");
    of("b").hear(of("a").take());
    expect(of("b").merged(of("b").current)).toEqual(content);
  });

  it("gives the same page for the same input, as a state update run twice must", () => {
    const { change, of } = editors(["a", "b"]);
    change("b", (c) => editText(c, "b1", "Remote"));
    of("a").hear(of("b").state(false));
    const local = editText(of("a").current, "b2", "Local");
    const once = of("a").merged(local);
    expect(of("a").merged(local)).toBe(once);
    expect(blocksOf(once).get("b1")?.text).toBe("Remote");
    expect(blocksOf(once).get("b2")?.text).toBe("Local");
    // The older page, seen again, is not taken as a change back.
    of("a").take();
    of("a").merged(local);
    expect(of("a").take()).toEqual([]);
  });

  it("lets a draft read from a newer save replace an older one, keeping each editor's own changes", () => {
    const older = new LiveDraft("a", page(), BASE);
    older.see({ ...editText(older.current, "b1", "Mine"), title: "Old" });
    const saved = { ...removeBlock(page(), "b3"), title: "Saved" };
    const newer = new LiveDraft("b", saved, "2026-12-14T11:00:00.000Z");
    older.hearState(newer.base, newer.state(true));
    newer.hearState(older.base, older.state(true));
    const a = older.merged(older.current);
    const b = newer.merged(newer.current);
    expect(a).toEqual(b);
    expect(order(a, "c2")).toEqual([]);
    expect(blocksOf(a).get("b1")?.text).toBe("Mine");
    expect(a.title).toBe("Old");
  });

  it("ignores what is not a change", () => {
    const draft = new LiveDraft("a", page(), BASE);
    expect(draft.hear([["x:1", "1", 5, "b"], ["n:b1", 4 as unknown as string, 5, "b"], "junk" as unknown as Wire])).toBe(false);
  });

  it("ends the same in every editor, whatever order the changes arrive in", () => {
    for (let seed = 1; seed <= 120; seed++) {
      let state = seed;
      const random = () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
      };
      const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
      const names = ["a", "b", "c"];
      const { peers, change, deliver } = editors(names);
      let made = 0;
      for (let step = 0; step < 60; step++) {
        const name = pick(names);
        if (random() < 0.25) {
          deliver(name);
          continue;
        }
        // Heard, but not drawn yet: the next change here is made on the page as it was.
        if (random() < 0.15) {
          const peer = peers.find((p) => p.name === name)!;
          for (const wires of peer.inbox.splice(0)) peer.draft.hear(wires);
          continue;
        }
        const content = peers.find((p) => p.name === name)!.draft.current;
        const blocks = [...blocksOf(content).keys()].filter((id) => id !== "tabs" && id !== "b4");
        const columns = ["c1", "c2", "c3"];
        const roll = random();
        if (roll < 0.3 && blocks.length > 0) change(name, (c) => editText(c, pick(blocks), `${name}${step}`));
        else if (roll < 0.5) change(name, (c) => insertBlock(c, pick(columns), Math.floor(random() * 3), text(`n${seed}-${made++}`, name)));
        else if (roll < 0.65 && blocks.length > 0) change(name, (c) => removeBlock(c, pick(blocks)));
        else if (roll < 0.85 && blocks.length > 0) change(name, (c) => moveBlock(c, pick(blocks), pick(columns), Math.floor(random() * 3)));
        else if (roll < 0.9) change(name, (c) => ({ ...c, title: `${name}${step}` }));
        else if (roll < 0.95) change(name, (c) => ({ ...c, rows: [...c.rows].reverse() }));
        else change(name, (c) => ({ ...c, translations: { ...c.translations, nb: { ...c.translations?.nb, [`block.b1.text`]: `${name}${step}` } } }));
      }
      // Everything sent is heard, in any order.
      for (const peer of peers) peer.inbox.reverse();
      const ends = names.map((name) => deliver(name));
      expect(ends[1]).toEqual(ends[0]);
      expect(ends[2]).toEqual(ends[0]);
      expect(pageHash(ends[1])).toBe(pageHash(ends[0]));
    }
  });
});

describe("pageHash", () => {
  it("is the same whatever order a page's settings were written in", () => {
    const a = page();
    const { rows, ...rest } = a;
    const b = { ...rest, rows, title: a.title } as PageContent;
    expect(pageHash(b)).toBe(pageHash(a));
    expect(pageHash({ ...a, title: "Other" })).not.toBe(pageHash(a));
  });
});

describe("what is heard", () => {
  it("refuses a value that is not one a register can hold", () => {
    const draft = new LiveDraft("a", page(), BASE);
    expect(draft.hear([["n:b1", "{not json", 9, "b"]])).toBe(false);
    expect(draft.hear([["n:b1", JSON.stringify({ id: "other", type: "text" }), 9, "b"]])).toBe(false);
    expect(draft.hear([["p:b1", JSON.stringify(["c2", "A!"]), 9, "b"]])).toBe(false);
    expect(draft.hear([["n:b1", "", 9, "b"]])).toBe(false);
    expect(draft.hear([["r:title", JSON.stringify("Fine"), 9, "b"]])).toBe(true);
    expect(draft.merged(draft.current).title).toBe("Fine");
  });

  it("says a newer draft that is the same as this one changes nothing", () => {
    const a = new LiveDraft("a", page(), BASE);
    const b = new LiveDraft("b", page(), "2026-12-14T11:00:00.000Z");
    expect(a.hearState(b.base, b.state(true))).toBe(false);
    expect(a.merged(a.current)).toBe(a.current);
  });
});
