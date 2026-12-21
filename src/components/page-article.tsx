import { Suspense, type ReactNode } from "react";

import { blockFonts, blockHasContent, blockShowsUnbound, columnLines, columnsAsRow, pageBlocks, partFonts, rowShows, type AdventBlock, type ColumnsBlock, type PageBlock, type PageColumn, type PageContent, type PageRow, type ShowroomBlock, type SpotsBlock, type StorePartBlock, type ThemeStoreBlock, type UnlockBlock } from "@/lib/page-content";
import { splitAtGate, type RowGate } from "@/lib/content-lock";
import { phoneShare } from "@/lib/column-share";
import { inlineMarkOf, isSharedBlock } from "@/lib/inline-edit";

import { withoutBindings } from "@/lib/field-binding";
import { t } from "@/lib/i18n";
import { blockTarget, motionNeeds, partFx, rowRoll } from "@/lib/motion-attrs";
import { flowRows } from "@/lib/page-modal";
import { rowWidthStyle } from "@/lib/part-css";
import { drawsCartNote } from "@/lib/shop-notes";
import { ROW_GAP, meetsAbove, rowAbove } from "@/lib/row-join";
import type { ThemeLayers } from "@/lib/section-styles";
import { themedRows } from "@/lib/theme-elements";
import { withStoreLinks } from "@/lib/store-links";
import { themeLayersFor } from "@/server/theme-elements";
import { storeLinkBase } from "@/server/store-links";
import type { GridPlace } from "@/server/content-grid";
import { placeLang } from "@/server/place-lang";

import { ContentGridSection } from "./content-grid-section";
import { CustomCss } from "./custom-css";
import { CustomFieldSection } from "./custom-field-section";
import { FieldLoopSection } from "./field-loop-section";
import { MenuSection } from "./menu-section";
import { MotionSupport } from "./motion-support";
import { FontLinks } from "./font-links";
import { FormSection } from "./form-section";
import { GoogleReviewsSection } from "./google-reviews-section";
import { InstagramSection } from "./instagram-section";
import { PageBlockView } from "./page-block";
import { FreeReadKeeper, PageModal } from "./lazy/blocks";
import { DomainSearchSection } from "./domain-search-section";
import { ExtensionsSection } from "./extensions-section";
import { PlansSection } from "./plans-section";
import { TableSection } from "./table-section";
import { themePartDraws } from "@/lib/theme-store-parts";
import { ColumnLinkCover, PartBackground, RowCarousel, blockBox, columnBox, modalPanelClass, rowBox, rowGrid, rowInnerClass, trackAttrs, trackStyle } from "./page-parts";
import { PartStyles } from "./part-styles";
import { SearchSection } from "./search-section";
import { VisiblePart } from "./visible-part";

/**
 * What draws a store's working components (D113: the cart, the checkout, My account, …) on the working page a block stands on:
 * the route's parts module (`storePartDrawer()`), handed in by `RolePage`, the one place that draws a working page. Imported here, their client components were in
 * the first scripts of every page built in the builder, Kaizena Flow's own included, where they never draw (`docs/performance.md`).
 */
export type StorePartDrawer = (props: { block: StorePartBlock; place: GridPlace }) => ReactNode;

/**
 * Whether the page's rows hold its main heading (D49): a heading component at level 1, a product's title (D79), or a theme's stage on
 * the theme's own page (D285), which names the theme in its heading (PSI ACC-03: the page had two). A heading in a part some visitors do
 * not see (D179 phase 4) does not count, and a modal's headings are its own (D121).
 */
export function mainHeadingIn(rows: readonly PageRow[], themeSlug?: string | null): boolean {
  return flowRows(rows).some((row) =>
    seenByAll(row) &&
    row.columns.some((c) =>
      seenByAll(c) &&
      c.blocks.some(
        (b) =>
          seenByAll(b) &&
          ((b.type === "heading" && b.level === 1 && blockShowsUnbound(b)) ||
            (b.type === "product" && b.part === "title") ||
            (b.type === "themeStore" && b.part === "stage" && Boolean(themeSlug))),
      ),
    ),
  );
}

/**
 * The part stylesheet of all of a list of rows at once (bloat review step 2.3), as `RowView` would draw it row by row: with the site's
 * theme laid under them and a store's links made (`StoreRowView`). One sheet for an article's rows, a header's or a footer's, where
 * the class names are hashes of each element's rules, so the rules are the same and each is written once.
 */
export function ArticleStyles({ rows, place }: { rows: PageRow[]; place: GridPlace }) {
  // A place of no owner that brings its theme's layers has nothing to read: drawn at once, as its rows are (`PageRowView`).
  if (!place.owner && place.theme) return <PartStyles rows={themedRows(rows, place.theme.elements, place.theme.sections)} owner={null} />;
  return <ReadArticleStyles rows={rows} place={place} />;
}

async function ReadArticleStyles({ rows, place }: { rows: PageRow[]; place: GridPlace }) {
  const layers = place.theme ?? (await themeLayersFor(place.owner));
  const base = place.owner ? await storeLinkBase(place.owner, place.market) : null;
  const linked = base ? rows.map((row) => withStoreLinks(row, base)) : rows;
  return <PartStyles rows={themedRows(linked, layers.elements, layers.sections)} owner={place.owner} />;
}

/**
 * A page's rows (D42, D43): on the site, and in the admin's preview of a
 * draft. Only the rows show (D45); the title is the page's heading for
 * screen readers and search engines unless a heading component is the main
 * heading (D49), and the picture is for sharing. Rows,
 * columns and blocks carry their own settings (D47, D48; `page-parts.tsx`).
 * A row keeps to the content's width unless it is set to the full width.
 */
export function PageArticle({
  content: given,
  place: givenPlace = { pageId: null, owner: null },
  titled = false,
  renderBlock,
  storePart,
  inAdmin = false,
  editable = false,
}: {
  content: PageContent;
  /** Where the page is shown: for its content grids (D51, D53). */
  place?: GridPlace;
  /** The title is already shown as the main heading (an article's header, D57). */
  titled?: boolean;
  /** Draws blocks the page itself knows, such as a product layout's product components (D79); null leaves one out. */
  renderBlock?: (block: PageBlock) => ReactNode;
  /** Draws the store's working components on the working page it is (`StorePartDrawer`); without it they draw nothing. */
  storePart?: StorePartDrawer;
  /** Shown in the admin (a preview), which draws the page's own CSS (D100) itself, kept inside the preview. */
  inAdmin?: boolean;
  /**
   * A page or an article of its own that signed-in staff may change the words of where they stand (D192): its article carries the page's id
   * and its headings and texts their kind and id. Only where `PageEditLink` is drawn beside it; a layout, a header or a 404 page has no use for them.
   */
  editable?: boolean;
}) {
  // A preview draws what the blocks hold; a block still bound to a field is drawn only if it keeps its own content (D118).
  const content = inAdmin ? withoutBindings(given) : given;
  // A page with a note about the shopper's basket is drawn again when a tile on it adds to the cart (bloat review step 2.4).
  const place = givenPlace.owner && drawsCartNote(pageBlocks(content)) ? { ...givenPlace, redraw: true } : givenPlace;
  const shown = (row: PageRow) => rowShows(row) && !themeRowLeftOut(row, place);
  // Locked content (D974): the rows are split at the lock line before any is left out for having nothing to show, so an emptied gate row
  // still locks the rows under it. The admin's preview draws them all; the site draws the locked rows in one hole of their own.
  const split = inAdmin ? null : splitAtGate(content.rows);
  const lock = split?.gate?.gate ? { key: split.gate.gate, gate: shown(split.gate) ? split.gate : null, locked: split.locked.filter(shown) } : null;
  const rows = (lock ? split!.open : content.rows).filter(shown);
  // Without a main heading in the rows (`mainHeadingIn()`), the title is the page's, for screen readers.
  const hasMainHeading = mainHeadingIn(rows, place.themeSlug);
  // Motion (D128): the first flow row is drawn without waiting for scripts; the runtime is loaded only if something needs it.
  const drawn = lock?.gate ? [...rows, lock.gate] : rows;
  const first = flowRows(drawn)[0];
  const motion = motionNeeds(lock ? [...drawn, ...lock.locked] : rows);
  const rowView = (row: PageRow, above: PageRow | undefined) => (
    <PageRowView
      key={row.id}
      styled
      row={row}
      // The row drawn above it in the page's flow (a modal's row is not), which it meets when both draw a box (D262).
      above={above}
      // A gate row's parts know its lock (D979): a members lock's box signs members in.
      place={row.gate ? { ...place, gate: row.gate } : place}
      renderBlock={renderBlock}
      storePart={storePart}
      inAdmin={inAdmin}
      first={row === first}
      editable={editable}
    />
  );
  return (
    // The page's id, for the signed-in staff's "Edit text" (D192), which finds the headings and texts it may edit inside it.
    <article className="flex flex-col gap-8" {...(motion.any ? { "data-fx-clip": "" } : {})} {...(editable && !inAdmin && place.pageId ? { "data-kz-page": place.pageId } : {})}>
      {/* The page's own CSS (D100), for the whole page. */}
      {!inAdmin && <CustomCss css={content.css} name={`page-${place.pageId ?? "layout"}`} />}
      {!hasMainHeading && !titled && <h1 className="sr-only">{content.title}</h1>}
      {/* What the rows' settings say at each screen size (D179), one stylesheet for all of them; a locked row's are drawn with it. */}
      <ArticleStyles rows={drawn} place={place} />
      {rows.map((row, index) => rowView(row, rowAbove(rows, index)))}
      {lock && (
        <LockedRows
          lock={lock.key}
          place={place}
          gate={lock.gate && rowView(lock.gate, rowAbove(drawn, rows.length))}
          locked={
            <>
              <ArticleStyles rows={lock.locked} place={place} />
              {lock.locked.map((row, index) => rowView(row, rowAbove([...rows, ...lock.locked], rows.length + index)))}
            </>
          }
        />
      )}
      <MotionSupport needs={motion} />
    </article>
  );
}

/**
 * A page's locked rows (D974, `docs/locked-content.md`): one `<Suspense>` hole that reads who the visitor is and draws the locked rows to a
 * holder of the lock's key, the gate row to anyone else. The gate row is also what shows while the hole is read, so the page around stays
 * prerendered with the gate in place; the locked rows' words, pictures and styles are in no page but a key holder's.
 */
function LockedRows({ lock, place, gate, locked }: { lock: RowGate; place: GridPlace; gate: ReactNode; locked: ReactNode }) {
  return (
    <Suspense fallback={gate}>
      <KeyHole lock={lock} place={place} gate={gate} locked={locked} />
    </Suspense>
  );
}

/**
 * Who holds a key is read where a page has a lock: its server code is loaded there, not with every page (bloat review step 0.6). A reader
 * given the page by a gift link (D992) reads it under a line that says so, and is told when the gift has ended. A lock with free pages a
 * month (D990) opens to a reader without a key while they have some left, under a line that says so, and keeps the page with
 * `FreeReadKeeper`; once the month's are read, a line over the gate says that.
 */
async function KeyHole({ lock, place, gate, locked }: { lock: RowGate; place: GridPlace; gate: ReactNode; locked: ReactNode }) {
  const { holdsKey } = await import("@/server/content-lock");
  if (await holdsKey(place, lock)) return locked;
  if (!place.pageId) return gate;
  const { giftNow } = await import("@/server/page-gifts");
  const gift = await giftNow(place.owner, place.pageId);
  if (!gift && !lock.free) return gate;
  const [{ freeReadNow }, { lockText }] = await Promise.all([import("@/server/free-reads"), import("@/lib/lock-text")]);
  const [read, lang] = await Promise.all([gift === "open" ? null : freeReadNow(place, lock), placeLang(place)]);
  const w = lockText(lang);
  if (gift === "open") {
    return (
      <>
        <LockNote text={w.gift} of="gift" />
        {locked}
      </>
    );
  }
  if (!read?.open) {
    return (
      <>
        {gift === "ended" ? <LockNote text={w.giftEnded} of="gift" /> : read && read.used > 0 && <LockNote text={w.freeSpent} of="free" />}
        {gate}
      </>
    );
  }
  const text = !read.counts ? w.freeAgain : read.left > 0 ? w.freeLeft.replace("{left}", String(read.left)) : w.freeLast;
  return (
    <>
      <LockNote text={text} of="free" />
      {locked}
      {read.counts && <FreeReadKeeper store={place.owner} page={place.pageId} />}
    </>
  );
}

/** The line over a page opened free or by a gift, or over the lock once the month's free pages are read or the gift ended (D990, D992), in the page's own colours. */
function LockNote({ text, of }: { text: string; of: "free" | "gift" }) {
  return (
    <p
      className="mx-auto w-full max-w-2xl px-5 py-3 text-center text-sm opacity-75"
      data-free-read={of === "free" ? "" : undefined}
      data-gift={of === "gift" ? "" : undefined}
    >
      {text}
    </p>
  );
}

/**
 * The room above and below a page on the site: none at an end whose row has
 * a background of its own, which then meets the header or footer; else the
 * usual room, so text does not start right under the header or end right
 * on the footer.
 */
export const pageRoomClass = (content: Pick<PageContent, "rows">, top: string, bottom: string) => {
  // A modal is not in the page's flow (D121): the first and last rows are the ones drawn in it.
  const rows = flowRows(content.rows.filter(rowShows));
  return [rows[0]?.background ? "" : top, rows.at(-1)?.background ? "" : bottom].filter(Boolean).join(" ");
};

/** The theme store's parts are Kaizena Flow's own (D285): their server code is loaded where one is drawn, not with every page of every store (bloat review step 0.6). */
async function ThemeStorePart(props: { block: ThemeStoreBlock; place: GridPlace }) {
  const { ThemeStoreSection } = await import("./theme-store-section");
  return <ThemeStoreSection {...props} />;
}

/** A Christmas calendar (D928): its server code is loaded where one is drawn, not with every page of every store (bloat review step 0.6). */
async function AdventPart(props: { block: AdventBlock; place: GridPlace }) {
  const { AdventSection } = await import("./advent-section");
  return <AdventSection {...props} />;
}

/** A showroom (D1047): the server code that reads its works is loaded where one is drawn, as a calendar's (bloat review step 0.6). */
async function ShowroomPart(props: { block: ShowroomBlock; place: GridPlace; eager: boolean; edit: boolean }) {
  const { ShowroomSection } = await import("./showroom-section");
  return <ShowroomSection {...props} />;
}

/** A shoppable picture (D964): the server code that reads its products is loaded where one is drawn, as a calendar's (bloat review step 0.6). */
async function SpotsPart(props: { block: SpotsBlock; place: GridPlace }) {
  const { SpotsSection } = await import("./spots-section");
  return <SpotsSection {...props} />;
}

/** A lock's email box (D974): its server code is loaded where one is drawn, as a calendar's. */
async function UnlockPart(props: { block: UnlockBlock; place: GridPlace; preview: boolean }) {
  const { UnlockSection } = await import("./unlock-section");
  return <UnlockSection {...props} />;
}

/** A theme store part with nothing for the theme the address names (D285), which is left out. */
const themePartLeftOut = (block: PageBlock, place: GridPlace) => block.type === "themeStore" && !themePartDraws(block.part, place);

/** A row holding only such parts, left out with them rather than drawn empty. */
const themeRowLeftOut = (row: PageRow, place: GridPlace) => {
  const blocks = row.columns.flatMap((column) => column.blocks);
  return blocks.length > 0 && blocks.every((block) => themePartLeftOut(block, place));
};

/** Whether every visitor sees a part (its display is Always, D179 phase 4). */
const seenByAll = (part: { visibility?: { show?: unknown } }) => part.visibility?.show === undefined || part.visibility.show === "always";

/**
 * One row on the site, with its columns and blocks; also a header's or
 * footer's rows (D80), whose site components `renderBlock` draws. A modal's
 * row (D121) is taken out of the page's flow and drawn in a dialog.
 */
export function PageRowView(props: {
  row: PageRow;
  /** The row drawn above it in a page's flow: where both draw a box, they meet with no room between them (D262, `meetsAbove()`). */
  above?: PageRow;
  place: GridPlace;
  renderBlock?: (block: PageBlock) => ReactNode;
  /** The store's working components on a working page (`PageArticle`'s). */
  storePart?: StorePartDrawer;
  /** A preview in the admin: a modal there does not open by itself. */
  inAdmin?: boolean;
  /** The first row in the flow of what is drawn (D128): its entrances play by CSS at once, without waiting for scripts. */
  first?: boolean;
  /** Drawn below the first screen at first (a footer's rows): even its first row's pictures load only as they come near. */
  late?: boolean;
  /** Its headings and texts are marked for the staff's "Edit text" (D192): `PageArticle`'s. */
  editable?: boolean;
  /** The rows' part stylesheet is drawn once for all of them (`ArticleStyles`): this row draws none of its own. */
  styled?: boolean;
}) {
  // A row is drawn with its site's theme laid under it (D182: what its Theme tab says for rows, headings, text and buttons): a store's, or
  // Kaizena Flow's own where the place has no owner (D235). A place that brings the layers (a preview of an installed theme, D244, or a
  // layout drawn with its store at hand) is drawn with them at once.
  // A store's row is drawn with its links to the store's own paths under the market shown (`src/lib/store-links.ts`).
  if (props.place.owner) return <StoreRowView {...props} />;
  const layers = props.place.theme;
  return layers ? <RowView {...props} {...themedPair(props.row, props.above, layers)} /> : <ThemedRowView {...props} />;
}

async function ThemedRowView(props: Parameters<typeof PageRowView>[0]) {
  const layers = await themeLayersFor(props.place.owner);
  return <RowView {...props} {...themedPair(props.row, props.above, layers)} />;
}

async function StoreRowView(props: Parameters<typeof PageRowView>[0]) {
  const [layers, base] = await Promise.all([props.place.theme ?? themeLayersFor(props.place.owner), storeLinkBase(props.place.owner, props.place.market)]);
  const row = base ? withStoreLinks(props.row, base) : props.row;
  return <RowView {...props} {...themedPair(row, props.above, layers)} />;
}

/** A row and the row above it, as drawn with a theme's layers, so whether they meet is asked of what is drawn (a section style's background counts). */
function themedPair(row: PageRow, above: PageRow | undefined, layers: ThemeLayers): { row: PageRow; above: PageRow | undefined } {
  const [themed, themedAbove] = themedRows(above ? [row, above] : [row], layers.elements, layers.sections);
  return { row: themed, above: themedAbove };
}

function RowView({
  row,
  above,
  place,
  renderBlock,
  storePart,
  inAdmin = false,
  first = false,
  late = false,
  editable = false,
  styled = false,
}: Parameters<typeof PageRowView>[0]) {
  return (
    <>
      {/* What the row's settings say at each screen size (D179), unless the article has drawn them for all its rows. */}
      {!styled && <PartStyles rows={[row]} owner={place.owner} />}
      {/* Who sees the row (D179 phase 4): the server leaves it out for anyone else. */}
      <VisiblePart show={row.visibility?.show} place={place} preview={inAdmin}>
        {row.modal ? (
          <ModalRow row={row} place={place} renderBlock={renderBlock} storePart={storePart} inAdmin={inAdmin} />
        ) : (
          <RowMarkup
            row={row}
            place={place}
            renderBlock={renderBlock}
            storePart={storePart}
            first={first}
            eager={first && !late}
            preview={inAdmin}
            editable={editable}
            meets={meetsAbove(above, row)}
          />
        )}
      </VisiblePart>
    </>
  );
}

/**
 * A modal's row (D121) in its dialog, drawn in the language of the place it
 * is shown in. Nothing opens by itself on a store's working pages or in the
 * admin.
 */
export async function ModalRow({
  row,
  place,
  renderBlock,
  storePart,
  inAdmin,
}: {
  row: PageRow;
  place: GridPlace;
  renderBlock?: (block: PageBlock) => ReactNode;
  storePart?: StorePartDrawer;
  inAdmin: boolean;
}) {
  const m = t(await placeLang(place)).modal;
  // In the panel the row keeps to the panel's width and to what it holds, not the page's.
  const panelRow: PageRow = { ...row, width: undefined, contentWidth: undefined, fullHeight: undefined };
  return (
    <PageModal
      config={row.modal!}
      storeId={place.owner}
      auto={!inAdmin && !place.route}
      labels={{ close: m.close, dialog: m.dialog }}
      panelClassName={modalPanelClass(row)}
    >
      <RowMarkup row={panelRow} place={place} renderBlock={renderBlock} storePart={storePart} inPanel preview={inAdmin} />
    </PageModal>
  );
}

/** A row's markup: its background, columns and blocks; `inPanel` inside a modal's panel (D121). */
function RowMarkup({
  row,
  place,
  renderBlock,
  storePart: StorePart,
  inPanel = false,
  first = false,
  eager = false,
  preview = false,
  editable = false,
  meets = false,
}: {
  row: PageRow;
  place: GridPlace;
  renderBlock?: (block: PageBlock) => ReactNode;
  storePart?: StorePartDrawer;
  inPanel?: boolean;
  first?: boolean;
  /** It may be on the first screen: its background pictures load at once (`PartBackground`). */
  eager?: boolean;
  /** The admin's preview: every part but a Never one is drawn (`VisiblePart`). */
  preview?: boolean;
  /** Mark its headings and texts for the staff's "Edit text" (D192). */
  editable?: boolean;
  /** It meets the row above it (D262): the page's room between rows is taken back. */
  meets?: boolean;
}) {
  const box = rowBox(row, "site", inPanel);
  const grid = rowGrid(row);
  // Motion (D128): a row's effects, its columns' (which take the row's entrance when it staggers them) and its blocks'.
  const rowFx = partFx(row.motion, "row", { firstRow: first });
  const lines = columnLines(row);
  // `holder` is the row, or a Columns component drawn as one (D294), whose own column `outer` is in the row.
  const renderColumn = (column: PageColumn, columnIndex: number, holder: PageRow = row, outer?: PageColumn): ReactNode => {
    const col = columnBox(column, holder, "site");
    const colFx = partFx(column.motion, "column", {
      firstRow: first,
      index: columnIndex,
      parentStagger: holder.motion?.enter?.stagger,
      parentEnter: holder.motion?.enter,
    });
    return (
      <VisiblePart key={column.id} show={column.visibility?.show} place={place} preview={preview}>
      <div id={col.id} className={col.className} style={{ ...col.style, ...colFx.style }} {...colFx.attrs}>
        <FontLinks families={partFonts(column)} />
        <PartBackground part={column.id} background={column.background} motion={column.backgroundMotion} layers={column.backgroundLayers} hue={column.backgroundHue} firstRow={first} eager={eager} />
        <ColumnLinkCover column={column} />
        {column.blocks.filter(blockShowsUnbound).map((block, blockIndex) => {
          const b = blockBox(block, "site");
          const fx = partFx(block.motion, blockTarget(block), {
            firstRow: first,
            image: block.type === "image",
            control: block.type === "button",
            index: blockIndex,
            parentStagger: column.motion?.enter?.stagger,
            parentEnter: column.motion?.enter,
          });
          // A product or site component with nothing to show leaves no space behind (D79, D80).
          const own = renderBlock && (block.type === "product" || block.type === "site") ? renderBlock(block) : undefined;
          if (own === null || themePartLeftOut(block, place)) return null;
          // A heading or text of the page's own that signed-in staff may edit where it stands (D192): marked for them, never on a preview.
          const mark = editable && !preview && place.pageId ? inlineMarkOf({ row, column: outer ?? column, block }, inPanel) : null;
          // A showroom of the page's own, where staff's tools are drawn beside the page: its look can be changed from inside the room (D1067).
          const lookEdit = block.type === "showroom" && Boolean(editable && !preview && place.pageId) && !inPanel && !isSharedBlock({ row, column: outer ?? column, block });
          // A preview link's review page (D975): each component named by its builder id, for a client's comment to point at.
          const pin = preview && place.pins ? block.id : undefined;
          return (
            <VisiblePart key={block.id} show={block.visibility?.show} place={place} preview={preview}>
            <div id={b.id} className={b.className || undefined} style={{ ...b.style, ...fx.style }} {...fx.attrs} {...(mark && { "data-kz-edit": mark, "data-kz-block": block.id })} data-kz-pin={pin}>
              <FontLinks families={blockFonts(block)} />
              {own !== undefined ? (
                own
              ) : block.type === "columns" ? (
                renderNested(block, column)
              ) : block.type === "contentGrid" ? (
                <ContentGridSection block={block} place={place} eager={eager} />
              ) : block.type === "menu" ? (
                <MenuSection block={block} place={place} />
              ) : block.type === "search" ? (
                <SearchSection place={place} results={block.results !== false} />
              ) : block.type === "advent" ? (
                <AdventPart block={block} place={place} />
              ) : block.type === "unlock" ? (
                <UnlockPart block={block} place={place} preview={preview} />
              ) : block.type === "spots" ? (
                <SpotsPart block={block} place={place} />
              ) : block.type === "showroom" ? (
                <ShowroomPart block={block} place={place} eager={eager} edit={lookEdit} />
              ) : block.type === "plans" ? (
                <PlansSection block={block} place={place} back={row.gate ? place.pageId : null} />
              ) : block.type === "extensions" ? (
                <ExtensionsSection block={block} place={place} />
              ) : block.type === "table" ? (
                <TableSection block={block} place={place} />
              ) : block.type === "domainSearch" ? (
                <DomainSearchSection block={block} place={place} />
              ) : block.type === "themeStore" ? (
                <ThemeStorePart block={block} place={place} />
              ) : block.type === "customField" ? (
                <CustomFieldSection block={block} place={place} />
              ) : block.type === "fieldLoop" ? (
                <FieldLoopSection block={block} place={place} />
              ) : block.type === "storePart" ? (
                // Only on the working page it belongs to, which hands in what draws it (`RolePage`); anywhere else nothing.
                StorePart && <StorePart block={block} place={place} />
              ) : block.type === "emailForm" || block.type === "newsletter" || block.type === "form" ? (
                <FormSection block={block} place={place} />
              ) : block.type === "instagram" ? (
                // The owner's kept posts (D560), read with the page's cache; the rest of the page does not wait.
                <Suspense fallback={null}>
                  <InstagramSection block={block} place={place} />
                </Suspense>
              ) : block.type === "testimonials" && block.source === "google" ? (
                // Asked of Google as the page is shown (never kept): the rest of the page does not wait.
                <Suspense fallback={null}>
                  <GoogleReviewsSection block={block} place={place} />
                </Suspense>
              ) : (
                <PageBlockView block={block} renderChildren={answerParts} eager={eager} share={outer ? undefined : phoneShare(holder, column)} />
              )}
            </div>
            </VisiblePart>
          );
        })}
      </div>
      </VisiblePart>
    );
  };
  /** A Columns component (D294): its lines of columns laid out as a row's, each drawn as a row's column is. */
  const renderNested = (block: ColumnsBlock, outer: PageColumn): ReactNode => {
    const holder = columnsAsRow(block);
    const nestedGrid = rowGrid(holder);
    const nestedLines = columnLines(holder);
    return (
      <div className={nestedGrid.className} style={nestedGrid.style}>
        {nestedLines.length === 1
          ? holder.columns.map((c, i) => renderColumn(c, i, holder, outer))
          : nestedLines.map((line, l) => (
              <div key={line[0]?.id ?? l}>{line.map((c, i) => renderColumn(c, nestedLines.slice(0, l).reduce((n, earlier) => n + earlier.length, 0) + i, holder, outer))}</div>
            ))}
      </div>
    );
  };
  // A row whose columns scroll sideways, or that holds while the next slides over it (D962): its outer box makes the room (MORE_CSS).
  const roll = rowRoll(row, inPanel);
  return (
    <div
      className={row.width === "full" || inPanel ? undefined : `mx-auto w-full max-w-(--content-width) ${rowWidthStyle(row).className}`.trim()}
      style={{ ...(meets && { marginTop: `calc(${ROW_GAP} * -1)` }), ...roll.outer.style }}
      {...roll.outer.attrs}
    >
      <div id={box.id} className={box.className} style={{ ...box.style, ...rowFx.style }} {...rowFx.attrs} {...roll.box} data-row="" data-kz-pin={preview && place.pins ? row.id : undefined}>
        <FontLinks families={partFonts(row)} />
        {/* Its picture, video or gradient in a box of no layout of its own, so a header's stage can set it aside (D533, globals.css). */}
        <div data-row-bg="" className="contents">
          <PartBackground part={row.id} background={row.background} motion={row.backgroundMotion} layers={row.backgroundLayers} hue={row.backgroundHue} firstRow={first} eager={eager} fixed={row.backgroundFixed} steady={row.backgroundSteady} align={row.backgroundAlign} />
        </div>
        <div className={rowInnerClass(row, "site")} data-row-inner="">
          <RowCarousel row={row}>
          <div className={grid.className} style={{ ...grid.style, ...trackStyle(row) }} data-row-grid="" {...trackAttrs(row)}>
            {lines.length === 1
              ? row.columns.map((column, i) => renderColumn(column, i))
              : // A row of several lines (D187): each line is a box of its own in the row's grid.
                lines.map((line, l) => (
                  <div key={line[0]?.id ?? l}>{line.map((column, i) => renderColumn(column, lines.slice(0, l).reduce((n, earlier) => n + earlier.length, 0) + i))}</div>
                ))}
          </div>
          </RowCarousel>
        </div>
      </div>
    </div>
  );
}

/** An FAQ's answers' components (D208) as the site draws a column's: each in its box, with its fonts. */
function answerParts(blocks: PageBlock[]): ReactNode {
  return blocks.filter(blockHasContent).map((child) => {
    const b = blockBox(child, "site");
    return (
      <div key={child.id} id={b.id} className={b.className || undefined} style={b.style}>
        <FontLinks families={blockFonts(child)} />
        <PageBlockView block={child} />
      </div>
    );
  });
}
