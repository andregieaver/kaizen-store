import { describe, expect, it } from "vitest";

import type { BrandsBlock, CustomFieldBlock, GalleryBlock, ImageBlock, PageRow, ProductBlock } from "./page-content";
import {
  canDuplicateColumn,
  copyBlock,
  copyColumn,
  copyRow,
  htmlIds,
  insertColumn,
  duplicateBlock,
  duplicateColumn,
  duplicateRow,
  findBlock,
  insertBlock,
  insertRow,
  moveBlock,
  moveColumn,
  moveColumnTo,
  moveRow,
  setColumnShares,
  clearColumnShares,
  newBlock,
  newRow,
  patchBlock,
  patchColumn,
  patchPart,
  patchRow,
  removeColumn,
  removeRow,
  setRowLayout,
  setSpacing,
  spacingOf,
  updateBlock,
  seededIds,
} from "./page-rows";

let n = 0;
const id = () => `id${++n}`;
const text = (row: PageRow) => row.columns.map((c) => c.blocks.map((b) => b.id));

describe("rows", () => {
  it("makes a row with a column for each share of its layout", () => {
    expect(newRow("both-sidebars", id).columns).toHaveLength(3);
    expect(newRow("6", id).columns).toHaveLength(6);
  });

  it("inserts, moves and removes rows", () => {
    const [a, b, c] = [newRow("1", id), newRow("2", id), newRow("3", id)];
    let rows = insertRow([a, b], c, 1);
    expect(rows.map((r) => r.id)).toEqual([a.id, c.id, b.id]);
    rows = moveRow(rows, a.id, 2);
    expect(rows.map((r) => r.id)).toEqual([c.id, b.id, a.id]);
    expect(removeRow(rows, b.id).map((r) => r.id)).toEqual([c.id, a.id]);
  });

  it("keeps every block when a row gets fewer columns", () => {
    let rows = [newRow("3", id)];
    const [c1, c2, c3] = rows[0].columns.map((c) => c.id);
    for (const [column, block] of [[c1, "x"], [c2, "y"], [c3, "z"]] as const) {
      rows = insertBlock(rows, column, { ...newBlock("richText", id), id: block }, 0);
    }
    const two = setRowLayout(rows, rows[0].id, "right-sidebar", id);
    expect(text(two[0])).toEqual([["x"], ["y", "z"]]);
    const four = setRowLayout(rows, rows[0].id, "4", id);
    expect(text(four[0])).toEqual([["x"], ["y"], ["z"], []]);
    // The rows it was given are left as they were.
    expect(text(rows[0])).toEqual([["x"], ["y"], ["z"]]);
  });
});

describe("blocks", () => {
  it("moves a block within its column and into another row's column", () => {
    let rows = [newRow("1", id), newRow("2", id)];
    const first = rows[0].columns[0].id;
    const right = rows[1].columns[1].id;
    for (const block of ["a", "b", "c"]) rows = insertBlock(rows, first, { ...newBlock("richText", id), id: block }, 99);
    rows = moveBlock(rows, "a", first, 2);
    expect(text(rows[0])).toEqual([["b", "c", "a"]]);
    rows = moveBlock(rows, "b", right, 0);
    expect(text(rows[0])).toEqual([["c", "a"]]);
    expect(text(rows[1])).toEqual([[], ["b"]]);
    expect(findBlock(rows, "b")).toMatchObject({ rowId: rows[1].id, columnId: right, index: 0 });
  });
});

describe("duplicating and columns", () => {
  const filled = () => {
    let rows = [newRow("left-sidebar", id)];
    const [left, right] = rows[0].columns.map((c) => c.id);
    rows = insertBlock(rows, left, { ...newBlock("richText", id), id: "l" }, 0);
    rows = insertBlock(rows, right, { ...newBlock("richText", id), id: "r" }, 0);
    return { rows, left, right };
  };

  it("copies a row with new ids everywhere, right after it", () => {
    const { rows } = filled();
    const next = duplicateRow(rows, rows[0].id, id);
    expect(next).toHaveLength(2);
    expect(next[1].layout).toBe("left-sidebar");
    const ids = next.flatMap((r) => [r.id, ...r.columns.flatMap((c) => [c.id, ...c.blocks.map((b) => b.id)])]);
    expect(new Set(ids).size).toBe(ids.length);
    // A copy, not the same objects: changing one leaves the other.
    expect(next[1].columns[0].blocks[0]).not.toBe(next[0].columns[0].blocks[0]);
  });

  it("copies a block right after it", () => {
    const { rows, left } = filled();
    const next = duplicateBlock(rows, "l", id);
    const blocks = next[0].columns.find((c) => c.id === left)!.blocks;
    expect(blocks[0].id).toBe("l");
    expect(blocks).toHaveLength(2);
    expect(blocks[1].id).not.toBe("l");
  });

  it("adds and takes out columns, making them equal; the last column takes its row with it", () => {
    const { rows, left, right } = filled();
    const three = duplicateColumn(rows, left, id);
    expect(three[0].layout).toBe("3");
    expect(text(three[0])[2]).toEqual(["r"]);
    const one = removeColumn(rows, left);
    expect(one[0].layout).toBe("1");
    expect(text(one[0])).toEqual([["r"]]);
    expect(removeColumn(one, right)).toEqual([]);
    let six = [newRow("6", id)];
    expect(canDuplicateColumn(six, six[0].columns[0].id)).toBe(false);
    six = duplicateColumn(six, six[0].columns[0].id, id);
    expect(six[0].columns).toHaveLength(6);
  });

  it("moves a column within its row", () => {
    const { rows, left } = filled();
    expect(text(moveColumn(rows, left, 1)[0])).toEqual([["r"], ["l"]]);
  });
});

describe("moving a column to another row", () => {
  const two = () => {
    let rows = [newRow("left-sidebar", id), newRow("2", id)];
    rows = insertBlock(rows, rows[0].columns[1].id, { ...newBlock("richText", id), id: "a" }, 0);
    rows = insertBlock(rows, rows[0].columns[1].id, { ...newBlock("richText", id), id: "b" }, 1);
    return rows;
  };

  it("takes its blocks along and divides both rows evenly", () => {
    const rows = two();
    const moving = rows[0].columns[1].id;
    const next = moveColumnTo(rows, moving, rows[1].id, 1);
    expect(next[0].layout).toBe("1");
    expect(next[1].layout).toBe("3");
    expect(text(next[1])).toEqual([[], ["a", "b"], []]);
  });

  it("removes the row it left when that was its only column", () => {
    let rows = [newRow("1", id), newRow("3", id)];
    rows = insertBlock(rows, rows[0].columns[0].id, { ...newBlock("richText", id), id: "x" }, 0);
    const next = moveColumnTo(rows, rows[0].columns[0].id, rows[1].id, 99);
    expect(next).toHaveLength(1);
    expect(next[0].layout).toBe("4");
    expect(text(next[0])[3]).toEqual(["x"]);
  });

  it("refuses a row with six columns, and keeps the layout within its own row", () => {
    const rows = [newRow("1", id), newRow("6", id)];
    expect(moveColumnTo(rows, rows[0].columns[0].id, rows[1].id, 0)).toBe(rows);
    const own = two();
    const moved = moveColumnTo(own, own[0].columns[1].id, own[0].id, 0);
    expect(moved[0].layout).toBe("left-sidebar");
    expect(text(moved[0])).toEqual([["a", "b"], []]);
  });
});

describe("putting copies on the page", () => {
  it("copies a row with new ids and puts a column into a row, dividing it evenly", () => {
    const saved = newRow("both-sidebars", id);
    const copy = copyRow(saved, id);
    expect(copy.id).not.toBe(saved.id);
    expect(copy.columns.map((c) => c.id)).not.toEqual(saved.columns.map((c) => c.id));
    const rows = insertColumn([newRow("2", id)], "missing", { id: "x", blocks: [] }, 0);
    expect(rows[0].columns).toHaveLength(2);
    const row = newRow("2", id);
    const three = insertColumn([row], row.id, { id: "x", blocks: [] }, 0);
    expect(three[0].layout).toBe("3");
    expect(three[0].columns[0].id).toBe("x");
    const full = newRow("6", id);
    expect(insertColumn([full], full.id, { id: "y", blocks: [] }, 0)[0].columns).toHaveLength(6);
  });
});

describe("spacing and pictures", () => {
  it("sets margin and padding on a row, a column or a block", () => {
    let rows = [newRow("2", id)];
    const column = rows[0].columns[1].id;
    rows = insertBlock(rows, column, newBlock("image", id), 0);
    const block = rows[0].columns[1].blocks[0].id;
    const sides = { top: 8, right: 0, bottom: 16, left: 0 };
    rows = setSpacing(rows, { kind: "row", id: rows[0].id }, { margin: sides });
    rows = setSpacing(rows, { kind: "column", id: column }, { padding: sides });
    rows = setSpacing(rows, { kind: "block", id: block }, { margin: sides, padding: sides });
    expect(spacingOf(rows, { kind: "row", id: rows[0].id })).toEqual({ margin: sides });
    expect(spacingOf(rows, { kind: "column", id: column })).toEqual({ padding: sides });
    expect(spacingOf(rows, { kind: "block", id: block })).toEqual({ margin: sides, padding: sides });
    expect(rows[0].columns[0].style).toBeUndefined();
  });

  it("starts a picture block without a picture", () => {
    expect(newBlock("image", id)).toMatchObject({ type: "image", image: null, caption: "" });
  });

  it("starts a heading at level 2 and a button without text or address (D49)", () => {
    expect(newBlock("heading", id)).toMatchObject({ type: "heading", text: "", level: 2 });
    expect(newBlock("button", id)).toMatchObject({ type: "button", label: "", href: "" });
  });
});

describe("settings (D48)", () => {
  it("keeps false for the settings that are on unless off, so they can be switched off", () => {
    let rows = [newRow("1", id)];
    rows[0].columns[0].blocks.push(newBlock("product", id, "fields"), newBlock("customField", id));
    const [product, fields] = rows[0].columns[0].blocks.map((b) => b.id);
    rows = patchBlock<ProductBlock>(rows, product, { showLabel: false, showHeading: false, display: "list" });
    rows = patchBlock<CustomFieldBlock>(rows, fields, { showLabel: false, display: "cards" });
    expect(rows[0].columns[0].blocks[0]).toMatchObject({ part: "fields", showLabel: false, showHeading: false, display: "list" });
    expect(rows[0].columns[0].blocks[1]).toMatchObject({ type: "customField", showLabel: false, display: "cards" });
    rows = patchBlock<ProductBlock>(rows, product, { showLabel: undefined });
    expect(rows[0].columns[0].blocks[0]).not.toHaveProperty("showLabel");
  });

  it("a brands component's names and a gallery's captions and lightbox can be switched off, and on again", () => {
    let rows = [newRow("1", id)];
    rows[0].columns[0].blocks.push(newBlock("brands", id), newBlock("gallery", id));
    const [brands, gallery] = rows[0].columns[0].blocks.map((b) => b.id);
    rows = patchBlock<BrandsBlock>(rows, brands, { showNames: false });
    rows = patchBlock<GalleryBlock>(rows, gallery, { showCaptions: false, lightbox: false });
    expect(rows[0].columns[0].blocks[0]).toMatchObject({ type: "brands", showNames: false });
    expect(rows[0].columns[0].blocks[1]).toMatchObject({ type: "gallery", showCaptions: false, lightbox: false });
    rows = patchBlock<BrandsBlock>(rows, brands, { showNames: undefined });
    expect(rows[0].columns[0].blocks[0]).not.toHaveProperty("showNames");
  });

  it("merges settings in and takes out those switched off", () => {
    let rows = [newRow("2", id)];
    const rowId = rows[0].id;
    rows = patchRow(rows, rowId, { width: "full", fullHeight: true, htmlId: "hero" });
    expect(rows[0]).toMatchObject({ width: "full", fullHeight: true, htmlId: "hero" });
    rows = patchRow(rows, rowId, { fullHeight: false, width: undefined });
    expect(rows[0]).not.toHaveProperty("fullHeight");
    expect(rows[0]).not.toHaveProperty("width");
    const column = rows[0].columns[0].id;
    rows = patchColumn(rows, column, { link: { href: "/about", label: "" } });
    expect(rows[0].columns[0].link).toEqual({ href: "/about", label: "" });
    rows = patchPart(rows, { kind: "column", id: column }, { className: "card" });
    expect(rows[0].columns[0]).toMatchObject({ className: "card", link: { href: "/about" } });
    rows = setSpacing(rows, { kind: "row", id: rowId }, {});
    expect(rows[0]).not.toHaveProperty("style");
  });

  it("leaves a custom id off a copy while the page uses it, and keeps a column's settings when copied", () => {
    let rows = [newRow("2", id)];
    const column = rows[0].columns[0].id;
    rows = patchColumn(rows, column, { htmlId: "offer", className: "card", style: { padding: { top: 8, right: 8, bottom: 8, left: 8 } } });
    const three = duplicateColumn(rows, column, id);
    expect(three[0].columns[1]).toMatchObject({ className: "card", style: { padding: { top: 8 } } });
    expect(three[0].columns[1].htmlId).toBeUndefined();
    expect(htmlIds(three)).toEqual(new Set(["offer"]));
    // A saved part put on a page that does not use its id keeps it.
    expect(copyColumn(rows[0].columns[0], id, new Set()).htmlId).toBe("offer");
    expect(copyRow(rows[0], id, htmlIds(rows)).columns[0].htmlId).toBeUndefined();
  });
});

describe("a picture's own size survives editing (D151)", () => {
  const picture = { url: "https://cdn.example.com/a.webp", width: 800, height: 600, alt: "A cup" };
  // Right from computers, centred below (D179: the base value and an override); each use gets its own copy.
  const placed = () => ({ align: "right" as const, at: { md: { align: "center" as const } } });
  const align = placed();

  /** A row holding a picture block that has been narrowed and placed, and the block's id. */
  const sized = () => {
    let rows = [newRow("2", id)];
    const column = rows[0].columns[1].id;
    const block: ImageBlock = { ...(newBlock("image", id) as ImageBlock), image: picture, maxWidth: 300, ...placed() };
    rows = insertBlock(rows, column, block, 0);
    return { rows, column, block, blockId: block.id };
  };
  const imageOf = (rows: PageRow[], blockId: string) => findBlock(rows, blockId)!.block as ImageBlock;

  it("starts a picture with neither a width nor a position, so a new picture is drawn as it is and at the left", () => {
    const block = newBlock("image", id);
    expect(block).not.toHaveProperty("maxWidth");
    expect(block).not.toHaveProperty("align");
  });

  it("sets the width and position by a patch, and takes the width out again when it is undefined", () => {
    let rows = [newRow("1", id)];
    const block = newBlock("image", id);
    rows = insertBlock(rows, rows[0].columns[0].id, block, 0);
    rows = patchBlock<ImageBlock>(rows, block.id, { maxWidth: 300, ...placed() });
    expect(imageOf(rows, block.id)).toMatchObject({ maxWidth: 300, ...align });
    // A narrower width replaces it, and leaves the position alone.
    rows = patchBlock<ImageBlock>(rows, block.id, { maxWidth: 120 });
    expect(imageOf(rows, block.id)).toMatchObject({ maxWidth: 120, ...align });
    // Undefined is "the picture's own size": the key goes, so a page left alone stays as small as it was.
    rows = patchBlock<ImageBlock>(rows, block.id, { maxWidth: undefined });
    expect(imageOf(rows, block.id)).not.toHaveProperty("maxWidth");
    expect(imageOf(rows, block.id)).toMatchObject({ ...align });
    rows = patchBlock<ImageBlock>(rows, block.id, { align: undefined });
    expect(imageOf(rows, block.id)).not.toHaveProperty("align");
  });

  it("keeps the width and position when the picture is replaced, as the builder's Replace does", () => {
    const { rows, blockId } = sized();
    const bigger = { url: "https://cdn.example.com/b.webp", width: 1600, height: 900, alt: "Another cup" };
    const replaced = updateBlock(rows, blockId, (block) => ({ ...block, image: bigger }) as ImageBlock);
    expect(imageOf(replaced, blockId)).toMatchObject({ image: bigger, maxWidth: 300, ...align });
    // Taking the picture away does not forget how it was to be drawn either.
    const removed = updateBlock(rows, blockId, (block) => ({ ...block, image: null }) as ImageBlock);
    expect(imageOf(removed, blockId)).toMatchObject({ image: null, maxWidth: 300, ...align });
  });

  it("keeps both on a copy made by duplicating a block, a row or a saved part, under new ids", () => {
    const { rows, blockId } = sized();

    const duplicated = duplicateBlock(rows, blockId, id);
    const [first, copy] = duplicated[0].columns[1].blocks as ImageBlock[];
    expect(first.id).toBe(blockId);
    expect(copy.id).not.toBe(blockId);
    expect(copy).toMatchObject({ type: "image", image: picture, maxWidth: 300, ...align });

    const copied = copyBlock(imageOf(rows, blockId), id) as ImageBlock;
    expect(copied.id).not.toBe(blockId);
    expect(copied).toMatchObject({ maxWidth: 300, ...align });

    const fromRow = copyRow(rows[0], id);
    const inRow = fromRow.columns[1].blocks[0] as ImageBlock;
    expect(fromRow.id).not.toBe(rows[0].id);
    expect(inRow.id).not.toBe(blockId);
    expect(inRow).toMatchObject({ maxWidth: 300, ...align });

    const twice = duplicateRow(rows, rows[0].id, id);
    expect((twice[1].columns[1].blocks[0] as ImageBlock)).toMatchObject({ maxWidth: 300, ...align });

    // A copy of its own: editing the copy's position leaves the original's as it was.
    copy.at!.md!.align = "left";
    expect(imageOf(duplicated, blockId).at).toEqual({ md: { align: "center" } });
  });
});

describe("columns' shares set by dragging their edges (D182)", () => {
  const rowOf = (): PageRow => ({ id: "r", type: "row", layout: "2", columns: [{ id: "a", blocks: [] }, { id: "b", blocks: [] }] });
  const widths = (row: PageRow) => row.columns.map((c) => c.width);
  const smWidths = (row: PageRow) => row.columns.map((c) => c.at?.sm?.width);

  it("writes every column's share at Extra large as its own, and below it as an override where it differs", () => {
    const xl = setColumnShares([rowOf()], "r", "xl", [30, 70])[0];
    expect(widths(xl)).toEqual([30, 70]);
    // Equal to what Medium inherits: no override.
    expect(setColumnShares([xl], "r", "md", [30, 70])[0].columns.every((c) => !c.at)).toBe(true);
    expect(smWidths(setColumnShares([xl], "r", "sm", [50, 50])[0])).toEqual([50, 50]);
  });

  it("ignores a row that does not have that many columns", () => {
    const rows = [rowOf()];
    expect(setColumnShares(rows, "r", "xl", [100])[0]).toBe(rows[0]);
  });

  it("gives the layout's shares back at a size", () => {
    const rows = setColumnShares(setColumnShares([rowOf()], "r", "xl", [30, 70]), "r", "sm", [50, 50]);
    const sm = clearColumnShares(rows, "r", "sm")[0];
    expect(widths(sm)).toEqual([30, 70]);
    expect(sm.columns.every((c) => !c.at)).toBe(true);
    expect(widths(clearColumnShares(rows, "r", "xl")[0])).toEqual([undefined, undefined]);
  });

  it("belong to the layout they were made for, and go when the row's layout is changed", () => {
    const rows = setColumnShares(setColumnShares([rowOf()], "r", "xl", [30, 70]), "r", "sm", [50, 50]);
    let n = 0;
    const next = setRowLayout(rows, "r", "3", () => `n${++n}`)[0];
    expect(next.columns).toHaveLength(3);
    expect(next.columns.every((c) => c.width === undefined && !c.at)).toBe(true);
  });
});

describe("seededIds", () => {
  it("makes the same uuids in the same order from one seed, and others from another, so server and browser agree on a new page's ids", () => {
    const seed = "3f2b8c1e-9a4d-4e6f-8b2a-0123456789ab";
    const first = seededIds(seed)!;
    const again = seededIds(seed)!;
    const ids = [first(), first(), first()];
    expect([again(), again(), again()]).toEqual(ids);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(seededIds("9d1c0f2e-1b3a-4c5d-9e6f-fedcba987654")!()).not.toBe(ids[0]);
    // The count runs on past the last hex digit without leaving the uuid's shape.
    expect(seededIds("3f2b8c1e-9a4d-4e6f-8b2a-ffffffffffff")!()).toBe("3f2b8c1e-9a4d-4e6f-8b2a-000000000000");
    expect(seededIds("not a uuid")).toBeNull();
  });
});
