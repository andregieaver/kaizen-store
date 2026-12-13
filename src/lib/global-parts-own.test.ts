import { describe, expect, it } from "vitest";

import {
  canOwnContent,
  currentGlobal,
  detachUse,
  editedGlobals,
  globalContent,
  markUse,
  newUse,
  ownShare,
  refreshUses,
  settleUses,
  setOwnShare,
  switchUse,
  type GlobalPart,
  type PartsDoc,
} from "./global-parts";
import type { ButtonBlock, HeadingBlock, PageBlock, PageColumn, PageRow } from "./page-content";

const uuid = () => crypto.randomUUID();
const heading = (text: string, id = uuid()): HeadingBlock => ({ id, type: "heading", text, level: 2 });
const button = (label: string, href: string): ButtonBlock => ({ id: uuid(), type: "button", label, href });
const column = (...blocks: PageBlock[]): PageColumn => ({ id: uuid(), blocks });
const row = (...columns: PageColumn[]): PageRow => ({ id: uuid(), type: "row", layout: String(columns.length) as PageRow["layout"], columns });
const blocks = (rows: PageRow[]) => rows.flatMap((r) => r.columns.flatMap((c) => c.blocks));
const words = (rows: PageRow[]) => blocks(rows).map((b) => (b.type === "heading" ? b.text : b.type === "button" ? `${b.label} ${b.href}` : b.type));

/** A call to action made global, its heading's and button's words each page's own (as the builder's choice does it). */
function ownWordsGlobal() {
  const cta = row(column(heading("Ready to start?"), button("Start", "/start")));
  const [title, link] = cta.columns[0].blocks;
  const marked = setOwnShare(setOwnShare([cta], title.id, "words"), link.id, "words")[0];
  const global: GlobalPart = { id: "20000000-0000-4000-8000-000000000001", kind: "row", content: globalContent("row", marked), translations: {} };
  const page: PartsDoc = { rows: markUse([marked], marked.id, global.id) };
  return { global, page, title, link };
}

const known = (...globals: GlobalPart[]) => new Map(globals.map((g) => [g.id, g]));

describe("a component's own words inside a global (D967)", () => {
  it("can be the words of headings, texts, buttons and pictures, not of a whole product list", () => {
    expect(canOwnContent(heading("x"))).toBe(true);
    expect(canOwnContent(button("x", "/"))).toBe(true);
    expect(canOwnContent({ id: uuid(), type: "separator" } as PageBlock)).toBe(false);
  });

  it("keeps each page's words while the look follows the global", () => {
    const { global, page } = ownWordsGlobal();
    // Another page uses it and writes its own heading and button.
    let other: PartsDoc = { rows: [newUse(global, uuid()) as PageRow] };
    expect(words(other.rows)).toEqual(["Ready to start?", "Start /start"]);
    const [h, b] = blocks(other.rows) as [HeadingBlock, ButtonBlock];
    other = {
      rows: other.rows.map((r) => ({
        ...r,
        columns: [{ ...r.columns[0], blocks: [{ ...h, text: "Book a demo" }, { ...b, label: "Book", href: "/demo" }] }],
      })),
    };
    // Its words are not an edit to the global.
    expect(editedGlobals(other, known(global))).toEqual([]);

    // The first page changes the heading's level (the look) and the button's size: the other page takes those, keeps its words.
    const restyled = {
      rows: page.rows.map((r) => ({
        ...r,
        columns: [{ ...r.columns[0], blocks: [{ ...(r.columns[0].blocks[0] as HeadingBlock), level: 3 as const }, { ...(r.columns[0].blocks[1] as ButtonBlock), size: "lg" as const }] }],
      })),
    };
    expect(editedGlobals(restyled, known(global))).toEqual([global.id]);
    const changed = currentGlobal(restyled, global);
    const refreshed = refreshUses(other, known(changed));
    expect(words(refreshed.rows)).toEqual(["Book a demo", "Book /demo"]);
    expect((blocks(refreshed.rows)[0] as HeadingBlock).level).toBe(3);
    expect((blocks(refreshed.rows)[1] as ButtonBlock).size).toBe("lg");
  });

  it("keeps a page's texts in other languages for its own words, and takes the global's for the rest", () => {
    const { global, page, title } = ownWordsGlobal();
    const titleKey = `block.${title.id}.text`;
    // The global's Norwegian heading, which each page's own words replace.
    const withTexts: GlobalPart = { ...global, translations: { nb: { [`block.${(global.content as PageRow).columns[0].blocks[0].id}.text`]: "Klar?" } } };
    const mine: PartsDoc = { rows: page.rows, translations: { nb: { [titleKey]: "Klar til å starte?" } } };
    const refreshed = refreshUses(mine, known(withTexts));
    expect(refreshed.translations?.nb?.[titleKey]).toBe("Klar til å starte?");
    // A new use on another page starts with the global's text.
    const fresh = settleUses<PartsDoc>({ rows: [] }, { rows: [newUse(withTexts, uuid()) as PageRow] }, known(withTexts));
    const freshTitle = blocks(fresh.rows)[0].id;
    expect(fresh.translations?.nb?.[`block.${freshTitle}.text`]).toBe("Klar?");
  });

  it("is chosen as nothing, the words or all of it, and unlinking a use clears it", () => {
    const { page, title } = ownWordsGlobal();
    const own = blocks(page.rows).find((b) => b.id === title.id)!;
    expect(ownShare(own)).toBe("words");
    const all = setOwnShare(page.rows, title.id, "all");
    const allTitle = blocks(all).find((b) => b.id === title.id)!;
    expect(ownShare(allTitle)).toBe("all");
    expect(allTitle.ownContent).toBeUndefined();
    expect(ownShare(blocks(setOwnShare(page.rows, title.id, "none")).find((b) => b.id === title.id)!)).toBe("none");
    const plain = detachUse(page.rows, page.rows[0].id);
    expect(blocks(plain).some((b) => b.ownContent)).toBe(false);
  });
});

describe("variants of a global (D967)", () => {
  /** A hero and a variant made from one of its uses, as the builder's New variant does. */
  function heroWithVariant() {
    const hero = row(column(heading("Welcome")), column(heading("Offer")));
    const offer = hero.columns[1];
    const withLocal: PageRow = { ...hero, columns: [hero.columns[0], { ...offer, local: true }] };
    const a: GlobalPart = { id: "30000000-0000-4000-8000-00000000000a", kind: "row", content: globalContent("row", withLocal), translations: {} };
    const page: PartsDoc = { rows: markUse([withLocal], hero.id, a.id) };
    // The variant: from the use, a darker look.
    const dark: PageRow = { ...page.rows[0], radius: 24 };
    const b: GlobalPart = { id: "30000000-0000-4000-8000-00000000000b", kind: "row", content: globalContent("row", dark), translations: {} };
    return { a, b, page, offerId: offer.id };
  }

  it("switches a use to another variant, keeping its ids and the page's own parts", () => {
    const { a, b, page, offerId } = heroWithVariant();
    // This page writes its own offer.
    const mine: PartsDoc = {
      rows: page.rows.map((r) => ({ ...r, columns: r.columns.map((c) => (c.id === offerId ? { ...c, blocks: [heading("Half price")] } : c)) })),
    };
    const switched = switchUse(mine, mine.rows[0].id, b);
    expect(switched.rows[0].global).toBe(b.id);
    expect(switched.rows[0].id).toBe(mine.rows[0].id);
    expect(switched.rows[0].columns.map((c) => c.id)).toEqual(mine.rows[0].columns.map((c) => c.id));
    expect(switched.rows[0].radius).toBe(24);
    expect(words(switched.rows)).toEqual(["Welcome", "Half price"]);
    // It is a use of the variant as it is, and back again it is the first.
    expect(editedGlobals(switched, known(a, b))).toEqual([]);
    const back = switchUse(switched, switched.rows[0].id, a);
    expect(back.rows).toEqual(mine.rows);
  });

  it("takes the variant's texts in other languages for the shared parts", () => {
    const { a, b, page } = heroWithVariant();
    const welcome = blocks(page.rows)[0].id;
    const bWelcome = (b.content as PageRow).columns[0].blocks[0].id;
    const mine: PartsDoc = { rows: page.rows, translations: { nb: { [`block.${welcome}.text`]: "Velkommen" } } };
    const withTexts: GlobalPart = { ...b, translations: { nb: { [`block.${bWelcome}.text`]: "Hei og velkommen" } } };
    const switched = switchUse(mine, page.rows[0].id, withTexts);
    expect(switched.translations?.nb?.[`block.${welcome}.text`]).toBe("Hei og velkommen");
    expect(editedGlobals(switched, known(a, withTexts))).toEqual([]);
  });

  it("leaves a part that is no use, or a use of another kind, as it is", () => {
    const { b, page } = heroWithVariant();
    const plain: PartsDoc = { rows: [row(column(heading("x")))] };
    expect(switchUse(plain, plain.rows[0].id, b)).toEqual(plain);
    const block: GlobalPart = { ...b, kind: "block", content: heading("x") };
    expect(switchUse(page, page.rows[0].id, block)).toEqual(page);
  });
});
