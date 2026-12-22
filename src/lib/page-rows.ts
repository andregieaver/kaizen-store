import {
  EMPTY_DOC,
  LINE_COLUMNS_MAX,
  PRODUCT_PARTS,
  ROW_LAYOUTS,
  ROW_LINES_MAX,
  SITE_PARTS,
  columnLines,
  holdsPanels,
  isPanelChildType,
  mapChildBlocks,
  PANEL_CHILDREN_MAX,
  pageParts,
  rowLayouts,
  type BlockType,
  type ColumnsBlock,
  type PartBase,
  type PageBlock,
  type ProductPart,
  type SitePart,
  type PageColumn,
  type PageRow,
  type RowLayout,
  type Spacing,
} from "./page-content";
import { SMALLER_SIZES, type Size } from "./breakpoints";
import { copyWithUses } from "./global-parts";
import { GRID_PRESETS, isGridRow, type GridArea, type GridPreset } from "./part-styles";
import { clearAt, setAt, withAt } from "./responsive";
import { modalDomId, slugifyKey, uniqueKey } from "./page-modal";
import { SHOWROOM_WORKS_DEFAULT } from "./showroom-choices";
import { isShopPart, type ShopPart } from "./store-parts";
import { isThemeStorePart, THEME_STORE_PART_COPY, type ThemeStorePart } from "./theme-store-parts";

/**
 * The page builder's edits (D43), as pure functions on a page's rows: each
 * returns new rows and leaves the old ones as they were. Shared by drag and
 * drop and by the buttons that do the same without a mouse.
 */

export type NewId = () => string;

/**
 * Ids made in the same order from one seed (a uuid, made once per request on the server): a new page's first rows are made when the
 * editor is drawn on the server and again in the browser, and with these both get the same ids, so the canvas's parts carry the ids
 * the builder's rows have (its keys, Layers and Alt's distances find a part by its id). Each is a uuid: the seed's first 24 characters
 * and its last 12 hex digits counted on. Null for a seed that is not a uuid.
 */
export function seededIds(seed: string): NewId | null {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seed)) return null;
  const head = seed.slice(0, 24).toLowerCase();
  const tail = Number.parseInt(seed.slice(24), 16);
  let n = 0;
  return () => head + ((tail + ++n) % 2 ** 48).toString(16).padStart(12, "0");
}

/** Where a block is: its row, its column in that row, and its place in the column. */
export type BlockPlace = { rowId: string; columnId: string; index: number };

export function newRow(layout: RowLayout, id: NewId): PageRow {
  return {
    id: id(),
    type: "row",
    layout,
    columns: ROW_LAYOUTS[layout].widths.map(() => ({ id: id(), blocks: [] })),
  };
}

/** A new block of a kind; a product, site or theme store component (D79, D80, D285) shows `part`. */
export function newBlock(type: BlockType, id: NewId, part: ProductPart | SitePart | ShopPart | ThemeStorePart = "title"): PageBlock {
  switch (type) {
    case "product":
      return { id: id(), type, part: part in PRODUCT_PARTS ? (part as ProductPart) : "title" };
    case "site":
      return { id: id(), type, part: part in SITE_PARTS ? (part as SitePart) : "logo" };
    case "storePart":
      return { id: id(), type, part: isShopPart(part) ? part : "cart" };
    case "menu":
    case "search":
    case "customField":
    case "separator":
    // A lock's email box (D974): its words are the visitor's language's until written.
    case "unlock":
      return { id: id(), type };
    case "plans":
    case "extensions":
      return { id: id(), type, buttonLabel: "", buttonHref: "" };
    case "domainSearch":
      return { id: id(), type, buttonLabel: "", ctaLabel: "", ctaHref: "" };
    case "themeStore": {
      const shows = isThemeStorePart(part) ? part : "list";
      const { heading, text } = THEME_STORE_PART_COPY[shows];
      return { id: id(), type, part: shows, ...(heading && { heading }), ...(text && { text }) };
    }
    case "fieldLoop":
      return { id: id(), type, layout: "cards", columns: 3, slots: {} };
    case "accordion":
    case "tabs":
    case "faq":
      return { id: id(), type, items: [{ id: id(), title: "", body: EMPTY_DOC }] };
    case "video":
      return { id: id(), type, source: "youtube", video: null, link: "", poster: null, title: "" };
    case "html":
      return { id: id(), type, html: "", title: "" };
    case "table":
      return { id: id(), type, header: true, mobile: "stack", rows: [["", "", ""], ["", "", ""], ["", "", ""]] };
    case "cards":
      // Three cards to write in, each led by an icon (D916).
      return {
        id: id(),
        type,
        marker: "icon",
        columns: 3,
        items: (["sparkles", "zap", "shieldCheck"] as const).map((icon) => ({ id: id(), icon, eyebrow: "", title: "", text: "", points: [], badge: "", group: "", linkLabel: "", href: "" })),
      };
    case "appPreview":
      // A window with a title, a briefing, a checklist and a chart to write in (D916); a line without words is drawn as a soft bar.
      return {
        id: id(),
        type,
        frame: "window",
        bar: "",
        sideTitle: "",
        side: [],
        alt: "",
        parts: [
          { id: id(), kind: "title", title: "", aside: "" },
          { id: id(), kind: "briefing", icon: "sparkles", title: "", lines: 3, boxed: true },
          { id: id(), kind: "checklist", title: "", mark: "tick", half: true, boxed: true, items: [true, false, false].map((done) => ({ id: id(), text: "", done })) },
          { id: id(), kind: "bars", icon: "wallet", title: "", aside: "", values: [55, 80, 40, 95, 65], soft: 0, captionStart: "", captionEnd: "", half: true, boxed: true },
        ],
      };
    case "timeline":
      // Three events to write in, as a story starts, goes on and gets here (D414).
      return { id: id(), type, items: [0, 1, 2].map(() => ({ id: id(), date: "", title: "", text: "" })) };
    case "iconList":
      return {
        id: id(),
        type,
        items: [
          { id: id(), icon: "check", text: "", href: "" },
          { id: id(), icon: "check", text: "", href: "" },
        ],
      };
    case "socialLinks":
      return {
        id: id(),
        type,
        links: [
          { id: id(), network: "facebook", href: "" },
          { id: id(), network: "instagram", href: "" },
        ],
      };
    case "gallery":
      return { id: id(), type, items: [] };
    case "brands":
      return { id: id(), type, items: [{ id: id(), name: "", picture: null }, { id: id(), name: "", picture: null }, { id: id(), name: "", picture: null }] };
    case "testimonials":
      return { id: id(), type, items: [{ id: id(), quote: "", name: "", role: "", picture: null }] };
    case "dualButton":
      return { id: id(), type, first: { label: "", href: "" }, second: { label: "", href: "", variant: "outline" } };
    case "emailForm":
      return {
        id: id(),
        type,
        recipients: [],
        subject: "",
        fields: [
          { id: id(), kind: "name", label: "", required: true },
          { id: id(), kind: "email", label: "", required: true },
          { id: id(), kind: "textarea", label: "", required: true },
        ],
        submitLabel: "",
        successMessage: "",
      };
    case "newsletter":
      return { id: id(), type, recipients: [], placeholder: "", submitLabel: "", successMessage: "", consent: "" };
    // One of the owner's forms (D705), picked in its settings.
    case "form":
      return { id: id(), type, formId: null };
    case "advent":
      // A Christmas calendar (D928): 24 empty doors from 1 December; the owner puts a product behind each.
      return { id: id(), type, doors: Array.from({ length: 24 }, () => ({ productId: null })), title: "", text: "" };
    case "countdown":
      // Ends in a week, at the minute (D561); the owner sets the real end.
      return { id: id(), type, endsAt: null, title: "" };
    case "story":
      // Three steps to write over and give pictures (D963).
      return {
        id: id(),
        type,
        steps: ["The idea", "The making", "Yours"].map((title) => ({ id: id(), title, text: "", picture: null })),
      };
    case "spin":
      // Photos to upload (D964); turned by dragging, with its hint.
      return { id: id(), type, frames: [], alt: "" };
    case "spots":
      // A picture to upload, then spots to put on it (D964).
      return { id: id(), type, image: null, spots: [] };
    case "showroom":
      // The store's newest works in the gallery as it comes (D1047); the owner picks a collection and a room.
      return { id: id(), type, categories: [], tags: [], sort: "newest", limit: SHOWROOM_WORKS_DEFAULT, title: "", text: "" };
    case "ticker":
      // Three lines to write over (D963); a dot between them, at the normal speed.
      return { id: id(), type, items: [{ id: id(), text: "Free shipping" }, { id: id(), text: "New this week" }, { id: id(), text: "Made to last" }] };
    case "stats":
      return {
        id: id(),
        type,
        columns: 3,
        items: [
          { id: id(), value: 1000, prefix: "", suffix: "+", label: "" },
          { id: id(), value: 98, prefix: "", suffix: " %", label: "" },
          { id: id(), value: 24, prefix: "", suffix: "/7", label: "" },
        ],
      };
    case "instagram":
      // The latest eight posts, four across, with a Follow link (D560).
      return { id: id(), type, hashtags: [], limit: 8, columns: 4 };
    case "columns":
      // Two columns side by side (D294), as the Rows tab's first two-column row.
      return { id: id(), type, layout: "2", columns: [{ id: id(), blocks: [] }, { id: id(), blocks: [] }] };
    case "richText":
      return { id: id(), type, doc: EMPTY_DOC };
    case "image":
      return { id: id(), type, image: null, caption: "" };
    case "beforeAfter":
      return { id: id(), type, before: null, after: null };
    case "animation":
      return { id: id(), type, animation: null, alt: "" };
    case "heading":
      return { id: id(), type, text: "", level: 2 };
    case "button":
      return { id: id(), type, label: "", href: "" };
    case "contentGrid":
      return {
        id: id(),
        type,
        source: { type: "pages" },
        categories: [],
        tags: [],
        sort: "newest",
        limit: 6,
        // Three columns on computers, two on tablets and one on phones (D179: Extra large and the smaller sizes' overrides).
        columns: 3,
        at: { md: { columns: 2 }, sm: { columns: 1 } },
        show: { image: true, heading: true, excerpt: true, price: true, button: true },
        buttonLabel: "",
        emptyText: "",
        headingLevel: 3,
        excerptLines: 3,
        gap: 24,
      };
  }
}

const clamp = (index: number, length: number) => Math.max(0, Math.min(index, length));

export function insertRow(rows: PageRow[], row: PageRow, index: number): PageRow[] {
  const next = [...rows];
  next.splice(clamp(index, rows.length), 0, row);
  return next;
}

/** Moves a row to `to`, its place counted after it has been taken out. */
export function moveRow(rows: PageRow[], rowId: string, to: number): PageRow[] {
  const from = rows.findIndex((r) => r.id === rowId);
  if (from < 0) return rows;
  const next = [...rows];
  const [row] = next.splice(from, 1);
  next.splice(clamp(to, next.length), 0, row);
  return next;
}

export function removeRow(rows: PageRow[], rowId: string): PageRow[] {
  return rows.filter((r) => r.id !== rowId);
}

/** A column without the shares it was given by hand, at any size. */
function withoutShares(column: PageColumn): PageColumn {
  const { width: _width, at, ...rest } = column;
  void _width;
  if (!at) return rest as PageColumn;
  const sizes = Object.fromEntries(
    Object.entries(at).flatMap(([size, settings]) => {
      const { width: _share, ...others } = settings ?? {};
      void _share;
      return Object.keys(others).length > 0 ? [[size, others]] : [];
    }),
  );
  return (Object.keys(sizes).length > 0 ? { ...rest, at: sizes } : rest) as PageColumn;
}

/**
 * One line of a row's columns (D187): the layout that shares its width, and its columns. A row is one line, or several, one under
 * another (Beaver Builder's column groups); every edit of its columns below works on a line, so the lines it does not touch keep
 * the layout and the shares they had.
 */
export type RowLine = { layout: RowLayout; columns: PageColumn[] };

/** A row's lines, as its layouts divide its columns. */
export function linesOf(row: PageRow): RowLine[] {
  const columns = columnLines(row);
  return rowLayouts(row).map((layout, i) => ({ layout, columns: columns[i] ?? [] }));
}

/**
 * A row from its lines: the first line's layout is the row's `layout`, the others' its `moreLines`. A line with no columns is
 * gone, and a row with none is nothing (null).
 */
function rowOf(row: PageRow, lines: RowLine[]): PageRow | null {
  const kept = lines.filter((line) => line.columns.length > 0);
  if (kept.length === 0) return null;
  const { moreLines: _more, ...rest } = row;
  void _more;
  return { ...rest, layout: kept[0].layout, columns: kept.flatMap((line) => line.columns), ...(kept.length > 1 && { moreLines: kept.slice(1).map((line) => line.layout) }) };
}

/** Columns that share the width of their line evenly: any share they were given by hand, at any size, is taken back. */
const evenLine = (columns: PageColumn[]): RowLine => ({ layout: equalLayout(columns.length), columns: columns.map(withoutShares) });

/** Where a column is in its row: its line, and its place in that line. */
export function locateColumn(row: PageRow, columnId: string): { line: number; index: number } | null {
  const lines = linesOf(row);
  for (let line = 0; line < lines.length; line += 1) {
    const index = lines[line].columns.findIndex((c) => c.id === columnId);
    if (index >= 0) return { line, index };
  }
  return null;
}

/**
 * Where a column goes in a row (D187): beside the others of a line, at `index` among them, or alone on a new line, at `newLine`
 * among the row's lines (0 above them all). A place counts the lines as they are now.
 */
export type ColumnSpot = { rowId: string; line: number; index: number } | { rowId: string; newLine: number };

/** The spot at a place among all of a row's columns (a place between two lines belongs to the end of the first), for the edits that still count that way. */
export function spotAtIndex(row: PageRow, index: number): ColumnSpot {
  const lines = linesOf(row);
  let start = 0;
  for (let line = 0; line < lines.length; line += 1) {
    const end = start + lines[line].columns.length;
    if (index <= end || line === lines.length - 1) return { rowId: row.id, line, index: clamp(index - start, lines[line].columns.length) };
    start = end;
  }
  return { rowId: row.id, line: 0, index: 0 };
}

/**
 * The lines with a column put at a spot; null where it cannot go: a line holds six columns, a row six lines, and a grid row
 * (`oneLine`, D969) only its one line.
 */
function placeInLines(lines: RowLine[], spot: ColumnSpot, column: PageColumn, oneLine = false): RowLine[] | null {
  if ("newLine" in spot) {
    if (oneLine || lines.length >= ROW_LINES_MAX) return null;
    const next = [...lines];
    next.splice(clamp(spot.newLine, lines.length), 0, { layout: "1", columns: [column] });
    return next;
  }
  const at = clamp(spot.line, lines.length - 1);
  const line = lines[at];
  if (!line || line.columns.length >= LINE_COLUMNS_MAX) return null;
  const columns = [...line.columns];
  columns.splice(clamp(spot.index, columns.length), 0, column);
  return lines.map((l, i) => (i === at ? evenLine(columns) : l));
}

/**
 * A row's columns' shares in one of its lines at a size, as dragging the edges between them sets them: one whole number a
 * column (of 100), written the way the column's own field would (`setAt()`: at Extra large the column's own, below it an
 * override where it differs from the size above). The shares of a line that does not have that many columns are not set.
 */
function setLineSharesOn(rows: PageRow[], rowId: string, lineIndex: number, size: Size, shares: readonly number[]): PageRow[] {
  return rows.map((row) => {
    if (row.id !== rowId) return row;
    const lines = linesOf(row);
    const line = lines[lineIndex];
    if (!line || line.columns.length !== shares.length) return row;
    const next = lines.map((l, i) =>
      i === lineIndex ? { ...l, columns: l.columns.map((column, j) => ({ ...column, ...setAt(column, size, { width: shares[j] }) })) } : l,
    );
    return rowOf(row, next) ?? row;
  });
}

/** The shares of a row's first line (all of a row of one line). */
function setColumnSharesOn(rows: PageRow[], rowId: string, size: Size, shares: readonly number[]): PageRow[] {
  return setLineSharesOn(rows, rowId, 0, size, shares);
}

/** A column without the share it was given at a size (at Extra large, the column's own). */
function withoutShareAt(column: PageColumn, size: Size): PageColumn {
  if (size === "xl") {
    const { width: _width, ...rest } = column;
    void _width;
    return rest as PageColumn;
  }
  const { at } = clearAt(column, size, "width");
  const { at: _at, ...rest } = column;
  void _at;
  return (at ? { ...rest, at } : rest) as PageColumn;
}

/** Gives the layout's shares back to a line at a size: every column's own share there is taken away. */
function clearLineSharesOn(rows: PageRow[], rowId: string, lineIndex: number, size: Size): PageRow[] {
  return rows.map((row) => {
    if (row.id !== rowId) return row;
    const lines = linesOf(row);
    if (!lines[lineIndex]) return row;
    const next = lines.map((l, i) => (i === lineIndex ? { ...l, columns: l.columns.map((column) => withoutShareAt(column, size)) } : l));
    return rowOf(row, next) ?? row;
  });
}

/** Gives the layout's shares back at a size to every line of a row. */
function clearColumnSharesOn(rows: PageRow[], rowId: string, size: Size): PageRow[] {
  return rows.map((row) => (row.id === rowId ? { ...row, columns: row.columns.map((column) => withoutShareAt(column, size)) } : row));
}

/** What happens to what the columns that go hold when a line takes a layout with fewer columns: moved to the new last column, or deleted with them. */
export type DroppedColumns = "move" | "delete";

/**
 * Gives one of a row's lines another layout. Its columns are kept in order; when there are fewer, the blocks of the columns
 * that go move to the new last column, so nothing written is lost, unless `dropped` is `delete`, when they go with their
 * columns. The other lines are as they were.
 */
function setLineLayoutOn(rows: PageRow[], rowId: string, lineIndex: number, layout: RowLayout, id: NewId, dropped: DroppedColumns): PageRow[] {
  return rows.map((row) => {
    if (row.id !== rowId) return row;
    const lines = linesOf(row);
    const line = lines[lineIndex];
    if (!line || line.layout === layout) return row;
    const count = ROW_LAYOUTS[layout].widths.length;
    // A new layout brings its own shares: what dragging the columns' edges set belongs to the old one.
    const kept = line.columns.slice(0, count).map((c) => ({ ...withoutShares(c), blocks: [...c.blocks] }));
    const moved = dropped === "move" ? line.columns.slice(count).flatMap((c) => c.blocks) : [];
    while (kept.length < count) kept.push({ id: id(), blocks: [] });
    kept[count - 1].blocks.push(...moved);
    return rowOf(row, lines.map((l, i) => (i === lineIndex ? { layout, columns: kept } : l))) ?? row;
  });
}

/** Gives a row's first line (its only one, mostly) another layout. */
function setRowLayoutOn(rows: PageRow[], rowId: string, layout: RowLayout, id: NewId): PageRow[] {
  return setLineLayoutOn(rows, rowId, 0, layout, id, "move");
}

/** A column without its place on a grid (D969): its area and layer, at every size. */
function withoutGridPlace(column: PageColumn): PageColumn {
  if (column.area === undefined && column.layer === undefined && !column.at) return column;
  const { area: _area, layer: _layer, ...rest } = column;
  void _area;
  void _layer;
  let at = rest.at;
  for (const size of SMALLER_SIZES) at = withAt(withAt(at, size, "area", undefined), size, "layer", undefined);
  return { ...rest, at } as PageColumn;
}

/**
 * A row made a grid row in one of the builder's grids (D969, `GRID_PRESETS`): one line of as many columns as the grid has areas,
 * each in its area and layer at every size (what a smaller size set is taken back), the grid's tracks and rows' height. Its
 * columns are kept in order; past the grid's number, what they hold moves to the last column that stays, unless `dropped` is
 * `delete`. A row of several lines is one line after.
 */
function toGridOn(rows: PageRow[], rowId: string, preset: GridPreset, id: NewId, dropped: DroppedColumns): PageRow[] {
  return rows.map((row) => {
    if (row.id !== rowId) return row;
    const grid: { tracks: number; cell: number; areas: readonly GridArea[]; layers?: readonly number[] } = GRID_PRESETS[preset];
    const count = grid.areas.length;
    const kept = row.columns.slice(0, count).map((c) => ({ ...withoutGridPlace(withoutShares(c)), blocks: [...c.blocks] }));
    const moved = dropped === "move" ? row.columns.slice(count).flatMap((c) => c.blocks) : [];
    while (kept.length < count) kept.push({ id: id(), blocks: [] });
    kept[count - 1].blocks.push(...moved);
    const columns = kept.map((c, i) => ({ ...c, area: { ...grid.areas[i] }, ...(grid.layers?.[i] ? { layer: grid.layers[i] } : {}) }));
    const { moreLines: _more, ...rest } = withoutGrid(row);
    void _more;
    return { ...rest, layout: equalLayout(count), columns, tracks: grid.tracks, cellHeight: grid.cell };
  });
}

/** A row without its grid (D969): its tracks and rows' height at every size, and its columns' places; a line of columns again. */
function withoutGrid(row: PageRow): PageRow {
  const { tracks: _tracks, cellHeight: _cell, ...rest } = row;
  void _tracks;
  void _cell;
  let at = rest.at;
  for (const size of SMALLER_SIZES) at = withAt(withAt(at, size, "tracks", undefined), size, "cellHeight", undefined);
  return { ...rest, at, columns: rest.columns.map(withoutGridPlace) } as PageRow;
}

const fromGridOn = (rows: PageRow[], rowId: string): PageRow[] => rows.map((row) => (row.id === rowId && isGridRow(row) ? withoutGrid(row) : row));

/** The columns a row would lose by taking a grid (its columns past the grid's number) that hold anything, in order (D969). */
export const columnsLostToGrid = (row: PageRow, preset: GridPreset): PageColumn[] =>
  row.columns.slice(GRID_PRESETS[preset].areas.length).filter((column) => column.blocks.length > 0);

/**
 * The columns a line would lose by taking a layout (its columns past the layout's number) that hold anything, in order: what
 * the builder asks about before the layout is taken (delete it with them, or move it to the last column that stays).
 */
export function columnsLostTo(row: PageRow, lineIndex: number, layout: RowLayout): PageColumn[] {
  const line = linesOf(row)[lineIndex];
  if (!line || line.layout === layout) return [];
  return line.columns.slice(ROW_LAYOUTS[layout].widths.length).filter((column) => column.blocks.length > 0);
}

function mapColumnOn(rows: PageRow[], columnId: string, change: (blocks: PageBlock[]) => PageBlock[]): PageRow[] {
  return rows.map((row) =>
    row.columns.some((c) => c.id === columnId)
      ? { ...row, columns: row.columns.map((c) => (c.id === columnId ? { ...c, blocks: change(c.blocks) } : c)) }
      : row,
  );
}

function findBlockOn(rows: PageRow[], blockId: string): (BlockPlace & { block: PageBlock; parent?: ChildPlace }) | null {
  for (const row of rows) {
    for (const column of row.columns) {
      const index = column.blocks.findIndex((b) => b.id === blockId);
      if (index >= 0) return { rowId: row.id, columnId: column.id, index, block: column.blocks[index] };
      // A component in a panel (an FAQ's answer, a section, a tab, D208): found in its panel, with where it is.
      for (const holder of column.blocks) {
        if (!holdsPanels(holder)) continue;
        for (const item of holder.items) {
          const at = (item.blocks ?? []).findIndex((b) => b.id === blockId);
          if (at >= 0) return { rowId: row.id, columnId: column.id, index: at, block: item.blocks![at], parent: { blockId: holder.id, itemId: item.id } };
        }
      }
    }
  }
  return null;
}

/** Where a component in a panel is (D208): the FAQ, accordion or tabs, and its item. */
export type ChildPlace = { blockId: string; itemId: string };

/** A panel's components changed by `change` (D208); the rows as they are when the holder or its item is not found. */
function mapChildrenOn(rows: PageRow[], place: ChildPlace, change: (blocks: PageBlock[]) => PageBlock[]): PageRow[] {
  return mapColumnBlocksOn(rows, (block) =>
    block.id === place.blockId && holdsPanels(block)
      ? ({
          ...block,
          items: block.items.map((item) => {
            if (item.id !== place.itemId) return item;
            const blocks = change(item.blocks ?? []);
            if (blocks.length > 0) return { ...item, blocks };
            const rest = { ...item };
            delete rest.blocks;
            return rest;
          }),
        } as PageBlock)
      : block,
  );
}

function mapColumnBlocksOn(rows: PageRow[], change: (block: PageBlock) => PageBlock): PageRow[] {
  return rows.map((row) => ({ ...row, columns: row.columns.map((column) => ({ ...column, blocks: column.blocks.map(change) })) }));
}

/** Puts a component in a panel at `index` (D208), at most `PANEL_CHILDREN_MAX` and only of the kinds a panel holds. */
function insertChildOn(rows: PageRow[], place: ChildPlace, block: PageBlock, index: number): PageRow[] {
  if (!isPanelChildType(block.type)) return rows;
  return mapChildrenOn(rows, place, (blocks) => {
    if (blocks.length >= PANEL_CHILDREN_MAX) return blocks;
    const next = [...blocks];
    next.splice(clamp(index, blocks.length), 0, block);
    return next;
  });
}

/** Moves a component in its panel to `index` (D208), counted after it has been taken out. */
function moveChildOn(rows: PageRow[], blockId: string, index: number): PageRow[] {
  const place = findBlockOn(rows, blockId);
  if (!place?.parent) return rows;
  return mapChildrenOn(rows, place.parent, (blocks) => {
    const rest = blocks.filter((b) => b.id !== blockId);
    rest.splice(clamp(index, rest.length), 0, place.block);
    return rest;
  });
}

function insertBlockOn(rows: PageRow[], columnId: string, block: PageBlock, index: number): PageRow[] {
  return mapColumnOn(rows, columnId, (blocks) => {
    const next = [...blocks];
    next.splice(clamp(index, blocks.length), 0, block);
    return next;
  });
}

function removeBlockOn(rows: PageRow[], blockId: string): PageRow[] {
  const place = findBlockOn(rows, blockId);
  if (place?.parent) return mapChildrenOn(rows, place.parent, (blocks) => blocks.filter((b) => b.id !== blockId));
  return place ? mapColumnOn(rows, place.columnId, (blocks) => blocks.filter((b) => b.id !== blockId)) : rows;
}

/**
 * Moves a block into a column (its own or another, in any row) at `index`,
 * counted after it has been taken out.
 */
function moveBlockOn(rows: PageRow[], blockId: string, columnId: string, index: number): PageRow[] {
  const place = findBlockOn(rows, blockId);
  // A component in an answer stays in it (D208): it moves there with `moveChildOn()`.
  if (!place || place.parent) return rows;
  return insertBlockOn(removeBlockOn(rows, blockId), columnId, place.block, index);
}

function updateBlockOn(rows: PageRow[], blockId: string, change: (block: PageBlock) => PageBlock): PageRow[] {
  const place = findBlockOn(rows, blockId);
  if (place?.parent) return mapChildrenOn(rows, place.parent, (blocks) => blocks.map((b) => (b.id === blockId ? change(b) : b)));
  return place ? mapColumnOn(rows, place.columnId, (blocks) => blocks.map((b) => (b.id === blockId ? change(b) : b))) : rows;
}

/** The layout with `count` equal columns (1 to 6). */
export function equalLayout(count: number): RowLayout {
  return String(Math.max(1, Math.min(6, count))) as RowLayout;
}

/**
 * The custom ids (D48) used on the page, so that a copy does not take one
 * again: with a modal's own (`modal-{key}`, D121), which is an id of the page.
 */
export function htmlIds(rows: PageRow[]): Set<string> {
  return new Set([
    ...pageParts(rows).flatMap((part) => (part.htmlId ? [part.htmlId] : [])),
    ...rows.flatMap((row) => (row.modal ? [modalDomId(row.modal.key)] : [])),
  ]);
}

/** A part keeps its custom id only while no other part has it; the id is then taken. */
function keepHtmlId<T extends PartBase>(part: T, taken: Set<string>): T {
  if (!part.htmlId) return part;
  if (!taken.has(part.htmlId)) {
    taken.add(part.htmlId);
    return part;
  }
  const rest = { ...part };
  delete rest.htmlId;
  return rest;
}

/**
 * Copies with new ids throughout: for duplicating, and for putting a saved
 * part on the page (D46). Custom ids in `taken` (the page's) are left out,
 * since an id is used once on a page. A global's use (D98) stays one: its
 * ids keep their relation to the global's, and its custom ids are the
 * global's own.
 */
export const copyBlock = (block: PageBlock, id: NewId, taken = new Set<string>()): PageBlock =>
  block.global
    ? copyWithUses("block", structuredClone(block), id)
    : block.type === "columns"
      ? // A Columns component's columns (D294) are copied with ids of their own, as a row's are.
        { ...keepHtmlId({ ...structuredClone(block), id: id() }, taken), columns: block.columns.map((c) => copyColumn(c, id, taken)) }
      : // An answer's components (D208) are copied with ids of their own too.
        mapChildBlocks(keepHtmlId(withFreshItems({ ...structuredClone(block), id: id() }, id), taken), (child) => copyBlock(child, id, taken));

/** A copy of a grid of custom items (D155) gives each item an id of its own, which keeps that item's texts' translations apart from the original's. */
function withFreshItems<T extends PageBlock>(block: T, id: NewId): T {
  return block.type === "contentGrid" && block.items ? { ...block, items: block.items.map((item) => ({ ...item, id: id() })) } : block;
}
export const copyColumn = (column: PageColumn, id: NewId, taken = new Set<string>()): PageColumn =>
  column.global
    ? copyWithUses("column", structuredClone(column), id)
    : keepHtmlId({ ...structuredClone(column), id: id(), blocks: column.blocks.map((b) => copyBlock(b, id, taken)) }, taken);
export const copyRow = (row: PageRow, id: NewId, taken = new Set<string>()): PageRow =>
  row.global
    ? copyWithUses("row", structuredClone(row), id)
    : withFreshModalKey(
        keepHtmlId({ ...structuredClone(row), id: id(), columns: row.columns.map((c) => copyColumn(c, id, taken)) }, taken),
        taken,
      );

/**
 * A copy of a modal row (D121) keeps its setting but takes a key of its own
 * (`promo` → `promo-2`), since a modal's address name is used once on a page;
 * the id it takes is then taken.
 */
function withFreshModalKey(row: PageRow, taken: Set<string>): PageRow {
  if (!row.modal) return row;
  const key = uniqueKey(
    slugifyKey(row.modal.key),
    [...taken].flatMap((id) => (id.startsWith("modal-") ? [id.slice("modal-".length)] : [])),
  );
  taken.add(modalDomId(key));
  return { ...row, modal: { ...row.modal, key } };
}

type Part = PageRow | PageColumn | PageBlock;

/** Whether a part is a row, a column or a component. */
export const partKind = (part: Part): Styled["kind"] => ("type" in part ? (part.type === "row" ? "row" : "block") : "column");

/** A part and every part inside it, in page order (`pageParts()`). */
export function partsIn(part: Part): Part[] {
  if ("type" in part && part.type === "row") return pageParts([part]);
  const wrap: PageRow = { id: "", type: "row", layout: "1", columns: [] };
  if (!("type" in part)) return pageParts([{ ...wrap, columns: [part] }]).slice(1);
  return pageParts([{ ...wrap, columns: [{ id: "", blocks: [part] }] }]).slice(2);
}

/**
 * A copy's clicks (D966) that act on a part inside what was copied act on that part's copy: a row copied with its button and the part the
 * button shows works by itself. `copy` is the copy of `original` with new ids, part for part (a global's use keeps its relation instead).
 */
export function relinkClicks<T extends Part>(original: T, copy: T): T {
  const from = partsIn(original);
  const to = partsIn(copy);
  if (from.length !== to.length) return copy;
  const ids = new Map(from.map((part, index) => [part.id, to[index].id]));
  for (const part of to) {
    const click = part.motion?.click;
    const next = click?.to ? ids.get(click.to) : undefined;
    if (click && next && next !== click.to) part.motion = { ...part.motion, click: { ...click, to: next } };
  }
  return copy;
}

/** A copy of the row, with new ids throughout, right after it. */
export function duplicateRow(rows: PageRow[], rowId: string, id: NewId): PageRow[] {
  const index = rows.findIndex((r) => r.id === rowId);
  if (index < 0) return rows;
  // A click inside the row on a part inside it (D966) acts on the copy's part.
  return insertRow(rows, relinkClicks(rows[index], copyRow(rows[index], id, htmlIds(rows))), index + 1);
}

/** A copy of the block right after it. */
function duplicateBlockOn(rows: PageRow[], blockId: string, id: NewId): PageRow[] {
  const place = findBlockOn(rows, blockId);
  if (!place) return rows;
  const copy = relinkClicks(place.block, copyBlock(place.block, id, htmlIds(rows)));
  if (place.parent) return insertChildOn(rows, place.parent, copy, place.index + 1);
  return insertBlockOn(rows, place.columnId, copy, place.index + 1);
}

function findColumnOn(rows: PageRow[], columnId: string): { row: PageRow; index: number } | null {
  for (const row of rows) {
    const index = row.columns.findIndex((c) => c.id === columnId);
    if (index >= 0) return { row, index };
  }
  return null;
}

/** Whether a column can be copied: a line holds at most six columns. */
function canDuplicateColumnOn(rows: PageRow[], columnId: string): boolean {
  const found = findColumnOn(rows, columnId);
  const place = found ? locateColumn(found.row, columnId) : null;
  return Boolean(found && place && linesOf(found.row)[place.line].columns.length < LINE_COLUMNS_MAX);
}

/**
 * A copy of the column right after it, in its line. The line gets one more column, so its columns become equal (a sidebar
 * layout has a set number of columns).
 */
function duplicateColumnOn(rows: PageRow[], columnId: string, id: NewId): PageRow[] {
  const found = findColumnOn(rows, columnId);
  const place = found ? locateColumn(found.row, columnId) : null;
  if (!found || !place) return rows;
  const lines = linesOf(found.row);
  if (lines[place.line].columns.length >= LINE_COLUMNS_MAX) return rows;
  const columns = [...lines[place.line].columns];
  columns.splice(place.index + 1, 0, relinkClicks(columns[place.index], copyColumn(columns[place.index], id, htmlIds(rows))));
  const next = rowOf(found.row, lines.map((l, i) => (i === place.line ? evenLine(columns) : l)));
  return next ? rows.map((r) => (r.id === found.row.id ? next : r)) : rows;
}

/**
 * Takes a column and its blocks out; the rest of its line become equal, or the line goes if it was alone. A row's only column
 * takes the row with it (a Columns component's, the component: `fromHolders()`), as a column moved out of it does.
 */
function removeColumnOn(rows: PageRow[], columnId: string): PageRow[] {
  const found = findColumnOn(rows, columnId);
  const place = found ? locateColumn(found.row, columnId) : null;
  if (!found || !place) return rows;
  const lines = linesOf(found.row).flatMap((line, i): RowLine[] => {
    if (i !== place.line) return [line];
    const rest = line.columns.filter((c) => c.id !== columnId);
    return rest.length === 0 ? [] : [evenLine(rest)];
  });
  const next = rowOf(found.row, lines);
  return next ? rows.map((r) => (r.id === found.row.id ? next : r)) : rows.filter((r) => r.id !== found.row.id);
}

/** Moves a column within its line; widths stay with the places, so it takes the width of its new place. */
function moveColumnOn(rows: PageRow[], columnId: string, to: number): PageRow[] {
  const found = findColumnOn(rows, columnId);
  const place = found ? locateColumn(found.row, columnId) : null;
  if (!found || !place) return rows;
  return moveColumnAtOn(rows, columnId, { rowId: found.row.id, line: place.line, index: to });
}

/**
 * Moves a column, with all its blocks, to a spot (D187): beside the columns of a line of any row, or alone on a new line.
 * Within its own line it only changes its place, and the layout and shares stay. From a line to another, both lines share their
 * width evenly again, the one it left going if it was alone, and the row it left going if that was its only column. A line
 * already holding six columns takes no more, nor a row with six lines another; the rows are then as they were.
 */
function moveColumnAtOn(rows: PageRow[], columnId: string, spot: ColumnSpot): PageRow[] {
  const found = findColumnOn(rows, columnId);
  const target = rows.find((r) => r.id === spot.rowId);
  const place = found ? locateColumn(found.row, columnId) : null;
  if (!found || !target || !place) return rows;
  const fromLines = linesOf(found.row);
  const column = fromLines[place.line].columns[place.index];
  const sameRow = found.row.id === target.id;

  // Within its own line the column only changes its place.
  if (sameRow && "line" in spot && spot.line === place.line) {
    const columns = [...fromLines[place.line].columns];
    columns.splice(place.index, 1);
    columns.splice(clamp(spot.index, columns.length), 0, column);
    const next = rowOf(found.row, fromLines.map((l, i) => (i === place.line ? { ...l, columns } : l)));
    return next ? rows.map((r) => (r.id === found.row.id ? next : r)) : rows;
  }

  // Taken out of its line: that line is shared evenly again, or goes if it was alone.
  const rest = fromLines[place.line].columns.filter((c) => c.id !== columnId);
  const gone = rest.length === 0;
  const left = fromLines.flatMap((line, i): RowLine[] => (i !== place.line ? [line] : gone ? [] : [evenLine(rest)]));
  // The spot counts the lines as they were; where its own line is gone, those under it have moved up one.
  let at: ColumnSpot = spot;
  if (sameRow && gone) {
    if ("newLine" in spot && spot.newLine > place.line) at = { rowId: spot.rowId, newLine: spot.newLine - 1 };
    else if ("line" in spot && spot.line > place.line) at = { rowId: spot.rowId, line: spot.line - 1, index: spot.index };
  }
  // A column that joins another row leaves its place on a grid behind (D969): on a grid row it takes the next free place.
  const joining = sameRow ? column : withoutGridPlace(column);
  const placed = placeInLines(sameRow ? left : linesOf(target), at, joining, isGridRow(target));
  if (!placed) return rows;
  return rows.flatMap((row) => {
    if (row.id === found.row.id && !sameRow) {
      const next = rowOf(row, left);
      return next ? [next] : [];
    }
    if (row.id === target.id) {
      const next = rowOf(row, placed);
      return next ? [next] : [];
    }
    return [row];
  });
}

/**
 * Moves a column, with all its blocks, to `index` among another row's columns (or its own: then within its line, keeping the
 * layout). The line it joins is the one holding that place (the last, for a place past the end).
 */
function moveColumnToOn(rows: PageRow[], columnId: string, rowId: string, index: number): PageRow[] {
  const found = findColumnOn(rows, columnId);
  const target = rows.find((r) => r.id === rowId);
  if (!found || !target) return rows;
  if (found.row.id === rowId) return moveColumnOn(rows, columnId, index);
  return moveColumnAtOn(rows, columnId, spotAtIndex(target, index));
}

/**
 * Puts a column at a spot (D187): the line it joins shares its width evenly again, one more column in it, or it is alone on a
 * new line. A line holding six columns takes no more, nor a row with six lines another.
 */
function insertColumnAtOn(rows: PageRow[], spot: ColumnSpot, column: PageColumn): PageRow[] {
  const row = rows.find((r) => r.id === spot.rowId);
  if (!row) return rows;
  // A column put in (a copy, a pasted one) takes the next free place on a grid row, not the place of the one it was copied from (D969).
  const lines = placeInLines(linesOf(row), spot, withoutGridPlace(column), isGridRow(row));
  const next = lines ? rowOf(row, lines) : null;
  return next ? rows.map((r) => (r.id === row.id ? next : r)) : rows;
}

/** Puts a column into a row at `index` among all its columns, in the line that holds that place: as `insertColumnAtOn()`. */
function insertColumnOn(rows: PageRow[], rowId: string, column: PageColumn, index: number): PageRow[] {
  const row = rows.find((r) => r.id === rowId);
  return row ? insertColumnAtOn(rows, spotAtIndex(row, index), column) : rows;
}

/**
 * A new empty column for the Column tile pressed rather than dragged (D187): after the column last pointed at, in its line;
 * else last in the page's last row; a full line gives it a line of its own under; with no row at all, a row of its own.
 */
function addColumnOn(rows: PageRow[], near: string | null, id: NewId): PageRow[] {
  const column: PageColumn = { id: id(), blocks: [] };
  const found = near ? findColumnOn(rows, near) : null;
  const row = found?.row ?? rows[rows.length - 1];
  if (!row) return [{ ...newRow("1", id), columns: [column] }];
  const place = found ? locateColumn(row, near!) : null;
  const lines = linesOf(row);
  const line = place?.line ?? lines.length - 1;
  const index = place ? place.index + 1 : lines[line].columns.length;
  if (lines[line].columns.length >= LINE_COLUMNS_MAX) return insertColumnAtOn(rows, { rowId: row.id, newLine: line + 1 }, column);
  return insertColumnAtOn(rows, { rowId: row.id, line, index }, column);
}

/** A row, a column or a block, by id: what a settings dialog is for. */
export type Styled = { kind: "row" | "column" | "block"; id: string };

/** Settings that can be changed on a row, a column or a block (not what they hold). */
export type RowPatch = Partial<Omit<PageRow, "id" | "type" | "layout" | "columns">>;
export type ColumnPatch = Partial<Omit<PageColumn, "id" | "blocks">>;
/** Settings of a block of one kind (`T`), or those every block has. */
export type BlockPatch<T extends PageBlock = PageBlock> = Partial<Omit<T, "id" | "type">>;

/**
 * Settings that are on unless they are `false` (read as `x !== false`): for
 * these `false` is the setting, so it is kept, where any other `false` is
 * the same as the setting left out. `on-unless-off.scan.test.ts` fails for a
 * component's setting read that way and missing here. A key shared by another kind
 * of block that is off unless on (a social links' `showNames`) only keeps a
 * `false` that reads the same.
 */
export const ON_UNLESS_OFF: ReadonlySet<string> = new Set([
  // The Extensions block's bundles (D748 E8): shown unless unticked.
  "bundles",
  // A brands component's names, a gallery's captions and lightbox: their `false` was dropped, so unticking them did nothing.
  "showNames",
  "showCaptions",
  "lightbox",
  "wishlist",
  "large",
  "thumbnails",
  "showHeading",
  "showLabel",
  "results",
  "structuredData",
  "controls",
  "showRating",
  "confirm",
  // An Instagram feed's Follow link and its videos playing in place (D560).
  "follow",
  "videos",
  // A Christmas calendar's snow and the bell a shopper may turn on (D928).
  "snow",
  "sound",
  // The Plans component's What's included on each card (the owner, 11 December 2026).
  "included",
  // A spin's "Drag to turn" hint (D964).
  "hint",
  // A locked page's email box offering the newsletter beside it (D974).
  "news",
  // A showroom's sticker on a work that is sold (D1052), and the list of its works under the door (D1077).
  "sticker",
  "list",
]);

/** Merges settings in; one set to undefined or false is taken out, so the page stays as small as it can (`false` stays for the settings that are on unless off). */
function merge<T extends object>(part: T, patch: object): T {
  const next = { ...part, ...patch } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || (value === false && !ON_UNLESS_OFF.has(key))) delete next[key];
  }
  return next as T;
}

export function patchRow(rows: PageRow[], rowId: string, patch: RowPatch): PageRow[] {
  return rows.map((row) => (row.id === rowId ? merge(row, patch) : row));
}

function patchColumnOn(rows: PageRow[], columnId: string, patch: ColumnPatch): PageRow[] {
  return rows.map((row) =>
    row.columns.some((c) => c.id === columnId)
      ? { ...row, columns: row.columns.map((c) => (c.id === columnId ? merge(c, patch) : c)) }
      : row,
  );
}

function patchBlockOn<T extends PageBlock = PageBlock>(rows: PageRow[], blockId: string, patch: BlockPatch<T>): PageRow[] {
  return updateBlockOn(rows, blockId, (block) => merge(block, patch));
}

/** The row, column or block a target names. */
function partOfOn(rows: PageRow[], target: Styled): PageRow | PageColumn | PageBlock | undefined {
  if (target.kind === "block") return findBlockOn(rows, target.id)?.block;
  if (target.kind === "row") return rows.find((r) => r.id === target.id);
  return rows.flatMap((r) => r.columns).find((c) => c.id === target.id);
}

/** Changes the settings every part has: margin and padding, id and classes (D47, D48). */
function patchPartOn(rows: PageRow[], target: Styled, patch: Partial<PartBase>): PageRow[] {
  if (target.kind === "block") return patchBlockOn(rows, target.id, patch);
  if (target.kind === "row") return patchRow(rows, target.id, patch);
  return patchColumnOn(rows, target.id, patch);
}

/** Gives a row, column or block its margin and padding (D47); none when both are left out. */
function setSpacingOn(rows: PageRow[], target: Styled, style: Spacing): PageRow[] {
  return patchPartOn(rows, target, { style: style.margin || style.padding ? style : undefined });
}

/** The spacing a row, column or block has now. */
function spacingOfOn(rows: PageRow[], target: Styled): Spacing | undefined {
  return partOfOn(rows, target)?.style;
}

// ---------------------------------------------------------------------------
// Nested columns (D294)
// ---------------------------------------------------------------------------

/**
 * The edits above work on a list of rows. A Columns component holds lines of columns as a row does, so each edit runs on the
 * page's rows with every Columns component in them also as a row of its own (a *holder*, first in the list), and the components
 * are then put back from their holders: a column moves into, out of or within a Columns component, takes a new line there, or
 * shares its width, by the same functions as a row's. A holder left with no column takes its component with it.
 */
function asHolders(rows: PageRow[]): PageRow[] {
  const nested = rows.flatMap((row) => row.columns.flatMap((column) => column.blocks.filter((b): b is ColumnsBlock => b.type === "columns")));
  const holders = nested.map((block) => ({ ...block, type: "row" }) as unknown as PageRow);
  for (const holder of holders) untouched.add(holder);
  return [...holders, ...rows];
}

/** Holders as `asHolders()` made them: an edit that leaves one so changed nothing in its columns, and the component in its row (edited or not) stands. */
const untouched = new WeakSet<PageRow>();

/** The page's rows from the holders an edit left, with each Columns component as its holder is; null where the edit would nest deeper than one level or lose a component. */
function fromHolders(rows: PageRow[], holders: PageRow[]): PageRow[] | null {
  const nestedIds = new Set(rows.flatMap((row) => row.columns.flatMap((column) => column.blocks.flatMap((b) => (b.type === "columns" ? [b.id] : [])))));
  const held = new Map(holders.filter((h) => nestedIds.has(h.id)).map((h) => [h.id, h]));
  // One level deep: a nested column never holds another Columns component.
  for (const holder of held.values()) if (holder.columns.some((c) => c.blocks.some((b) => b.type === "columns"))) return null;
  const placed = new Set<string>();
  const holdsNested = (row: PageRow) => row.columns.some((c) => c.blocks.some((b) => b.type === "columns"));
  const next = holders
    .filter((h) => !nestedIds.has(h.id))
    .map((row) =>
      !holdsNested(row)
        ? row
        : {
            ...row,
            columns: row.columns.map((column) =>
              column.blocks.some((b) => b.type === "columns")
                ? {
                    ...column,
                    blocks: column.blocks.flatMap((block): PageBlock[] => {
                      if (block.type !== "columns" || !nestedIds.has(block.id)) return [block];
                      const holder = held.get(block.id);
                      // Its last column moved out: the component goes with it.
                      if (!holder) return [];
                      placed.add(block.id);
                      // Its own settings are edited on the component, its columns on the holder.
                      return untouched.has(holder) ? [block] : [{ ...holder, type: "columns" } as unknown as ColumnsBlock];
                    }),
                  }
                : column,
            ),
          },
    );
  // A component whose columns changed but that is no longer in the page would lose them (one taken out is gone, as asked).
  for (const [id, holder] of held) if (!placed.has(id) && !untouched.has(holder)) return null;
  return next;
}

/** Runs an edit on the rows and their Columns components' holders; the rows as they were where it changes nothing or cannot be done. */
function held(rows: PageRow[], edit: (holders: PageRow[]) => PageRow[]): PageRow[] {
  const holders = asHolders(rows);
  const edited = edit(holders);
  // Nothing changed: the rows as they were, so a caller can tell.
  if (edited === holders || (edited.length === holders.length && edited.every((h, i) => h === holders[i]))) return rows;
  return fromHolders(rows, edited) ?? rows;
}

/** Whether a column is one of a Columns component's (D294). */
export function isNestedColumn(rows: PageRow[], columnId: string): boolean {
  return rows.some((row) => row.columns.some((column) => column.blocks.some((b) => b.type === "columns" && b.columns.some((c) => c.id === columnId))));
}

/** A row, or a Columns component as the row its columns are laid out in (D294), by id: what a column's settings read their row from. */
export const findHolder = (rows: PageRow[], id: string): PageRow | undefined => asHolders(rows).find((holder) => holder.id === id);

export function findBlock(rows: PageRow[], blockId: string): (BlockPlace & { block: PageBlock; parent?: ChildPlace }) | null {
  return findBlockOn(asHolders(rows), blockId);
}
export const insertChild = (rows: PageRow[], place: ChildPlace, block: PageBlock, index: number) => held(rows, (h) => insertChildOn(h, place, block, index));
export const moveChild = (rows: PageRow[], blockId: string, index: number) => held(rows, (h) => moveChildOn(h, blockId, index));
/** Puts a block into a column at `index`; never a Columns component into a nested column (one level deep, D294). */
export const insertBlock = (rows: PageRow[], columnId: string, block: PageBlock, index: number) =>
  block.type === "columns" && isNestedColumn(rows, columnId) ? rows : held(rows, (h) => insertBlockOn(h, columnId, block, index));
export const removeBlock = (rows: PageRow[], blockId: string) => held(rows, (h) => removeBlockOn(h, blockId));
export const moveBlock = (rows: PageRow[], blockId: string, columnId: string, index: number) =>
  findBlock(rows, blockId)?.block.type === "columns" && isNestedColumn(rows, columnId) ? rows : held(rows, (h) => moveBlockOn(h, blockId, columnId, index));
export const updateBlock = (rows: PageRow[], blockId: string, change: (block: PageBlock) => PageBlock) => held(rows, (h) => updateBlockOn(h, blockId, change));
export const duplicateBlock = (rows: PageRow[], blockId: string, id: NewId) => held(rows, (h) => duplicateBlockOn(h, blockId, id));
export const canDuplicateColumn = (rows: PageRow[], columnId: string) => canDuplicateColumnOn(asHolders(rows), columnId);
export const duplicateColumn = (rows: PageRow[], columnId: string, id: NewId) => held(rows, (h) => duplicateColumnOn(h, columnId, id));
export const removeColumn = (rows: PageRow[], columnId: string) => held(rows, (h) => removeColumnOn(h, columnId));
export const moveColumn = (rows: PageRow[], columnId: string, to: number) => held(rows, (h) => moveColumnOn(h, columnId, to));
export const moveColumnAt = (rows: PageRow[], columnId: string, spot: ColumnSpot) => held(rows, (h) => moveColumnAtOn(h, columnId, spot));
export const moveColumnTo = (rows: PageRow[], columnId: string, rowId: string, index: number) => held(rows, (h) => moveColumnToOn(h, columnId, rowId, index));
export const insertColumnAt = (rows: PageRow[], spot: ColumnSpot, column: PageColumn) => held(rows, (h) => insertColumnAtOn(h, spot, column));
export const insertColumn = (rows: PageRow[], rowId: string, column: PageColumn, index: number) => held(rows, (h) => insertColumnOn(h, rowId, column, index));
/** A new empty column after the column last pointed at (in its row or Columns component), else last in the page's last row. */
export const addColumn = (rows: PageRow[], near: string | null, id: NewId) => (rows.length === 0 ? addColumnOn(rows, near, id) : held(rows, (h) => addColumnOn(h, near, id)));
export const setLineShares = (rows: PageRow[], rowId: string, lineIndex: number, size: Size, shares: readonly number[]) =>
  held(rows, (h) => setLineSharesOn(h, rowId, lineIndex, size, shares));
export const setColumnShares = (rows: PageRow[], rowId: string, size: Size, shares: readonly number[]) => held(rows, (h) => setColumnSharesOn(h, rowId, size, shares));
export const clearLineShares = (rows: PageRow[], rowId: string, lineIndex: number, size: Size) => held(rows, (h) => clearLineSharesOn(h, rowId, lineIndex, size));
export const clearColumnShares = (rows: PageRow[], rowId: string, size: Size) => held(rows, (h) => clearColumnSharesOn(h, rowId, size));
export const setLineLayout = (rows: PageRow[], rowId: string, lineIndex: number, layout: RowLayout, id: NewId, dropped: DroppedColumns = "move") =>
  held(rows, (h) => setLineLayoutOn(h, rowId, lineIndex, layout, id, dropped));
export const setRowLayout = (rows: PageRow[], rowId: string, layout: RowLayout, id: NewId) => held(rows, (h) => setRowLayoutOn(h, rowId, layout, id));
/** A row made a grid row in one of the builder's grids (D969), and back to a line of columns. Rows only: a Columns component has no grid. */
export const toGrid = (rows: PageRow[], rowId: string, preset: GridPreset, id: NewId, dropped: DroppedColumns = "move") => toGridOn(rows, rowId, preset, id, dropped);
export const fromGrid = (rows: PageRow[], rowId: string) => fromGridOn(rows, rowId);
export const patchColumn = (rows: PageRow[], columnId: string, patch: ColumnPatch) => held(rows, (h) => patchColumnOn(h, columnId, patch));
export const patchBlock = <T extends PageBlock = PageBlock>(rows: PageRow[], blockId: string, patch: BlockPatch<T>) => held(rows, (h) => patchBlockOn<T>(h, blockId, patch));
export const partOf = (rows: PageRow[], target: Styled) => partOfOn(asHolders(rows), target);
export const patchPart = (rows: PageRow[], target: Styled, patch: Partial<PartBase>) => held(rows, (h) => patchPartOn(h, target, patch));
export const setSpacing = (rows: PageRow[], target: Styled, style: Spacing) => held(rows, (h) => setSpacingOn(h, target, style));
export const spacingOf = (rows: PageRow[], target: Styled) => spacingOfOn(asHolders(rows), target);

/** A new Columns component (D294) of a layout, its columns empty, or holding `columns` (as many as the layout has). */
export function newColumnsBlock(layout: RowLayout, id: NewId, columns?: PageColumn[]): ColumnsBlock {
  return { id: id(), type: "columns", layout, columns: columns ?? ROW_LAYOUTS[layout].widths.map(() => ({ id: id(), blocks: [] })) };
}

/** The rows with a column taken out of its line, which is shared evenly again or goes, and its row (or holder) with it when empty. */
function takeColumnOn(rows: PageRow[], columnId: string): PageRow[] {
  const found = findColumnOn(rows, columnId);
  const place = found ? locateColumn(found.row, columnId) : null;
  if (!found || !place) return rows;
  const lines = linesOf(found.row).flatMap((line, i): RowLine[] => {
    if (i !== place.line) return [line];
    const rest = line.columns.filter((c) => c.id !== columnId);
    return rest.length === 0 ? [] : [evenLine(rest)];
  });
  const next = rowOf(found.row, lines);
  return rows.flatMap((row) => (row.id !== found.row.id ? [row] : next ? [next] : []));
}

/**
 * Nests a column (D294): it moves, with all it holds, into a new Columns component put in another column at `index` among its
 * components. Refused where that would nest deeper than one level: into a column of a Columns component, into itself, or a column
 * that holds a Columns component of its own.
 */
export function nestColumn(rows: PageRow[], columnId: string, targetColumnId: string, index: number, id: NewId): PageRow[] {
  if (columnId === targetColumnId || isNestedColumn(rows, targetColumnId)) return rows;
  const holders = asHolders(rows);
  const found = findColumnOn(holders, columnId);
  if (!found) return rows;
  const column = found.row.columns[found.index];
  if (column.blocks.some((b) => b.type === "columns")) return rows;
  const block = newColumnsBlock("1", id, [column]);
  return held(rows, (h) => insertBlockOn(takeColumnOn(h, columnId), targetColumnId, block, index));
}
