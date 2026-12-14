import { describe, expect, it } from "vitest";

import { blocksOf, GATE_AFTER_ROWS, gateOf, lockedRowIds, lockOf, lockProblem, lockKind, lockTypeProblem, openContent, openRows, splitAtGate, unlockBlocks } from "./content-lock";
import { gateHeading, gatePlace, gateRow, withCompany, withFreeReads, withLock, withoutLock } from "./content-lock-edits";
import { listFacts } from "./page-list-facts";
import { pageKnowledgeText } from "./knowledge";
import { mapTexts } from "./page-translation";
import { newPageContent, pageExcerpt, pageInput, type PageBlock, type PageContent, type PageRow } from "./page-content";
import { publicRows } from "./visibility";

/**
 * Locked content (D974, `docs/locked-content.md`): the split at the gate row, what every visitor may read, the checks a lock must pass,
 * and the builder's edits; a members lock's gate and plans (D979).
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

describe("a members lock (D979)", () => {
  const planA = "0b9d6a52-6a3e-4c55-9d43-6a0e4a8f3c11";
  const planB = "5f0c1e8e-2d4b-4b8f-8a77-0d6f1c2e9b22";
  const membersGate = gateRow(id, "nb-NO", ["members"]);
  const memberRows: PageRow[] = [teaser, second, membersGate, locked];

  it("is opened by a plan alone: an email key beside it opens it to anyone who gives one", () => {
    expect(lockKind({ keys: ["members"] })).toBe("members");
    expect(lockKind({ keys: ["email", "members"] })).toBe("email");
    expect(lockKind({ keys: ["email"] })).toBe("email");
    expect(gateOf({ rows: memberRows })).toEqual({ keys: ["members"] });
    expect(gateOf({ rows: [teaser] })).toBeNull();
  });

  it("starts as a heading for members, the plans that open it and a box that signs members in, without a newsletter", () => {
    const blocks = membersGate.columns[0].blocks;
    expect(blocks.map((b) => b.type)).toEqual(["heading", "plans", "unlock"]);
    expect(blocks[0]).toMatchObject({ text: "For medlemmer" });
    expect(blocks[2]).toMatchObject({ type: "unlock", news: false });
    expect(gateHeading("sv-SE", "members")).toBe("För medlemmar");
    expect(gateHeading("fr-FR", "members")).toBe("For members");
    expect(lockProblem(memberRows)).toBeNull();
    expect(pageInput.safeParse(page({ rows: memberRows })).success).toBe(true);
  });

  it("changes kind as a new starter in the gate's place, never a second gate", () => {
    const changed = withLock(rows, ["members"], id, "en");
    expect(changed.filter((r) => r.gate)).toHaveLength(1);
    expect(changed.map((r) => (r.gate ? "gate" : r.id))).toEqual(["r1", "r2", "gate", "r3"]);
    expect(gateOf({ rows: changed })).toEqual({ keys: ["members"] });
    expect(blocksOf(changed[2], "plans")).toHaveLength(1);
    const back = withLock(changed, ["email"], id, "en");
    expect(blocksOf(back[2], "plans")).toHaveLength(0);
    expect(blocksOf(back[2], "heading")[0]).toMatchObject({ text: "Keep reading, free" });
  });

  it("names the plans that open it on the gate and its Plans component, keeping the owner's words; none is every plan again", () => {
    const own: PageRow = { ...membersGate, columns: [{ ...membersGate.columns[0], blocks: [text("own", "Our members' corner"), ...membersGate.columns[0].blocks.slice(1)] }] };
    const some = withLock([teaser, own], ["members"], id, "en", [planA, planB]);
    expect(some[1].gate).toEqual({ keys: ["members"], plans: [planA, planB] });
    expect(blocksOf(some[1], "plans")[0].planIds).toEqual([planA, planB]);
    expect(some[1].columns[0].blocks[0].id).toBe("own");
    const every = withLock(some, ["members"], id, "en");
    expect(every[1].gate).toEqual({ keys: ["members"] });
    expect(blocksOf(every[1], "plans")[0]).not.toHaveProperty("planIds");
  });

  it("keeps a gate's plans once each, only with the members key, and refuses one that is not a plan's id", () => {
    const gateOfParsed = (gate: unknown) => pageInput.parse(page({ rows: [{ ...membersGate, gate } as PageRow] })).rows[0].gate;
    expect(gateOfParsed({ keys: ["members"], plans: [planA, planA, planB] })).toEqual({ keys: ["members"], plans: [planA, planB] });
    expect(gateOfParsed({ keys: ["members"], plans: [] })).toEqual({ keys: ["members"] });
    expect(pageInput.safeParse(page({ rows: [{ ...membersGate, gate: { keys: ["members"], plans: ["gold"] } }] })).success).toBe(false);
    const email = gateRow(id, "en");
    expect(pageInput.parse(page({ rows: [{ ...email, gate: { keys: ["email"], plans: [planA] } }] })).rows[0].gate).toEqual({ keys: ["email"] });
  });

  it("reads a Plans component's plans once each", () => {
    const plans: PageBlock = { id: "p", type: "plans", buttonLabel: "", buttonHref: "", planIds: [planA, planA] } as PageBlock;
    const parsed = pageInput.parse(page({ rows: [row("pr", [plans])] }));
    expect(parsed.rows[0].columns[0].blocks[0]).toMatchObject({ planIds: [planA] });
  });
});

describe("a paid lock (D981)", () => {
  const passA = "7a1f3c2e-4b5d-4e6f-8a9b-0c1d2e3f4a5b";
  const passB = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
  const paidGate = gateRow(id, "nb-NO", ["pass"], undefined, passA);
  const paidRows: PageRow[] = [teaser, second, paidGate, locked];

  it("asks for the page bought: its gate names the pass it sells", () => {
    expect(lockKind({ keys: ["pass"] })).toBe("pass");
    expect(lockKind({ keys: ["email", "pass"] })).toBe("email");
    expect(lockKind({ keys: ["members", "pass"] })).toBe("members");
    expect(gateOf({ rows: paidRows })).toEqual({ keys: ["pass"], pass: passA });
  });

  it("starts as a heading to read the rest and a box that signs buyers in, without a newsletter", () => {
    const blocks = paidGate.columns[0].blocks;
    expect(blocks.map((b) => b.type)).toEqual(["heading", "unlock"]);
    expect(blocks[0]).toMatchObject({ text: "Les resten" });
    expect(blocks[1]).toMatchObject({ type: "unlock", news: false });
    expect(gateHeading("en-GB", "pass")).toBe("Read the rest");
    expect(lockProblem(paidRows)).toBeNull();
    expect(pageInput.safeParse(page({ rows: paidRows })).success).toBe(true);
  });

  it("is refused without its pass, and keeps a pass only with the pass key", () => {
    const bare = { ...paidGate, gate: { keys: ["pass"] } } as PageRow;
    expect(lockProblem([teaser, bare, locked])).toBe("Give the page its price in Who may read it, or choose another lock.");
    const parsedGate = (gate: unknown) => pageInput.parse(page({ rows: [{ ...paidGate, gate } as PageRow] })).rows[0].gate;
    expect(parsedGate({ keys: ["email"], pass: passA })).toEqual({ keys: ["email"] });
    expect(pageInput.safeParse(page({ rows: [{ ...paidGate, gate: { keys: ["pass"], pass: "page-1" } } as PageRow] })).success).toBe(false);
  });

  it("keeps its pass when the gate is drawn again, takes a new one when given, and changes kind as a new starter", () => {
    const own: PageRow = { ...paidGate, columns: [{ ...paidGate.columns[0], blocks: [text("own", "The full guide"), ...paidGate.columns[0].blocks.slice(1)] }] };
    const same = withLock([teaser, own], ["pass"], id, "en");
    expect(same[1].gate).toEqual({ keys: ["pass"], pass: passA });
    expect(same[1].columns[0].blocks[0].id).toBe("own");
    expect(withLock(same, ["pass"], id, "en", undefined, passB)[1].gate).toEqual({ keys: ["pass"], pass: passB });
    const fromEmail = withLock(rows, ["pass"], id, "en", undefined, passB);
    expect(fromEmail.filter((r) => r.gate)).toHaveLength(1);
    expect(gateOf({ rows: fromEmail })).toEqual({ keys: ["pass"], pass: passB });
    expect(blocksOf(fromEmail[2], "heading")[0]).toMatchObject({ text: "Read the rest" });
    const back = withLock(fromEmail, ["email"], id, "en");
    expect(gateOf({ rows: back })).toEqual({ keys: ["email"] });
  });

  it("is listed with its keys, so a card says it is paid for", () => {
    expect(listFacts(page({ rows: paidRows })).lock).toEqual(["pass"]);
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

describe("free pages a month (D990)", () => {
  const gated = (rowsNow: PageRow[]) => rowsNow.find((r) => r.gate)?.gate;
  const pass = "7a1f3c2e-4b5d-4e6f-8a9b-0c1d2e3f4a5b";

  it("is set on the gate, any key's, within 1 to 10, and taken away with none", () => {
    expect(gated(withFreeReads(rows, 3))).toEqual({ keys: ["email"], free: 3 });
    expect(gated(withFreeReads(rows, 40))).toEqual({ keys: ["email"], free: 10 });
    expect(gated(withFreeReads(withFreeReads(rows, 3), null))).toEqual({ keys: ["email"] });
    expect(withFreeReads([teaser, second], 3)).toEqual([teaser, second]);
  });

  it("stays when the lock changes, its kind too", () => {
    const free = withFreeReads(rows, 2);
    expect(gated(withLock(free, ["members"], id, "en"))).toEqual({ keys: ["members"], free: 2 });
    expect(gated(withLock(free, ["pass"], id, "en", undefined, pass))).toEqual({ keys: ["pass"], pass, free: 2 });
    expect(gated(withLock(withLock(free, ["members"], id, "en"), ["members"], id, "en"))).toEqual({ keys: ["members"], free: 2 });
  });

  it("is kept by the page's checks with any key, and refused past ten or below one", () => {
    const parsed = (gate: unknown) => pageInput.safeParse(page({ rows: [teaser, { ...gateRow(id, "en"), gate } as PageRow, locked] }));
    expect(parsed({ keys: ["email"], free: 3 }).data?.rows[1].gate).toEqual({ keys: ["email"], free: 3 });
    expect(parsed({ keys: ["pass"], pass, free: 1 }).data?.rows[1].gate).toEqual({ keys: ["pass"], pass, free: 1 });
    expect(parsed({ keys: ["email"], free: 11 }).success).toBe(false);
    expect(parsed({ keys: ["email"], free: 0 }).success).toBe(false);
    expect(parsed({ keys: ["email"], free: 2.5 }).success).toBe(false);
  });
});

describe("a lock for a whole company (D993)", () => {
  const gated = (rowsNow: PageRow[]) => rowsNow.find((r) => r.gate)?.gate;
  const pass = "7a1f3c2e-4b5d-4e6f-8a9b-0c1d2e3f4a5b";
  const members = withLock(rows, ["members"], id, "en");

  it("is set on a members or a paid gate, never an email one, and taken away", () => {
    expect(gated(withCompany(members, true))).toEqual({ keys: ["members"], company: true });
    expect(gated(withCompany(withCompany(members, true), false))).toEqual({ keys: ["members"] });
    expect(gated(withCompany(withLock(rows, ["pass"], id, "en", undefined, pass), true))).toEqual({ keys: ["pass"], pass, company: true });
    expect(withCompany(rows, true)).toEqual(rows);
    expect(withCompany([teaser, second], true)).toEqual([teaser, second]);
  });

  it("stays while a plan or the page opens the lock, and goes with an email lock", () => {
    const company = withFreeReads(withCompany(members, true), 2);
    expect(gated(withLock(company, ["members"], id, "en"))).toEqual({ keys: ["members"], free: 2, company: true });
    expect(gated(withLock(company, ["pass"], id, "en", undefined, pass))).toEqual({ keys: ["pass"], pass, free: 2, company: true });
    expect(gated(withLock(company, ["email"], id, "en"))).toEqual({ keys: ["email"], free: 2 });
  });

  it("is kept by the page's checks with the members or the pass key only", () => {
    const parsed = (gate: unknown) => pageInput.safeParse(page({ rows: [teaser, { ...gateRow(id, "en"), gate } as PageRow, locked] }));
    expect(parsed({ keys: ["members"], company: true }).data?.rows[1].gate).toEqual({ keys: ["members"], company: true });
    expect(parsed({ keys: ["pass"], pass, company: true }).data?.rows[1].gate).toEqual({ keys: ["pass"], pass, company: true });
    expect(parsed({ keys: ["email"], company: true }).data?.rows[1].gate).toEqual({ keys: ["email"] });
    expect(parsed({ keys: ["members"], company: false }).success).toBe(false);
  });
});
