import { describe, expect, it } from "vitest";

import {
  GATE_AFTER_ROWS,
  gateHeading,
  gatePlace,
  gateRow,
  lockedRowIds,
  lockOf,
  lockProblem,
  lockTypeProblem,
  openContent,
  openRows,
  splitAtGate,
  unlockBlocks,
  withLock,
  withoutLock,
} from "./content-lock";
import { listFacts } from "./page-list-facts";
import { pageKnowledgeText } from "./knowledge";
import { mapTexts } from "./page-translation";
import { newPageContent, pageExcerpt, pageInput, type PageBlock, type PageContent, type PageRow } from "./page-content";
import { publicRows } from "./visibility";

/**
 * Locked content (D974, `docs/locked-content.md`): the split at the gate row, what every visitor may read, the checks a lock must pass,
 * and the builder's edits.
 */

const doc = (text: string) => ({ type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const text = (id: string, words: string): PageBlock => ({ id, type: "richText", doc: doc(words) }) as PageBlock;
const row = (id: string, blocks: PageBlock[], extra: Partial<PageRow> = {}): PageRow => ({ id, type: "row", layout: "1", columns: [{ id: `${id}-c`, blocks }], ...extra });

let n = 0;
const id = () => `id${++n}`;

const teaser = row("r1", [text("t1", "The teaser everyone reads.")]);
const second = row("r2", [text("t2", "More of the teaser.")]);
const gate = gateRow(id, "en-GB");
const locked = row("r3", [text("t3", "The locked secret."), { id: "pic", type: "image", image: { url: "https://cdn.example/locked.jpg", width: 10, height: 10, alt: "Locked picture" }, caption: "" } as PageBlock]);
const rows: PageRow[] = [teaser, second, gate, locked];
const page = (over: Partial<PageContent>): PageContent => ({ ...newPageContent(), title: "Locked", slug: "locked", ...over });

describe("the split at the gate", () => {
  it("is the teaser above, the gate row and the locked rows under it", () => {
    const split = splitAtGate(rows);
    expect(split.open.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(split.gate?.id).toBe(gate.id);
    expect(split.locked.map((r) => r.id)).toEqual(["r3"]);
    expect(lockedRowIds(rows)).toEqual(new Set(["r3"]));
    expect(lockOf({ rows })).toEqual(["email"]);
  });

  it("leaves a page with no gate whole and open", () => {
    expect(splitAtGate([teaser, locked])).toEqual({ open: [teaser, locked], gate: null, locked: [] });
    expect(lockOf({ rows: [teaser] })).toBeNull();
    const content = page({ rows: [teaser] });
    expect(openContent(content)).toBe(content);
  });

  it("locks what is under an emptied gate row: the lock never opens by a row being left out", () => {
    const emptied: PageRow = { ...gate, columns: [{ id: "e", blocks: [] }] };
    expect(splitAtGate([teaser, emptied, locked]).locked.map((r) => r.id)).toEqual(["r3"]);
  });
});

describe("what every visitor may read of a locked page", () => {
  it("stops at the lock line: the description, the chat agent's knowledge, cards and the sitemap's pictures read the teaser alone", () => {
    expect(openRows(rows).map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(publicRows(rows).map((r) => r.id)).toEqual(["r1", "r2"]);
    const excerpt = pageExcerpt({ rows });
    expect(excerpt).toContain("The teaser everyone reads.");
    expect(excerpt).not.toContain("locked secret");
    // The gate's own words are its offer, not what the page is about.
    expect(excerpt).not.toContain(gateHeading("en"));
    const knowledge = pageKnowledgeText({ title: "Locked", rows });
    expect(knowledge).toContain("teaser");
    expect(knowledge).not.toContain("locked secret");
    const facts = listFacts(page({ rows }));
    expect(facts.excerpt).not.toContain("locked secret");
    expect(facts.images).not.toContain("https://cdn.example/locked.jpg");
    expect(openContent(page({ rows })).rows.map((r) => r.id)).toEqual(["r1", "r2"]);
  });
});

describe("the lock's checks", () => {
  it("takes a page with one gate holding its email box", () => {
    expect(lockProblem(rows)).toBeNull();
    expect(pageInput.safeParse(page({ rows })).success).toBe(true);
  });

  it("refuses a second gate", () => {
    const twice = [...rows, gateRow(id, "en")];
    expect(lockProblem(twice)).toMatch(/one lock line/);
    expect(pageInput.safeParse(page({ rows: twice })).success).toBe(false);
  });

  it("refuses a gate in a modal, one not shown to everyone, one with no key and one without its email box", () => {
    expect(lockProblem([{ ...gate, modal: { key: "offer", triggers: {} } } as PageRow])).toMatch(/modal/);
    expect(lockProblem([{ ...gate, visibility: { show: "signedOut" } }])).toMatch(/Always/);
    expect(lockProblem([{ ...gate, gate: { keys: [] } }])).toMatch(/Choose who/);
    expect(lockProblem([{ ...gate, columns: [{ id: "x", blocks: [text("h", "Hi")] }] }])).toMatch(/email box/);
  });

  it("refuses an email box anywhere but the gate row, a Columns component's inside it counted", () => {
    expect(lockProblem([teaser, row("stray", [{ id: "u", type: "unlock" }])])).toMatch(/stands only/);
    const nested: PageRow = { ...gate, columns: [{ id: "n", blocks: [{ id: "cols", type: "columns", layout: "1", columns: [{ id: "nc", blocks: [{ id: "u2", type: "unlock" }] }] } as PageBlock] }] };
    expect(unlockBlocks(nested).map((b) => b.id)).toEqual(["u2"]);
    expect(lockProblem([nested])).toBeNull();
  });

  it("reads a gate's keys once each and refuses one it does not know", () => {
    const parsed = pageInput.parse(page({ rows: [{ ...gate, gate: { keys: ["email", "email"] } }] }));
    expect(parsed.rows[0].gate).toEqual({ keys: ["email"] });
    expect(pageInput.safeParse(page({ rows: [{ ...gate, gate: { keys: ["gold" as "email"] } }] })).success).toBe(false);
  });

  it("is for pages, articles and their test versions only", () => {
    for (const type of ["page", "article", "variant"] as const) expect(lockTypeProblem(rows, type)).toBeNull();
    for (const type of ["header", "footer", "product_layout", "entry_layout"] as const) expect(lockTypeProblem(rows, type)).toMatch(/Only pages and articles/);
    expect(lockTypeProblem([teaser], "header")).toBeNull();
  });
});

describe("the builder's edits", () => {
  it("puts a new gate under the second row of the page's flow, or at the end of a shorter page", () => {
    expect(GATE_AFTER_ROWS).toBe(2);
    const modal = row("m", [text("m1", "A popup")], { modal: { key: "popup", triggers: {} } } as Partial<PageRow>);
    expect(gatePlace([modal, teaser, second, locked])).toBe(3);
    expect(gatePlace([teaser])).toBe(1);
    expect(gatePlace([])).toBe(0);
    const added = withLock([teaser, second, locked], ["email"], id, "nb-NO");
    expect(added.map((r) => (r.gate ? "gate" : r.id))).toEqual(["r1", "r2", "gate", "r3"]);
    expect(lockProblem(added)).toBeNull();
  });

  it("writes the gate's heading in the page's language, English where none is written", () => {
    const heading = (locale: string) => gateRow(id, locale).columns[0].blocks.find((b) => b.type === "heading");
    expect(heading("nb-NO")).toMatchObject({ text: "Les videre, gratis", level: 2 });
    expect(heading("sv-SE")).toMatchObject({ text: "Läs vidare, gratis" });
    expect(heading("da-DK")).toMatchObject({ text: "Læs videre, gratis" });
    expect(heading("de-DE")).toMatchObject({ text: "Keep reading, free" });
  });

  it("changes the keys of a gate it has rather than adding a second, and takes the gate away whole", () => {
    expect(withLock(rows, ["email"], id, "en").filter((r) => r.gate)).toHaveLength(1);
    const open = withoutLock(rows);
    expect(open.map((r) => r.id)).toEqual(["r1", "r2", "r3"]);
    expect(lockProblem(open)).toBeNull();
  });
});

describe("an email box's words in other languages", () => {
  it("lists only the words the owner wrote", () => {
    const own: PageRow = { ...gate, columns: [{ id: "w", blocks: [{ id: "u", type: "unlock", button: "Les videre", note: "Vi sender en kode." }] }] };
    const keys: string[] = [];
    mapTexts(page({ rows: [own] }), (key, value) => {
      keys.push(key);
      return value;
    });
    expect(keys).toEqual(expect.arrayContaining(["block.u.button", "block.u.note"]));
    expect(keys).not.toContain("block.u.newsText");
  });
});
