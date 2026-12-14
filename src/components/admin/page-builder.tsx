"use client";

import { ButtonHoverField, HoverTimingFields } from "./hover-fields";
import { OPTIONS_FROM } from "@/lib/variant-options";
import { QUANTITY_PICKERS, isQuantityPicker } from "@/lib/quantity-stepper";
import { HOVER_DURATION_DEFAULT } from "@/lib/hover-timing";
import { DEFAULT_BREAKPOINTS, PAGE_CONTAINER, type Breakpoints, type Size } from "@/lib/breakpoints";
import { breakpointClassCss, canvasHiddenCss, partCss } from "@/lib/part-css";
import { themeAttributes, themeCss, themeTabValue, withThemeTab, type StoreTheme, type ThemeSettings, type ThemeTabValue } from "@/lib/theme";
import { ROW_GAP, meetsAbove } from "@/lib/row-join";
import { THEME_ELEMENT_KEYS, elementAsPart, elementFromPart, sectionStylesSchema, themeElementsSchema, themedRows, type ThemeElementKey } from "@/lib/theme-elements";
import { SECTION_STYLE_NAME, SECTION_STYLES_MAX, isCoreSectionStyle, sectionStyleChoices } from "@/lib/section-styles";
import { columnSlotAt, slotAnchor, type Box, type ColumnSlot, type SlotLine } from "@/lib/column-slot";
import { inlineKindOf } from "@/lib/inline-edit";
import { clearAt, setAt, sizeSource, spacingAt, stackAt, valueAt, viewAt } from "@/lib/responsive";
import { switcherAt } from "@/lib/language-switch";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useDraggable, useDroppable, useSensor, MeasuringStrategy, useSensors, type Active, type CollisionDetection, type DragEndEvent, type DragMoveEvent, type Over } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createPortal } from "react-dom";
import { dragTarget, dropOutcome, movesColumn, type DragData } from "@/lib/builder-drop";
import { copyAcross, dropProblem, findDualPart, otherSide, type DualPart, type DualSide } from "@/lib/dual-page";
import { Fragment, createContext, useCallback, useContext, useEffect, useEffectEvent, useId, useMemo, useRef, useState, useTransition, useLayoutEffect, type CSSProperties, type RefObject, type PointerEventHandler, type ReactNode } from "react";
import { inlinePlain } from "@/lib/inline-text";
import { FontLinks } from "@/components/font-links";
import { PageBlockView } from "@/components/page-block";
import { SiteForm } from "@/components/site-form";
import { fieldStyleAttrs } from "@/lib/form-field-style";
import { FormLookStyle } from "./lazy/form-look";
import { publicForm } from "@/lib/forms";
import { PartBackground, blockBox, columnBox, rowBox, rowFrame, rowGrid, rowInnerClass, rowInnerStyle } from "@/components/page-parts";
import { lockedRowIds } from "@/lib/content-lock";
import { ColumnDividers, RowWidthHandles } from "./row-resize";
import { useAdminLang, useAdminText, useHandedText } from "./admin-text";
import { useBlocksPanelText, useBuilderPanelText } from "./builder-panel-text";
import { QuestionPartFields, QuotePlacementField } from "./product-question-fields";
import type { BuilderMessages } from "@/lib/admin-messages/builder.en";
import type { AdminAreaMessages } from "@/lib/admin-text";
import { countWords, fillWords } from "@/lib/admin-fill";
import { MenuGlide } from "@/components/menu-glide";
import { MenuHoverFields } from "./menu-hover-fields";
import { PixelRange } from "./pixel-range";
import { DualSplitter, dualBareTemplate, dualRailTemplate, FoldButton, Rail, RailHeader, RailResizer, RailTabsHeader, railTemplate, useDualSplit, useFolded, useRailWidth, type RailSide } from "./builder-rails";
import { SharingBadge, SharingChoice, SharingSelect } from "./templates-sharing";
import { TemplatesTab } from "./templates-tab";
import { useTemplateLists, type TemplateController } from "./templates-lists";
import type { PendingLayout } from "./templates-apply";
import { ApplyLayoutDialog, SavedLayoutDialog, TemplatePreviewDialog, TemplatesModal, warmBuilderDialogs } from "./lazy/builder-dialogs";
import { fitsPage, blockedReason, type KindFilter } from "./templates-helpers";
import { PageTypeBadge } from "./templates-parts";
import { useTemplateUse, type TemplateUse } from "./templates-use";
import type { ThemeSectionActions } from "./theme-sections-list";
import { ModalBar } from "./modal-preview";
import { ShopPartIcon } from "./shop-part-icons";
import { MotionMark, MotionPreviewToggle, canvasBackground, canvasFx, useCanvasMotion } from "./motion-canvas";
import { rowRoll } from "@/lib/motion-attrs";
import { isGridRow } from "@/lib/part-styles";
import { menuHoverStyle } from "@/lib/menu-hover";
import { findPart as findPagePart } from "@/lib/experiment-parts";
import { BLOCKS_MAX, LINE_COLUMNS_MAX, ROW_LAYOUT_KEYS, ROW_LAYOUTS, ROWS_MAX, rowLayouts, BUTTON_LABEL_MAX, HEADING_MAX, ROW_PADDING, CONTENT_MAX_MAX, CONTENT_MAX_MIN, blockFonts, pageFonts, bindingOf, blockHasContent, blockOwnContent, blockText, pageBlocks, ownProducts, nestedColumns, pageParts, columnsAsRow, richTextPlain, ALT_MAX, type BlockType, type ButtonBlock, type HeadingBlock, type RichTextBlock, type ContentGridBlock, type PartBase, type PageBlock, type PageColumn, type ImageBlock, type PageContent, type PageRow, type PageTranslation, type RowBackground, type RowLayout, PRODUCT_PARTS, COLUMN_JUSTIFY, LOGO_HEIGHT, RELATED_MAX, type ProductBlock, type ProductPart, type MenuBlock, type FormBlock, type PlansBlock, type AdventBlock, type ExtensionsBlock, type DomainSearchBlock, type ThemeStoreBlock, type SearchBlock, type UnlockBlock, type CustomFieldBlock, type FieldLoopBlock, type StorePartBlock, type SiteBlock, type SitePart, type ColumnJustify, type PageType, type MenuDrawer, MENU_TYPES, MENU_SIDES } from "@/lib/page-content";
import { DRAWER_PARTS, isDrawerPart, menuLook, ownDrawer, type DrawerPart } from "@/lib/menu-drawer";
import { applyPageLayout, isBlankPage, type ApplyMode } from "@/lib/page-layout-apply";
import { hasMotion, type EnterMotion } from "@/lib/motion";
import { drawTarget, motionSignature, type MotionPart } from "@/lib/motion-edit";
import { PIECE_GROUPS, STORE_NOTE_KEYS, STORE_PART_KEYS, STORE_PARTS, notesForRoles, piecesOf, shopPartCopy, type ShopPart, type StoreNote } from "@/lib/store-parts";
import { partDrawsWhenOff, partFeature, partFeatureOn } from "@/lib/part-features";
import { requirementLabel } from "@/lib/feature-labels";
import { type ColumnSpot, type DroppedColumns, columnsLostTo, copyBlock, copyColumn, copyRow, duplicateBlock, addColumn, duplicateColumn, duplicateRow, canDuplicateColumn, findBlock, findHolder, nestColumn, newColumnsBlock, htmlIds, insertBlock, insertColumn, insertColumnAt, insertRow, moveBlock, linesOf, locateColumn, moveColumnAt, moveRow, newBlock, newRow, removeBlock, removeColumn, removeRow, setLineLayout, setLineShares, toGrid, fromGrid, clearLineShares, partKind, partOf, patchBlock, patchColumn, patchPart, patchRow, setSpacing, updateBlock, type BlockPatch, type Styled } from "@/lib/page-rows";
import { fixedPatch, windowRow } from "@/lib/window-row";
import { blockTextFields, setBlockText } from "@/lib/page-translation";
import type { ExtensionChoice } from "@/lib/extension-offer";
import { planCurrencies, type PlanChoice } from "@/lib/plan-offer";
import type { PlanGroup } from "@/lib/store-plans";
import { Select } from "@/components/admin/ui/field";
import type { FieldEntity, FieldGroup } from "@/lib/custom-fields";
import { siteFontFamilies } from "@/lib/fonts";
import { type SiteFonts } from "@/lib/fonts-schema";
import { SAVED_NAME_MAX, globalOf, variantsOf, type SavedPart } from "@/lib/saved-parts";
import { productLoopConfig, productLoopPatch } from "@/lib/field-loop";
import { type GridContentType } from "@/lib/content-types";
import { sourceTraits } from "@/lib/grid-source";
import { ThemeStoreFields, ThemeStoreStandIn } from "./theme-store-fields";
import { THEME_STORE_PART_COPY, type ThemeStorePart } from "@/lib/theme-store-parts";
import {
  canOwnContent,
  detachUse,
  globalContent,
  markUse,
  newUse,
  ownShare,
  setLocal,
  setOwnShare,
  switchUse,
  usePlace,
  withoutUses,
  type GlobalPart,
  type OwnShare,
} from "@/lib/global-parts";
import { ScopedCss } from "@/components/custom-css";
import { MeasureToggle } from "./builder-measure-toggle";
import { PrecisionLayer } from "./lazy/builder-precision";
import { HiddenBadge, HiddenPartsToggle, ResponsiveBar, ResponsiveToggle, SizeEditContext, SizeMark, SizeSwitch, VisibilityFields, inheritedClass, useSizeEdit, isResponsiveShortcut, typingIn, useResponsiveMode, type CanvasView, type SizeEdit } from "./responsive-edit";
import type { PartSharing, TemplateActions, TemplateItem, TemplateSource } from "@/lib/templates";
import { templatePreviewPath } from "@/lib/template-paths";
import { partFromRows, partRows } from "@/lib/saved-part-canvas";
import { type Term } from "@/lib/taxonomy";
import type { GridStore } from "@/server/content-grid";
import type { MenuPreview } from "@/server/menus";
import { ExtensionsStandIn } from "./extensions-block-stand-in";
import { AdventStandIn } from "./advent-stand-in";
import { SpotsCanvas } from "./lazy/block-editors";
import { BindBadge, BindEntitiesContext, BindFields, Check, Choices, ColorField, editorFor, FieldGroupsContext, FormsContext, FieldsSettingsFields, FieldsStandIn, LoopSettingsFields, LoopStandIn, TextAlignFields } from "./block-fields";
import { type InstallFont } from "./font-picker";
import { TypographyFields } from "./typography-fields";
import { ImageSizeFields } from "./image-size-fields";
import { type Upload } from "./image-upload";
import { AnimatedLogoFields } from "./animation-fields";
import { type StartVideo } from "./video-upload";
import { LaterWords, warmLaterWords } from "./later-words";
import type { PageOwnerContext } from "./page-context";
import { FloatingPanel as SettingsPanel } from "./floating-panel";
import { Modal } from "./modal";
import { InlineMarkupEditor, InlineRichEditor, RichTextEditor, warmEditors } from "./lazy/editors";
import { DisplayBadge, DisplayFields, DisplayLegend, ScheduleFields, showPatch, type DisplaySetup } from "./display-fields";
import { displayLocked, factsOffered, type Show } from "@/lib/visibility";
import { AnimationFields, InteractionFields, ModalFields, ModalPicker, MotionFields } from "./lazy/builder-fields";
import { ThemeSectionsList, SpacingFields, ImageFields, ImageLinkFields, SettingsTabs, BackgroundFields, RowWidthChoices, RowLayoutFields, RowColumnFields, RowContentMaxField, SectionStyleField, ColumnSizeFields, BackgroundAtSize, ColumnLinkFields, ShapeChoice, AnchorField, ClassesField, NewTabField, NumberField, FrameFields, HeadingFields, ButtonFields, ButtonStyleFields, GridPreview, ColumnsFields, ContentGridFields, GridStyleFields, GridChoice, GridTrackFields, GridPlaceFields, PictureSizes, AdventFields, ExtensionsFields, warmBuilderFields } from "./lazy/builder-fields";
import { ThemeRowWidths, ThemeSections, useStyleName, linkKindOf } from "./page-builder-fields-base";
import { DesignSizeStrip, Fold, Folds, PanelTrail, PartMenu, SettingsMemoryProvider, VisibilitySentence, frameWords, spacingWords, typographyWords, useCopiedStyle, type Crumb, type MenuItem } from "./settings-panel-parts";
import { canPaste, copyStyle, hasOwnStyle, pasteStylePatch, styleKindOf, type StyleKind } from "@/lib/style-copy";
import { BookmarkPlus, ClipboardPaste, Copy, Paintbrush, Trash2 } from "lucide-react";
import { BlockIcon, Icon, LayoutPreview, LockIcon, WindowPreview } from "./page-builder-icons";

/**
 * The page builder (D43, D44): a left sidebar with tabs (components, rows,
 * and two for later), the canvas, and the page's own settings on the right.
 * The canvas shows the page's rows as the site will:
 * pointing at (or tapping) a row, column or block outlines it and shows its
 * tools, to drag, edit, duplicate or delete it. Rich text is edited in a
 * dialog. Rows are dragged from the sidebar onto the canvas and components
 * into columns; blocks move into any column, columns within their row. The
 * sidebar's tiles also add when pressed, and the drag handles work with the
 * keyboard.
 */

type Rows = (update: (rows: PageRow[]) => PageRow[]) => void;

// A uuid, also where the browser has no `randomUUID` (an address without https): a global's uses (D98) work on ids of 128 bits.
/** The builder's plain field box (in `page-builder-fields.tsx` until bloat review step 2.30). */
const field = "min-h-10 w-full rounded-md border border-border bg-background px-3 text-sm";

export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

const dataOf = (item: Active | Over | null): DragData | null => (item?.data.current as DragData | undefined) ?? null;
const movesRows = (data: DragData | null) =>
  data?.kind === "palette-row" || data?.kind === "row" || (data?.kind === "saved" && data.part === "row");
/** A component: from the palette, on the page, or a saved one. */
const movesBlock = (data: DragData | null) =>
  data?.kind === "palette-block" || data?.kind === "block" || (data?.kind === "saved" && data.part === "block");
/** What can be nested in a column (D294): a column, a new one, a saved one, or a row's layout from the sidebar (its columns). */
const nestsColumns = (data: DragData | null) =>
  (data?.kind === "palette-row" && !data.ready) || (data?.kind === "column" && !data.holdsColumns) || data?.kind === "palette-column" || (data?.kind === "saved" && data.part === "column");
/** A column on the page, or a saved one on its way to the page. */

/**
 * Rows land between rows; components and blocks land in columns, before or
 * after a block; a column lands beside another column, in any row, or last
 * in the row it is dropped on.
 */
const collision: CollisionDetection = (args) => {
  const active = dataOf(args.active);
  const targets = args.droppableContainers.filter((container) => {
    const data = container.data.current as DragData | undefined;
    if (container.id === args.active.id || !data) return false;
    // A row's layout from the sidebar can also be nested in a column, as a Columns component (D294).
    if (movesRows(active)) return data.kind === "row" || data.kind === "canvas-end" || (active?.kind === "palette-row" && !active.ready && data.kind === "nest");
    // A column lands beside another, last in a row, on a line of its own (D187), or nested in a column (D294).
    if (active?.kind === "column") return data.kind === "column" || data.kind === "row" || data.kind === "line" || data.kind === "nest";
    // A new column (the sidebar's, or a saved one) can also start a row of its own, last.
    if (movesColumn(active)) return data.kind === "column" || data.kind === "row" || data.kind === "line" || data.kind === "nest" || data.kind === "canvas-end";
    // A component can also start a row of its own: on a row's edge, between rows, or after the last.
    return data.kind === "block" || data.kind === "column" || data.kind === "row" || data.kind === "canvas-end";
  });
  const within = pointerWithin({ ...args, droppableContainers: targets });
  if (within.length > 0) {
    // The innermost says where: a block rather than its column, a column rather than its row.
    const kindOf = (hit: (typeof within)[number]) => (hit.data?.droppableContainer.data.current as DragData | undefined)?.kind;
    // Of one kind, the smallest: a Columns component's column (D294) rather than the row's column holding it.
    const area = (hit: (typeof within)[number]) => {
      const rect = hit.data?.droppableContainer.rect.current;
      return rect ? rect.width * rect.height : Number.MAX_SAFE_INTEGER;
    };
    // A block lies in its column, so the smaller of the two says where; a Columns component's empty column is smaller than the component.
    for (const kinds of [["line", "nest"], ["block", "column"], ["row"]] as const) {
      const hits = within.filter((h) => (kinds as readonly string[]).includes(kindOf(h) ?? ""));
      if (hits.length > 0) return [hits.reduce((a, b) => (area(b) < area(a) ? b : a))];
    }
    return within;
  }
  // Away from every place, the nearest one counts, but never a thin strip: a new line, or nesting, is asked for by pointing at it.
  return closestCenter({
    ...args,
    droppableContainers: targets.filter((container) => {
      const kind = (container.data.current as DragData | undefined)?.kind;
      return kind !== "line" && kind !== "nest";
    }),
  });
};

type Move = { active: Active; over: Over | null; activatorEvent: Event; delta: { x: number; y: number } };

/**
 * Whether the pointer is below (or, for columns, right of) the middle of
 * what it is over. Dragged with the keyboard, there is no pointer: the
 * dragged item's middle counts instead.
 */
function below(move: Move, over: Over, axis: "y" | "x" = "y"): boolean {
  const point = pointerOf(move);
  if (!point) return false;
  return axis === "y" ? point.y > over.rect.top + over.rect.height / 2 : point.x > over.rect.left + over.rect.width / 2;
}

/** Where the pointer is (the dragged item's middle where it is dragged with the keyboard, which has none). */
function pointerOf({ active, activatorEvent, delta }: Move): { x: number; y: number } | null {
  if ("clientX" in activatorEvent && typeof activatorEvent.clientX === "number") {
    const start = activatorEvent as PointerEvent;
    return { x: start.clientX + delta.x, y: start.clientY + delta.y };
  }
  const rect = active.rect.current.translated;
  return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
}

/** A row's columns as they lie on the canvas now, line by line; null where one is not drawn. */
function measureLines(row: PageRow, scope: ParentNode = document): SlotLine[] | null {
  // A row, or a Columns component's box (D294).
  const rowElement = scope.querySelector(`[data-builder-holder="${globalThis.CSS.escape(row.id)}"]`);
  if (!rowElement) return null;
  const lines: SlotLine[] = [];
  for (const line of linesOf(row)) {
    const ids: string[] = [];
    const boxes: Box[] = [];
    for (const column of line.columns) {
      const element = rowElement.querySelector(`[data-builder-item="column"][data-builder-id="${globalThis.CSS.escape(column.id)}"]`);
      if (!element) return null;
      const { left, right, top, bottom } = element.getBoundingClientRect();
      ids.push(column.id);
      boxes.push({ left, right, top, bottom });
    }
    lines.push({ ids, boxes });
  }
  return lines;
}

/**
 * The place a column dropped on a row, outside any of its columns (in the gap between two, in the room around them or under a
 * short one), takes: where the pointer is among them (D189). Null where the row cannot be measured.
 */
function slotOnRow(row: PageRow, move: Move): { slot: ColumnSlot; anchor: { id: string; after: boolean } | null } | null {
  const point = pointerOf(move);
  // On the canvas the pointer is over: in a dual page the same row may be drawn on both (one document twice, D424, or a copy's twin).
  const side = move.over ? sideOfId(move.over.id) : null;
  const lines = measureLines(row, (side && document.querySelector(`[data-dual-side="${side}"]`)) || document);
  const slot = point && lines ? columnSlotAt(lines, point) : null;
  return slot && lines ? { slot, anchor: slotAnchor(lines[slot.line], slot.index, slot.reversed) } : null;
}

/** The palette's components, in order. */
/** The builder's words as the canvas reads them: every group but the settings panel's (`builderPanel`). */
type BuilderWords = AdminAreaMessages["builder"];

const BLOCK_TYPES = ["richText", "heading", "image", "beforeAfter", "animation", "video", "button", "dualButton", "columns", "tabs", "accordion", "faq", "testimonials", "iconList", "timeline", "cards", "appPreview", "table", "brands", "gallery", "socialLinks", "form", "instagram", "countdown", "stats", "ticker", "story", "spots", "spin", "contentGrid", "menu", "separator", "html"] as const satisfies readonly BlockType[];

/**
 * Components that get what they lack in their settings: the canvas says what each lacks (`emptyBlock`) and then, once for all
 * of them, how to open the settings (`emptyHow`), so the sentence is in the words once (the admin's first scripts carry them).
 */
const OPENED_TO_FILL: ReadonlySet<BlockType> = new Set<BlockType>([
  "beforeAfter", "animation", "timeline", "cards", "appPreview", "button", "dualButton", "accordion", "tabs", "faq", "testimonials", "socialLinks", "iconList", "brands", "gallery", "table", "emailForm", "newsletter", "form",
]);
/** What the canvas shows for a component with nothing to show yet. */
const emptyWords = (w: { emptyBlock: Record<BlockType, string>; emptyHow: string }, type: BlockType): string =>
  OPENED_TO_FILL.has(type) ? `${w.emptyBlock[type]} ${w.emptyHow}` : w.emptyBlock[type];

const rowHasText = (row: PageRow) => row.columns.some(columnHasText);
const columnHasText = (column: PageColumn) => column.blocks.some(blockHasText);
/** Worth asking before it is deleted: text written, or a picture chosen. */
const blockHasText = (block: PageBlock) => blockHasContent(block);
/** What else goes when a column is deleted: its row's (or Columns component's) only column takes that with it (`removeColumn()`). */
const lastColumnNote = (holder: PageRow | undefined, nested: boolean, dw: BuilderMessages["dialogs"]): string | undefined =>
  holder && holder.columns.length <= 1 ? (nested ? dw.componentGoesToo : dw.rowGoesToo) : undefined;

/** A saved part that is a row, column or component: the page builder edits those; a page layout (D127) is only used whole. */
type PlainPart = Exclude<SavedPart, { kind: "page" }>;

/** What a dialog is open for. */
type Dialog =
  /** `fresh`: just added, so it opens on Content to be filled whatever tab the last panel was on (D631). */
  | { kind: "edit-block"; blockId: string; fresh?: true }
  /** `fresh`: a ready-made row just added (the Window, D951), so it opens on Design, where its picture is chosen. */
  | { kind: "edit-row"; rowId: string; columnId: string | null; fresh?: true }
  /** `note`: what else goes with it, said under the question (a row's only column takes the row). */
  | { kind: "delete"; what: string; run: () => void; note?: string }
  /** `variantOf`: a new variant of the global the part is a use of (D967). */
  | { kind: "save-as"; part: SavedPartDraft; back: Dialog | null; variantOf?: string }
  | { kind: "edit-saved"; partId: string };

/** A row, column or component about to be saved, or being changed. */
type SavedPartDraft = Pick<PlainPart, "kind" | "content">;

/**
 * What the builder needs from its page and owner (D53): the page it is
 * on, whose it is, the owner's page terms and (on Kaizen's pages) the
 * stores whose products a content grid can show, and the owner's actions
 * for saved parts and grids.
 */
export type GridContext = {
  pageId: string | null;
  owner: string | null;
  pageTerms: Term[];
  /** The owner's pages, for a grid that shows the pages under one (D185). */
  pageChoices?: readonly { slug: string; title: string }[];
  /** The owner's article categories and tags (D57), for a grid of articles. */
  articleTerms: Term[];
  stores: GridStore[];
  /** The owner's menus (D85), for menu components, and where they are edited. */
  menus: MenuPreview[];
  menusHref: string;
  /** The plans for the Plans component: Kaizena Flow's (D142), or on a store's pages its own plan products (D912); null where not offered. */
  plans: PlanChoice[] | null;
  /** The plans are the store's own (D912): the palette offers the Plans component alone, and its button is the cart's. */
  ownPlans?: boolean;
  /** The store's product categories holding plans (D914): a Plans component may show one category's plans. */
  planGroups?: PlanGroup[];
  /** The extensions and bundles the Extensions component can switch off (D748 E8); absent where it is not offered. */
  extensionChoices?: ExtensionChoice[] | null;
  /** The theme store's components the page may hold (D285); absent or null on a store's pages and Kaizena Flow's other kinds of page. */
  themeStore?: { parts: readonly ThemeStorePart[] } | null;
  /**
   * The store's features as kept (D178), so the palette offers only the parts of features that are on and the canvas marks a part of one
   * that is off; absent for Kaizen's pages and a design profile's workspace, which offer every part.
   */
  features?: readonly string[] | null;
  /** The kind of page the builder edits as (a version of a page is a page, D148): what a part's display may ask about (D179 phase 4). */
  shape?: PageType;
  /** The owner's content types (D326), for a grid of entries: none offers no such grid. */
  contentTypes?: readonly GridContentType[];
  actions: PageOwnerContext["actions"];
};

/**
 * Translating the page (D55): the canvas shows it in another language
 * (`name`), whose texts are edited over the main language's (`mainName`,
 * shown from `source`). Rows, columns and settings are the main language's
 * and cannot change here.
 */
export type Translating = { name: string; mainName: string; source: PageRow[] };

/** What the canvas can ask of the builder. */
type Actions = {
  /** Only texts change while translating (D55). */
  translating: boolean;
  grid: GridContext;
  onRows: Rows;
  open: (dialog: Dialog) => void;
  onAddBlock: (type: BlockType, columnId: string) => void;
  onColumn: (columnId: string) => void;
  blocksFull: boolean;
  /** The language the page is shown in, for words the site fills in (a form's usual labels, D93). */
  lang: string | undefined;
  /** A global saved part's name (D98), for the canvas's marks. */
  globalName: (id: string) => string;
  /** Whether the canvas plays the parts' motion (D128); off, it draws none of it. */
  motionPreview: boolean;
  /** Starts an A/B test of a row, column or component (D148); undefined where the page cannot be tested. */
  onTest?: (target: { kind: "row" | "column" | "block"; id: string }) => void;
  /** The heading or text being edited where it stands (D191), with where it was pressed (and on which canvas, D424). */
  inline: { blockId: string; point: { x: number; y: number } | null; side?: DualSide } | null;
  onInline: (blockId: string, point: { x: number; y: number } | null) => void;
  endInline: () => void;
};

/** The site's own fonts for the canvas, and installing a family a block chooses (D59). */
export type BuilderFonts = {
  site: SiteFonts;
  style: CSSProperties | undefined;
  install: InstallFont;
  /** A store's theme (D60), so the canvas shows its colours and shapes. */
  theme: { css: string; attributes: Record<string, string>; /** Where its screen sizes start (D179), for the canvas's part rules. */ breakpoints?: Breakpoints } | null;
};

/** What the Theme tab needs (D182): the store's theme, and how to save what the tab holds of it. */
export type ThemeTabContext = {
  settings: ThemeSettings;
  save: (payload: string) => Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }>;
};

// ---------------------------------------------------------------------------
// Dual page (D412, `docs/dual-page.md`): two builders, one drag and drop
// ---------------------------------------------------------------------------

/** Two canvases share one drag and drop (D412): each one's ids start with its side; a page alone has none, as before. */
const DndPrefix = createContext("");
const SIDE_PREFIX: Record<DualSide, string> = { left: "L|", right: "R|" };
const DUAL_SIDES: readonly DualSide[] = ["left", "right"];
/** The side a drag id is on; the sidebar's tiles and saved parts have none (they are the active page's). */
const sideOfId = (id: string | number): DualSide | null => {
  const key = String(id);
  return key.startsWith("L|") ? "left" : key.startsWith("R|") ? "right" : null;
};
const withoutSide = (id: string | number) => String(id).replace(/^[LR]\|/, "");
/** The side's start of a drag id, or none on a page alone. */
const prefixOf = (id: string | number) => /^[LR]\|/.exec(String(id))?.[0] ?? "";
/** A row, column or component on a page (not a sidebar's tile or a saved part). */
const onPage = (data: DragData): data is Extract<DragData, { kind: "row" | "column" | "block" }> =>
  data.kind === "row" || data.kind === "column" || data.kind === "block";
/** What a part of the other page is to this page while it is dragged: a part from outside, placed as a saved part is (with a copy). */
const FOREIGN = "dual-foreign";
const asSeenFrom = (data: DragData, fromSide: DualSide, side: DualSide): DragData =>
  side === fromSide || !onPage(data) ? data : { kind: "saved", partId: FOREIGN, part: data.kind };

/** A row, column or component from the other page, with the page as written (main language), which its translations are read from. */
type Foreign = { part: DualPart; source: Pick<PageContent, "rows" | "translations"> };

/** What a builder in a dual page answers its frame. */
type DualHandlers = {
  move: (move: Move, from: DragData) => void;
  clear: () => void;
  end: (end: DragEndEvent, from: DragData, fromSide: DualSide, foreign: Foreign | null) => void;
  /** The part dragged from this page, as it stands; null while it cannot be copied (shown in another language). */
  give: (from: DragData) => Foreign | null;
  /** Said on this page's canvas for a while: a copy made, or why not. */
  note: (text: string) => void;
  announce: (id: string) => string;
};

type DualHub = {
  panelId: string;
  active: DualSide;
  slots: { left: HTMLElement | null; right: HTMLElement | null; canvas: Record<DualSide, HTMLElement | null> };
  dragging: { data: DragData; side: DualSide } | null;
  register: (side: DualSide, handlers: RefObject<DualHandlers | null>) => () => void;
  /** The sidebar's tab, one for both pages (null until one is chosen). */
  tab: Tab | null;
  onTab: (tab: Tab) => void;
  /** The screen size both canvases show (D179); null is as wide as they are. */
  size: Size | null;
  onSize: (size: Size | null) => void;
  /** One document drawn on both canvases (D424): one builder answers for both sides, and a drag between them moves. */
  mirror: boolean;
};
const DualHubContext = createContext<DualHub | null>(null);

/** What a builder needs to be one of two (D412). */
export type DualBuilder = {
  side: DualSide;
  active: boolean;
  onActivate: () => void;
  /** Over its canvas: which document it is, and Close for the second. */
  header: ReactNode;
  /** The page as written in its main language (rows and translations), which a copy to the other page reads. */
  source: () => Pick<PageContent, "rows" | "translations">;
  /** A copy from the other page put on this one: where it goes and its texts' translations, as one change. */
  onCopy: (update: (rows: PageRow[]) => PageRow[], translations: Record<string, PageTranslation>) => void;
  /** Whose page and what kind, for what it may hold (`dropProblem()`, as a save asks). */
  owner: string | null;
  kind: PageType;
  variantOf: PageType | null;
  /**
   * The same document drawn again on the other canvas, at its own screen size (D424): what is over that canvas (its name and Close).
   * Null where the other canvas holds another document or none.
   */
  mirror?: { header: ReactNode } | null;
};

/**
 * The frame of a dual page (D412): one drag and drop for two builders, and the places each draws into (its canvas; the sidebars, while
 * it is the active page). A drop is handled by the builder of the page it lands on; a row, column or component from the other page is
 * handed over by that page's builder and copied.
 */
export function DualFrame({
  active,
  toolbar,
  children,
  swap = false,
  mirror = false,
  bare = false,
}: {
  active: DualSide;
  toolbar: ReactNode;
  children: ReactNode;
  /** The second document drawn on the left (D424). */
  swap?: boolean;
  /** One document on both canvases (D424). */
  mirror?: boolean;
  /** No document open (D424): no sidebars, only the two empty halves. */
  bare?: boolean;
}) {
  const w = useAdminText("builder");
  const fw = w.frame;
  const panelId = useId();
  const [left, setLeft] = useState<HTMLElement | null>(null);
  const [right, setRight] = useState<HTMLElement | null>(null);
  const [canvasLeft, setCanvasLeft] = useState<HTMLElement | null>(null);
  const [canvasRight, setCanvasRight] = useState<HTMLElement | null>(null);
  const handlers = useRef<Partial<Record<DualSide, RefObject<DualHandlers | null>>>>({});
  const [dragging, setDragging] = useState<DualHub["dragging"]>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const gridRef = useRef<HTMLDivElement>(null);
  useStandaloneColumns(gridRef);
  const [leftFolded] = useFolded("left");
  const [rightFolded] = useFolded("right");
  const [leftWidth, setLeftWidth] = useRailWidth("left");
  const [rightWidth, setRightWidth] = useRailWidth("right");
  // How the two halves share their width (D424): the first document's share, as dragged at the edge between them.
  const [split, setSplit] = useDualSplit(mirror);
  const call = (side: DualSide | null) => (side ? (handlers.current[side]?.current ?? null) : null);
  const register = useCallback((side: DualSide, ref: RefObject<DualHandlers | null>) => {
    handlers.current[side] = ref;
    return () => {
      if (handlers.current[side] === ref) delete handlers.current[side];
    };
  }, []);
  const hub = useMemo<DualHub>(
    () => ({
      panelId,
      active,
      slots: { left, right, canvas: { left: canvasLeft, right: canvasRight } },
      dragging,
      register,
      tab,
      onTab: setTab,
      size,
      onSize: setSize,
      mirror,
    }),
    [panelId, active, left, right, canvasLeft, canvasRight, dragging, register, tab, size, mirror],
  );
  const announce = (id: string | number) => call(sideOfId(id) ?? active)?.announce(String(id)) ?? fw.announcePage;
  const clear = () => {
    for (const side of DUAL_SIDES) call(side)?.clear();
  };
  return (
    <DualHubContext value={hub}>
      <DndContext
        id="dual-page"
        sensors={sensors}
        collisionDetection={collision}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={({ active: picked }) => {
          const data = dataOf(picked);
          if (data) setDragging({ data, side: sideOfId(picked.id) ?? active });
        }}
        onDragMove={(move) => {
          if (!dragging) return;
          const to = move.over ? sideOfId(move.over.id) : null;
          // One document on both canvases (D424): its one builder shows where the drag lands, on the canvas it is over.
          if (mirror) {
            const one = call(to ?? dragging.side);
            if (to) one?.move(move, dragging.data);
            else one?.clear();
            return;
          }
          for (const side of DUAL_SIDES) {
            if (side === to) call(side)?.move(move, asSeenFrom(dragging.data, dragging.side, side));
            else call(side)?.clear();
          }
        }}
        onDragEnd={(end) => {
          const held = dragging;
          setDragging(null);
          clear();
          const to = end.over ? sideOfId(end.over.id) : null;
          const target = call(to);
          if (!held || !to || !target) return;
          // On the page it came from, or on the same document's other canvas (D424): moved, as on one page.
          if (mirror || to === held.side || !onPage(held.data)) {
            target.end(end, held.data, held.side, null);
            return;
          }
          const given = call(held.side)?.give(held.data) ?? null;
          if (!given) {
            target.note(w.dual.translating);
            return;
          }
          target.end(end, asSeenFrom(held.data, held.side, to), held.side, given);
        }}
        onDragCancel={() => {
          setDragging(null);
          clear();
        }}
        accessibility={{
          announcements: {
            onDragStart: ({ active: picked }) => fillWords(fw.pickedUp, { what: announce(picked.id) }),
            onDragOver: ({ over }) => (over ? fillWords(fw.over, { what: announce(over.id) }) : undefined),
            onDragEnd: ({ over }) => (over ? fillWords(fw.droppedAt, { what: announce(over.id) }) : fw.dropped),
            onDragCancel: () => fw.cancelled,
          },
          screenReaderInstructions: { draggable: fw.instructions },
        }}
      >
        {toolbar}
        <div
          ref={gridRef}
          role="group"
          aria-label={w.dual.frame}
          data-dual-page=""
          className="grid items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)] lg:h-(--builder-h) lg:grid-cols-(--builder-cols) lg:items-stretch lg:gap-x-0"
          style={
            {
              "--builder-cols": bare
                ? dualBareTemplate(swap ? 1 - split : split)
                : dualRailTemplate({ folded: leftFolded, width: leftWidth }, { folded: rightFolded, width: rightWidth }, swap ? 1 - split : split),
            } as CSSProperties
          }
        >
          {!bare && <div ref={setLeft} className="contents" />}
          {!bare && (
            <RailResizer side="left" label={fw.leftLabel} folded={leftFolded} width={leftWidth} onWidth={setLeftWidth} measure={() => measureRails(gridRef.current, panelId, "left")} />
          )}
          {/* Swapped (D424), the second document's half is drawn first: the halves move, what is in them stays as it is. */}
          {(swap ? ["right", "split", "left"] : ["left", "split", "right"]).map((place) =>
            place === "split" ? (
              <DualSplitter key="split" share={split} swap={swap} onShare={setSplit} measure={() => canvasesWidth(gridRef.current)} />
            ) : (
              <div
                key={place}
                ref={place === "left" ? setCanvasLeft : setCanvasRight}
                className="contents"
                data-dual-canvas={place}
              />
            ),
          )}
          {!bare && (
            <RailResizer side="right" label={fw.rightLabel} folded={rightFolded} width={rightWidth} onWidth={setRightWidth} measure={() => measureRails(gridRef.current, panelId, "right")} />
          )}
          {!bare && <div ref={setRight} className="contents" />}
        </div>
        {children}
      </DndContext>
    </DualHubContext>
  );
}

/** What a dual page draws in a half no document holds (D424): in that half's place in the frame. */
export function DualHalf({ side, children }: { side: DualSide; children: ReactNode }) {
  const hub = useContext(DualHubContext);
  const slot = hub?.slots.canvas[side] ?? null;
  return slot ? createPortal(children, slot) : null;
}

export function PageBuilder({
  rows: pageRows,
  onRows: onPageRows,
  onPartEditing,
  saved: parts,
  onSaved: setParts,
  css = [],
  upload,
  startVideo = null,
  aside,
  grid,
  fonts,
  translate = null,
  viewNote = null,
  templates = null,
  themeSections = null,
  pageType,
  motionRequest = 0,
  pageCss = "",
  onPageCss = () => {},
  productParts = false,
  siteParts = null,
  shopParts = false,
  noteRoles = [],
  fieldGroups = null,
  lang,
  onTestPart,
  checks = null,
  themeTab = null,
  onThemeState,
  dual = null,
  openPart = null,
  panelWords = null,
  onSwitchUse,
}: {
  /**
   * Switches a use of a global to another variant (D967) with its texts in other languages, as one change of the page; unset, the
   * rows alone are switched (a saved part edited on the canvas has no texts in other languages).
   */
  onSwitchUse?: (id: string, global: GlobalPart) => void;
  /**
   * Asks for the settings panel's words (`builderPanel`, `blocksPanel` and the backdrop and animation fields'), which the page does not
   * hand: asked when the browser is idle and drawn with the panel when it first opens (`LaterWords`). Null in a unit test's editor.
   */
  panelWords?: PageOwnerContext["panelWords"];
  /**
   * A row, column or component whose settings open with the builder, as a press on it would (the heatmap's "Edit this part", ecosystem
   * plan E2.3, D713: `?part={id}`); a part the page does not have opens nothing.
   */
  openPart?: string | null;
  /** One of the two documents of a dual page (D412), inside its `DualFrame`; null on a page alone. */
  dual?: DualBuilder | null;
  /** Told when a saved part goes onto the canvas to be edited and when the page comes back: the editor's undo is the page's, so it rests meanwhile. */
  onPartEditing?: (editing: boolean) => void;
  /** Told whenever the Theme tab holds changes not saved yet, with how to save them: the editor's Save and Publish keep them too (D195). */
  onThemeState?: (state: { dirty: boolean; save: () => Promise<string[] | null> }) => void;
  /** The Theme tab beside Building blocks (D182): a store's theme for rows, headings, text, lists and buttons; null on Kaizen's own pages. */
  themeTab?: ThemeTabContext | null;
  /** The page checker's tab (wave 1, 1e): how many problems it found and its panel; null where there is none (a translated view). */
  checks?: { count: number; panel: ReactNode } | null;
  /** Offers "A/B test this" on a row, column or component (D148); undefined where the page cannot be tested (not a published store page). */
  onTestPart?: (target: { kind: "row" | "column" | "block"; id: string }) => void;
  /** The language the page is shown in (its main one, or the one it is translated into). */
  lang?: string;
  rows: PageRow[];
  onRows: Rows;
  /** A product layout (D79): its palette offers the product's parts. */
  productParts?: boolean;
  /** A header or footer (D80): its palette offers the site's parts its owner has. */
  siteParts?: SitePart[] | null;
  /** A store's page (D113): its palette offers the working pages' components, the cart, checkout and so on. */
  shopParts?: boolean;
  /** The roles the page is chosen for (D558): a page for the cart, checkout, a category or a tag is offered the basket's notes that draw there. */
  noteRoles?: readonly string[];
  /** The store's active custom field groups (D118), for the components that show them; null where the owner has none (Kaizen's). */
  fieldGroups?: FieldGroup[] | null;
  grid: GridContext;
  fonts: BuilderFonts;
  /** Templates shared between stores and the marketplace (D125), for the Templates tab and the sharing of saved parts; null on Kaizen's own pages. */
  templates?: TemplateActions | null;
  /** The live signature theme's own sections (D272), offered on the Rows tab; null where the page takes none. */
  themeSections?: ThemeSectionActions | null;
  /** The kind of page being edited: a page layout (D127) can only be used on its own kind. */
  pageType: PageType;
  /** The page's own CSS, which a page layout may bring along (D127), and how to change it. */
  /** Counts up each time the editor adds motion for the owner (D128): the canvas then plays it. */
  motionRequest?: number;
  pageCss?: string;
  onPageCss?: (css: string | undefined) => void;
  /** No longer used: Kaizen's saved parts reach a store through the Templates tab (D125). */
  library?: SavedPart[];
  /** Set while the page's texts are translated (D55). */
  translate?: Translating | null;
  /** Whose view the canvas draws (D338: a country and a language), shown over it. */
  viewNote?: ReactNode;
  /** Uploads a picture, shrunk in the browser first; null where uploads are not set up. */
  upload: Upload | null;
  /** Starts a row's background video upload; null where uploads are not set up. */
  startVideo?: StartVideo | null;
  /** Starts a Lottie or Rive file's upload for the Animation component (D972); null where uploads are not set up. */
  /** The owner's saved rows, columns and components (D46), global ones too (D98). */
  saved: SavedPart[];
  /** The saved parts changed: one saved, changed or deleted here. */
  onSaved: (parts: SavedPart[]) => void;
  /** The site's and the page's own CSS (D100), drawn on the canvas and kept inside it. */
  css?: string[];
  aside: ReactNode;
}) {
  const w = useAdminText("builder");
  const adminLang = useAdminLang();
  const partCopy = usePartCopy();
  const fw = w.frame;
  // One of two (D412): the frame's drag and drop, sidebars and screen size are shared; a page alone has its own.
  const hub = useContext(DualHubContext);
  const dualOn = dual && hub ? dual : null;
  const prefix = dualOn ? SIDE_PREFIX[dualOn.side] : "";
  // A saved part edited on the canvas (D46, D127): its content stands in for the page's rows, with every tool the page has, until it is
  // saved or left; the page's own rows are untouched meanwhile.
  const [partEdit, setPartEdit] = useState<{ part: SavedPart; rows: PageRow[]; dirty: boolean } | null>(null);
  const [partProblem, setPartProblem] = useState<string | null>(null);
  const [partSaving, startPartSave] = useTransition();
  const rows = partEdit ? partEdit.rows : pageRows;
  const onRows: Rows = partEdit
    ? (update) => {
        setPartEdit((now) => (now ? { ...now, rows: update(now.rows), dirty: true } : now));
        setPartProblem(null);
      }
    : onPageRows;
  /** A use switched to another variant of its global (D967). */
  const switchTo = (id: string, global: GlobalPart) =>
    !partEdit && onSwitchUse ? onSwitchUse(id, global) : onRows((current) => switchUse({ rows: current }, id, global).rows);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [ownDragging, setDragging] = useState<DragData | null>(null);
  // In a dual page what is held is the frame's, seen from this page: a part of the other page is one from outside, unless the other
  // canvas is this same document (D424).
  const mirrorOn = Boolean(dualOn?.mirror);
  const dragging = dualOn
    ? hub?.dragging
      ? mirrorOn
        ? hub.dragging.data
        : asSeenFrom(hub.dragging.data, hub.dragging.side, dualOn.side)
      : null
    : ownDragging;
  // The editors (Tiptap) are not in the builder's first scripts (bloat review step 2.29): their chunks are fetched once the browser is idle,
  // so a press on a heading or a text field finds them there. The same shape as `whenIdle()` in `components/lazy/lazy-view.tsx`.
  useEffect(() => {
    const run = () => {
      warmEditors();
      warmBuilderDialogs();
      warmBuilderFields();
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(run, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 1000);
    return () => clearTimeout(id);
  }, []);
  // The settings panel's words (bloat review step 2.27) are asked then too, so a press on a part finds them here.
  useEffect(() => {
    const run = () => warmLaterWords(adminLang, panelWords);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(run, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 1000);
    return () => clearTimeout(id);
  }, [adminLang, panelWords]);
  /** A copy made from the other page, or why not (D412), said on this canvas for a while. */
  const [dualNote, setDualNote] = useState<string | null>(null);
  useEffect(() => {
    if (!dualNote) return;
    const timer = setTimeout(() => setDualNote(null), 6000);
    return () => clearTimeout(timer);
  }, [dualNote]);
  /** Where a dragged row, component or block would land, to show it. */
  const [target, setTarget] = useState<{ id: string; after: boolean } | null>(null);
  /** The column last worked in, where pressing a component adds it. */
  const [lastColumn, setLastColumn] = useState<string | null>(null);
  // Opened on a part when the address names one (`openPart`): worked out from the rows alone, so the server and the browser draw the same.
  const [dialog, setDialog] = useState<Dialog | null>(() => (openPart && findPagePart(pageRows, openPart) ? displayDialog(pageRows, openPart) : null));
  // The heading or text edited where it stands (D191): one at a time; opening a component's settings ends it.
  const [inline, setInline] = useState<{ blockId: string; point: { x: number; y: number } | null; side?: DualSide } | null>(null);
  /** A saved part by id. */
  const findPart = (id: string) => parts.find((p) => p.id === id);
  /** Puts a saved part on the canvas to edit with every tool (D46, D127); the page comes back with Back or Save. */
  const editOnCanvas = (part: SavedPart) => {
    setDialog(null);
    setInline(null);
    setLastColumn(null);
    setPartProblem(null);
    setPartEdit({ part, rows: partRows(part), dirty: false });
    onPartEditing?.(true);
  };
  const leavePartEdit = () => {
    setDialog(null);
    setInline(null);
    setLastColumn(null);
    setPartProblem(null);
    setPartEdit(null);
    onPartEditing?.(false);
  };
  const savePartEdit = () => {
    if (!partEdit) return;
    const { part } = partEdit;
    const shaped = partFromRows(part, partEdit.rows);
    if (!shaped.ok) {
      setPartProblem(w.partCanvas.problems[shaped.problem]);
      return;
    }
    startPartSave(async () => {
      try {
        const result = await grid.actions.updatePart(part.id, {
          kind: part.kind,
          content: shaped.content,
          name: part.name,
          global: part.kind === "page" ? false : part.global,
          sharing: part.sharing,
        });
        if (!result.ok) {
          setPartProblem(result.problems.join(" "));
          return;
        }
        setParts(result.parts);
        leavePartEdit();
      } catch {
        setPartProblem(w.partCanvas.failed);
      }
    });
  };
  const [ownTab, setOwnTab] = useState<Tab>("components");
  // A dual page's sidebar is one for both pages (D412): its tab stays as it was when the other page is clicked.
  const tab = dualOn && hub?.tab ? hub.tab : ownTab;
  const setTab = (next: Tab) => {
    setOwnTab(next);
    hub?.onTab(next);
  };
  // Templates (D125): the lists the tab and its modal share, where the tab looks, and whether the modal is open.
  const controller = useTemplateLists(templates);
  const [source, setSource] = useState<TemplateSource>("marketplace");
  // The Browse modal, open on a kind (D127), the template being previewed and the button that opened it (which gets the focus back).
  const [browsing, setBrowsing] = useState<{ kind: KindFilter } | null>(null);
  const [preview, setPreview] = useState<{ id: string; source: TemplateSource } | null>(null);
  const [previewOpener, setPreviewOpener] = useState<HTMLElement | null>(null);
  // A page layout (D127) waiting for the person to say whether it replaces the page's rows or is added to them.
  const [layoutUse, setLayoutUse] = useState<PendingLayout | null>(null);
  // The sidebars can be folded away; each is kept per browser.
  const [leftFolded, setLeftFolded] = useFolded("left");
  // Round 27 (D700): on a phone the parts wait behind Add a part, under the page.
  const [partsOpen, setPartsOpen] = useState(false);
  const pw = w.phone;
  const [rightFolded, setRightFolded] = useFolded("right");
  // How wide each open sidebar was dragged to (D262); null is its usual share.
  const [leftWidth, setLeftWidth] = useRailWidth("left");
  const [rightWidth, setRightWidth] = useRailWidth("right");
  const panelId = useId();
  // The canvas plays the parts' motion only while asked to (D128); each switch on plays every entrance again.
  const [motionOn, setMotionOn] = useState(false);
  const [motionRun, setMotionRun] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  useStandaloneColumns(columnsRef);
  // The theme the Theme tab edits (D182): what it holds, what is saved, and the canvas drawn with it before it is saved.
  const [themeValue, setThemeValue] = useState<ThemeTabValue | null>(() => (themeTab ? themeTabValue(themeTab.settings) : null));
  const [themeSaved, setThemeSaved] = useState<ThemeTabValue | null>(themeValue);
  const themeNow = useMemo(() => (themeTab && themeValue ? withThemeTab(themeTab.settings, themeValue) : null), [themeTab, themeValue]);
  const shownRows = useMemo(() => themedRows(rows, themeValue?.elements, themeValue?.sections), [rows, themeValue]);
  const saveTheme = async (): Promise<string[] | null> => {
    if (!themeTab || !themeValue) return null;
    const result = await themeTab.save(JSON.stringify(themeValue));
    if (result.ok) setThemeSaved(themeValue);
    return result.ok ? null : result.problems;
  };
  const themeDirty = Boolean(themeValue && themeSaved && JSON.stringify(themeValue) !== JSON.stringify(themeSaved));
  const themeState = useEffectEvent(() => onThemeState?.({ dirty: themeDirty, save: saveTheme }));
  useEffect(() => {
    themeState();
  }, [themeDirty, themeValue, themeSaved]);
  // What the theme's Row says about widths, for the fields of a row (D190).
  const themeRow = themeValue?.elements.row;
  const themeRowWidths = useMemo(() => ({ width: themeRow?.width, contentWidth: themeRow?.contentWidth }), [themeRow?.width, themeRow?.contentWidth]);
  const canvasTheme = fonts.theme && themeNow ? { ...fonts.theme, css: themeCss(themeNow, "[data-theme-canvas]") } : fonts.theme;
  // Responsive editing (D179 phase 2): the size edited and the canvas at it; null is Extra large, the canvas as wide as it can be.
  const breakpoints = fonts.theme?.breakpoints ?? DEFAULT_BREAKPOINTS;
  const room = useCallback(() => canvasRef.current?.clientWidth ?? 0, []);
  const responsive = useResponsiveMode(breakpoints, room);
  // The same document on the other canvas too (D424): that canvas's own screen size, a phone's to begin with. The settings edit the
  // size of the canvas last pressed or focused (`pointed`), which is outlined.
  const mirrorRef = useRef<HTMLDivElement>(null);
  const mirrorRoom = useCallback(() => mirrorRef.current?.clientWidth ?? 0, []);
  const mirrorResponsive = useResponsiveMode(breakpoints, mirrorRoom);
  const [pointed, setPointed] = useState<DualSide>("left");
  const mirrorSlot = mirrorOn && hub ? hub.slots.canvas.right : null;
  const startPhone = useEffectEvent(() => {
    if (mirrorRef.current && !mirrorResponsive.view) mirrorResponsive.choose("sm");
  });
  useEffect(() => {
    if (mirrorSlot) startPhone();
  }, [mirrorSlot]);
  const edited = mirrorOn && pointed === "right" ? mirrorResponsive : responsive;
  const sizeEdit = useMemo<SizeEdit>(
    () => ({ size: edited.view?.size ?? "xl", active: edited.view !== null, choose: edited.choose }),
    [edited.view, edited.choose],
  );
  /** Parts hidden at the size shown: faded with an eye, or left out as on the site. */
  const [hideHidden, setHideHidden] = useState(false);
  /** Rulers, sizes and distances over the canvas (D977), and where the Checks tab shows the page's weight while it is open. */
  const [measureOn, setMeasureOn] = useState(false);
  const [weightSlot, setWeightSlot] = useState<HTMLDivElement | null>(null);
  // The parts some visitors do not see (D179 phase 4), for the legend over the canvas.
  const displayed = useMemo(() => displayedParts(rows, w), [rows, w]);
  const toggleResponsive = responsive.toggle;
  // Both canvases of a dual page show one screen size (D412): the active page says it, the other follows.
  const shownSize = responsive.view?.size ?? null;
  const tellSize = useEffectEvent((size: Size | null) => {
    // One document drawn twice keeps a size on each canvas (D424).
    if (dualOn?.active && !mirrorOn) hub?.onSize(size);
  });
  useEffect(() => {
    tellSize(shownSize);
  }, [shownSize, dualOn?.active]);
  const followSize = useEffectEvent((size: Size | null) => {
    if (!dualOn || dualOn.active || mirrorOn || size === shownSize) return;
    if (size) responsive.choose(size);
    else responsive.exit();
  });
  useEffect(() => {
    followSize(hub?.size ?? null);
  }, [hub?.size]);
  const shortcutsHere = !dualOn || dualOn.active;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!shortcutsHere || typingIn(event.target)) return;
      if (isResponsiveShortcut(event)) {
        event.preventDefault();
        toggleResponsive();
      } else if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "r" && !document.querySelector("dialog[open]")) {
        // Shift + R switches Measure (D977), before the precision tools have loaded too.
        event.preventDefault();
        setMeasureOn((on) => !on);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleResponsive, shortcutsHere]);
  // The precision tools load at the first sign they are wanted (D977): the pointer or the focus on the canvas, Measure, or Checks.
  const [toolsWanted, setToolsWanted] = useState(false);
  useEffect(() => {
    if (toolsWanted) return;
    // On the document, as the canvas's element is drawn again when its screen size changes.
    const want = (event: Event) => {
      if (canvasRef.current?.contains(event.target as Node)) setToolsWanted(true);
    };
    document.addEventListener("pointerover", want);
    document.addEventListener("focusin", want);
    return () => {
      document.removeEventListener("pointerover", want);
      document.removeEventListener("focusin", want);
    };
  }, [toolsWanted]);
  const motionSign = motionSignature(rows);
  useCanvasMotion(canvasRef, motionOn, motionSign, motionRun);
  // Motion the AI manager just added is shown at once (D128).
  const [seenRequest, setSeenRequest] = useState(motionRequest);
  if (motionRequest !== seenRequest) {
    setSeenRequest(motionRequest);
    setMotionOn(true);
    setMotionRun((n) => n + 1);
  }
  const blockCount = pageBlocks({ rows }).length;
  const blocksFull = blockCount >= BLOCKS_MAX;
  const rowsFull = rows.length >= ROWS_MAX;

  const addRow = (layout: RowLayout, index = rows.length, ready?: "window") => {
    if (rowsFull) return;
    const row = ready === "window" ? windowRow(newId) : newRow(layout, newId);
    onRows((current) => insertRow(current, row, index));
    // A window opens on its Design, waiting for its picture (D951).
    if (ready === "window") setDialog({ kind: "edit-row", rowId: row.id, columnId: null, fresh: true });
  };
  const addBlock = (type: BlockType, columnId: string | null, index = Number.MAX_SAFE_INTEGER, part?: ProductPart | SitePart | ShopPart | ThemeStorePart, rowIndex?: number) => {
    if (blocksFull) return;
    if (columnId === null && rowIndex !== undefined && rowsFull) return;
    const made = newBlock(type, newId, part);
    // A header or footer has no page of its own: its Custom fields component shows the store's (D120).
    const block: PageBlock = siteParts && made.type === "customField" ? { ...made, source: "store" } : made;
    onRows((current) => {
      if (columnId && current.some((r) => r.columns.some((c) => c.id === columnId))) {
        return insertBlock(current, columnId, block, index);
      }
      // No column chosen: a new one-column row to hold it, where it was dropped, else at the end.
      const row = newRow("1", newId);
      row.columns[0].blocks.push(block);
      return insertRow(current, row, rowIndex ?? current.length);
    });
    // A new text block opens for writing straight away.
    setDialog({ kind: "edit-block", blockId: block.id, fresh: true });
  };

  /**
   * Puts a saved part on the page: a row at `index`, a column into a row (or
   * a row of its own), a block into a column. A global one (D98) is a new
   * use of it; any other a copy, and a template's (`foreign`, D125, once made
   * ready by the server) is a copy without any global's marks, its grids
   * showing this store's products (D56).
   */
  const placeSaved = (
    saved: SavedPart,
    place: {
      index?: number;
      rowId?: string;
      columnIndex?: number;
      spot?: ColumnSpot;
      columnId?: string | null;
      blockIndex?: number;
      blockRow?: number;
      /** Nested in a column, in a Columns component of its own (D294). */
      nestIn?: { columnId: string; index: number };
    } = {},
    foreign = false,
    /** A copy made already (a part of the other page of a dual page, D412), placed as it is, and how the page takes it. */
    ready: { apply: Rows } | null = null,
  ) => {
    const apply = ready?.apply ?? onRows;
    // A page layout (D127) is placed as a whole, by asking how (`applyLayout`), never as a row, column or component.
    if (saved.kind === "page") {
      setLayoutUse({ name: saved.name, layout: saved.content, foreign });
      return;
    }
    const part = foreign ? forStore(saved) : saved;
    const global = foreign ? null : globalOf(part);
    // A saved part's custom ids come along unless the page already uses them (D48).
    const copy = <T extends PageRow | PageColumn | PageBlock>(content: T, copier: (c: T) => T): T =>
      ready ? content : global ? (newUse(global, newId()) as T) : copier(foreign ? withoutUses(part.kind, content) : content);
    if (part.kind === "row") {
      const row = copy(part.content, (c) => copyRow(c, newId, htmlIds(rows)));
      if (!rowsFull) apply((current) => insertRow(current, row, place.index ?? current.length));
    } else if (part.kind === "column") {
      const column = copy(part.content, (c) => copyColumn(c, newId, htmlIds(rows)));
      apply((current) => {
        // Nested (D294): never a column that holds a Columns component of its own, which would nest two levels.
        if (place.nestIn) {
          if (column.blocks.some((b) => b.type === "columns")) return current;
          return insertBlock(current, place.nestIn.columnId, newColumnsBlock("1", newId, [column]), place.nestIn.index);
        }
        if (place.spot) return insertColumnAt(current, place.spot, column);
        if (place.rowId) return insertColumn(current, place.rowId, column, place.columnIndex ?? Number.MAX_SAFE_INTEGER);
        return insertRow(current, { id: newId(), type: "row", layout: "1", columns: [column] }, current.length);
      });
    } else if (!blocksFull) {
      const block = copy(part.content, (c) => copyBlock(c, newId, htmlIds(rows)));
      const columnId = place.columnId === undefined ? lastColumn : place.columnId;
      apply((current) => {
        if (columnId && current.some((r) => r.columns.some((c) => c.id === columnId))) {
          return insertBlock(current, columnId, block, place.blockIndex ?? Number.MAX_SAFE_INTEGER);
        }
        const row = newRow("1", newId);
        row.columns[0].blocks.push(block);
        return insertRow(current, row, place.blockRow ?? current.length);
      });
    }
  };

  /** Puts a page layout on the page (D127) as the person chose; returns why it could not be. */
  const applyLayout = (pending: PendingLayout, mode: ApplyMode): string | null => {
    const result = applyPageLayout({ rows, css: pageCss }, pending.layout, mode, newId, pending.foreign);
    if (!result.ok) return result.problem;
    onRows(() => result.rows);
    if (result.css !== undefined) onPageCss(result.css);
    setLastColumn(null);
    setLayoutUse(null);
    setBrowsing(null);
    setPreview(null);
    return null;
  };
  // A template's copy from the server: a page layout asks how first, the rest goes on the page like a saved part (D125).
  const templateUse = useTemplateUse(templates, (part) => {
    setPreview(null);
    if (part.kind === "page") setLayoutUse({ name: part.name, layout: part.content, foreign: true });
    else placeSaved(part, {}, true);
  });
  const previewed = preview ? (controller.lists[preview.source].items.find((i) => i.id === preview.id) ?? null) : null;
  const openPreview = (item: { id: string }, from: TemplateSource, opener: HTMLElement) => {
    setPreviewOpener(opener);
    setPreview({ id: item.id, source: from });
  };
  const blankPage = isBlankPage(rows);

  const onDragMove = (move: DragMoveEvent | Move, held?: DragData) => {
    const { active, over } = move;
    const data = dataOf(over);
    const from = held ?? dataOf(active);
    // Where the indicator goes is decided in `dragTarget` (FB7); here the pointer is measured.
    const next = dragTarget(
      from,
      over ? { id: String(over.id), data } : null,
      { after: over ? below(move, over) : false, afterX: over ? below(move, over, "x") : false },
      (rowId) => columnSlotTarget(rowId, move, from?.kind === "column" ? from : null),
    );
    setTarget((current) => (current?.id === next?.id && current?.after === next?.after ? current : next));
  };

  /**
   * The indicator for a column held over a row, outside its columns (D189): on the column the pointer's place is before, or after
   * the last of its line. Nothing where it is its own place (the column moved is already there).
   */
  const columnSlotTarget = (rowId: string, move: Move, own: { columnId: string; rowId: string; line: number } | null): { id: string; after: boolean } | null => {
    const row = findHolder(rows, rowId);
    const found = row ? slotOnRow(row, move) : null;
    if (!row || !found?.anchor) return null;
    if (own && own.rowId === row.id && own.line === found.slot.line) {
      const at = locateColumn(row, own.columnId)?.index ?? -1;
      // Before it or right after it is where it already is.
      if (found.slot.index === at || found.slot.index === at + 1) return null;
    }
    // Named as the canvas the pointer is over names it: one builder may draw two (D424).
    return { id: `${move.over ? prefixOf(move.over.id) : prefix}column:${found.anchor.id}`, after: found.anchor.after };
  };

  const onDragEnd = (end: DragEndEvent, held?: DragData, fromSide?: DualSide, foreign: Foreign | null = null) => {
    const { active, over } = end;
    setDragging(null);
    setTarget(null);
    const from = held ?? dataOf(active);
    const to = dataOf(over);
    if (!from || !to || !over) return;
    const after = below(end, over);
    // From the other page of a dual page (D412): only what this kind of page may hold, and a part of that page is copied, never moved.
    // Between the two canvases of one document (D424) a drag moves, as on one page.
    const across = dualOn !== null && !mirrorOn && fromSide !== undefined && fromSide !== dualOn.side;
    let readyCopy: { part: SavedPart; apply: Rows } | null = null;
    if (across) {
      if (translate) {
        setDualNote(w.dual.translating);
        return;
      }
      // What lands: the other page's part, a new component from the sidebar, or a saved part (a layout or a new row is always plain).
      const saved = from.kind === "saved" && !foreign ? findPart(from.partId) : undefined;
      const arriving: DualPart | null = foreign
        ? foreign.part
        : from.kind === "palette-block"
          ? { kind: "block", content: newBlock(from.type, newId, from.part) }
          : saved && saved.kind !== "page"
            ? ({ kind: saved.kind, content: saved.content } as DualPart)
            : null;
      const problem = arriving ? dropProblem(dualOn.owner, dualOn.kind, arriving, dualOn.variantOf) : null;
      if (problem) {
        setDualNote(fillWords(w.dual.notCopied, { reason: problem }));
        return;
      }
      // What lands here is worked on here next: this page's sidebar and settings come up.
      dualOn.onActivate();
      if (foreign) {
        const made = copyAcross(foreign.part, foreign.source, rows, newId);
        readyCopy = {
          part: { id: FOREIGN, name: "", updatedAt: "", global: false, translations: {}, uses: 0, sharing: "private", ...made.part } as SavedPart,
          // On a saved part being edited on the canvas there are no translations to keep (D46).
          apply: partEdit ? onRows : (update) => dualOn.onCopy(update, made.translations),
        };
      }
    }
    /** A saved part by id, or the copy from the other page. */
    const partFor = (id: string) => (readyCopy && id === FOREIGN ? readyCopy.part : findPart(id));
    const placePart = (part: SavedPart, at: Parameters<typeof placeSaved>[1] = {}) => {
      placeSaved(part, at, false, readyCopy && part === readyCopy.part ? { apply: readyCopy.apply } : null);
      if (readyCopy && part === readyCopy.part) setDualNote(w.dual.copied);
    };

    // What lands where is decided in `dropOutcome` (FB7); here the pointer is measured and the outcome carried out.
    const holder = to.kind === "row" ? findHolder(rows, to.rowId) : undefined;
    const outcome = dropOutcome(rows, from, to, {
      pointer: { after, afterX: below(end, over, "x"), slot: holder ? (slotOnRow(holder, end)?.slot ?? null) : null },
      rowsFull,
      blocksFull,
      kindOfPart: (id) => partFor(id)?.kind,
    });
    switch (outcome.do) {
      case "nest-column":
        onRows((current) => nestColumn(current, outcome.columnId, outcome.into, outcome.index, newId));
        break;
      case "nest-new":
        onRows((current) => insertBlock(current, outcome.into, newColumnsBlock(outcome.layout, newId), outcome.index));
        break;
      case "place-saved": {
        const part = partFor(outcome.partId);
        if (part) placePart(part, outcome.at);
        break;
      }
      case "add-row":
        addRow(outcome.layout, outcome.index, outcome.ready);
        break;
      case "move-row":
        onRows((current) => moveRow(current, outcome.rowId, outcome.index === "end" ? current.length : outcome.index));
        break;
      case "column-row":
        onRows((current) => insertRow(current, newRow("1", newId), current.length));
        break;
      case "insert-column":
        onRows((current) => insertColumnAt(current, outcome.spot, { id: newId(), blocks: [] }));
        break;
      case "move-column":
        onRows((current) => moveColumnAt(current, outcome.columnId, outcome.spot));
        break;
      case "add-block":
        addBlock(outcome.type, outcome.columnId, outcome.index, outcome.part, outcome.rowIndex);
        break;
      case "block-row":
        onRows((current) => {
          const place = findBlock(current, outcome.blockId);
          if (!place) return current;
          const row = newRow("1", newId);
          row.columns[0].blocks.push(place.block);
          return insertRow(removeBlock(current, outcome.blockId), row, outcome.rowIndex);
        });
        break;
      case "move-block":
        onRows((current) => moveBlock(current, outcome.blockId, outcome.columnId, outcome.index));
        break;
    }
    if (outcome.lastColumn) setLastColumn(outcome.lastColumn);
  };

  const announce = (id: string | number) => {
    // In a dual page each canvas's ids carry its side (D412).
    const key = withoutSide(id);
    const row = rows.findIndex((r) => r.id === key);
    if (row >= 0) return fillWords(fw.announceRow, { n: row + 1 });
    if (key === "palette:column") return fw.announceNewColumn;
    if (key.startsWith("nest:")) return fw.announceNested;
    // A line's strip is named by its row: `line:{row}:{place}` (D187).
    const strip = /^line:(.+):(\d+)$/.exec(key);
    if (strip) {
      const at = rows.findIndex((r) => r.id === strip[1]);
      return at >= 0 ? fillWords(fw.announceNewLineIn, { n: at + 1 }) : fw.announceNewLine;
    }
    for (const [r, each] of rows.entries()) {
      const column = each.columns.findIndex((c) => `column:${c.id}` === key);
      if (column >= 0) return fillWords(fw.announceColumn, { row: r + 1, column: column + 1 });
    }
    const block = findBlock(rows, key);
    if (block) return fillWords(fw.announceBlock, { n: rows.findIndex((r) => r.id === block.rowId) + 1 });
    return fw.announcePage;
  };

  const actions: Actions = {
    translating: translate !== null,
    grid,
    onRows,
    open: (next) => {
      setInline(null);
      setDialog(next);
    },
    inline,
    onInline: (blockId, point) => setInline({ blockId, point }),
    endInline: () => setInline(null),
    onAddBlock: (type, columnId) => {
      addBlock(type, columnId);
      setLastColumn(columnId);
    },
    onColumn: setLastColumn,
    blocksFull,
    lang,
    globalName: (id) => parts.find((p) => p.id === id)?.name ?? fw.global,
    motionPreview: motionOn,
    onTest: translate === null ? onTestPart : undefined,
  };

  // In a dual page (D412) the frame asks this builder about drags over its canvas and the parts taken from it, always of the page as it is now.
  const dualMove = useEffectEvent((move: Move, from: DragData) => onDragMove(move, from));
  const dualClear = useEffectEvent(() => setTarget(null));
  const dualEnd = useEffectEvent((end: DragEndEvent, from: DragData, fromSide: DualSide, foreign: Foreign | null) => onDragEnd(end, from, fromSide, foreign));
  const dualGive = useEffectEvent((from: DragData): Foreign | null => {
    if (translate || !onPage(from) || !dualOn) return null;
    const part = findDualPart(rows, from.kind, from.kind === "row" ? from.rowId : from.kind === "column" ? from.columnId : from.blockId);
    return part ? { part, source: dualOn.source() } : null;
  });
  const dualSay = useEffectEvent((text: string) => setDualNote(text));
  const dualAnnounce = useEffectEvent((id: string) => announce(id));
  const dualSide = dualOn?.side ?? null;
  const register = hub?.register;
  useEffect(() => {
    if (!register || !dualSide) return;
    const handlers = {
      current: {
        move: (move: Move, from: DragData) => dualMove(move, from),
        clear: () => dualClear(),
        end: (end: DragEndEvent, from: DragData, fromSide: DualSide, foreign: Foreign | null) => dualEnd(end, from, fromSide, foreign),
        give: (from: DragData) => dualGive(from),
        note: (text: string) => dualSay(text),
        announce: (id: string) => dualAnnounce(id),
      },
    };
    // One document on both canvases (D424): this builder answers for the other side too.
    const offs = [register(dualSide, handlers), ...(mirrorOn ? [register(otherSide(dualSide), handlers)] : [])];
    return () => {
      for (const off of offs) off();
    };
  }, [register, dualSide, mirrorOn]);

  // What a block that takes its content from a custom field (D118) can take: the product's in a layout, the page's or article's
  // on a store's page; a header or footer has only the store's own (D120); none on Kaizen's own pages.
  const bindEntities: readonly FieldEntity[] | null =
    fieldGroups === null || grid.owner === null ? null : siteParts ? ["store"] : productParts ? ["product"] : ["page", "article"];

  // The sidebars' ids: a dual page's frame measures its own (D412).
  const ids = dualOn && hub ? hub.panelId : panelId;
  const leftPanel = (
        <div className={partsOpen ? "contents max-sm:[&>*]:order-1" : "contents max-sm:[&>*]:hidden"}>
          {leftFolded && <Rail side="left" label={fw.leftLabel} controls={`${ids}-left`} onOpen={() => setLeftFolded(false)} />}
          {translate ? (
            <TranslateNote
              translate={translate}
              id={`${ids}-left`}
              hidden={leftFolded}
              header={<FoldButton side="left" label={fw.leftLabel} controls={`${ids}-left`} onFold={() => setLeftFolded(true)} />}
            />
          ) : (
          <Sidebar
            id={`${ids}-left`}
            hidden={leftFolded}
            onFold={() => setLeftFolded(true)}
            tab={tab}
            onTab={setTab}
            onAddRow={(layout, ready) => addRow(layout, undefined, ready)}
            themeSections={themeSections && { actions: themeSections, onPlace: (part) => placeSaved(part, {}, true) }}
            onAddColumn={() => onRows((current) => addColumn(current, lastColumn, newId))}
            onAddBlock={(type, part) => addBlock(type, lastColumn, Number.MAX_SAFE_INTEGER, part)}
            productParts={productParts}
            siteParts={siteParts && siteParts.filter((part) => partFeatureOn({ type: "site", part }, grid.features))}
            features={grid.features ?? null}
            // A store's own pages can hold its search (D112); a header, footer or product layout has its own components.
            search={grid.owner !== null && !productParts && !siteParts}
            // Plans: Kaizena Flow's on its own pages (D142), a store's own on its pages (D912).
            plans={grid.plans !== null && !productParts && !siteParts}
            ownPlans={grid.ownPlans === true}
            // The theme store's components (D285) are for Kaizena Flow's own pages, a theme's page holding the theme's parts too.
            themeStoreParts={productParts || siteParts ? [] : (grid.themeStore?.parts ?? [])}
            // Custom fields (D118) are the page's or article's own: a store's pages and articles, when it has any groups.
            customFields={fieldGroups !== null && grid.owner !== null && !productParts}
            shop={shopParts}
            notes={shopParts ? notesForRoles(noteRoles) : []}
            parts={parts}
            pageType={pageType}
            onOpenSaved={(partId) => setDialog({ kind: "edit-saved", partId })}
            onUseLayout={(part) => placeSaved(part)}
            checks={checks}
            // The page's weight under the checker's findings (D977), drawn by the precision tools while the tab is shown.
            weightSlot={setWeightSlot}
            themePanel={
              themeTab && themeValue && themeSaved ? (
                <ThemePanel
                  value={themeValue}
                  saved={themeSaved}
                  settings={themeTab.settings}
                  onChange={setThemeValue}
                  onSave={saveTheme}
                  install={fonts.install}
                />
              ) : null
            }
            templates={templates && { actions: templates, controller, use: templateUse, source, onSource: setSource, onBrowse: () => setBrowsing({ kind: "all" }), onPreview: openPreview, own: templates.previewStore === null }}
            onShared={(id, sharing) => setParts(parts.map((p) => (p.id === id ? { ...p, sharing } : p)))}
            rowsFull={rowsFull}
            blocksFull={blocksFull}
          />
          )}
        </div>
  );
  // One document on both canvases (D424): a heading or text is edited where it stands on the canvas it was pressed on only.
  const canvasActions = (side: DualSide): Actions =>
    mirrorOn
      ? { ...actions, inline: inline && (inline.side ?? "left") === side ? inline : null, onInline: (blockId, point) => setInline({ blockId, point, side }) }
      : actions;
  // In a dual page (D412) a press or focus anywhere on a canvas makes it the page the sidebars and the bar act on; on one document's
  // two canvases (D424), the canvas whose screen size the settings edit.
  const pointAt = (side: DualSide) => () => {
    if (mirrorOn) setPointed(side);
    if (dualOn && !dualOn.active) dualOn.onActivate();
  };
  const outlined = dualOn ? dualOn.active && (!mirrorOn || pointed === "left") : false;
  /** The canvas itself, drawn with the site's own fonts (D59) and a store's theme (D60), as the site does. */
  const drawCanvas = (ref: RefObject<HTMLDivElement | null>, view: CanvasView | null, drawKey: string, canvasActs: Actions, startFromLayout: (() => void) | null) => (
          <div
            ref={ref}
            style={fonts.style}
            // With owners' CSS (D100), whatever it draws stays inside the canvas, even `position: fixed`.
            className={`min-w-0 ${fonts.theme ? "rounded-md bg-background text-foreground" : ""} ${css.some((c) => c.trim()) ? "[contain:paint]" : ""}`}
            {...(fonts.theme && { ...fonts.theme.attributes, ...(themeNow && themeAttributes(themeNow)), "data-theme-canvas": "" })}
            data-custom-css=""
          >
            <FontLinks families={siteFontFamilies(fonts.site)} />
            {/* The families the rows' and columns' typography uses (D179); the blocks' come with each block. */}
            <FontLinks families={pageFonts({ rows: shownRows })} />
            {canvasTheme && <style>{canvasTheme.css}</style>}
            {/* What the parts' settings say at each screen size (D179), measured against the canvas (`kz-page`), not the window. */}
            <CanvasPartStyles rows={shownRows} source={rows} breakpoints={breakpoints} hideHidden={hideHidden} />
            {/* Owners' own CSS (D100), kept inside the canvas so it never reaches the admin; its width queries follow the canvas (D179). */}
            <ScopedCss css={css} root="[data-custom-css]" container={PAGE_CONTAINER} />
            <Canvas
              view={view}
              key={drawKey}
              rows={shownRows}
              dragging={dragging}
              target={target}
              actions={canvasActs}
              onStartFromLayout={startFromLayout}
              blank={blankPage}
              measuring={measureOn && !translate}
            />
          </div>
  );
  // Its own scroll, with room at the sides for the rows' handles and tools, which reach past the canvas.
  const canvasColumn = (
          <div
            className={`flex min-w-0 flex-col gap-3 lg:-mx-3 lg:px-3 lg:pb-6 ${STANDALONE} ${dualOn ? `rounded-panel lg:pt-2 ${outlined ? "outline-2 outline-brand" : "outline-1 outline-line"}` : ""}`}
            data-dual-side={dualOn?.side}
            data-dual-active={outlined ? "" : undefined}
            onPointerDownCapture={dualOn && (mirrorOn || !dualOn.active) ? pointAt("left") : undefined}
            onFocusCapture={dualOn && (mirrorOn || !dualOn.active) ? pointAt("left") : undefined}
          >
          {dualOn?.header}
          {dualOn && (
            <p role="status" className={dualNote ? "rounded-md bg-insight-soft px-3 py-2 text-sm text-insight-text" : "sr-only"}>
              {dualNote}
            </p>
          )}
          {viewNote}
          {partEdit && (
            <PartCanvasBar
              part={partEdit.part}
              dirty={partEdit.dirty}
              saving={partSaving}
              problem={partProblem}
              onSave={savePartEdit}
              onBack={leavePartEdit}
            />
          )}
          {!translate && (
            <div className="flex flex-wrap items-start gap-3 max-sm:hidden">
              <div className="min-w-0 flex-1">
                <MotionPreviewToggle
                  on={motionOn}
                  onChange={(on) => {
                    setMotionOn(on);
                    if (on) setMotionRun((n) => n + 1);
                  }}
                  onReplay={() => setMotionRun((n) => n + 1)}
                />
              </div>
              <div role="toolbar" aria-label={fw.screenSizes} className="flex flex-wrap items-center gap-2">
                <DisplayLegend parts={displayed} onOpen={(id) => setDialog(displayDialog(rows, id))} />
                <HiddenPartsToggle hide={hideHidden} onChange={setHideHidden} />
                <ResponsiveToggle on={responsive.view !== null} onToggle={responsive.toggle} />
                <MeasureToggle on={measureOn} onChange={setMeasureOn} />
              </div>
            </div>
          )}
          {responsive.view && (
            <ResponsiveBar
              view={responsive.view}
              breakpoints={breakpoints}
              onSize={responsive.choose}
              onWidth={responsive.setWidth}
              onHeight={responsive.setHeight}
              onZoom={responsive.setZoom}
              onExit={responsive.exit}
            />
          )}
          {/* Measure, Alt's distances, the arrow keys, choosing several parts and the page's weight in Checks (D977), over the canvas edited. */}
          {!translate && (toolsWanted || measureOn || weightSlot) && (
            <PrecisionLayer
              canvas={canvasRef}
              rows={rows}
              onRows={onRows}
              size={responsive.view?.size ?? "xl"}
              zoom={responsive.view ? responsive.view.zoom / 100 : 1}
              breakpoints={breakpoints}
              measure={measureOn}
              active={shortcutsHere}
              dragging={dragging !== null}
              weightSlot={weightSlot}
              siteFonts={fonts.site}
            />
          )}
          {drawCanvas(
            canvasRef,
            responsive.view,
            // Switching the preview on starts every entrance again; off, the canvas is drawn plain.
            motionOn ? `motion-${motionRun}` : "plain",
            canvasActions("left"),
            // Where a store can browse templates, an empty page starts from a page layout (D127).
            templates && !translate ? () => setBrowsing({ kind: "page" }) : null,
          )}
          {!translate && (
            <button
              type="button"
              aria-expanded={partsOpen}
              aria-controls={`${ids}-left`}
              onClick={() => setPartsOpen((open) => !open)}
              className="flex min-h-11 items-center justify-center rounded-pill bg-ink px-4 text-sm font-medium text-canvas sm:hidden"
            >
              {partsOpen ? pw.hideParts : pw.addPart}
            </button>
          )}
          </div>
  );
  // The same document again on the other canvas (D424), at its own screen size; its motion is the first canvas's to play.
  const mirrorColumn = mirrorOn ? (
          <div
            className={`flex min-w-0 flex-col gap-3 lg:-mx-3 lg:px-3 lg:pb-6 ${STANDALONE} rounded-panel lg:pt-2 ${pointed === "right" ? "outline-2 outline-brand" : "outline-1 outline-line"}`}
            data-dual-side="right"
            data-dual-mirror=""
            data-dual-active={pointed === "right" ? "" : undefined}
            onPointerDownCapture={pointAt("right")}
            onFocusCapture={pointAt("right")}
          >
          {dualOn?.mirror?.header}
          {!translate && (
            <div role="toolbar" aria-label={fw.screenSizes} className="flex flex-wrap items-center justify-end gap-2">
              <HiddenPartsToggle hide={hideHidden} onChange={setHideHidden} />
              <ResponsiveToggle on={mirrorResponsive.view !== null} onToggle={mirrorResponsive.toggle} />
            </div>
          )}
          {mirrorResponsive.view && (
            <ResponsiveBar
              view={mirrorResponsive.view}
              breakpoints={breakpoints}
              onSize={mirrorResponsive.choose}
              onWidth={mirrorResponsive.setWidth}
              onHeight={mirrorResponsive.setHeight}
              onZoom={mirrorResponsive.setZoom}
              onExit={mirrorResponsive.exit}
            />
          )}
          {drawCanvas(mirrorRef, mirrorResponsive.view, "plain", canvasActions("right"), null)}
          </div>
  ) : null;
  const rightPanel = (
        <>
          {rightFolded && (
            <Rail side="right" label={fw.rightLabel} controls={`${ids}-right`} onOpen={() => setRightFolded(false)} className="order-first lg:order-none" />
          )}
          {/* On phones the title and settings come first. */}
          {/* Round 27 (D700): on a phone its parts join the builder's column (`contents`): the title first, the page, then the settings. */}
          <div id={`${ids}-right`} hidden={rightFolded} className={`order-first flex min-w-0 flex-col gap-6 max-sm:contents lg:order-none lg:pb-6 ${STANDALONE}`}>
            <div className="max-sm:hidden">
              <RailHeader side="right" label={fw.rightLabel} controls={`${ids}-right`} onFold={() => setRightFolded(true)} />
            </div>
            {aside}
          </div>
        </>
  );
  // A dual page (D412): this builder's canvas in its half of the frame, its sidebars there only while it is the active page.
  const canvasSlot = dualOn && hub ? hub.slots.canvas[dualOn.side] : null;
  const layout =
    dualOn && hub ? (
      <>
        {dualOn.active && hub.slots.left && createPortal(leftPanel, hub.slots.left)}
        {canvasSlot && createPortal(canvasColumn, canvasSlot)}
        {mirrorSlot && mirrorColumn && createPortal(<DndPrefix value={SIDE_PREFIX.right}>{mirrorColumn}</DndPrefix>, mirrorSlot)}
        {dualOn.active && hub.slots.right && createPortal(rightPanel, hub.slots.right)}
      </>
    ) : (
        <div
          ref={columnsRef}
          className="grid items-start gap-6 max-lg:grid-cols-[minmax(0,1fr)] lg:h-(--builder-h) lg:grid-cols-(--builder-cols) lg:items-stretch lg:gap-x-0"
          style={{ "--builder-cols": railTemplate({ folded: leftFolded, width: leftWidth }, { folded: rightFolded, width: rightWidth }) } as CSSProperties}
        >
          {leftPanel}
          <RailResizer
            side="left"
            label={fw.leftLabel}
            folded={leftFolded}
            width={leftWidth}
            onWidth={setLeftWidth}
            measure={() => measureRails(columnsRef.current, panelId, "left")}
          />
          {canvasColumn}
          <RailResizer
            side="right"
            label={fw.rightLabel}
            folded={rightFolded}
            width={rightWidth}
            onWidth={setRightWidth}
            measure={() => measureRails(columnsRef.current, panelId, "right")}
          />
          {rightPanel}
        </div>
    );
  const rest = (
      <>
        {/* In a dual page the page a drag starts on draws what is held (D412). */}
        {(!dualOn || mirrorOn || hub?.dragging?.side === dualOn.side) && (
        <DragOverlay dropAnimation={null}>
          {dragging?.kind === "palette-row" ? (
            dragging.ready ? (
              <Tile label={w.sidebar.window} preview={<WindowPreview />} lifted />
            ) : (
              <Tile label={w.layouts[dragging.layout]} preview={<LayoutPreview layout={dragging.layout} />} lifted />
            )
          ) : dragging?.kind === "palette-column" ? (
            <Tile label={w.sidebar.column} preview={<LayoutPreview layout="1" />} lifted />
          ) : dragging?.kind === "palette-block" ? (
            <Tile
              label={
                dragging.part
                  ? dragging.type === "site"
                    ? w.siteParts[dragging.part as SitePart]
                    : dragging.type === "storePart"
                      ? partCopy.part(dragging.part as ShopPart).name
                      : w.productParts[dragging.part as ProductPart]
                  : w.blockNames[dragging.type]
              }
              preview={dragging.type === "storePart" && dragging.part ? <ShopPartIcon part={dragging.part as ShopPart} /> : <BlockIcon type={dragging.type} />}
              lifted
            />
          ) : dragging?.kind === "block" ? (
            <BlockPreview block={findBlock(rows, dragging.blockId)?.block ?? null} />
          ) : dragging?.kind === "saved" ? (
            <SavedTile part={findPart(dragging.partId) ?? null} lifted />
          ) : dragging?.kind === "column" ? (
            <ColumnPreview column={rows.flatMap((r) => r.columns).find((c) => c.id === dragging.columnId) ?? null} />
          ) : null}
        </DragOverlay>
        )}

        {/* The panel's own words come when it first opens (bloat review step 2.27): the page hands only the canvas's. */}
        <LaterWords load={panelWords} open={dialog !== null} has="builderPanel">
        <Dialogs
          dialog={dialog}
          rows={rows}
          onRows={onRows}
          open={setDialog}
          onClose={() => setDialog(null)}
          parts={parts}
          onParts={(next, savedId) => {
            setParts(next);
            if (savedId) setTab("saved");
          }}
          onUse={(part) => placeSaved(part)}
          onSwitchUse={switchTo}
          onEditOnCanvas={editOnCanvas}
          upload={upload}
          startVideo={startVideo}
          grid={grid}
          fonts={fonts}
          translate={translate}
          sharing={templates !== null && templates.previewStore !== null}
          pageType={pageType}
        />
        </LaterWords>
        {templates && (
          <>
            <TemplatesModal
              controller={controller}
              use={templateUse}
              source={source}
              onSource={setSource}
              own={templates.previewStore === null}
              open={browsing !== null}
              kind={browsing?.kind}
              onClose={() => setBrowsing(null)}
              onPreview={openPreview}
              pageType={pageType}
              rowsFull={rowsFull}
              blocksFull={blocksFull}
            />
            <TemplatePreviewDialog
              item={previewed}
              href={previewed ? (templates.previewBase ? `${templates.previewBase}/${previewed.id}/preview` : templatePreviewPath(templates.previewStore, previewed.id)) : null}
              returnFocus={previewOpener}
              reason={previewed ? blockedReason(previewed, { pageType, rowsFull, blocksFull }, w.templates) : null}
              switching={previewed ? controller.busy.has(previewed.id) : false}
              using={previewed ? templateUse.using === previewed.id : false}
              usingAny={templateUse.using !== null}
              problems={previewed ? [...(controller.problems[previewed.id] ?? []), ...(templateUse.issues[previewed.id] ?? [])] : []}
              onToggleActive={() => preview && previewed && controller.setActive(preview.source, previewed.id, !previewed.active)}
              own={templates.previewStore === null}
              onUse={() => previewed && templateUse.run(previewed)}
              onClose={() => setPreview(null)}
            />
          </>
        )}
        <ApplyLayoutDialog
          pending={layoutUse}
          rows={rows}
          pageCss={pageCss}
          pageType={pageType}
          pageSaved={grid.pageId !== null}
          onApply={applyLayout}
          onClose={() => setLayoutUse(null)}
        />
      </>
  );

  return (
    <SizeEditContext value={sizeEdit}>
    <FieldGroupsContext value={fieldGroups}>
    <BindEntitiesContext value={bindEntities}>
    <ThemeRowWidths value={themeRowWidths}>
    <ThemeSections value={themeValue?.sections}>
      {dualOn ? (
        <DndPrefix value={prefix}>
          {layout}
          {rest}
        </DndPrefix>
      ) : (
      <DndContext
        id="page-builder"
        sensors={sensors}
        collisionDetection={collision}
        // Measured as the drag goes, not once at its start: the strips shown while dragging (a new line, nesting) move what is below them.
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={({ active }) => setDragging(dataOf(active))}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setDragging(null);
          setTarget(null);
        }}
        accessibility={{
          announcements: {
            onDragStart: ({ active }) => fillWords(fw.pickedUp, { what: announce(active.id) }),
            onDragOver: ({ over }) => (over ? fillWords(fw.over, { what: announce(over.id) }) : undefined),
            onDragEnd: ({ over }) => (over ? fillWords(fw.droppedAt, { what: announce(over.id) }) : fw.dropped),
            onDragCancel: () => fw.cancelled,
          },
          screenReaderInstructions: {
            draggable: fw.instructions,
          },
        }}
      >
        {layout}
        {rest}
      </DndContext>
      )}
    </ThemeSections>
    </ThemeRowWidths>
    </BindEntitiesContext>
    </FieldGroupsContext>
    </SizeEditContext>
  );
}

// ---------------------------------------------------------------------------
// The left sidebar
// ---------------------------------------------------------------------------

const TABS = [{ key: "components" }, { key: "rows" }, { key: "saved" }] as const;
/** Only where a store can share and use templates (D125). */
const TEMPLATES_TAB = { key: "templates" } as const;
/** Where the page checker's findings are (wave 1, 1e): a tab of its own, with how many there are in its label. */
const CHECKS_TAB = { key: "checks" } as const;
type Tab = (typeof TABS)[number]["key"] | typeof TEMPLATES_TAB.key | typeof CHECKS_TAB.key;

/** What the Templates tab needs (D125); on Kaizen's own pages, Kaizen's own templates only (D236, `own`). */
type TemplatesInSidebar = {
  actions: TemplateActions;
  controller: TemplateController;
  /** Using a template: fetching its copy and what it said (D127). */
  use: TemplateUse;
  source: TemplateSource;
  onSource: (source: TemplateSource) => void;
  onBrowse: () => void;
  /** Opens a template's preview; `opener` gets the focus back when it closes. */
  onPreview: (item: TemplateItem, source: TemplateSource, opener: HTMLElement) => void;
  /** Kaizen's own builder (D236): one source, its own templates, always on. */
  own: boolean;
};

function Sidebar({
  id: panelId,
  hidden,
  onFold,
  tab,
  onTab: setTab,
  onAddRow,
  themeSections,
  onAddColumn,
  onAddBlock,
  productParts,
  siteParts,
  search,
  plans,
  ownPlans,
  themeStoreParts,
  customFields,
  shop,
  notes,
  features,
  parts,
  pageType,
  onOpenSaved,
  onUseLayout,
  templates,
  checks,
  weightSlot,
  themePanel,
  onShared,
  rowsFull,
  blocksFull,
}: {
  id: string;
  /** The Checks tab (wave 1, 1e), or null. */
  checks: { count: number; panel: ReactNode } | null;
  /** Where the precision tools draw the page's weight, there only while Checks is shown (D977). */
  weightSlot: (element: HTMLDivElement | null) => void;
  /** The Theme tab beside Building blocks (D182): the store's theme settings for rows, text and buttons; null where there is none (Kaizen's own pages). */
  themePanel: ReactNode | null;
  /** Folded away, leaving a rail (D125). */
  hidden: boolean;
  onFold: () => void;
  tab: Tab;
  onTab: (tab: Tab) => void;
  onAddRow: (layout: RowLayout, ready?: "window") => void;
  /** The live theme's sections for the Rows tab (D272) and how a section made ready is placed; null where the page takes none. */
  themeSections: { actions: ThemeSectionActions; onPlace: (part: SavedPart) => void } | null;
  /** Adds an empty column beside the one last pointed at, or last in the page (D187). */
  onAddColumn: () => void;
  onAddBlock: (type: BlockType, part?: ProductPart | SitePart | ShopPart | ThemeStorePart) => void;
  productParts: boolean;
  /** A header or footer (D80): the site parts its owner has. */
  siteParts: SitePart[] | null;
  /** The store's search can be added (D112). */
  search: boolean;
  /** The Plans component can be added (D142, D912). */
  plans: boolean;
  /** It shows the store's own plans (D912): Kaizena Flow's own parts (extensions, the domain search) are not offered. */
  ownPlans: boolean;
  /** The theme store's components that can be added (D285); none on a store's pages and Kaizena Flow's articles, header and footer. */
  themeStoreParts: readonly ThemeStorePart[];
  /** The page's own custom fields can be added (D118). */
  customFields: boolean;
  /** The store's working pages' components can be added (D113). */
  shop: boolean;
  /** The basket's notes that can be added (D558): those that draw on the roles the page is chosen for. */
  notes: readonly StoreNote[];
  /** The store's features as kept (D178): parts of a feature that is off are not offered. Null offers every part. */
  features: readonly string[] | null;
  parts: SavedPart[];
  /** The kind of page being edited (D127). */
  pageType: PageType;
  onOpenSaved: (partId: string) => void;
  /** Uses a saved page layout on the page. */
  onUseLayout: (part: Extract<SavedPart, { kind: "page" }>) => void;
  /** Where a store's parts can be shared and its templates used (D125); null on Kaizen's own pages. */
  templates: TemplatesInSidebar | null;
  /** One of the saved parts was shared differently. */
  onShared: (id: string, sharing: PartSharing) => void;
  rowsFull: boolean;
  blocksFull: boolean;
}) {
  const w = useAdminText("builder");
  const partCopy = usePartCopy();
  const fw = w.frame;
  const sw = w.sidebar;
  const id = useId();
  // The shop's components the store's features let it use (D178): a section with none is not drawn, and a component behind no feature
  // (the Cookies page) is in More, as a website needs it as much as a shop.
  const offered = (part: ShopPart) => partFeatureOn({ type: "storePart", part }, features);
  const shopPages = STORE_PART_KEYS.filter((part) => "feature" in STORE_PARTS[part] && offered(part));
  const siteWideParts = STORE_PART_KEYS.filter((part) => !("feature" in STORE_PARTS[part]) && offered(part));
  const noteKeys = notes.filter(offered);
  const pieceGroups = PIECE_GROUPS.map((group) => ({ ...group, pieces: piecesOf(group.route).filter(offered) })).filter((group) => group.pieces.length > 0);
  // The sidebar shows the building blocks or, where the store has a theme to edit here, the theme (D182).
  const [mode, setMode] = useState<"blocks" | "theme">("blocks");
  const showing = themePanel ? mode : "blocks";
  const tabs = [...TABS, ...(templates ? [TEMPLATES_TAB] : []), ...(checks ? [CHECKS_TAB] : [])];
  const select = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length].key;
    setTab(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <aside
      id={panelId}
      hidden={hidden}
      aria-label={sw.buildingBlocks}
      className={`flex min-w-0 flex-col rounded-lg border border-border bg-background ${STANDALONE}`}
    >
      <div className="border-b border-border px-4 py-1.5">
        {themePanel ? (
          <RailTabsHeader
            side="left"
            label={fw.leftLabel}
            controls={panelId}
            onFold={onFold}
            tabs={[
              { key: "blocks", label: sw.buildingBlocks, panel: `${id}-blocks` },
              { key: "theme", label: sw.theme, panel: `${id}-theme` },
            ]}
            value={showing}
            onChange={setMode}
          />
        ) : (
          <RailHeader side="left" label={fw.leftLabel} controls={panelId} onFold={onFold} />
        )}
      </div>
      {themePanel && (
        <div id={`${id}-theme`} role="tabpanel" hidden={showing !== "theme"} className="flex flex-col gap-4 p-4">
          {themePanel}
        </div>
      )}
      <div id={`${id}-blocks`} role={themePanel ? "tabpanel" : undefined} hidden={showing !== "blocks"} className="flex flex-col">
      <div role="tablist" aria-label={sw.buildingBlocks} className={`grid border-b border-border ${tabs.length >= 5 ? "grid-cols-5" : tabs.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
        {tabs.map((t, index) => (
          <button
            key={t.key}
            id={`${id}-${t.key}`}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            aria-controls={`${id}-${t.key}-panel`}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => setTab(t.key)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") select(index + 1);
              if (event.key === "ArrowLeft") select(index - 1);
            }}
            className="min-h-11 truncate border-b-2 border-transparent px-1 text-xs font-medium text-muted aria-selected:border-foreground aria-selected:text-foreground"
          >
            {t.key === "checks" && checks && checks.count > 0 ? `${sw.tabs[t.key]} (${checks.count})` : sw.tabs[t.key]}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.key}
          id={`${id}-${t.key}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${t.key}`}
          hidden={tab !== t.key}
          className="flex flex-col gap-3 p-4"
        >
          {t.key === "components" && (
            <>
              <p className="text-xs text-muted">
                {sw.componentsHint}
              </p>
              {productParts && (
                <>
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.theProduct}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {PRODUCT_PART_KEYS.filter((part) => partFeatureOn({ type: "product", part }, features)).map((part) => (
                      <PaletteTile
                        key={part}
                        id={`palette:product:${part}`}
                        data={{ kind: "palette-block", type: "product", part }}
                        label={w.productParts[part]}
                        preview={<BlockIcon type="product" />}
                        onAdd={() => onAddBlock("product", part)}
                        disabled={blocksFull}
                      />
                    ))}
                  </div>
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.aroundIt}</h3>
                </>
              )}
              {siteParts && (
                <>
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.theSite}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {siteParts.map((part) => (
                      <PaletteTile
                        key={part}
                        id={`palette:site:${part}`}
                        data={{ kind: "palette-block", type: "site", part }}
                        label={w.siteParts[part]}
                        preview={<BlockIcon type="site" />}
                        onAdd={() => onAddBlock("site", part)}
                        disabled={blocksFull}
                      />
                    ))}
                  </div>
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.more}</h3>
                </>
              )}
              {shop && shopPages.length > 0 && (
                <>
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.shopPages}</h3>
                  <p className="text-xs text-muted">{sw.shopPagesHint}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {shopPages.map((part) => (
                      <PaletteTile
                        key={part}
                        id={`palette:shop:${part}`}
                        data={{ kind: "palette-block", type: "storePart", part }}
                        label={partCopy.part(part).name}
                        preview={<ShopPartIcon part={part} />}
                        onAdd={() => onAddBlock("storePart", part)}
                        disabled={blocksFull}
                      />
                    ))}
                  </div>
                </>
              )}
              {noteKeys.length > 0 && (
                <div className="flex flex-col gap-3" data-palette-notes="">
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.basketNotes}</h3>
                  <p className="text-xs text-muted">{sw.basketNotesHint}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {noteKeys.map((part) => (
                      <PaletteTile
                        key={part}
                        id={`palette:shop:${part}`}
                        data={{ kind: "palette-block", type: "storePart", part }}
                        label={partCopy.part(part).name}
                        preview={<ShopPartIcon part={part} />}
                        onAdd={() => onAddBlock("storePart", part)}
                        disabled={blocksFull}
                      />
                    ))}
                  </div>
                </div>
              )}
              {shop &&
                pieceGroups.map((group) => (
                  <div key={group.route} className="flex flex-col gap-3">
                    <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{partCopy.group(group).name}</h3>
                    <p className="text-xs text-muted">{partCopy.group(group).hint}</p>
                    <div className="grid grid-cols-2 gap-3">
                      {group.pieces.map((part) => (
                        <PaletteTile
                          key={part}
                          id={`palette:shop:${part}`}
                          data={{ kind: "palette-block", type: "storePart", part }}
                          label={partCopy.part(part).name}
                          preview={<ShopPartIcon part={part} />}
                          onAdd={() => onAddBlock("storePart", part)}
                          disabled={blocksFull}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              {themeStoreParts.length > 0 && (
                <>
                  <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.themeStore}</h3>
                  <p className="text-xs text-muted">
                    {themeStoreParts.length > 1
                      ? sw.themeStoreParts
                      : sw.themeStoreList}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {themeStoreParts.map((part) => (
                      <PaletteTile
                        key={part}
                        id={`palette:theme-store:${part}`}
                        data={{ kind: "palette-block", type: "themeStore", part }}
                        label={THEME_STORE_PART_COPY[part].name}
                        preview={<BlockIcon type="themeStore" />}
                        onAdd={() => onAddBlock("themeStore", part)}
                        disabled={blocksFull}
                      />
                    ))}
                  </div>
                </>
              )}
              {((shop && (shopPages.length > 0 || pieceGroups.length > 0)) || themeStoreParts.length > 0) && (
                <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.more}</h3>
              )}
              <div className="grid grid-cols-2 gap-3">
                {[...BLOCK_TYPES, ...(search && partFeatureOn({ type: "search" }, features) ? (["search"] as const) : []), ...(search && (pageType === "page" || pageType === "article") && partFeatureOn({ type: "advent" }, features) ? (["advent"] as const) : []), ...(plans ? (ownPlans ? (["plans"] as const) : (["plans", "extensions", "domainSearch"] as const)) : []), ...(customFields ? (["customField", "fieldLoop"] as const) : [])].map((type) => (
                  <PaletteTile
                    key={type}
                    id={`palette:block:${type}`}
                    data={{ kind: "palette-block", type }}
                    label={w.blockNames[type]}
                    preview={<BlockIcon type={type} />}
                    onAdd={() => onAddBlock(type)}
                    disabled={blocksFull}
                  />
                ))}
                {/* A shop component behind no feature (the Cookies page) belongs to a website as much as to a shop. */}
                {shop &&
                  siteWideParts.map((part) => (
                    <PaletteTile
                      key={part}
                      id={`palette:shop:${part}`}
                      data={{ kind: "palette-block", type: "storePart", part }}
                      label={partCopy.part(part).name}
                      preview={<ShopPartIcon part={part} />}
                      onAdd={() => onAddBlock("storePart", part)}
                      disabled={blocksFull}
                    />
                  ))}
              </div>
            </>
          )}
          {t.key === "rows" && (
            <>
              <p className="text-xs text-muted">
                {sw.rowsHint}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {ROW_LAYOUT_KEYS.map((layout) => (
                  <PaletteTile
                    key={layout}
                    id={`palette:row:${layout}`}
                    data={{ kind: "palette-row", layout }}
                    label={w.layouts[layout]}
                    preview={<LayoutPreview layout={layout} />}
                    onAdd={() => onAddRow(layout)}
                    disabled={rowsFull}
                  />
                ))}
              </div>
              <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.column}</h3>
              <p className="text-xs text-muted">{sw.columnHint}</p>
              <div className="grid grid-cols-2 gap-3">
                <PaletteTile id="palette:column" data={{ kind: "palette-column" }} label={sw.column} preview={<LayoutPreview layout="1" />} onAdd={onAddColumn} disabled={false} />
              </div>
              {/* A ready-made row (D951): the window advertising pages show, a picture the page scrolls over. */}
              <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{sw.readyRows}</h3>
              <p className="text-xs text-muted">{sw.windowHint}</p>
              <div className="grid grid-cols-2 gap-3">
                <PaletteTile
                  id="palette:row:window"
                  data={{ kind: "palette-row", layout: "1", ready: "window" }}
                  label={sw.window}
                  preview={<WindowPreview />}
                  onAdd={() => onAddRow("1", "window")}
                  disabled={rowsFull}
                />
              </div>
              {themeSections && (
                <ThemeSectionsList actions={themeSections.actions} shown={tab === "rows" && !hidden} onPlace={themeSections.onPlace} disabled={rowsFull} />
              )}
            </>
          )}
          {t.key === "saved" && (
            <SavedList
              parts={parts}
              pageType={pageType}
              onOpen={onOpenSaved}
              onUseLayout={onUseLayout}
              sharing={templates && { setSharing: templates.actions.setSharing, onChanged: onShared }}
            />
          )}
          {t.key === "checks" && checks && checks.panel}
          {t.key === "checks" && tab === "checks" && <div ref={weightSlot} />}
          {t.key === "templates" && templates && (
            <TemplatesTab
              controller={templates.controller}
              use={templates.use}
              source={templates.source}
              onSource={templates.onSource}
              shown={tab === "templates" && !hidden}
              onBrowse={templates.onBrowse}
              onPreview={templates.onPreview}
              own={templates.own}
              pageType={pageType}
              rowsFull={rowsFull}
              blocksFull={blocksFull}
            />
          )}
        </div>
      ))}
      </div>
    </aside>
  );
}

/**
 * A tile to drag onto the page, with its own small Add button. A click on the tile adds nothing (only a drag does); the Add button in its
 * corner adds it where the selection is, for anyone who cannot or would rather not drag (WCAG 2.2 2.5.7) and from the keyboard.
 */
function PaletteTile({
  id,
  data,
  label,
  preview,
  onAdd,
  disabled,
}: {
  id: string;
  data: DragData;
  label: string;
  preview: ReactNode;
  onAdd: () => void;
  disabled: boolean;
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, data, disabled });
  const sw = useAdminText("builder").saved;
  return (
    <div className={`relative ${disabled ? "opacity-40" : ""} ${isDragging ? "opacity-40" : ""}`}>
      {/* The tile itself is for the pointer to drag: the Add button beside it is what assistive technology and the keyboard use. */}
      <div
        ref={setNodeRef}
        aria-hidden
        data-palette-tile
        onPointerDown={disabled ? undefined : (listeners?.onPointerDown as PointerEventHandler<HTMLDivElement> | undefined)}
        className="touch-none text-left"
      >
        <Tile label={label} preview={preview} />
      </div>
      <button
        type="button"
        onClick={onAdd}
        disabled={disabled}
        aria-label={fillWords(sw.add, { label: label.toLowerCase() })}
        className="absolute top-0.5 right-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-sm leading-none text-muted shadow-sm hover:text-foreground focus-visible:text-foreground"
      >
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}

function Tile({ label, preview, lifted = false }: { label: string; preview: ReactNode; lifted?: boolean }) {
  return (
    <span
      className={`flex cursor-grab flex-col gap-2 rounded-md p-1 hover:bg-surface ${lifted ? "w-36 bg-background shadow-xl" : ""}`}
    >
      {preview}
      <span className="text-xs">{label}</span>
    </span>
  );
}

/**
 * Saved page layouts (D127), rows, columns and components (D46), by kind. Drag a row, column or component onto the page
 * to use a copy; press one to change it (or add it from there). A page layout is used whole, by asking how.
 */
function SavedList({
  parts,
  pageType,
  onOpen,
  onUseLayout,
  sharing,
}: {
  parts: SavedPart[];
  pageType: PageType;
  onOpen: (partId: string) => void;
  onUseLayout: (part: Extract<SavedPart, { kind: "page" }>) => void;
  /** Where parts can be shared (D125): each shows who can use it and lets the store change that. */
  sharing: { setSharing: TemplateActions["setSharing"]; onChanged: (id: string, sharing: PartSharing) => void } | null;
}) {
  const w = useAdminText("builder");
  if (parts.length === 0) {
    return <p className="text-xs text-muted">{w.saved.none}</p>;
  }
  return (
    <>
      <p className="text-xs text-muted">{w.saved.hint}</p>
      {(["page", "row", "column", "block"] as const).map((kind) => {
        const own = parts.filter((p) => p.kind === kind);
        if (own.length === 0) return null;
        return (
          <section key={kind} aria-label={w.savedKinds[kind].many} className="flex flex-col gap-2">
            <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{w.savedKinds[kind].many}</h3>
            <ul className="flex flex-col gap-1">
              {own.map((part) => (
                <li key={part.id} className="flex flex-col gap-1">
                  {part.kind === "page" ? (
                    <SavedLayoutItem
                      part={part}
                      reason={blockedReason({ kind: "page", pageType: part.content.pageType }, { pageType, rowsFull: false, blocksFull: false }, w.templates)}
                      onManage={() => onOpen(part.id)}
                      onUse={() => onUseLayout(part)}
                      showSharing={sharing !== null}
                    />
                  ) : (
                    <SavedItem part={part} onOpen={() => onOpen(part.id)} showSharing={sharing !== null} />
                  )}
                  {sharing && <SharingSelect part={part} setSharing={sharing.setSharing} onChanged={sharing.onChanged} />}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** A saved page layout (D127): not dragged, but used whole with a button; pressing its name manages it. */
function SavedLayoutItem({
  part,
  reason,
  onManage,
  onUse,
  showSharing,
}: {
  part: Extract<SavedPart, { kind: "page" }>;
  reason: string | null;
  onManage: () => void;
  onUse: () => void;
  showSharing: boolean;
}) {
  const reasonId = useId();
  const sw = useAdminText("builder").saved;
  const rows = part.content.rows.length;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-2">
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex h-9 w-12 shrink-0 flex-col gap-0.5">
          <span className="h-2 rounded-sm bg-foreground/75" />
          <span className="flex-1 rounded-sm bg-foreground/40" />
          <span className="h-2 rounded-sm bg-foreground/75" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm">{part.name}</span>
          <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
            {countWords(rows, sw.rows)}
            <PageTypeBadge item={{ kind: "page", pageType: part.content.pageType }} warn={reason !== null} />
            {showSharing && part.sharing !== "private" && <SharingBadge sharing={part.sharing} />}
          </span>
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={onUse}
          disabled={reason !== null}
          aria-label={fillWords(sw.useLayout, { name: part.name })}
          aria-describedby={reason ? reasonId : undefined}
          title={reason ?? undefined}
          className="min-h-9 rounded-md border border-border px-3 text-xs font-medium hover:bg-surface disabled:opacity-50"
        >
          {sw.use}
        </button>
        <button
          type="button"
          onClick={onManage}
          aria-label={fillWords(sw.manageLayout, { name: part.name })}
          className="min-h-9 rounded-md border border-border px-3 text-xs hover:bg-surface"
        >
          {sw.manage}
        </button>
      </div>
      {reason && (
        <p id={reasonId} className="text-xs text-muted">
          {reason}
        </p>
      )}
    </div>
  );
}

/**
 * A template's copy made fit for a store's page (D56, D125): its content
 * grids show the store's own products and drop the categories and tags of
 * whoever it came from, which are not the store's.
 */
function forStore(part: PlainPart): PlainPart {
  const block = (b: PageBlock): PageBlock =>
    b.type === "contentGrid"
      ? { ...b, source: ownProducts(b.source), categories: [], tags: [] }
      : b;
  const column = (c: PageColumn): PageColumn => ({ ...c, blocks: c.blocks.map(block) });
  if (part.kind === "block") return { ...part, content: block(part.content) };
  if (part.kind === "column") return { ...part, content: column(part.content) };
  return { ...part, content: { ...part.content, columns: part.content.columns.map(column) } };
}

/** A saved row, column or component: the pointer drags it onto the page; pressing it (mouse or keyboard) opens it. */
function SavedItem({ part, onOpen, showSharing = false }: { part: PlainPart; onOpen: () => void; showSharing?: boolean }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `saved:${part.id}`,
    data: { kind: "saved", partId: part.id, part: part.kind } satisfies DragData,
  });
  const w = useAdminText("builder");
  return (
    <button
      ref={setNodeRef}
      type="button"
      onPointerDown={listeners?.onPointerDown as PointerEventHandler<HTMLButtonElement> | undefined}
      onClick={onOpen}
      aria-label={fillWords(part.global ? w.saved.openGlobal : w.saved.open, { name: part.name, kind: w.savedKinds[part.kind].one.toLowerCase() })}
      className={`w-full touch-none text-left ${isDragging ? "opacity-40" : ""}`}
    >
      <SavedTile part={part} showSharing={showSharing} />
    </button>
  );
}

function SavedTile({ part, lifted = false, showSharing = false }: { part: SavedPart | null; lifted?: boolean; showSharing?: boolean }) {
  const w = useAdminText("builder");
  if (!part || part.kind === "page") return null;
  return (
    <span
      className={`flex cursor-grab items-center gap-3 rounded-md border border-border p-2 hover:bg-surface ${
        lifted ? "w-56 bg-background shadow-xl" : ""
      }`}
    >
      <span className="w-12 shrink-0">
        {part.kind === "row" ? (
          <LayoutPreview layout={part.content.layout} />
        ) : part.kind === "column" ? (
          <span aria-hidden className="flex h-9 justify-center">
            <span className="w-4 rounded-sm bg-foreground/75" />
          </span>
        ) : (
          <BlockIcon type={part.content.type} />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm">{part.name}</span>
        <span className="text-xs text-muted">
          {w.savedKinds[part.kind].one}
          {part.global && <span className="font-medium text-violet-700 dark:text-violet-300"> · {w.frame.global}</span>}
          {showSharing && part.sharing !== "private" && (
            <>
              {" "}
              <SharingBadge sharing={part.sharing} />
            </>
          )}
        </span>
      </span>
    </span>
  );
}

/** A block on its way to another place: its kind and the start of its text. */
function BlockPreview({ block }: { block: PageBlock | null }) {
  const w = useAdminText("builder");
  if (!block) return null;
  const text = (blockText(block) || (block.type === "button" ? inlinePlain(block.label) : "")).replace(/\s+/g, " ").trim();
  return (
    <div className="w-64 rounded-md border border-foreground bg-background p-3 shadow-xl">
      <p className="text-xs text-muted">{w.blockNames[block.type]}</p>
      <p className="truncate text-sm">{text || w.saved.empty}</p>
    </div>
  );
}

/** A column on its way to another place: how many blocks it takes, and the start of its text. */
function ColumnPreview({ column }: { column: PageColumn | null }) {
  const w = useAdminText("builder");
  if (!column) return null;
  const text = column.blocks.map(blockText).join(" ").replace(/\s+/g, " ").trim();
  const count = column.blocks.length;
  return (
    <div className="w-64 rounded-md border-2 border-dashed border-blue-600 bg-background p-3 shadow-xl">
      <p className="text-xs text-muted">
        {w.sidebar.column} · {countWords(count, w.saved.components)}
      </p>
      <p className="truncate text-sm">{text || w.saved.empty}</p>
    </div>
  );
}

/**
 * The page as the site shows it (the same markup and spacing as
 * `PageArticle`). Rows get 16 px of room around them and columns 8 px above
 * and below, taken back by negative margins, so each can be pointed at
 * outside what it holds.
 */
function Canvas({
  view = null,
  rows,
  dragging,
  target,
  actions,
  onStartFromLayout,
  blank,
  measuring = false,
}: {
  /** Responsive mode (D179): the page at this width and height, zoomed; null is as wide as the canvas is. */
  view?: CanvasView | null;
  rows: PageRow[];
  dragging: DragData | null;
  target: { id: string; after: boolean } | null;
  actions: Actions;
  /** Opens the page layouts to start from (D127), where a store has templates; null elsewhere. */
  onStartFromLayout: (() => void) | null;
  /** Nothing is written on the page yet. */
  blank: boolean;
  /** Measure is on (D977): the page moves down to give its ruler a lane of its own above the first row's tools. */
  measuring?: boolean;
}) {
  const w = useAdminText("builder");
  // Two canvases share one drag and drop in a dual page (D412): each one's ids carry its side.
  const p = useContext(DndPrefix);
  const headingId = `${p}content-heading`;
  // The rows under the page's lock line (D974), which their tags mark.
  const locked = useMemo(() => lockedRowIds(rows), [rows]);
  // The screen's width a size that scales with it reads (D970, `fluidSize()`): the canvas's, so it slides as the canvas narrows. In
  // pixels, not `1cqi`, which a part inside a container of its own (a story, a pinned or a sideways row) would read as that one's.
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const page = pageRef.current;
    if (!page || view) return;
    const read = () => page.style.setProperty("--kz-vw", `${page.clientWidth / 100}px`);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(page);
    return () => observer.disconnect();
  }, [view]);
  const section = (
    <section
      aria-labelledby={headingId}
      data-builder-dragging={dragging ? "" : undefined}
      data-builder-size={view?.size}
      // Links in the text are for visitors; in the editor they do nothing.
      onClickCapture={(event) => {
        if ((event.target as Element).closest("a")) event.preventDefault();
      }}
      className={`rounded-lg border border-border bg-background px-6 pt-10 pb-8 ${view ? "mx-auto w-max" : "min-w-0"}`}
      // At a size the page is that wide and the section that much zoomed, so the part rules' container queries see that width. While
      // Measure is on, 80 px above the page instead of 40: the first row's tools reach 44 px above it, and the ruler (`RULER_TOP` in
      // builder-precision.tsx) and its screen marks sit above them. Only the top: the page keeps its width, so what is measured does not change.
      style={view || measuring ? { ...(view && { zoom: view.zoom / 100, minHeight: view.height }), ...(measuring && { paddingTop: 80 }) } : undefined}
    >
      <h2 id={headingId} className="sr-only">
        {w.canvas.content}
      </h2>
      {/* The page's container (D179): the part rules' sizes are its width. The precision tools draw over it (D977, `data-builder-page`). */}
      <div
        ref={pageRef}
        data-builder-page=""
        className={`${PAGE_CONTAINER} relative flex flex-col gap-8`}
        style={{ containerType: "inline-size", containerName: PAGE_CONTAINER, ...(view && { width: view.width, ...screenWidth(view.width) }) }}
      >
        <SortableContext items={rows.map((r) => p + r.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-8">
            {rows.map((row, index) => (
              <RowItem
                key={row.id}
                row={row}
                name={fillWords(w.tools.row, { n: index + 1 })}
                locked={locked.has(row.id)}
                first={index === 0}
                meets={meetsAbove(rows[index - 1], row)}
                line={target?.id === p + row.id && dragging?.kind !== "row" ? (target.after ? "after" : "before") : null}
                dragging={dragging}
                target={target}
                actions={actions}
              />
            ))}
          </ol>
        </SortableContext>
        <CanvasEnd empty={rows.length === 0} active={movesRows(dragging) || movesBlock(dragging)} onStartFromLayout={onStartFromLayout} />
        {blank && rows.length > 0 && onStartFromLayout && <StartFromLayout onStart={onStartFromLayout} />}
      </div>
    </section>
  );
  if (!view) return section;
  // A device's screen: the page scrolls inside it, as on the device, and the frame scrolls sideways when the size is wider than the room.
  return (
    <div
      data-builder-frame=""
      className="overflow-auto rounded-lg border border-border bg-surface p-3"
      style={{ height: Math.round((view.height * view.zoom) / 100) + 26 }}
    >
      {section}
    </div>
  );
}

/** Below the last row: where a row dropped goes last, and what an empty page says. */
/** The canvas's part stylesheet (D179): container queries against the canvas, worked out again only when the rows change. */
/**
 * A column of the builder that scrolls on its own on a computer, never handing its scroll on to the page. Positioned, so what lies
 * absolutely inside it (a field's label for screen readers) is held by its scroll too and never makes the page itself scroll.
 */
const STANDALONE = "lg:relative lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain";

/** A dual page's two canvases' width together (D424), as its grid draws them; null where they are not side by side. */
function canvasesWidth(grid: HTMLElement | null): number | null {
  if (!grid) return null;
  const tracks = getComputedStyle(grid).gridTemplateColumns.split(" ").map((track) => Number.parseFloat(track));
  if (!tracks.every(Number.isFinite)) return null;
  // The left sidebar, a gap, a canvas, the edge between them, a canvas, a gap, the right sidebar; with no document open, the halves alone.
  return tracks.length === 7 ? tracks[2] + tracks[4] : tracks.length === 3 ? tracks[0] + tracks[2] : null;
}

/**
 * What dragging a sidebar's edge needs to know (D262): its width now, the other side's (folded or open), and the room the three
 * columns share (the builder's width less the two gaps between them). Null where the columns are not side by side.
 */
function measureRails(columns: HTMLElement | null, panelId: string, side: RailSide): { own: number; other: number; total: number } | null {
  if (!columns) return null;
  const widthOf = (which: RailSide) => {
    const open = document.getElementById(`${panelId}-${which}`);
    if (open && !open.hidden) return open.getBoundingClientRect().width;
    // Folded: its narrow rail, the column before or after the canvas.
    return 44;
  };
  const gap = parseFloat(getComputedStyle(columns).fontSize) * 1.5;
  return { own: widthOf(side), other: widthOf(side === "left" ? "right" : "left"), total: columns.getBoundingClientRect().width - 2 * gap };
}

/**
 * Fits the builder's columns between where they start and the editor's bar at the foot of the screen (`data-editor-bar`), as
 * `--builder-h`, so each column scrolls on its own and nothing lies behind the header or the bar. Measured from the top of the
 * document, again when the window or the bar changes size.
 */
function useStandaloneColumns(ref: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const fit = () => {
      const top = grid.getBoundingClientRect().top + window.scrollY;
      const bar = document.querySelector<HTMLElement>("[data-editor-bar]")?.offsetHeight ?? 0;
      grid.style.setProperty("--builder-h", `${Math.max(MIN_COLUMNS_HEIGHT, Math.floor(window.innerHeight - top - bar - COLUMNS_GAP))}px`);
    };
    fit();
    const observer = new ResizeObserver(fit);
    const bar = document.querySelector("[data-editor-bar]");
    if (bar) observer.observe(bar);
    if (grid.parentElement) observer.observe(grid.parentElement);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref]);
}
/** Room between the columns' foot and the editor's bar, and the least the columns are given on a very low window. */
const COLUMNS_GAP = 16;
const MIN_COLUMNS_HEIGHT = 420;

function CanvasPartStyles({ rows, source, breakpoints, hideHidden }: { rows: PageRow[]; /** The page's own rows, which the parts hidden at a size are read from. */ source: PageRow[]; breakpoints: Breakpoints; hideHidden: boolean }) {
  // With the parts hidden at a size: faded with their eye there, or left out (D179).
  const css = useMemo(
    () =>
      [breakpointClassCss(breakpoints, "container"), partCss(rows, "canvas", breakpoints), canvasHiddenCss(source, breakpoints, hideHidden)].filter(Boolean).join("\n"),
    [rows, source, breakpoints, hideHidden],
  );
  return css ? <style>{css}</style> : null;
}

function CanvasEnd({
  empty,
  active,
  onStartFromLayout,
}: {
  empty: boolean;
  active: boolean;
  onStartFromLayout: (() => void) | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${useContext(DndPrefix)}canvas-end`, data: { kind: "canvas-end" } satisfies DragData });
  const cw = useAdminText("builder").canvas;
  if (!empty && !active) return <div ref={setNodeRef} className="-mt-8" />;
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-28 items-center justify-center rounded-lg border-2 border-dashed p-6 text-center text-sm text-muted ${
        isOver ? "border-blue-600 bg-surface" : "border-border"
      }`}
    >
      {empty ? (
        <div className="flex flex-col items-center gap-3">
          <p>{cw.empty}</p>
          {onStartFromLayout && <StartFromLayout onStart={onStartFromLayout} />}
        </div>
      ) : (
        cw.dropLast
      )}
    </div>
  );
}

/** For a page with nothing on it (D127): begin with a whole page layout from the templates instead. */
function StartFromLayout({ onStart }: { onStart: () => void }) {
  const cw = useAdminText("builder").canvas;
  return (
    <button
      type="button"
      onClick={onStart}
      className="min-h-10 rounded-md border border-border px-4 text-sm font-medium text-foreground hover:bg-surface"
    >
      {cw.startFromLayout}
    </button>
  );
}

/** Where a dragged row or block will land, or (`vertical`) a column beside the columns of a row. */
function Line({ at, vertical = false }: { at: "before" | "after" | null; vertical?: boolean }) {
  if (!at) return null;
  const place = vertical
    ? `inset-y-0 w-1 ${at === "before" ? "-left-[18px]" : "-right-[18px]"}`
    : `inset-x-0 h-1 ${at === "before" ? "-top-3" : "-bottom-3"}`;
  return <span aria-hidden className={`pointer-events-none absolute z-30 rounded-full bg-blue-600 ${place}`} />;
}

const toolClass =
  "flex size-7 items-center justify-center rounded hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40";
/** A drag handle in the tools; the button is made where `useSortable` is, with its ref and listeners. */
const handleClass = `${toolClass} cursor-grab touch-none active:cursor-grabbing`;

/**
 * A row, column or block's tools: shown with its outline while it is
 * pointed at or holds the focus, and only for the innermost one (the rules
 * are in globals.css, `[data-builder-item]`).
 */
function Tools({
  label,
  handle,
  onEdit,
  editLabel,
  onDuplicate,
  duplicateDisabled = false,
  onDelete,
  deleteDisabled = false,
  onTest,
  mark,
  tag,
  motion = false,
  side = "left",
}: {
  label: string;
  /** Which top corner it sits at: a column's at the right, clear of its first component's at the left. */
  side?: "left" | "right";
  /** A short word after the label: a modal row's "Modal" (D121). */
  tag?: string;
  /** The part has motion effects of its own (D128): a small wave says so. */
  motion?: boolean;
  /** A global's use, or the page's own part inside one (D98): said after the label, in its colour. */
  mark?: PartMark | null;
  /** The drag handle, made where `useSortable` is (see `handleClass`); none while translating. */
  handle?: ReactNode;
  onEdit: () => void;
  editLabel: string;
  onDuplicate?: () => void;
  duplicateDisabled?: boolean;
  onDelete?: () => void;
  deleteDisabled?: boolean;
  /** Starts an A/B test of this part (D148). */
  onTest?: () => void;
}) {
  const tool = toolClass;
  const tw = useAdminText("builder").tools;
  const lower = label.toLowerCase();
  return (
    <div
      data-builder-tools
      className={`absolute top-0 ${side === "right" ? "right-0" : "left-0"} z-20 flex -translate-y-full items-center gap-0.5 rounded-t-md px-1 text-white shadow ${
        mark?.kind === "global" ? "bg-violet-600" : mark?.kind === "local" ? "bg-teal-700" : "bg-blue-600"
      }`}
    >
      {handle}
      <button type="button" onClick={onEdit} aria-label={`${editLabel} (${lower})`} title={editLabel} className={tool}>
        <Icon name="wrench" />
      </button>
      {onDuplicate && (
        <button
          type="button"
          onClick={onDuplicate}
          disabled={duplicateDisabled}
          aria-label={fillWords(tw.duplicateThis, { what: lower })}
          title={tw.duplicate}
          className={tool}
        >
          <Icon name="copy" />
        </button>
      )}
      {onTest && (
        <button type="button" onClick={onTest} aria-label={fillWords(tw.testThis, { what: lower })} title={tw.test} className={tool}>
          <Icon name="flask" />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          disabled={deleteDisabled}
          aria-label={fillWords(tw.deleteThis, { what: lower })}
          title={tw.delete}
          className={tool}
        >
          <Icon name="trash" />
        </button>
      )}
      <span className="px-1 text-xs whitespace-nowrap">
        {label}
        {motion && <MotionMark />}
        {tag && <span className="ml-1 rounded bg-white/25 px-1 text-[10px] font-medium uppercase">{tag}</span>}
        {mark && <span className="font-medium"> · {mark.text}</span>}
      </span>
    </div>
  );
}

/** How the canvas marks a part among globals' uses (D98). */
type PartMark = { kind: "global" | "local"; text: string };

function markOf(part: PageRow | PageColumn | PageBlock, actions: Actions, w: BuilderWords): PartMark | null {
  if (part.global) return { kind: "global", text: fillWords(w.tools.globalMark, { name: actions.globalName(part.global) }) };
  if (part.local) return { kind: "local", text: w.tools.onlyThisPage };
  return null;
}

/** The canvas's attributes for a part's marks (the outline colours are in globals.css). */
const markAttributes = (part: PageRow | PageColumn | PageBlock) => ({
  ...(part.global && { "data-builder-global": "" }),
  ...(part.local && { "data-builder-local": "" }),
});

/** What a row's layout is called where it is named for a screen reader: its one layout, or how many lines of columns it has (D187). */
const rowLayoutLabel = (row: PageRow, w: BuilderWords): string =>
  row.moreLines ? fillWords(w.tools.lines, { n: row.moreLines.length + 1 }) : w.layouts[row.layout].toLowerCase();

/** A column's name in its own tools: without the row it is in ("Row 1, column 2" is "Column 2"). */
function withoutRow(name: string, w: BuilderWords): string {
  const pattern = new RegExp(`^${w.tools.row.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\\{n\\}", "\\d+")}, `);
  const rest = name.replace(pattern, "");
  return rest === name ? name : rest.charAt(0).toUpperCase() + rest.slice(1);
}

function RowItem({
  row,
  name,
  locked = false,
  first,
  meets,
  line,
  dragging,
  target,
  actions,
}: {
  row: PageRow;
  name: string;
  /** Under the page's lock line (D974): only readers who hold a key read it, which its tag says. */
  locked?: boolean;
  /** The page's first row, which motion treats gently (D128). */
  first: boolean;
  /** It meets the row above it, as on the site (D262): both draw a box, so the room between them is taken back. */
  meets: boolean;
  line: "before" | "after" | null;
  dragging: DragData | null;
  target: { id: string; after: boolean } | null;
  actions: Actions;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: useContext(DndPrefix) + row.id,
    data: { kind: "row", rowId: row.id } satisfies DragData,
    disabled: actions.translating,
  });
  const remove = () => actions.onRows((rows) => removeRow(rows, row.id));
  const box = rowBox(row, "canvas");
  const fx = canvasFx(actions.motionPreview, row.motion, "row", { firstRow: first });
  // A row that scrolls sideways or holds (D962) does so on the canvas with the motion preview on, as on the site.
  const roll = rowRoll(row, !actions.motionPreview || Boolean(row.modal));
  const frame = rowFrame(row);
  // Resizing (D182): dragging the row's side edges sets how wide its content may be, the edges between its columns how it is shared.
  const { size } = useSizeEdit();
  const resizable = !row.modal && !actions.translating;
  const widthLimited = row.width !== "full" || row.contentWidth !== "full";
  const contentMax = valueAt(row, "contentMax", size) ?? null;
  // The page's own row (the canvas draws it with the theme under it), so only what the person set is written.
  const ownRow = (rows: PageRow[]) => rows.find((r) => r.id === row.id);
  const setWidth = (px: number) =>
    actions.onRows((rows) => {
      const own = ownRow(rows);
      return own ? patchRow(rows, row.id, setAt(own, size, { contentMax: px })) : rows;
    });
  const resetWidth = () =>
    actions.onRows((rows) => {
      const own = ownRow(rows);
      return own ? patchRow(rows, row.id, size === "xl" ? { contentMax: undefined } : clearAt(own, size, "contentMax")) : rows;
    });
  const w = useAdminText("builder");
  const tw = w.tools;

  return (
    <li
      ref={setNodeRef}
      data-builder-item="row"
      data-builder-id={row.id}
      data-builder-holder={row.id}
      data-builder-modal={row.modal ? "" : undefined}
      {...markAttributes(row)}
      tabIndex={0}
      aria-label={`${name}, ${rowLayoutLabel(row, w)}`}
      // Meeting the row above (D262): its band's own -1rem and the list's room between rows taken back.
      style={{ ...frame.style, ...roll.outer.style, ...(meets && { marginTop: `calc(-1rem - ${ROW_GAP})` }), transform: CSS.Translate.toString(transform), transition }}
      {...roll.outer.attrs}
      // A full-width row reaches the canvas's edges; its band for pointing is then above and below only.
      className={`${frame.className} ${isDragging ? "z-30 bg-background opacity-80 shadow-xl" : ""}`}
    >
      {/* The page's lock line (D974): above its gate row, where readers without a key stop. */}
      {row.gate && (
        <div
          aria-hidden
          data-builder-lock-line=""
          title={w.editor.lockStopHint}
          className="pointer-events-none absolute inset-x-0 -top-6 z-[1] flex items-center gap-2 text-caption font-medium text-brand"
        >
          <span className="h-0 flex-1 border-t-2 border-dashed border-current" />
          <span className="flex items-center gap-1 rounded-pill border border-current bg-background px-2 py-0.5">
            <LockIcon small />
            {w.editor.lockStop}
          </span>
          <span className="h-0 flex-1 border-t-2 border-dashed border-current" />
        </div>
      )}
      {!actions.translating && (
      <Tools
        label={name}
        tag={row.modal ? tw.modal : row.gate ? w.editor.lockStop : locked ? w.editor.lockLocked : undefined}
        motion={hasMotion(row)}
        mark={markOf(row, actions, w)}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={fillWords(tw.drag, { what: name.toLowerCase() })}
            className={handleClass}
          >
            <Icon name="grip" />
          </button>
        }
        onEdit={() => actions.open({ kind: "edit-row", rowId: row.id, columnId: null })}
        editLabel={tw.settings}
        // A page has one lock line (D974): its gate row is moved, never copied.
        onDuplicate={row.gate ? undefined : () => actions.onRows((rows) => duplicateRow(rows, row.id, newId))}
        onTest={actions.onTest ? () => actions.onTest!({ kind: "row", id: row.id }) : undefined}
        onDelete={() => (rowHasText(row) ? actions.open({ kind: "delete", what: fillWords(tw.rowAndAll, { what: name.toLowerCase() }), run: remove }) : remove())}
      />
      )}
      <Line at={line} />
      {resizable && widthLimited && row.width !== "full" && (
        <RowWidthHandles inset={16} value={contentMax} label={name} onWidth={setWidth} onReset={resetWidth} />
      )}
      <HiddenBadge hideAt={row.visibility?.hideAt} />
      <DisplayBadge show={row.visibility?.show} />
      {/* A modal's row stays in the page here (D121): badged, with a preview of the real modal. */}
      {row.modal && <ModalBar row={row} lang={actions.lang} />}
      <div data-builder-box="" className={box.className} style={{ ...box.style, ...fx.style }} {...fx.attrs} {...roll.box}>
        {/*
          A background that stays in place while the page scrolls (D184) is pinned to the browser's window on the site. The canvas's page
          is a container (its screen sizes are container queries), which a pinned layer takes as its window, so it would lie at the top of
          the whole canvas and the row's frame would cut it away: here it fills its row as any background does, and with the motion preview
          on it is a window the canvas places over what of the page is in view (D951, `useCanvasMotion()`).
        */}
        <PartBackground
          part={row.id}
          background={row.background}
          align={row.backgroundAlign}
          layers={row.backgroundLayers}
          hue={row.backgroundHue}
          stillLayers={!actions.motionPreview}
          windowed={Boolean(row.backgroundFixed) && actions.motionPreview}
          {...canvasBackground(actions.motionPreview, row.backgroundMotion, first)}
        />
        <div className={rowInnerClass(row, "canvas")} style={rowInnerStyle(row, "canvas")} data-row-inner="">
          {resizable && widthLimited && row.width === "full" && (
            <RowWidthHandles inset={24} value={contentMax} label={name} onWidth={setWidth} onReset={resetWidth} />
          )}
          <ColumnLinesView holder={row} name={name} dragging={dragging} target={target} actions={actions} />
        </div>
      </div>
    </li>
  );
}

/**
 * A row's columns on the canvas, line by line (D187), with their dividers and, while a column is dragged, the strips for a new line;
 * a Columns component's (D294) the same, its `holder` being the component drawn as a row (`columnsAsRow()`), so a column moves into,
 * out of and within it, takes a new line there and shares its width by the same edits as a row's.
 */
function ColumnLinesView({
  holder,
  nested = false,
  name,
  dragging,
  target,
  actions,
}: {
  holder: PageRow;
  /** A Columns component's columns (D294), in which nothing more is nested. */
  nested?: boolean;
  name: string;
  dragging: DragData | null;
  target: { id: string; after: boolean } | null;
  actions: Actions;
}) {
  const { size } = useSizeEdit();
  const grid = rowGrid(holder);
  const resizable = !holder.modal && !actions.translating;
  const sideBySide = !stackAt(holder, size);
  const lines = linesOf(holder);
  const dragColumn = movesColumn(dragging);
  const gapPx = valueAt(holder, "gap", size) ?? 32;
  const tw = useAdminText("builder").tools;
  const p = useContext(DndPrefix);
  // A grid row (D969): its columns sit in places on its own grid, so no dividers share a line's width and no column starts a line.
  const onGrid = isGridRow(holder);
  const [pointed, setPointed] = useState(false);
  return (
    <div
      className={`relative ${grid.className}`}
      style={grid.style}
      data-row-grid={nested ? undefined : ""}
      onPointerEnter={onGrid ? () => setPointed(true) : undefined}
      onPointerLeave={onGrid ? () => setPointed(false) : undefined}
    >
      {lines.map((line, l) => {
        const offset = lines.slice(0, l).reduce((n, earlier) => n + earlier.columns.length, 0);
        const content = (
          <SortableContext items={line.columns.map((c) => `${p}column:${c.id}`)} strategy={horizontalListSortingStrategy}>
            {line.columns.map((column, i) => (
              <ColumnItem
                key={column.id}
                column={column}
                row={holder}
                index={offset + i}
                lineIndex={l}
                lineCount={line.columns.length}
                nested={nested}
                name={fillWords(tw.columnIn, { name, n: offset + i + 1 })}
                dragging={dragging}
                target={target}
                actions={actions}
              />
            ))}
            {/* After the columns, so their places (`:nth-child`) are what they were. */}
            {resizable && sideBySide && !onGrid && line.columns.length > 1 && (
              <ColumnDividers
                count={line.columns.length}
                signature={line.columns.map((c) => valueAt(c, "width", size) ?? "").join(",") + `|${size}|${valueAt(holder, "gap", size) ?? ""}`}
                label={lines.length > 1 ? fillWords(tw.lineIn, { name, n: l + 1 }) : name}
                onShares={(shares) => actions.onRows((rows) => setLineShares(rows, holder.id, l, size, shares))}
                onReset={() => actions.onRows((rows) => clearLineShares(rows, holder.id, l, size))}
              />
            )}
            {/* While a column is dragged: where it can go on a line of its own, above the first line, between two, or under the last. */}
            {dragColumn && !onGrid && l === 0 && <NewLineZone rowId={holder.id} at={0} place="before" height={20} />}
            {dragColumn && !onGrid && <NewLineZone rowId={holder.id} at={l + 1} place="after" height={l === lines.length - 1 ? 20 : Math.min(Math.max(gapPx, 16), 48)} />}
          </SortableContext>
        );
        return lines.length === 1 ? (
          <Fragment key={l}>{content}</Fragment>
        ) : (
          <div key={line.columns[0]?.id ?? l} className="relative" data-builder-line={l}>
            {content}
          </div>
        );
      })}
      {/* A grid row's tracks (D969): after the columns, so their places are what they were. */}
      {onGrid && <GridGuides shown={pointed} signature={`${size}|${JSON.stringify([holder.tracks, holder.at, holder.gap])}`} />}
    </div>
  );
}

/** A page `width` pixels wide as the screen's width, for a size that scales with the screen (D970). */
const screenWidth = (width: number) => ({ "--kz-vw": `${width / 100}px` }) as CSSProperties;

/** A track's guide: dashed edges and a breath of blue (inline, so the site's stylesheet carries none of it). */
const GUIDE: CSSProperties = { borderInline: "1px dashed rgb(59 130 246 / 0.45)", background: "rgb(59 130 246 / 0.05)" };

/**
 * A grid row's tracks on the canvas (D969), faint while the pointer is over the row: read from the row's grid as the canvas draws
 * it (its container's width picks the screen size), so they show only where its columns are on the grid, and line up with them.
 */
function GridGuides({ shown, signature }: { shown: boolean; signature: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tracks, setTracks] = useState<{ columns: string; gap: string } | null>(null);
  useLayoutEffect(() => {
    const grid = ref.current?.parentElement;
    if (!grid) return;
    const read = () => {
      const style = getComputedStyle(grid);
      const columns = style.display === "grid" ? style.gridTemplateColumns : "none";
      setTracks((was) => (columns === "none" ? null : was?.columns === columns && was.gap === style.columnGap ? was : { columns, gap: style.columnGap }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [signature]);
  return (
    <div
      ref={ref}
      aria-hidden
      data-grid-guides=""
      className="pointer-events-none absolute inset-0 grid"
      style={tracks && shown ? { gridTemplateColumns: tracks.columns, columnGap: tracks.gap } : { display: "none" }}
    >
      {tracks?.columns.split(" ").map((_, i) => <span key={i} style={GUIDE} />)}
    </div>
  );
}

/**
 * Where a column dropped on it goes on a line of its own (D187): above the first line, between two, or under the last. It is drawn
 * only while a column is dragged, over the room around the lines (never taking any), and shows where it would put the column.
 */
function NewLineZone({ rowId, at, place, height }: { rowId: string; at: number; place: "before" | "after"; height: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${useContext(DndPrefix)}line:${rowId}:${at}`, data: { kind: "line", rowId, at } satisfies DragData });
  const cw = useAdminText("builder").canvas;
  return (
    <div
      ref={setNodeRef}
      aria-hidden
      data-builder-newline={at}
      style={{ height }}
      className={`absolute inset-x-0 z-20 flex items-center ${place === "before" ? "bottom-full" : "top-full"}`}
    >
      <span className={`block w-full ${isOver ? "h-1 rounded bg-blue-600" : "border-t-2 border-dashed border-blue-400/70"}`} />
      {isOver && (
        <span className="absolute left-1/2 -translate-x-1/2 rounded bg-blue-600 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-white shadow">
          {cw.newLine}
        </span>
      )}
    </div>
  );
}

function ColumnItem({
  column,
  row,
  index,
  lineIndex,
  lineCount,
  nested,
  name,
  dragging,
  target,
  actions,
}: {
  column: PageColumn;
  row: PageRow;
  /** One of a Columns component's columns (D294): nothing is nested in it. */
  nested: boolean;
  /** Its place in the row, for a row's stagger (D128). */
  index: number;
  /** Its line in the row (D187), and how many columns that line holds. */
  lineIndex: number;
  lineCount: number;
  name: string;
  dragging: DragData | null;
  target: { id: string; after: boolean } | null;
  actions: Actions;
}) {
  const rowId = row.id;
  const box = columnBox(column, row, "canvas");
  const fx = canvasFx(actions.motionPreview, column.motion, "column", { index, parentStagger: row.motion?.enter?.stagger, parentEnter: row.motion?.enter });
  const p = useContext(DndPrefix);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: `${p}column:${column.id}`,
    data: { kind: "column", columnId: column.id, rowId, line: lineIndex, holdsColumns: column.blocks.some((b) => b.type === "columns") } satisfies DragData,
    disabled: actions.translating,
  });
  const droppingBlock = dragging?.kind === "palette-block" || dragging?.kind === "block";
  // While columns or a row's layout are dragged, a column of the page (never a nested one, nor the one dragged) takes them nested (D294).
  const nestHere = !nested && !actions.translating && nestsColumns(dragging) && !(dragging?.kind === "column" && dragging.columnId === column.id);
  const remove = () => actions.onRows((rows) => removeColumn(rows, column.id));
  const w = useAdminText("builder");
  const tw = w.tools;
  const columnLine = target?.id === `${p}column:${column.id}` ? (target.after ? "after" : "before") : null;
  // A block from its own column shows its new place by moving; anything else by a line.
  const line = (blockId: string) =>
    target?.id === p + blockId && !(dragging?.kind === "block" && dragging.columnId === column.id)
      ? target.after
        ? "after"
        : "before"
      : null;

  return (
    <div
      ref={setNodeRef}
      data-builder-item="column"
      data-builder-id={column.id}
      {...markAttributes(column)}
      tabIndex={0}
      role="group"
      aria-label={name}
      onFocusCapture={() => actions.onColumn(column.id)}
      onPointerDownCapture={() => actions.onColumn(column.id)}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`-my-2 flex min-w-0 flex-col gap-6 rounded-sm py-2 ${isDragging ? "opacity-40" : ""} ${
        droppingBlock && isOver ? "bg-blue-50 dark:bg-blue-950" : ""
      }`}
    >
      {actions.translating ? (
        // Translating, a column has only its link's description to say (D55).
        column.link && (
          <Tools
            side="right"
            label={withoutRow(name, w)}
            onEdit={() => actions.open({ kind: "edit-row", rowId, columnId: column.id })}
            editLabel={tw.translate}
          />
        )
      ) : (
      <Tools
        side="right"
        label={withoutRow(name, w)}
        motion={hasMotion(column)}
        mark={markOf(column, actions, w)}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={fillWords(tw.drag, { what: name.toLowerCase() })}
            className={handleClass}
          >
            <Icon name="grip" />
          </button>
        }
        onEdit={() => actions.open({ kind: "edit-row", rowId, columnId: column.id })}
        editLabel={tw.settings}
        onDuplicate={() => actions.onRows((rows) => duplicateColumn(rows, column.id, newId))}
        duplicateDisabled={lineCount >= LINE_COLUMNS_MAX}
        onTest={actions.onTest ? () => actions.onTest!({ kind: "column", id: column.id }) : undefined}
        onDelete={() =>
          columnHasText(column)
            ? actions.open({ kind: "delete", what: fillWords(tw.columnAndAll, { what: name.toLowerCase() }), run: remove, note: lastColumnNote(row, nested, w.dialogs) })
            : remove()
        }
      />
      )}
      <Line at={columnLine} vertical />
      <HiddenBadge hideAt={column.visibility?.hideAt} />
      <DisplayBadge show={column.visibility?.show} />
      {/* The column itself, as the site draws it, inside its band for pointing. */}
      <div data-builder-box="" className={box.className} style={{ ...box.style, ...fx.style }} {...fx.attrs}>
      <PartBackground part={column.id} background={column.background} layers={column.backgroundLayers} hue={column.backgroundHue} stillLayers={!actions.motionPreview} {...canvasBackground(actions.motionPreview, column.backgroundMotion)} />
      {column.link && (
        <span className="pointer-events-none absolute top-0 right-0 z-10 max-w-[80%] -translate-y-full truncate rounded-t bg-foreground/80 px-1.5 py-0.5 text-[11px] text-background">
          {fillWords(tw.linksTo, { href: column.link.href || "…" })}
        </span>
      )}
      {nestHere && column.blocks.length > 0 && <NestZone columnId={column.id} at="start" />}
      <SortableContext items={column.blocks.map((b) => p + b.id)} strategy={verticalListSortingStrategy}>
        {column.blocks.map((block, index) => (
          <BlockItem
            key={block.id}
            block={block}
            columnId={column.id}
            index={index}
            parentStagger={column.motion?.enter?.stagger}
            parentEnter={column.motion?.enter}
            name={fillWords(tw.blockIn, { name, block: w.blockNames[block.type].toLowerCase(), n: index + 1 })}
            line={line(block.id)}
            dragging={dragging}
            target={target}
            actions={actions}
          />
        ))}
      </SortableContext>
      {column.blocks.length === 0 && !actions.translating && (
        <div
          className={`flex min-h-24 flex-col items-center justify-center gap-1 rounded-md border border-dashed p-3 text-center text-xs text-muted ${
            droppingBlock ? "border-blue-600" : "border-border"
          }`}
        >
          {tw.dragHere}
          <button
            type="button"
            onClick={() => actions.onAddBlock("richText", column.id)}
            disabled={actions.blocksFull}
            aria-label={fillWords(tw.addTextTo, { what: name.toLowerCase() })}
            className="underline hover:text-foreground disabled:opacity-40"
          >
            {tw.orAddText}
          </button>
        </div>
      )}
      {nestHere && <NestZone columnId={column.id} at="end" />}
      </div>
    </div>
  );
}

/**
 * Where columns dragged onto a column are nested (D294): above its components or below them, a strip shown while columns, a new
 * column or a row's layout are dragged. Dropped there, they go into a new Columns component at that place.
 */
function NestZone({ columnId, at }: { columnId: string; at: "start" | "end" }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${useContext(DndPrefix)}nest:${columnId}:${at}`, data: { kind: "nest", columnId, at } satisfies DragData });
  const cw = useAdminText("builder").canvas;
  return (
    <div
      ref={setNodeRef}
      aria-hidden
      data-builder-nest={at}
      className={`flex min-h-10 items-center justify-center rounded-md border-2 border-dashed px-2 text-xs ${
        isOver ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200" : "border-blue-400/70 text-muted"
      }`}
    >
      {cw.nestHere}
    </div>
  );
}

function BlockItem({
  block,
  columnId,
  index,
  parentStagger,
  parentEnter,
  name,
  line,
  dragging,
  target,
  actions,
}: {
  block: PageBlock;
  columnId: string;
  /** Its place in the column, and the column's stagger, for its entrance (D128). */
  index: number;
  parentStagger: number | undefined;
  parentEnter: EnterMotion | undefined;
  name: string;
  line: "before" | "after" | null;
  /** What is dragged and where it would land: a Columns component's columns (D294) show it as a row's do. */
  dragging: DragData | null;
  target: { id: string; after: boolean } | null;
  actions: Actions;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: useContext(DndPrefix) + block.id,
    data: { kind: "block", blockId: block.id, columnId } satisfies DragData,
    disabled: actions.translating,
  });
  const remove = () => actions.onRows((rows) => removeBlock(rows, block.id));
  const edit = () => actions.open({ kind: "edit-block", blockId: block.id });
  const box = blockBox(block, "canvas");
  const fx = canvasFx(actions.motionPreview, block.motion, drawTarget({ kind: "block", blockType: block.type }), {
    index,
    parentStagger,
    parentEnter,
    image: block.type === "image",
  });
  // A heading or text is edited where it stands by pressing it once (D191); its settings open by pressing it twice or with the wrench.
  const inlineKind = actions.translating ? null : inlineKindOf(block);
  const editingInline = inlineKind !== null && actions.inline?.blockId === block.id;
  const blockElement = useRef<HTMLDivElement | null>(null);
  const endInline = () => {
    actions.endInline();
    // The keyboard goes on from the block.
    window.requestAnimationFrame(() => blockElement.current?.focus({ preventScroll: true }));
  };
  const w = useAdminText("builder");
  const tw = w.tools;

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        blockElement.current = node;
      }}
      data-builder-item="block"
      data-builder-id={block.id}
      {...markAttributes(block)}
      tabIndex={0}
      role="group"
      aria-label={name}
      // A double press on a part inside a Columns component (D294) is that part's.
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement).closest("[data-builder-item]") !== event.currentTarget) return;
        edit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) {
          event.preventDefault();
          edit();
        }
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? "opacity-40" : ""}
    >
      {actions.translating ? (
        <Tools label={w.blockNames[block.type]} onEdit={edit} editLabel={tw.translate} />
      ) : (
      <Tools
        label={w.blockNames[block.type]}
        motion={hasMotion(block)}
        mark={markOf(block, actions, w)}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={fillWords(tw.drag, { what: name.toLowerCase() })}
            className={handleClass}
          >
            <Icon name="grip" />
          </button>
        }
        onEdit={edit}
        editLabel={tw.edit}
        onDuplicate={() => actions.onRows((rows) => duplicateBlock(rows, block.id, newId))}
        onTest={actions.onTest ? () => actions.onTest!({ kind: "block", id: block.id }) : undefined}
        onDelete={() =>
          blockHasText(block)
            ? actions.open({ kind: "delete", what: w.blockThis[block.type], run: remove })
            : remove()
        }
      />
      )}
      <Line at={line} />
      <HiddenBadge hideAt={block.visibility?.hideAt} />
      <DisplayBadge show={block.visibility?.show} />
      <div
        data-builder-box=""
        className={box.className || undefined}
        style={{ ...box.style, ...fx.style }}
        {...fx.attrs}
        onClick={
          inlineKind !== null && !editingInline
            ? (event) => {
                // A link in the text must not take the builder away; a press on it is a press on the text.
                event.preventDefault();
                actions.onInline(block.id, { x: event.clientX, y: event.clientY });
              }
            : undefined
        }
      >
        <FontLinks families={blockFonts(block)} />
        {/* A block that takes its content from a custom field (D118): the canvas has no values, so it shows its own and says so. */}
        {bindingOf(block) && <BindBadge bind={bindingOf(block)!} />}
        {editingInline && block.type === "heading" ? (
          // Its words as they look, text styles and all (D393), written back as the same inline markup.
          <InlineMarkupEditor
            level={block.level}
            className="leading-tight text-balance font-heading"
            text={block.text}
            fallback={<PageBlockView block={block} preview />}
            point={actions.inline?.point ?? null}
            onChange={(text) => actions.onRows((rows) => patchBlock<HeadingBlock>(rows, block.id, { text }))}
            onDone={endInline}
          />
        ) : editingInline && block.type === "richText" ? (
          <InlineRichEditor
            doc={block.doc}
            fallback={<PageBlockView block={block} preview />}
            point={actions.inline?.point ?? null}
            label={fillWords(tw.textIn, { name })}
            onChange={(doc) => actions.onRows((rows) => patchBlock<RichTextBlock>(rows, block.id, { doc }))}
            onDone={endInline}
          />
        ) : block.type === "columns" ? (
          <div data-builder-holder={block.id}>
            <ColumnLinesView holder={columnsAsRow(block)} nested name={name} dragging={dragging} target={target} actions={actions} />
          </div>
        ) : !partFeatureOn(block, actions.grid.features) && !partDrawsWhenOff(block) ? (
          <SwitchedOffStandIn block={block} />
        ) : block.type === "contentGrid" ? (
          <GridPreview block={block} grid={actions.grid} lang={actions.lang} />
        ) : block.type === "product" ? (
          <ProductStandIn block={block} />
        ) : block.type === "site" ? (
          <SiteStandIn block={block} />
        ) : block.type === "menu" && blockHasContent(block) ? (
          <MenuStandIn block={block} menus={actions.grid.menus} />
        ) : block.type === "search" ? (
          <SearchStandIn block={block} />
        ) : block.type === "unlock" ? (
          <UnlockStandIn block={block} />
        ) : block.type === "advent" ? (
          <AdventStandIn block={block} />
        ) : block.type === "spots" ? (
          <SpotsCanvas block={block} choices={actions.grid.actions.advent?.choices} />
        ) : block.type === "plans" ? (
          <PlansStandIn block={block} />
        ) : block.type === "extensions" ? (
          <ExtensionsStandIn block={block} />
        ) : block.type === "domainSearch" ? (
          <DomainSearchStandIn block={block} />
        ) : block.type === "themeStore" ? (
          <ThemeStoreStandIn block={block} />
        ) : block.type === "customField" ? (
          <CustomFieldStandIn block={block} />
        ) : block.type === "fieldLoop" ? (
          <FieldLoopStandIn block={block} />
        ) : block.type === "storePart" ? (
          <StorePartStandIn block={block} />
        ) : block.type === "emailForm" || block.type === "newsletter" ? (
          <div className="flex flex-col gap-2">
            {block.recipients.length === 0 && (
              <p className="rounded-md bg-surface p-3 text-sm text-muted">
                {w.canvas.formNoRecipients}
              </p>
            )}
            {block.fieldStyle && <FormLookStyle />}
            <SiteForm form={publicForm(block)} store={null} lang={actions.lang} preview look={block.fieldStyle && fieldStyleAttrs(block.fieldStyle)} />
          </div>
        ) : block.type === "form" ? (
          <FormStandIn block={block} lang={actions.lang} empty={emptyWords(w, block.type)} />
        ) : block.type === "testimonials" && block.source === "google" ? (
          <p className="rounded-md bg-surface p-3 text-sm text-muted">
            {w.canvas.googleReviews}
          </p>
        ) : blockHasContent(block) && (!bindingOf(block) || blockOwnContent(block)) ? (
          <PageBlockView block={block} preview renderChildren={(children) => <AnswerParts blocks={children} actions={actions} />} />
        ) : bindingOf(block) ? (
          <p className="rounded-md bg-surface p-3 text-sm text-muted">{w.canvas.bound}</p>
        ) : (
          <p className="rounded-md bg-surface p-3 text-sm text-muted">{emptyWords(w, block.type)}</p>
        )}
      </div>
    </div>
  );
}

/**
 * A panel's components on the canvas (an FAQ's answers', a section's, a tab's, D208): drawn as the site draws them, each opening
 * its own settings when pressed (the holder's open with a double press outside them). They are added, ordered and taken out in
 * the holder's General tab.
 */
function AnswerParts({ blocks, actions }: { blocks: PageBlock[]; actions: Actions }) {
  const w = useAdminText("builder");
  return blocks.map((child) => {
    const box = blockBox(child, "canvas");
    const open = () => actions.open({ kind: "edit-block", blockId: child.id });
    return (
      <div
        key={child.id}
        data-builder-id={child.id}
        data-answer-part=""
        role="button"
        tabIndex={0}
        aria-label={fillWords(w.tools.inAnswer, { block: w.blockNames[child.type] })}
        title={fillWords(w.tools.pressToEdit, { block: w.blockNames[child.type] })}
        onClickCapture={(event) => {
          // A link or button in it must not take the builder away; a press opens its settings.
          event.preventDefault();
          event.stopPropagation();
          open();
        }}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            open();
          }
        }}
        className="cursor-pointer rounded-sm outline-offset-2 hover:outline hover:outline-1 hover:outline-dashed hover:outline-current/40 focus-visible:outline focus-visible:outline-2"
      >
        <div className={box.className || undefined} style={box.style}>
          <FontLinks families={blockFonts(child)} />
          {blockHasContent(child) ? <PageBlockView block={child} preview /> : <p className="rounded-md bg-surface p-3 text-sm text-muted">{emptyWords(w, child.type)}</p>}
        </div>
      </div>
    );
  });
}


export { ColorField };

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

/** The parts with a display other than Always, named as the canvas names them (D179 phase 4). */
function displayedParts(rows: PageRow[], w: BuilderWords): { id: string; name: string; show: Show }[] {
  const found: { id: string; name: string; show: Show }[] = [];
  rows.forEach((row, r) => {
    const rowName = fillWords(w.tools.row, { n: r + 1 });
    if (row.visibility?.show) found.push({ id: row.id, name: rowName, show: row.visibility.show });
    row.columns.forEach((column, c) => {
      const columnName = fillWords(w.tools.columnIn, { name: rowName, n: c + 1 });
      if (column.visibility?.show) found.push({ id: column.id, name: columnName, show: column.visibility.show });
      column.blocks.forEach((block, b) => {
        if (block.visibility?.show) found.push({ id: block.id, name: fillWords(w.tools.blockIn, { name: columnName, block: w.blockNames[block.type].toLowerCase(), n: b + 1 }), show: block.visibility.show });
      });
    });
  });
  return found;
}

/** The settings dialog of the row, column or block with this id. */
function displayDialog(rows: PageRow[], id: string): Dialog {
  for (const row of rows) {
    if (row.id === id) return { kind: "edit-row", rowId: row.id, columnId: null };
    for (const column of row.columns) {
      if (column.id === id) return { kind: "edit-row", rowId: row.id, columnId: column.id };
      if (column.blocks.some((block) => block.id === id)) return { kind: "edit-block", blockId: id };
      // A Columns component's column (D294).
      for (const block of column.blocks) {
        if (block.type === "columns" && block.columns.some((c) => c.id === id)) return { kind: "edit-row", rowId: block.id, columnId: id };
      }
    }
  }
  return { kind: "edit-block", blockId: id };
}

/** What a part's Display offers on this page (D179 phase 4): its facts by owner and kind of page, and the store's choices. */
function useDisplaySetup(grid: GridContext, pageType: PageType): DisplaySetup {
  const kaizen = grid.owner === null;
  const shape = grid.shape ?? pageType;
  const choices = grid.actions.visibilityChoices;
  return useMemo(() => ({ kaizen, facts: factsOffered(kaizen ? "kaizen" : "store", shape), choices }), [kaizen, shape, choices]);
}

function Dialogs({
  dialog,
  rows,
  onRows,
  open,
  onClose,
  parts,
  onParts,
  onUse,
  onSwitchUse,
  onEditOnCanvas,
  upload,
  startVideo,
  grid,
  fonts,
  translate,
  sharing,
  pageType,
}: {
  /** Switches a use of a global to another variant (D967). */
  onSwitchUse: (id: string, global: GlobalPart) => void;
  grid: GridContext;
  fonts: BuilderFonts;
  translate: Translating | null;
  /** The kind of page being edited, for using a saved page layout (D127). */
  pageType: PageType;
  /** Saved parts can be shared (D125): the dialog that saves one offers the choice. */
  sharing: boolean;
  dialog: Dialog | null;
  rows: PageRow[];
  onRows: Rows;
  open: (dialog: Dialog) => void;
  onClose: () => void;
  parts: SavedPart[];
  /** New saved parts from the server; `savedId` when one was just saved. */
  onParts: (parts: SavedPart[], savedId?: string) => void;
  onUse: (part: SavedPart) => void;
  /** Puts a saved part on the canvas to edit with every tool (D46, D127). */
  onEditOnCanvas: (part: SavedPart) => void;
  upload: Upload | null;
  startVideo: StartVideo | null;
}) {
  // The screen size the fields edit (D179 phase 2): Extra large is the parts' own settings, a smaller size its overrides.
  const { size } = useSizeEdit();
  const w = useAdminText("builder");
  const partCopy = usePartCopy();
  const dw = w.dialogs;
  const blockWords = useBlocksPanelText();
  // Who sees a part (D179 phase 4): the facts the page offers and the store's choices.
  const displaySetup = useDisplaySetup(grid, pageType);
  const pw = w.panel;
  const gw = useBuilderPanelText().gridRow;
  // The style last copied (D631), in this browser; what the part's menu last did, said in the footer of that part's panel.
  const [copied, setCopied] = useCopiedStyle();
  const [said, setSaid] = useState<{ text: string; dialog: Dialog | null } | null>(null);
  const notice = said && said.dialog === dialog ? said.text : null;
  const setNotice = (text: string) => setSaid({ text, dialog });
  if (translate) return <TranslateDialogs dialog={dialog} rows={rows} onRows={onRows} onClose={onClose} translate={translate} />;
  /** A change made in a field at the size edited (`setAt()`), to the part as it is when it lands. */
  const sizedPatch = (target: Styled, patch: Partial<PartBase>) =>
    onRows((current) => {
      const part = partOf(current, target);
      return part ? patchPart(current, target, setAt(part as PartBase, size, patch)) : current;
    });
  /** A change that is already the part's (an override given back). */
  const plainPatch = (target: Styled) => (patch: Partial<PartBase>) => onRows((current) => patchPart(current, target, patch));
  const done = (
    <button type="button" onClick={onClose} className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background">
      {dw.done}
    </button>
  );
  const block = dialog?.kind === "edit-block" ? findBlock(rows, dialog.blockId)?.block : null;
  const editor = block ? editorFor(block, blockWords) : undefined;
  /** Opens a component in an FAQ's answer in its own settings (D208). */
  const editPart = (blockId: string) => open({ kind: "edit-block", blockId });
  // A Columns component's column (D294) is set in the row its columns are laid out in.
  const row = dialog?.kind === "edit-row" ? findHolder(rows, dialog.rowId) : null;
  const column = dialog?.kind === "edit-row" && dialog.columnId ? row?.columns.find((c) => c.id === dialog.columnId) : null;
  const savedPart = dialog?.kind === "edit-saved" ? parts.find((p) => p.id === dialog.partId) : null;
  const layoutChoice = (row: PageRow) => (
    <RowLayoutChoice row={row} onLayout={(line, layout, dropped) => onRows((current) => setLineLayout(current, row.id, line, layout, newId, dropped))} />
  );
  /** Whether a part is a component in an FAQ's answer (D208): it does not move, shows to everyone and is saved with the FAQ. */
  const inAnswer = (target: Styled) => target.kind === "block" && Boolean(findBlock(rows, target.id)?.parent);
  /** A part's kind, for its tabs' memory and Copy style (D631). */
  const kindOf = (target: Styled): StyleKind => styleKindOf(target, (partOf(rows, target) ?? {}) as { type?: string });
  /** A kind of part as the menu names it, in lower case. */
  const kindName = (kind: StyleKind): string =>
    (kind === "row"
      ? w.savedKinds.row.one
      : kind === "column"
        ? w.savedKinds.column.one
        : ((w.blockNames as Record<string, string>)[kind.slice("block:".length)] ?? kind.slice("block:".length))
    ).toLowerCase();
  /** A column's width in words (D631): its share of its line, from the row's layout or its own share. */
  const columnShareWords = (row: PageRow, column: PageColumn): string => {
    if (column.width === 0) return pw.asWideAsContent;
    const spot = locateColumn(row, column.id);
    const line = spot ? linesOf(row)[spot.line] : undefined;
    if (!spot || !line) return pw.widthFromRow;
    const widths = line.columns.map((c, i) => (c.width !== undefined && c.width > 0 ? c.width : ROW_LAYOUTS[line.layout].widths[i] ?? 1));
    const total = widths.reduce((sum, n) => sum + n, 0);
    return fillWords(pw.shareOfRow, { n: Math.round((widths[spot.index] / total) * 100) });
  };
  /** A row's columns in detail while folded: side by side or stacked, and the space between. */
  const rowColumnWords = (row: PageRow): string =>
    [row.stack ? pw.summary.stacked : pw.summary.sideBySide, row.gap !== undefined && fillWords(pw.summary.apart, { n: row.gap })].filter(Boolean).join(" · ");
  /**
   * The Visibility tab (D631): one sentence that says who sees the part, on which screens and when; then those three questions
   * (screens and who were under Advanced, the schedule at the foot of General); a row's popup last.
   */
  const visibilityTab = (target: Styled) => {
    const part = partOf(rows, target);
    if (!part) return null;
    const block = target.kind === "block" ? (part as PageBlock) : null;
    const row = target.kind === "row" ? (part as PageRow) : null;
    // A component in an FAQ's answer (D208) shows to everyone: no Display and no schedule.
    const answer = inAnswer(target);
    return (
      <>
        <VisibilitySentence visibility={part.visibility} popup={Boolean(row?.modal)} />
        {/* A modal opens over any size, so it has Display only (D179). */}
        {row?.modal ? (
          <DisplayFields
            show={part.visibility?.show}
            setup={displaySetup}
            locked={displayLocked(part) ?? undefined}
            onChange={(show) => plainPatch(target)(showPatch(part.visibility, show))}
          />
        ) : (
          <VisibilityFields
            bare
            part={part}
            onChange={plainPatch(target)}
            display={answer ? undefined : { setup: displaySetup, locked: displayLocked(part) ?? undefined }}
            locked={
              block?.type === "site" && block.part === "withdrawal"
                ? dw.withdrawalEverySize
                : block?.type === "site" && block.part === "menuButton"
                  ? dw.menuButtonSmall
                  : undefined
            }
          />
        )}
        {!answer && displaySetup.facts.includes("date") && (
          <ScheduleFields
            key={`${target.kind}-${target.id}`}
            show={part.visibility?.show}
            kaizen={displaySetup.kaizen}
            locked={displayLocked(part) ?? undefined}
            onChange={(show) => plainPatch(target)(showPatch(part.visibility, show))}
          />
        )}
        {row && (
          <Folds>
            <Fold id="popup" title={pw.folds.popup} summary={row.modal ? pw.summary.on : pw.summary.off} defaultOpen={Boolean(row.modal)}>
              <ModalFields row={row} rows={rows} onChange={(patch) => onRows((current) => patchRow(current, row.id, patch))} />
            </Fold>
          </Folds>
        )}
      </>
    );
  };
  /** The Motion tab (D128, D631): its effects, then the entrance's timing (which was under Advanced, Animation). */
  const motionTab = (target: Styled) => {
    const part = partOf(rows, target);
    if (!part) return null;
    if (inAnswer(target)) return <p className="text-sm text-muted">{dw.answerNoMotion}</p>;
    const kind: MotionPart =
      target.kind === "block" ? { kind: "block", blockType: (part as PageBlock).type } : { kind: target.kind };
    const enter = part.motion?.enter;
    const change = (motion: PartBase["motion"]) => onRows((current) => patchPart(current, target, { motion }));
    return (
      <>
        <MotionFields part={kind} motion={part.motion} onChange={change} />
        <InteractionFields
          self={target.id}
          motion={part.motion}
          rows={rows}
          onChange={change}
          onPart={(id, edit) =>
            onRows((current) => {
              const other = pageParts(current).find((p) => p.id === id);
              return other ? patchPart(current, { kind: partKind(other), id }, { motion: edit(other.motion) }) : current;
            })
          }
        />
        <Folds>
          <Fold
            id="timing"
            title={pw.folds.timing}
            summary={!enter ? pw.summary.none : enter.delay ? fillWords(pw.summary.startsAfter, { s: Math.round(enter.delay / 100) / 10 }) : pw.summary.soon}
          >
            <AnimationFields part={kind} motion={part.motion} onChange={change} />
          </Fold>
        </Folds>
      </>
    );
  };
  /** The border, rounded corners and shadow of the row, column or block a dialog is for (D49). */
  const frameFields = (target: Styled) => {
    const part = partOf(rows, target);
    if (!part) return null;
    return <FrameFields value={viewAt(part, size)} sized={{ part, onPatch: plainPatch(target) }} onChange={(patch) => sizedPatch(target, patch)} />;
  };
  /**
   * The Typography panel (D179 phase 3) of the row, column or block a dialog is for: a group per kind of text it has, at the
   * size the builder edits; families are installed as they are chosen (D59). `familyDefault` says what no family means.
   */
  const typographyFields = (target: Styled, familyDefault: string = dw.fonts.inherited) => {
    const part = partOf(rows, target);
    if (!part) return null;
    return (
      <TypographyFields
        part={part}
        familyDefault={familyDefault}
        install={fonts.install}
        onChange={(patch) => onRows((current) => patchPart(current, target, patch as Partial<PartBase>))}
      />
    );
  };
  /** Margin and padding of the row, column or block a dialog is for (D47). */
  const spacingFields = (target: Styled) => {
    const part = partOf(rows, target);
    if (!part) return null;
    return (
      <SpacingFields
        value={spacingAt(part, size)}
        defaults={target.kind === "row" ? { padding: ROW_PADDING } : undefined}
        sized={{ part, onPatch: plainPatch(target) }}
        onChange={(style) => (size === "xl" ? onRows((current) => setSpacing(current, target, style)) : sizedPatch(target, { style }))}
      />
    );
  };
  /** A row's or column's background: its own at Extra large (any kind), a colour or none at a smaller size (D179). */
  const backgroundFields = (target: Styled, own: ReactNode) => {
    const part = partOf(rows, target) as PageRow | PageColumn | undefined;
    if (!part) return null;
    // A picture's focal point and its pictures by screen size (D971): at Extra large under the background's fields; at a smaller size,
    // that size's picture (a picture is otherwise the same at every size).
    const background = part.background?.type === "image" ? part.background : null;
    // Each change made to the picture background as it is then, not as it was drawn.
    type PictureBackground = Extract<RowBackground, { type: "image" }>;
    const change = (edit: (now: PictureBackground) => PictureBackground) =>
      onRows((current) => {
        const now = (partOf(current, target) as PageRow | PageColumn | undefined)?.background;
        return now?.type === "image" ? patchPart(current, target, { background: edit(now) } as Partial<PartBase>) : current;
      });
    const pictures = background && (
      <PictureSizes
        main={background.image}
        atSize={background.atSize}
        upload={upload}
        cut
        onFocus={(focus) => change((now) => ({ ...now, image: { ...now.image, focus } }))}
        onAtSize={(atSize) => change((now) => ({ ...now, atSize }))}
      />
    );
    if (size === "xl") return (
      <>
        {own}
        {pictures}
      </>
    );
    return pictures ?? <BackgroundAtSize key={size} part={part} size={size} onChange={(patch) => sizedPatch(target, patch)} onPatch={plainPatch(target)} />;
  };

  /** Content's last fold (D631): what it takes from a custom field (was the top of General) and its anchor (was Advanced). */
  const contentAdvanced = (target: Styled, bind?: ReactNode, bound = false) => {
    const part = partOf(rows, target);
    if (!part) return null;
    const taken = new Set(pageParts(rows).flatMap((p) => (p !== part && p.htmlId ? [p.htmlId.trim()] : [])));
    const anchor = part.htmlId?.trim();
    const summary = [bound && pw.summary.field, anchor && fillWords(pw.summary.anchor, { id: anchor })].filter(Boolean).join(" · ") || pw.summary.none;
    return (
      <Fold id="advanced-content" title={pw.folds.advanced} summary={summary} quiet>
        {bind}
        <AnchorField part={part} taken={taken} onChange={plainPatch(target)} />
      </Fold>
    );
  };
  /** Whether the part's sizes scale with the screen (D970): one setting for its text and its spacing, offered in both folds. */
  const fluidField = (target: Styled) => {
    const part = partOf(rows, target);
    if (!part) return null;
    return (
      <Check
        label={w.fields.fluid}
        hint={w.fields.fluidHint}
        checked={part.fluid === true}
        onChange={(on) => onRows((current) => patchPart(current, target, { fluid: on || undefined }))}
      />
    );
  };
  /**
   * Design's folds, the same on every part and in this order (D631): its text (named for what it styles), spacing, border and
   * shadow, and its classes last. Each says its value while closed.
   */
  const designFolds = (target: Styled, font?: string, textTitle?: string) => {
    const part = partOf(rows, target);
    if (!part) return null;
    return (
      <>
        <Fold id="text" title={textTitle ?? pw.folds.text} summary={typographyWords(part.typography, pw)}>
          {typographyFields(target, font)}
          {fluidField(target)}
        </Fold>
        <Fold id="spacing" title={pw.folds.spacing} summary={spacingWords(spacingAt(part, size), pw)}>
          {spacingFields(target)}
          {fluidField(target)}
        </Fold>
        <Fold id="frame" title={pw.folds.frame} summary={frameWords(viewAt(part, size), pw, w.frameFields.borderStyles)}>
          {frameFields(target)}
        </Fold>
        <Fold id="advanced-design" title={pw.folds.advanced} summary={part.className?.trim() || pw.summary.none} quiet>
          <ClassesField part={part} onChange={plainPatch(target)} />
        </Fold>
      </>
    );
  };
  /** Which tabs hold the part's own settings, for their dots. */
  const dotsOf = (target: Styled) => {
    const part = partOf(rows, target);
    if (!part) return {};
    return {
      design: hasOwnStyle(kindOf(target), part),
      motion: Boolean(part.motion && Object.keys(part.motion).length > 0),
      visibility: Boolean(part.visibility?.hideAt?.length || part.visibility?.show !== undefined || (target.kind === "row" && (part as PageRow).modal)),
    };
  };
  /**
   * A part's four tabs (D631): its own content (or layout) with its folds and Advanced last; Design with the screen size at the
   * top, its own look open and the shared folds under it; Motion; Visibility.
   */
  const partTabs = (
    target: Styled,
    tabs: {
      content: ReactNode;
      contentFolds?: ReactNode;
      design?: ReactNode;
      designFolds?: ReactNode;
      /** What no font family means in its text. */
      font?: string;
      /** The text fold's name, for what it styles ("Button text"). */
      textTitle?: string;
      /** Take from field (D118), in Content's Advanced fold. */
      bind?: ReactNode;
      bound?: boolean;
    },
  ) => (
    <SettingsTabs
      key={`${target.kind}-${target.id}`}
      kind={kindOf(target)}
      layout={target.kind !== "block"}
      start={
        dialog?.kind === "edit-block" && dialog.fresh && dialog.blockId === target.id
          ? "content"
          : dialog?.kind === "edit-row" && dialog.fresh && !dialog.columnId && dialog.rowId === target.id
            ? "design"
            : undefined
      }
      dots={dotsOf(target)}
      content={
        <>
          {tabs.content}
          <Folds>
            {tabs.contentFolds}
            {contentAdvanced(target, tabs.bind, tabs.bound)}
          </Folds>
        </>
      }
      design={
        <>
          <DesignSizeStrip />
          {tabs.design}
          <Folds>
            {tabs.designFolds}
            {designFolds(target, tabs.font, tabs.textTitle)}
          </Folds>
        </>
      }
      motion={motionTab(target)}
      visibility={visibilityTab(target)}
    />
  );
  /** The rows and columns a part is in, each opening its settings (D631). */
  const holderTrail = (holderId: string): Crumb[] => {
    const index = rows.findIndex((r) => r.id === holderId);
    if (index >= 0) return [{ label: fillWords(pw.row, { n: index + 1 }), open: () => open({ kind: "edit-row", rowId: holderId, columnId: null }) }];
    // A Columns component's columns (D294): the trail goes on through the component.
    return [...blockTrail(holderId), { label: w.blockNames.columns, open: () => open({ kind: "edit-block", blockId: holderId }) }];
  };
  const columnTrail = (holderId: string, columnId: string): Crumb[] => {
    const index = findHolder(rows, holderId)?.columns.findIndex((c) => c.id === columnId) ?? -1;
    return [...holderTrail(holderId), { label: fillWords(pw.column, { n: index + 1 }), open: () => open({ kind: "edit-row", rowId: holderId, columnId }) }];
  };
  const blockTrail = (blockId: string): Crumb[] => {
    const place = findBlock(rows, blockId);
    if (!place) return [];
    if (place.parent) {
      const faq = findBlock(rows, place.parent.blockId)?.block;
      return [...blockTrail(place.parent.blockId), ...(faq ? [{ label: (w.blockNames as Record<string, string>)[faq.type] ?? faq.type, open: () => editPart(faq.id) }] : [])];
    }
    return columnTrail(place.rowId, place.columnId);
  };
  const trailOf = (target: Styled): Crumb[] => {
    if (target.kind === "block") return blockTrail(target.id);
    if (target.kind === "column" && dialog?.kind === "edit-row") return holderTrail(dialog.rowId);
    return [];
  };
  /** Delete in the part's menu: asked first when the part holds something, as its tools' delete is. */
  const deleteItem = (target: Styled, holder: PageRow | null): MenuItem | null => {
    const part = partOf(rows, target);
    if (!part) return null;
    const icon = <Trash2 aria-hidden className="size-4" />;
    if (target.kind === "column") {
      const column = part as PageColumn;
      const remove = () => onRows((current) => removeColumn(current, column.id));
      // A holder that is not one of the page's rows is a Columns component (D294).
      const note = lastColumnNote(holder ?? undefined, Boolean(holder) && !rows.some((r) => r.id === holder?.id), dw);
      return {
        label: pw.deleteColumn,
        icon,
        danger: true,
        onSelect: () => (columnHasText(column) ? open({ kind: "delete", what: dw.thisColumnAndText, run: remove, note }) : (remove(), onClose())),
      };
    }
    if (target.kind === "row") {
      const row = part as PageRow;
      const remove = () => onRows((current) => removeRow(current, row.id));
      return {
        label: pw.deleteRow,
        icon,
        danger: true,
        onSelect: () => (row.columns.some((c) => c.blocks.some(blockHasContent)) ? open({ kind: "delete", what: pw.thisRow, run: remove }) : (remove(), onClose())),
      };
    }
    const block = part as PageBlock;
    const remove = () => onRows((current) => removeBlock(current, block.id));
    return { label: pw.deleteComponent, icon, danger: true, onSelect: () => (blockHasContent(block) ? open({ kind: "delete", what: pw.thisComponent, run: remove }) : (remove(), onClose())) };
  };
  /**
   * A settings panel's frame for a part (D631): the trail to its row and column, its menu (Copy and Paste style, Duplicate,
   * Delete) and a footer of Save as, a global's controls and what the menu last did, beside Done.
   */
  const chrome = (target: Styled, { save = true }: { save?: boolean } = {}) => {
    const part = partOf(rows, target);
    if (!part) return {};
    const kind = kindOf(target);
    const what = kindName(kind);
    const answer = inAnswer(target);
    const holder = target.kind === "column" && dialog?.kind === "edit-row" ? (findHolder(rows, dialog.rowId) ?? null) : null;
    const draft: SavedPartDraft =
      target.kind === "row" ? { kind: "row", content: part as PageRow } : target.kind === "column" ? { kind: "column", content: part as PageColumn } : { kind: "block", content: part as PageBlock };
    const duplicate =
      target.kind === "row"
        ? () => onRows((current) => duplicateRow(current, target.id, newId))
        : target.kind === "column"
          ? canDuplicateColumn(rows, target.id)
            ? () => onRows((current) => duplicateColumn(current, target.id, newId))
            : null
          : answer
            ? null
            : () => onRows((current) => duplicateBlock(current, target.id, newId));
    const remove = deleteItem(target, holder);
    const items: MenuItem[] = [
      {
        label: pw.copyStyle,
        title: fillWords(pw.copyStyleHint, { what }),
        icon: <Paintbrush aria-hidden className="size-4" />,
        onSelect: () => {
          setCopied(copyStyle(kind, part));
          setNotice(fillWords(pw.styleCopied, { what }));
        },
      },
      {
        label: pw.pasteStyle,
        icon: <ClipboardPaste aria-hidden className="size-4" />,
        disabled: !canPaste(copied, kind),
        title: !copied ? fillWords(pw.pasteNothing, { what }) : copied.kind !== kind ? fillWords(pw.pasteOther, { other: kindName(copied.kind) }) : fillWords(pw.pasteStyleHint, { what }),
        onSelect: () => {
          if (!canPaste(copied, kind)) return;
          onRows((current) => {
            const now = partOf(current, target);
            return now ? patchPart(current, target, pasteStylePatch(now, copied) as Partial<PartBase>) : current;
          });
          setNotice(pw.stylePasted);
        },
      },
      "line",
      ...(duplicate ? [{ label: pw.duplicate, icon: <Copy aria-hidden className="size-4" />, onSelect: duplicate }] : []),
      ...(remove ? (["line", remove] as MenuItem[]) : []),
    ];
    return {
      trail: (<PanelTrail crumbs={trailOf(target)} />),
      actions: (<PartMenu items={items} />),
      footer: (
        <>
          <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
            {/* Save as stays in sight (D46): the footer, not the ⋯ menu, where owners stopped finding it after D631. */}
            {save && !answer && (
              <button
                type="button"
                onClick={() => open({ kind: "save-as", part: draft, back: dialog })}
                className="flex min-h-10 items-center gap-2 rounded-md border border-line px-4 text-sm hover:bg-sunken"
              >
                <BookmarkPlus aria-hidden className="size-4" />
                {pw.saveAs}
              </button>
            )}
            {!answer && (
              <GlobalControls
                id={part.id}
                rows={rows}
                onRows={onRows}
                nameOf={(id) => parts.find((p) => p.id === id)?.name ?? w.frame.global}
                component={target.kind === "block" ? (part as PageBlock) : null}
                parts={parts}
                onSwitch={onSwitchUse}
                onNewVariant={(globalId) => open({ kind: "save-as", part: draft, back: dialog, variantOf: globalId })}
              />
            )}
            <p aria-live="polite" className="text-xs text-muted">
              {notice}
            </p>
          </div>
          {done}
        </>
      ),
    };
  };

  return (
    <SettingsMemoryProvider>
      <SettingsPanel
        open={block?.type === "richText"}
        onClose={onClose}
        title={dw.editRichText}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "richText" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (
              <RichTextEditor
                // A new block opens with nothing written; the editor starts from what is stored.
                key={block.id}
                value={block.doc}
                onChange={(doc) => onRows((current) => updateBlock(current, block.id, (b) => (b.type === "richText" ? { ...b, doc } : b)))}
                label={dw.text}
              />
            ),
            bind: (<BindFields blockType="richText" bind={block.bind} onChange={(bind) => onRows((current) => patchBlock<RichTextBlock>(current, block.id, { bind }))} />),
            bound: Boolean(block.bind),
            font: dw.fonts.body,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "image"}
        onClose={onClose}
        title={w.blockNames.image}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "image" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (
              <>
                <ImageFields block={block} upload={upload} onChange={(next) => onRows((current) => updateBlock(current, block.id, () => next))} />
                {/* Its focal point where a shape cuts it, and its pictures by screen size (D971). */}
                {block.image && (
                  <PictureSizes
                    main={block.image}
                    atSize={block.atSize}
                    upload={upload}
                    cut={Boolean(block.shape)}
                    onFocus={(focus) => onRows((current) => updateBlock(current, block.id, (b) => (b.type === "image" && b.image ? { ...b, image: { ...b.image, focus } } : b)))}
                    onAtSize={(atSize) => onRows((current) => patchBlock<ImageBlock>(current, block.id, { atSize }))}
                  />
                )}
              </>
            ),
            contentFolds: (
              <Fold id="link" title={pw.folds.link} summary={block.href?.trim() || pw.summary.none}>
                <ImageLinkFields block={block} onChange={(next) => onRows((current) => updateBlock(current, block.id, () => next))} />
              </Fold>
            ),
            bind: (<BindFields blockType="image" bind={block.bind} onChange={(bind) => onRows((current) => patchBlock<ImageBlock>(current, block.id, { bind }))} />),
            bound: Boolean(block.bind),
            design: (
              <>
                <ShapeChoice value={block.shape} onChange={(shape) => onRows((current) => patchBlock<ImageBlock>(current, block.id, { shape }))} />
                <ImageSizeFields block={block} onChange={(patch) => onRows((current) => patchBlock<ImageBlock>(current, block.id, patch))} />
              </>
            ),
            // An image's only text is its caption (D631): the fold says so.
            textTitle: fillWords(pw.folds.textOf, { what: w.image.caption }),
            font: dw.fonts.body,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "heading"}
        onClose={onClose}
        title={w.blockNames.heading}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "heading" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (
              <HeadingFields
                block={block}
                otherMainHeading={pageBlocks({ rows }).some((b) => b.id !== block.id && b.type === "heading" && b.level === 1)}
                onChange={(next) => onRows((current) => updateBlock(current, block.id, () => next))}
              />
            ),
            bind: (<BindFields blockType="heading" bind={block.bind} onChange={(bind) => onRows((current) => patchBlock<HeadingBlock>(current, block.id, { bind }))} />),
            bound: Boolean(block.bind),
            textTitle: fillWords(pw.folds.textOf, { what: w.blockNames.heading }),
            font: dw.fonts.heading,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "button"}
        onClose={onClose}
        title={w.blockNames.button}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "button" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (
              <ButtonFields
                block={block}
                popup={<ModalPicker rows={rows} href={block.href} onPick={(href) => onRows((current) => patchBlock<ButtonBlock>(current, block.id, { href }))} />}
                onChange={(next) => onRows((current) => updateBlock(current, block.id, () => next))}
              />
            ),
            contentFolds:
              linkKindOf(block.href) === "address" ? (
                <Fold id="open-in" title={pw.folds.openIn} summary={block.newTab ? pw.summary.newTab : pw.summary.sameTab}>
                  <NewTabField checked={Boolean(block.newTab)} onChange={(newTab) => onRows((current) => patchBlock<ButtonBlock>(current, block.id, { newTab }))} />
                </Fold>
              ) : null,
            bind: (<BindFields blockType="button" bind={block.bind} onChange={(bind) => onRows((current) => patchBlock<ButtonBlock>(current, block.id, { bind }))} />),
            bound: Boolean(block.bind),
            design: (<ButtonStyleFields hover={false} block={block} onChange={(patch) => onRows((current) => patchBlock<ButtonBlock>(current, block.id, patch))} />),
            designFolds: (
              <Fold id="button-hover" title={pw.folds.hover} summary={block.hover ? (blockWords.hover.buttons[block.hover]?.label ?? block.hover) : blockWords.hover.themeChoice}>
                <ButtonHoverField value={block.hover} onChange={(hover) => onRows((current) => patchBlock<ButtonBlock>(current, block.id, { hover }))} />
              </Fold>
            ),
            textTitle: fillWords(pw.folds.textOf, { what: w.blockNames.button }),
            font: dw.fonts.body,
          })
        )}
      </SettingsPanel>

      {/* The newer components, each described in `BLOCK_EDITORS`. */}
      <SettingsPanel
        open={Boolean(editor)}
        onClose={onClose}
        title={editor?.title ?? ""}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block && editor && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<editor.General block={block} context={{ upload, startVideo, editPart, products: grid.actions.advent?.choices }} onChange={(patch) => onRows((current) => patchBlock(current, block.id, patch))} />),
            design: (<>
                {editor.Style && (
                  <editor.Style block={block} context={{ upload, startVideo, editPart }} onChange={(patch) => onRows((current) => patchBlock(current, block.id, patch))} />
                )}
              </>),
            font: editor.font?.fallback,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "product"}
        onClose={onClose}
        title={block?.type === "product" ? w.productParts[block.part] : w.blockNames.product}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "product" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<ProductFields block={block} onChange={(patch) => onRows((current) => patchBlock<ProductBlock>(current, block.id, patch))} />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "site"}
        onClose={onClose}
        title={block?.type === "site" ? w.siteParts[block.part] : w.blockNames.site}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "site" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<SiteFields
                block={block}
                context={{ upload, startVideo, menus: grid.menus, menusHref: grid.menusHref }}
                onChange={(patch) => onRows((current) => patchBlock<SiteBlock>(current, block.id, patch))}
              />),
            design: (<>
                {/* The phone menu button's place in its column (D573): left, centre or right on phones. */}
                {block.part === "menuButton" && (
                  <TextAlignFields what={dw.position} value={block} onChange={(patch) => onRows((current) => patchBlock<SiteBlock>(current, block.id, patch))} />
                )}
              </>),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "menu"}
        onClose={onClose}
        title={w.blockNames.menu}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "menu" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<MenuFields
                block={block}
                menus={grid.menus}
                menusHref={grid.menusHref}
                onChange={(patch) => onRows((current) => patchBlock<MenuBlock>(current, block.id, patch))}
              />),
            design: (<>
                <TextAlignFields
                  what={dw.position}
                  value={block}
                  onChange={(patch) => onRows((current) => patchBlock<MenuBlock>(current, block.id, patch))}
                />
                <MenuHoverFields
                  value={block.itemHover}
                  onChange={(itemHover) => onRows((current) => patchBlock<MenuBlock>(current, block.id, { itemHover }))}
                />
              </>),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "themeStore"}
        onClose={onClose}
        title={block?.type === "themeStore" ? THEME_STORE_PART_COPY[block.part].name : w.blockNames.themeStore}
        {...(block ? chrome({ kind: "block", id: block.id }, { save: false }) : {})}
      >
        {block?.type === "themeStore" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<ThemeStoreFields block={block} onChange={(patch) => onRows((current) => patchBlock<ThemeStoreBlock>(current, block.id, patch))} />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "domainSearch"}
        onClose={onClose}
        title={w.blockNames.domainSearch}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "domainSearch" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<DomainSearchFields block={block} onChange={(patch) => onRows((current) => { return patchBlock<DomainSearchBlock>(current, block.id, patch); })} />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "advent"}
        onClose={onClose}
        title={w.blockNames.advent}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "advent" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<AdventFields block={block} actions={grid.actions.advent} onChange={(patch) => onRows((current) => patchBlock<AdventBlock>(current, block.id, patch))} />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "plans"}
        onClose={onClose}
        title={w.blockNames.plans}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "plans" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<PlansFields
                block={block}
                plans={grid.plans ?? []}
                own={grid.ownPlans === true}
                groups={grid.ownPlans === true ? (grid.planGroups ?? []) : []}
                onChange={(patch) => onRows((current) => patchBlock<PlansBlock>(current, block.id, patch))}
              />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "extensions"}
        onClose={onClose}
        title={w.blockNames.extensions}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "extensions" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<ExtensionsFields
                block={block}
                currencies={planCurrencies(grid.plans ?? [])}
                choices={grid.extensionChoices ?? []}
                labelMax={BUTTON_LABEL_MAX}
                onChange={(patch) => onRows((current) => patchBlock<ExtensionsBlock>(current, block.id, patch))}
              />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "search"}
        onClose={onClose}
        title={w.blockNames.search}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "search" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<Check
                label={dw.searchResults}
                hint={dw.searchResultsHint}
                checked={block.results !== false}
                onChange={(results) => onRows((current) => patchBlock<SearchBlock>(current, block.id, { results: results ? undefined : false }))}
              />),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "storePart"}
        onClose={onClose}
        title={w.blockNames.storePart}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "storePart" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {dw.shows}
                  <select
                    value={block.part}
                    onChange={(event) => onRows((current) => patchBlock<StorePartBlock>(current, block.id, { part: event.target.value as ShopPart }))}
                    className="min-h-10 rounded-md border border-border bg-background px-3 text-sm font-normal"
                  >
                    <optgroup label={dw.wholePages}>
                      {STORE_PART_KEYS.map((part) => (
                        <option key={part} value={part}>
                          {partCopy.part(part).name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={dw.basketNotes}>
                      {STORE_NOTE_KEYS.map((part) => (
                        <option key={part} value={part}>
                          {partCopy.part(part).name}
                        </option>
                      ))}
                    </optgroup>
                    {PIECE_GROUPS.map((group) => (
                      <optgroup key={group.route} label={partCopy.group(group).name}>
                        {piecesOf(group.route).map((part) => (
                          <option key={part} value={part}>
                            {partCopy.part(part).name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <p className="text-sm text-muted">{partCopy.part(block.part).hint}</p>
                <p className="text-sm text-muted">
                  {dw.shopPartWhere}
                </p>
              </div>),
            font: dw.fonts.site,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={block?.type === "contentGrid"}
        onClose={onClose}
        title={w.blockNames.contentGrid}
        {...(block ? chrome({ kind: "block", id: block.id }) : {})}
        wide
      >
        {block?.type === "contentGrid" && (
          partTabs({ kind: "block", id: block.id }, {
            content: (<ContentGridFields
                block={block}
                grid={grid}
                upload={upload}
                onChange={(patch) => onRows((current) => patchBlock<ContentGridBlock>(current, block.id, patch))}
              />),
            design: (<>
                <GridStyleFields
                  block={block}
                  onChange={(patch) => onRows((current) => patchBlock<ContentGridBlock>(current, block.id, patch))}
                />
              </>),
            font: dw.fonts.body,
          })
        )}
      </SettingsPanel>

      <SettingsPanel
        open={Boolean(row)}
        onClose={onClose}
        title={column ? w.savedKinds.column.one : w.savedKinds.row.one}
        {...(row ? chrome(column ? { kind: "column", id: column.id } : { kind: "row", id: row.id }) : {})}
        wide
      >
        {row && column && (
          partTabs({ kind: "column", id: column.id }, {
            content: (
              <>
                {/* How wide it is, in words: a column's width is its row's layout, changed in the row (D631); on a grid row its place, below (D969). */}
                {!isGridRow(row) && (
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium">{pw.width}</span>
                    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-sunken p-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm font-medium">{columnShareWords(row, column)}</span>
                        <span className="text-xs text-muted">{pw.widthFromRow}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => open({ kind: "edit-row", rowId: row.id, columnId: null })}
                        className="min-h-9 rounded-md border border-border bg-background px-3 text-sm"
                      >
                        {pw.changeInRow}
                      </button>
                    </div>
                  </div>
                )}
                <Choices
                  legend={pw.componentsIn}
                  hint={column.inline ? dw.inlineHint : undefined}
                  options={[
                    { value: "stack", label: pw.oneUnder },
                    { value: "inline", label: pw.sideBySide },
                  ]}
                  value={column.inline ? "inline" : "stack"}
                  onChange={(next) =>
                    onRows((current) => patchColumn(current, column.id, next === "inline" ? { inline: true } : { inline: undefined, justify: undefined }))
                  }
                />
                {column.inline && (
                  <Choices
                    legend={dw.whereTheySit}
                    options={(Object.keys(COLUMN_JUSTIFY) as ColumnJustify[]).map((value) => ({ value, label: dw.justify[value] }))}
                    value={column.justify ?? "start"}
                    onChange={(justify) => onRows((current) => patchColumn(current, column.id, { justify: justify === "start" ? undefined : justify }))}
                  />
                )}
              </>
            ),
            contentFolds: (
              <>
                <Fold id="column-link" title={pw.folds.link} summary={column.link?.href.trim() || pw.summary.off}>
                  <ColumnLinkFields link={column.link} onChange={(link) => onRows((current) => patchColumn(current, column.id, { link }))} />
                </Fold>
                <Fold
                  id="width-order"
                  title={isGridRow(row) ? gw.place : pw.folds.widthOrder}
                  summary={
                    column.area
                      ? fillWords(gw.summary, column.area)
                      : isGridRow(row)
                        ? gw.auto
                        : column.width !== undefined || column.order !== undefined
                          ? pw.summary.own
                          : pw.summary.fromLayout
                  }
                >
                  <GridPlaceFields column={column} row={row} onChange={(patch) => onRows((current) => patchColumn(current, column.id, patch))}>
                    <ColumnSizeFields column={column} row={row} onChange={(patch) => onRows((current) => patchColumn(current, column.id, patch))} />
                  </GridPlaceFields>
                </Fold>
              </>
            ),
            design: backgroundFields(
              { kind: "column", id: column.id },
              <BackgroundFields
                value={column.background}
                upload={upload}
                // Columns are offered no video (only rows take one).
                onChange={(background) =>
                  onRows((current) => patchColumn(current, column.id, { background: background?.type === "video" ? undefined : background }))
                }
                backdropBlur={column.backdropBlur}
                onBackdropBlur={(backdropBlur) => onRows((current) => patchColumn(current, column.id, { backdropBlur }))}
                target="column"
                motion={column.backgroundMotion}
                onMotion={(backgroundMotion) => onRows((current) => patchColumn(current, column.id, { backgroundMotion }))}
                backdrop={{
                  layers: column.backgroundLayers,
                  hue: column.backgroundHue,
                  onBackdrop: (patch) => onRows((current) => patchColumn(current, column.id, patch)),
                  onLayers: (backgroundLayers) => onRows((current) => patchColumn(current, column.id, { backgroundLayers })),
                  onHue: (backgroundHue) => onRows((current) => patchColumn(current, column.id, { backgroundHue })),
                }}
                mark={<SizeMark part={column} field="background" label={dw.background} onPatch={plainPatch({ kind: "column", id: column.id })} />}
              />,
            ),
          })
        )}
        {row && !column && (
          partTabs({ kind: "row", id: row.id }, {
            // Layout (D631): its columns, its width and its height; the rest folded. Choosing fewer columns asks what to do with what they hold.
            content: (
              <>
                {!isGridRow(row) && (
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium">{w.row.columns}</span>
                    {layoutChoice(row)}
                  </div>
                )}
                {/* Or a grid of its own (D969): columns of several sizes, or over each other. */}
                <GridChoice
                  row={row}
                  onGrid={(preset, dropped) => onRows((current) => toGrid(current, row.id, preset, newId, dropped))}
                  onLeave={() => onRows((current) => fromGrid(current, row.id))}
                />
                <RowLayoutFields row={row} onChange={(patch) => onRows((current) => patchRow(current, row.id, patch))} />
              </>
            ),
            contentFolds: (
              <>
                <Fold id="row-columns" title={pw.folds.columns} summary={rowColumnWords(row)}>
                  <RowColumnFields row={row} onChange={(patch) => onRows((current) => patchRow(current, row.id, patch))} />
                  <GridTrackFields row={row} onChange={(patch) => onRows((current) => patchRow(current, row.id, patch))} />
                </Fold>
                <Fold id="row-max" title={pw.folds.maxWidth} summary={row.contentMax ? fillWords(pw.summary.px, { n: row.contentMax }) : pw.summary.themeDefault}>
                  <RowContentMaxField row={row} onChange={(patch) => onRows((current) => patchRow(current, row.id, patch))} />
                </Fold>
              </>
            ),
            // A row's section style is a look (D631): first under Design, over its background.
            design: (
              <>
                <SectionStyleField row={row} onChange={(patch) => onRows((current) => patchRow(current, row.id, patch))} />
                {backgroundFields(
                  { kind: "row", id: row.id },
                  <BackgroundFields
                    value={row.background}
                    upload={upload}
                    startVideo={startVideo}
                    onChange={(background) => onRows((current) => patchRow(current, row.id, { background }))}
                    backdropBlur={row.backdropBlur}
                    onBackdropBlur={(backdropBlur) => onRows((current) => patchRow(current, row.id, { backdropBlur }))}
                    fixed={row.backgroundFixed}
                    // Ticked with a picture or video, a row with no height becomes a window as tall as the screen (D951).
                    onFixed={(on) => onRows((current) => patchRow(current, row.id, fixedPatch(current.find((r) => r.id === row.id) ?? row, on)))}
                    align={row.backgroundAlign}
                    onAlign={(backgroundAlign) => onRows((current) => patchRow(current, row.id, { backgroundAlign }))}
                    steady={row.backgroundSteady}
                    onSteady={(on) => onRows((current) => patchRow(current, row.id, { backgroundSteady: on || undefined }))}
                    target="row"
                    motion={row.backgroundMotion}
                    onMotion={(backgroundMotion) => onRows((current) => patchRow(current, row.id, { backgroundMotion }))}
                    backdrop={{
                      layers: row.backgroundLayers,
                      hue: row.backgroundHue,
                      onBackdrop: (patch) => onRows((current) => patchRow(current, row.id, patch)),
                      onLayers: (backgroundLayers) => onRows((current) => patchRow(current, row.id, { backgroundLayers })),
                      onHue: (backgroundHue) => onRows((current) => patchRow(current, row.id, { backgroundHue })),
                    }}
                    mark={<SizeMark part={row} field="background" label={dw.background} onPatch={plainPatch({ kind: "row", id: row.id })} />}
                  />,
                )}
              </>
            ),
          })
        )}
      </SettingsPanel>

      <Modal
        open={dialog?.kind === "delete"}
        onClose={onClose}
        title={dw.deleteTitle}
        footer={
          <>
            <button type="button" onClick={onClose} className="min-h-10 rounded-md border border-border px-4 text-sm">
              {dw.keepIt}
            </button>
            <button
              type="button"
              onClick={() => {
                if (dialog?.kind === "delete") dialog.run();
                onClose();
              }}
              className="min-h-10 rounded-md bg-red-700 px-4 text-sm font-medium text-white"
            >
              {w.tools.delete}
            </button>
          </>
        }
      >
        <p className="text-sm">{fillWords(dw.deleteText, { what: dialog?.kind === "delete" ? dialog.what : "" })}</p>
        {dialog?.kind === "delete" && dialog.note && <p className="mt-2 text-sm font-medium">{dialog.note}</p>}
      </Modal>

      {dialog?.kind === "save-as" && (
        <SaveAsDialog
          create={grid.actions.createPart}
          sharing={sharing}
          part={dialog.part}
          variantOf={dialog.variantOf ? variantChoice(parts, dialog.variantOf) : undefined}
          onCancel={() => (dialog.back ? open(dialog.back) : onClose())}
          onSaved={(next, id, global) => {
            onParts(next, id);
            // Saved as global (D98): the part on the page is its first use. A new variant (D967): this use is its first.
            if (global) onRows((current) => markUse(current, dialog.part.content.id, id));
            onClose();
          }}
        />
      )}

      {savedPart?.kind === "page" && (
        <SavedLayoutDialog
          key={savedPart.id + savedPart.updatedAt}
          actions={grid.actions}
          part={savedPart}
          fits={fitsPage({ kind: "page", pageType: savedPart.content.pageType }, pageType)}
          onClose={onClose}
          onParts={onParts}
          onUse={() => {
            onUse(savedPart);
            onClose();
          }}
          onEditOnCanvas={() => onEditOnCanvas(savedPart)}
        />
      )}

      {savedPart && savedPart.kind !== "page" && (
        <SavedPartDialog
          key={savedPart.id + savedPart.updatedAt}
          actions={grid.actions}
          part={savedPart}
          onClose={onClose}
          onParts={onParts}
          onUse={() => {
            onUse(savedPart);
            onClose();
          }}
          onEditOnCanvas={() => onEditOnCanvas(savedPart)}
          upload={upload}
        />
      )}
    </SettingsMemoryProvider>
  );
}

// ---------------------------------------------------------------------------
// Translating (D55)
// ---------------------------------------------------------------------------

/** In place of the sidebar while translating: what can be done here, and where the rest is. */
function TranslateNote({ translate, id, hidden, header }: { translate: Translating; id: string; hidden: boolean; header: ReactNode }) {
  const tw = useAdminText("builder").translate;
  return (
    <section id={id} hidden={hidden} aria-labelledby="translate-heading" className={`flex flex-col gap-3 rounded-lg border border-border bg-background p-5 text-sm ${STANDALONE}`}>
      <div className="flex items-start justify-between gap-2">
        <h2 id="translate-heading" className="font-medium">
          {fillWords(tw.into, { lang: translate.name })}
        </h2>
        {header}
      </div>
      <p>
        {tw.pointBefore} <strong>{tw.press}</strong> {fillWords(tw.pointAfter, { lang: translate.name })}
      </p>
      <p className="text-muted">{fillWords(tw.leftAsIs, { main: translate.mainName })}</p>
    </section>
  );
}

const translateField = "min-h-10 w-full rounded-md border border-border bg-background px-3 text-sm";

/** The main language's text beside the one being written. */
function Original({ mainName, text }: { mainName: string; text: string }) {
  const tw = useAdminText("builder").translate;
  if (!text.trim()) return null;
  return (
    <div className="rounded-md bg-surface p-3 text-sm">
      <span className="block text-xs text-muted">{fillWords(tw.inMain, { main: mainName })}</span>
      <span className="whitespace-pre-line">{text}</span>
    </div>
  );
}

/** One line (or a few) of text in the language being translated into. */
function TranslateText({
  label,
  value,
  max,
  original,
  mainName,
  multiline = false,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  original: string;
  mainName: string;
  multiline?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          maxLength={max}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          className={`${translateField} py-2`}
        />
      ) : (
        <input id={id} value={value} maxLength={max} onChange={(event) => onChange(event.target.value)} className={translateField} />
      )}
      <Original mainName={mainName} text={original} />
    </div>
  );
}

/** A saved component of a newer kind (D91), with its General fields from `BLOCK_EDITORS`. */
function SavedBlockFields({ block, upload, onChange }: { block: PageBlock; upload: Upload | null; onChange: (patch: Partial<PageBlock>) => void }) {
  const editor = editorFor(block, useBlocksPanelText());
  const w = useAdminText("builder");
  if (!editor) return <p className="text-sm text-muted">{fillWords(w.savedPart.whereUsed, { block: w.blockNames[block.type] })}</p>;
  return <editor.General block={block} context={{ upload, startVideo: null }} onChange={onChange} />;
}

/** A block's texts in the language being translated into, as `mapBlockTexts()` lists them, each beside the main language's. */
function TranslateBlockTexts({
  block,
  original,
  name,
  mainName,
  onChange,
}: {
  block: PageBlock;
  original: PageBlock | null;
  name: string;
  mainName: string;
  onChange: (block: PageBlock) => void;
}) {
  const fields = blockTextFields(block);
  const tw = useAdminText("builder").translate;
  const was = new Map(original ? blockTextFields(original).map((field) => [field.key, field.value]) : []);
  if (fields.length === 0) return <p className="text-sm text-muted">{tw.noText}</p>;
  return (
    <div className="flex flex-col gap-5">
      {fields.map((field) => {
        const before = was.get(field.key);
        return typeof field.value === "string" ? (
          <TranslateText
            key={field.key}
            label={fillWords(tw.fieldIn, { label: field.label, lang: name })}
            value={field.value}
            max={field.max}
            original={typeof before === "string" ? before : ""}
            mainName={mainName}
            multiline={field.max > 120}
            onChange={(value) => onChange(setBlockText(block, field.key, value))}
          />
        ) : (
          <div key={field.key} className="flex flex-col gap-3">
            <RichTextEditor value={field.value} onChange={(doc) => onChange(setBlockText(block, field.key, doc))} label={fillWords(tw.fieldIn, { label: field.label, lang: name })} />
            <Original mainName={mainName} text={before && typeof before !== "string" ? richTextPlain(before) : ""} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * The dialogs while translating (D55): a part's texts only, each beside
 * the main language's. A text left as it was keeps showing in that language.
 */
function TranslateDialogs({
  dialog,
  rows,
  onRows,
  onClose,
  translate,
}: {
  dialog: Dialog | null;
  rows: PageRow[];
  onRows: Rows;
  onClose: () => void;
  translate: Translating;
}) {
  const { name, mainName, source } = translate;
  const w = useAdminText("builder");
  const tw = w.translate;
  const block = dialog?.kind === "edit-block" ? findBlock(rows, dialog.blockId)?.block : null;
  const original = block ? findBlock(source, block.id)?.block : null;
  // A Columns component's column (D294) is set in the row its columns are laid out in.
  const row = dialog?.kind === "edit-row" ? findHolder(rows, dialog.rowId) : null;
  const column = dialog?.kind === "edit-row" && dialog.columnId ? row?.columns.find((c) => c.id === dialog.columnId) : null;
  const originalColumn = column ? [...source.flatMap((r) => r.columns), ...nestedColumns(source)].find((c) => c.id === column.id) : null;
  const set = <T extends PageBlock>(patch: Partial<T>) => {
    if (block) onRows((current) => updateBlock(current, block.id, (b) => ({ ...b, ...patch }) as PageBlock));
  };
  const texts = (b: PageBlock, o: PageBlock | null | undefined) => {
    const was = <K extends string>(key: K) => ((o as Record<K, unknown> | null | undefined)?.[key] as string | undefined) ?? "";
    switch (b.type) {
      case "richText":
        return (
          <div className="flex flex-col gap-3">
            <RichTextEditor key={b.id} value={b.doc} onChange={(doc) => set<RichTextBlock>({ doc })} label={fillWords(tw.textIn, { lang: name })} />
            <Original mainName={mainName} text={o?.type === "richText" ? richTextPlain(o.doc) : ""} />
          </div>
        );
      case "heading":
        return (
          <TranslateText label={fillWords(tw.headingIn, { lang: name })} value={b.text} max={HEADING_MAX} original={was("text")} mainName={mainName} onChange={(text) => set<HeadingBlock>({ text })} />
        );
      case "button":
        return (
          <TranslateText label={fillWords(tw.buttonIn, { lang: name })} value={b.label} max={BUTTON_LABEL_MAX} original={was("label")} mainName={mainName} onChange={(label) => set<ButtonBlock>({ label })} />
        );
      case "image":
        return (
          <div className="flex flex-col gap-5">
            {b.image && (
              <TranslateText
                label={fillWords(tw.altIn, { lang: name })}
                value={b.image.alt}
                max={ALT_MAX}
                original={o?.type === "image" ? (o.image?.alt ?? "") : ""}
                mainName={mainName}
                multiline
                onChange={(alt) => set<ImageBlock>({ image: b.image && { ...b.image, alt } })}
              />
            )}
            <TranslateText label={fillWords(tw.captionIn, { lang: name })} value={b.caption} max={ALT_MAX} original={was("caption")} mainName={mainName} onChange={(caption) => set<ImageBlock>({ caption })} />
          </div>
        );
      case "product":
        return (
          <div className="flex flex-col gap-5">
            <p className="text-sm text-muted">
              {fillWords(tw.productTexts, { lang: name })} {b.heading ? tw.productHeading : tw.noText}
            </p>
            {b.heading && (
              <TranslateText label={fillWords(tw.headingIn, { lang: name })} value={b.heading} max={HEADING_MAX} original={was("heading")} mainName={mainName} onChange={(heading) => set<ProductBlock>({ heading })} />
            )}
          </div>
        );
      case "contentGrid":
        // A grid of custom items (D155) has its items' words to translate: the generic list has them all, with the grid's own.
        if (!sourceTraits(b.source).lookedUp) {
          return <TranslateBlockTexts block={b} original={o ?? null} name={name} mainName={mainName} onChange={(next) => onRows((current) => updateBlock(current, b.id, () => next))} />;
        }
        return (
          <div className="flex flex-col gap-5">
            <p className="text-sm text-muted">
              {fillWords(tw.gridTexts, { lang: name })}
            </p>
            <TranslateText label={fillWords(tw.buttonIn, { lang: name })} value={b.buttonLabel} max={BUTTON_LABEL_MAX} original={was("buttonLabel")} mainName={mainName} onChange={(buttonLabel) => set<ContentGridBlock>({ buttonLabel })} />
            <TranslateText label={fillWords(tw.emptyIn, { lang: name })} value={b.emptyText} max={300} original={was("emptyText")} mainName={mainName} onChange={(emptyText) => set<ContentGridBlock>({ emptyText })} />
          </div>
        );
      default:
        // The newer components: every text they list in `mapBlockTexts()`, each beside the main language's.
        return <TranslateBlockTexts block={b} original={o ?? null} name={name} mainName={mainName} onChange={(next) => onRows((current) => updateBlock(current, b.id, () => next))} />;
    }
  };
  const done = (
    <button type="button" onClick={onClose} className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background">
      {w.dialogs.done}
    </button>
  );
  return (
    <>
      <Modal open={Boolean(block)} onClose={onClose} title={block ? fillWords(tw.translateThis, { block: w.blockNames[block.type].toLowerCase() }) : w.tools.translate} footer={done} wide>
        {block && texts(block, original)}
      </Modal>
      <Modal open={Boolean(column?.link)} onClose={onClose} title={tw.columnLink} footer={done}>
        {column?.link && (
          <TranslateText
            label={fillWords(tw.linkIn, { lang: name })}
            value={column.link.label}
            max={200}
            original={originalColumn?.link?.label ?? ""}
            mainName={mainName}
            onChange={(label) => {
              const link = column.link && { ...column.link, label };
              onRows((current) => patchColumn(current, column.id, { link }));
            }}
          />
        )}
      </Modal>
    </>
  );
}

/** A row's layout: one choice for its line, or one for each of its lines of columns (D187). */
/**
 * A row's layout, or each of its lines' (D187). A layout with fewer columns that would take away columns holding something is
 * asked about first, under the line: what they hold is deleted with them (the main choice) or moved to the last column that stays.
 */
function RowLayoutChoice({ row, onLayout }: { row: PageRow; onLayout: (line: number, layout: RowLayout, dropped: DroppedColumns) => void }) {
  const layouts = rowLayouts(row);
  const lw = useAdminText("builderPanel").layoutChoice;
  const [asked, setAsked] = useState<{ line: number; layout: RowLayout } | null>(null);
  const choose = (line: number, layout: RowLayout) => {
    if (columnsLostTo(row, line, layout).length === 0) {
      setAsked(null);
      onLayout(line, layout, "move");
    } else setAsked({ line, layout });
  };
  const question = (line: number) =>
    asked?.line === line && (
      <LostColumnsQuestion
        row={row}
        line={line}
        layout={asked.layout}
        onAnswer={(dropped) => {
          setAsked(null);
          if (dropped) onLayout(line, asked.layout, dropped);
        }}
      />
    );
  if (layouts.length === 1)
    return (
      <div className="flex flex-col gap-3">
        <LayoutChoice value={row.layout} onChange={(layout) => choose(0, layout)} />
        {question(0)}
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      {layouts.map((layout, i) => (
        <div key={i} className="flex flex-col gap-2">
          <p className="text-sm font-medium">{fillWords(lw.line, { n: i + 1 })}</p>
          <LayoutChoice label={fillWords(lw.lineLayout, { n: i + 1 })} value={layout} onChange={(next) => choose(i, next)} />
          {question(i)}
        </div>
      ))}
      <p className="text-xs text-muted">{lw.linesHint}</p>
    </div>
  );
}

/**
 * Asked when a line's new layout has fewer columns and those that go hold something: which columns, how many components, and
 * whether they go with their columns or move to the last column that stays. Its first button takes the focus, so the keyboard is
 * where the answer is; nothing changes until it is answered (`null`: the layout is kept).
 */
function LostColumnsQuestion({
  row,
  line,
  layout,
  onAnswer,
}: {
  row: PageRow;
  line: number;
  layout: RowLayout;
  onAnswer: (dropped: DroppedColumns | null) => void;
}) {
  const w = useBuilderPanelText();
  const lw = w.layoutChoice;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const lost = columnsLostTo(row, line, layout);
  if (lost.length === 0) return null;
  // Columns are numbered in the row, as the canvas names them; the last that stays is the line's new last column.
  const numbers = lost.map((column) => row.columns.findIndex((c) => c.id === column.id) + 1);
  const offset = linesOf(row)
    .slice(0, line)
    .reduce((n, earlier) => n + earlier.columns.length, 0);
  const stays = offset + ROW_LAYOUTS[layout].widths.length;
  const listed = numbers.length === 1 ? String(numbers[0]) : `${numbers.slice(0, -1).join(", ")} ${lw.and} ${numbers[numbers.length - 1]}`;
  const count = countWords(
    lost.reduce((n, column) => n + column.blocks.length, 0),
    w.saved.components,
  );
  return (
    <div role="group" aria-labelledby={`lost-${row.id}-${line}`} className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3">
      <p id={`lost-${row.id}-${line}`} role="status" className="text-sm">
        {fillWords(numbers.length === 1 ? lw.lostOne : lw.lostMany, { columns: listed, count })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          ref={first}
          type="button"
          onClick={() => onAnswer("delete")}
          className="min-h-10 rounded-md bg-red-700 px-4 text-sm font-medium text-white"
        >
          {lw.deleteThem}
        </button>
        <button type="button" onClick={() => onAnswer("move")} className="min-h-10 rounded-md border border-border px-4 text-sm">
          {fillWords(lw.moveThem, { n: stays })}
        </button>
        <button type="button" onClick={() => onAnswer(null)} className="min-h-10 rounded-md px-4 text-sm underline">
          {lw.keepLayout}
        </button>
      </div>
    </div>
  );
}

/** The nine layouts to choose from, as pictures. */
function LayoutChoice({ value, onChange, label }: { value: RowLayout; onChange: (layout: RowLayout) => void; label?: string }) {
  const w = useBuilderPanelText();
  return (
    <div role="radiogroup" aria-label={label ?? w.layoutChoice.layout} className="grid grid-cols-3 gap-3">
      {ROW_LAYOUT_KEYS.map((layout) => (
        <button
          key={layout}
          type="button"
          role="radio"
          aria-checked={value === layout}
          onClick={() => onChange(layout)}
          className="flex flex-col gap-2 rounded-md border border-transparent p-2 text-left hover:bg-surface aria-checked:border-blue-600 aria-checked:bg-blue-50 dark:aria-checked:bg-blue-950"
        >
          <LayoutPreview layout={layout} />
          <span className="text-xs">{w.layouts[layout]}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A part's place among globals' uses (D98), in its settings: a use says
 * whose it is and can be unlinked (made this page's own copy); a part
 * inside a use can be this page's own, or shared again.
 */
function GlobalControls({
  id,
  rows,
  onRows,
  nameOf,
  component,
  parts,
  onSwitch,
  onNewVariant,
}: {
  id: string;
  rows: PageRow[];
  onRows: Rows;
  nameOf: (globalId: string) => string;
  /** The part, when it is a component: inside a use, its words can be each page's own (D967). */
  component: PageBlock | null;
  /** The owner's saved parts: a use's variants (D967). */
  parts: SavedPart[];
  onSwitch: (id: string, global: GlobalPart) => void;
  /** Opens New variant of the global (D967). */
  onNewVariant: (globalId: string) => void;
}) {
  const place = usePlace(rows, id);
  const gw = useAdminText("builderPanel").global;
  if (!place || (!place.global && !place.within)) return null;
  const within = place.within;
  const variants = place.global ? variantsOf(parts, place.global) : [];
  const ownable = within && !within.shared && !place.inLocal;
  // A component's words can be each page's own (D967); a use inside the use, or another part, is all or nothing.
  const words = ownable && !place.global && component && canOwnContent(component) ? component : null;
  const pictureOnly = words && (words.type === "image" || words.type === "animation" || words.type === "beforeAfter");
  return (
    <>
      {place.global && (
        <>
          <span
            className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-900 dark:bg-violet-950 dark:text-violet-100"
            title={gw.everyPage}
          >
            {fillWords(gw.mark, { name: nameOf(place.global) })}
          </span>
          {variants.length > 1 && (
            <label className="flex items-center gap-2 text-sm" title={fillWords(gw.variantHint, { name: nameOf(place.global) })}>
              {gw.variant}
              <Select
                dense
                value={place.global}
                data-variant-choice=""
                onChange={(event) => {
                  const chosen = parts.find((p) => p.id === event.target.value);
                  const global = chosen ? globalOf(chosen) : null;
                  if (global) onSwitch(id, global);
                }}
              >
                {variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {variants.length > 0 && (
            <button
              type="button"
              onClick={() => onNewVariant(place.global!)}
              title={fillWords(gw.newVariantHint, { name: nameOf(place.global) })}
              className="min-h-10 rounded-md border border-border px-3 text-sm"
            >
              {gw.newVariant}
            </button>
          )}
          <button
            type="button"
            onClick={() => onRows((current) => detachUse(current, id))}
            title={gw.unlinkHint}
            className="min-h-10 rounded-md border border-border px-3 text-sm"
          >
            {gw.unlink}
          </button>
        </>
      )}
      {words && (
        <label className="flex items-center gap-2 text-sm" title={gw.ownHint}>
          {gw.own}
          <Select
            dense
            value={ownShare(words)}
            data-own-share=""
            onChange={(event) => onRows((current) => setOwnShare(current, id, event.target.value as OwnShare))}
          >
            <option value="none">{gw.ownOptions.none}</option>
            <option value="words">{pictureOnly ? gw.ownOptions.picture : gw.ownOptions.words}</option>
            <option value="all">{gw.ownOptions.all}</option>
          </Select>
        </label>
      )}
      {ownable && !words && (
        <label className="flex items-center gap-2 text-sm" title={fillWords(gw.notShared, { name: nameOf(within.global) })}>
          <input type="checkbox" checked={place.local} onChange={(event) => onRows((current) => setLocal(current, id, event.target.checked))} />
          {gw.onlyHere}
        </label>
      )}
      {within && within.shared && !place.global && <span className="text-xs text-muted">{fillWords(gw.partOf, { name: nameOf(within.global) })}</span>}
      {place.inLocal && !place.global && <span className="text-xs text-muted">{gw.pagesOwn}</span>}
    </>
  );
}

/** A global as New variant names it (D967): its name, and the next variant's name to start from. */
function variantChoice(parts: SavedPart[], globalId: string): { id: string; name: string; suggested: string } | undefined {
  const global = parts.find((p) => p.id === globalId);
  if (!global) return undefined;
  const family = variantsOf(parts, globalId);
  const base = family[0]?.name ?? global.name;
  return { id: global.id, name: global.name, suggested: `${base} ${family.length + 1}`.slice(0, SAVED_NAME_MAX) };
}

/** Names a row, column or component and saves it under Saved (D46). */
function SaveAsDialog({
  create,
  sharing: canShare,
  part,
  variantOf,
  onCancel,
  onSaved,
}: {
  create: PageOwnerContext["actions"]["createPart"];
  /** Offers who else can use it (D125): a store's builder only. */
  sharing: boolean;
  part: SavedPartDraft;
  /** A new variant of this global (D967): global, in its family, named from the next variant's name. */
  variantOf?: { id: string; name: string; suggested: string };
  onCancel: () => void;
  onSaved: (parts: SavedPart[], id: string, global: boolean) => void;
}) {
  const id = useId();
  const [name, setName] = useState(variantOf?.suggested ?? "");
  const [global, setGlobal] = useState(Boolean(variantOf));
  const gw = useAdminText("builderPanel").global;
  const [shared, setShared] = useState<PartSharing>("private");
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const w = useAdminText("builder");
  const sw = w.savedPart;
  const kind = w.savedKinds[part.kind].one.toLowerCase();
  const submit = () =>
    start(async () => {
      const sharing = canShare && !variantOf ? { sharing: shared } : {};
      const family = variantOf ? { family: variantOf.id } : {};
      // A global's content gets ids of its own; the part on the page keeps its ids and becomes its first use.
      const result = await create(
        global ? { kind: part.kind, content: globalContent(part.kind, part.content), name, global, ...sharing, ...family } : { ...part, name, ...sharing },
      );
      if (result.ok) onSaved(result.parts, result.id, global);
      else setProblems(result.problems);
    });
  return (
    <Modal
      open
      onClose={onCancel}
      title={variantOf ? fillWords(gw.variantTitle, { name: variantOf.name }) : fillWords(sw.saveThis, { kind })}
      footer={
        <>
          <button type="button" onClick={onCancel} className="min-h-10 rounded-md border border-border px-4 text-sm">
            {sw.cancel}
          </button>
          <button
            type="submit"
            form={`${id}-form`}
            disabled={busy}
            className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? sw.saving : sw.save}
          </button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-3"
      >
        <label htmlFor={`${id}-name`} className="text-sm font-medium">
          {sw.name}
        </label>
        <input
          id={`${id}-name`}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setProblems([]);
          }}
          maxLength={SAVED_NAME_MAX}
          required
          autoFocus
          placeholder={sw.namePlaceholders[part.kind === "row" ? "row" : part.kind === "column" ? "column" : "block"]}
          className={field}
        />
        {!variantOf && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={global} onChange={(event) => setGlobal(event.target.checked)} className="mt-1" />
            <span>
              <span className="font-medium">{w.frame.global}</span>
              <span className="block text-xs text-muted">{fillWords(sw.globalHint, { kind })}</span>
            </span>
          </label>
        )}
        <p className="text-xs text-muted">
          {variantOf ? gw.variantNote : fillWords(global ? sw.addedGlobal : sw.added, { kind })}
        </p>
        {canShare && !variantOf && <SharingChoice value={shared} onChange={setShared} />}
        {problems.length > 0 && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {problems.join(" ")}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** Over the canvas while a saved part is edited on it (D46, D127): whose content this is, and the way to save it or go back to the page. */
function PartCanvasBar({
  part,
  dirty,
  saving,
  problem,
  onSave,
  onBack,
}: {
  part: SavedPart;
  dirty: boolean;
  saving: boolean;
  problem: string | null;
  onSave: () => void;
  onBack: () => void;
}) {
  const w = useAdminText("builder");
  const pw = w.partCanvas;
  const kind = w.savedKinds[part.kind].one.toLowerCase();
  return (
    <div role="region" aria-label={fillWords(pw.save, { kind })} data-part-canvas="" className="flex flex-col gap-2 rounded-panel border border-insight-line bg-insight-soft p-3 text-sm text-ink">
      <p>{fillWords(part.global && part.kind !== "page" ? pw.editingGlobal : pw.editing, { kind, name: part.name })}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !dirty}
          className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
        >
          {saving ? pw.saving : fillWords(pw.save, { kind })}
        </button>
        <button type="button" onClick={onBack} disabled={saving} className="min-h-10 rounded-md border border-border bg-card px-4 text-sm">
          {dirty ? pw.discard : pw.back}
        </button>
      </div>
      {problem && (
        <p role="alert" className="text-danger-text">
          {problem}
        </p>
      )}
    </div>
  );
}

/**
 * A saved part, opened from Saved: its name and content to change, and ways
 * to add it to the page or delete it. Changes reach pages that use it from
 * then on, never the pages that already have it.
 */
function SavedPartDialog({
  actions,
  part,
  onClose,
  onParts,
  onUse,
  onEditOnCanvas,
  upload,
}: {
  actions: PageOwnerContext["actions"];
  part: PlainPart;
  onClose: () => void;
  onParts: (parts: SavedPart[]) => void;
  onUse: () => void;
  /** Its content on the canvas instead, with every component's settings (D46). */
  onEditOnCanvas: () => void;
  upload: Upload | null;
}) {
  const id = useId();
  const [name, setName] = useState(part.name);
  // Global (D98): its pages follow its changes; turned off, they keep what they have as their own.
  const [global, setGlobal] = useState(part.global);
  // The content as one row, whatever the kind, so the same edits apply.
  const [rows, setRows] = useState<PageRow[]>(() =>
    part.kind === "row"
      ? [part.content]
      : part.kind === "column"
        ? [{ id: "saved-row", type: "row", layout: "1", columns: [part.content] }]
        : [{ id: "saved-row", type: "row", layout: "1", columns: [{ id: "saved-column", blocks: [part.content] }] }],
  );
  const [dirty, setDirty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const change: Rows = (update) => {
    setRows(update);
    setDirty(true);
  };
  const content = (): SavedPartDraft =>
    part.kind === "row"
      ? { kind: "row", content: rows[0] }
      : part.kind === "column"
        ? { kind: "column", content: rows[0].columns[0] }
        : { kind: "block", content: rows[0].columns[0].blocks[0] };
  const save = () =>
    start(async () => {
      const result = await actions.updatePart(part.id, { ...content(), name, global, sharing: part.sharing });
      if (!result.ok) return setProblems(result.problems);
      onParts(result.parts);
      onClose();
    });
  const remove = () =>
    start(async () => {
      const result = await actions.deletePart(part.id);
      if (result.ok) onParts(result.parts);
      onClose();
    });
  const row = rows[0];
  const w = useBuilderPanelText();
  const sw = w.savedPart;

  return (
    <Modal
      open
      onClose={onClose}
      title={fillWords(sw.title, { kind: w.savedKinds[part.kind].one.toLowerCase() })}
      wide
      footer={
        confirmDelete ? (
          <>
            <span className="mr-auto self-center text-sm">
              {fillWords(part.global ? sw.deleteGlobal : sw.deleteCopy, { name: part.name })}
            </span>
            <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-10 rounded-md border border-border px-4 text-sm">
              {w.dialogs.keepIt}
            </button>
            <button type="button" onClick={remove} disabled={busy} className="min-h-10 rounded-md bg-red-700 px-4 text-sm font-medium text-white">
              {w.tools.delete}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setConfirmDelete(true)} className="mr-auto min-h-10 px-2 text-sm text-red-700 underline dark:text-red-400">
              {w.tools.delete}
            </button>
            <button
              type="button"
              onClick={onEditOnCanvas}
              disabled={dirty}
              title={dirty ? sw.saveFirst : undefined}
              className="min-h-10 rounded-md border border-border px-4 text-sm disabled:opacity-40"
            >
              {sw.editOnCanvas}
            </button>
            <button
              type="button"
              onClick={onUse}
              disabled={dirty}
              title={dirty ? sw.saveFirst : undefined}
              className="min-h-10 rounded-md border border-border px-4 text-sm disabled:opacity-40"
            >
              {sw.addToPage}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy || (!dirty && name === part.name && global === part.global)}
              className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
            >
              {busy ? sw.saving : sw.saveChanges}
            </button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            {sw.name}
          </label>
          <input
            id={`${id}-name`}
            value={name}
            maxLength={SAVED_NAME_MAX}
            onChange={(event) => setName(event.target.value)}
            className={field}
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={global} onChange={(event) => setGlobal(event.target.checked)} className="mt-1" />
          <span>
            <span className="font-medium">{w.frame.global}</span>
            <span className="block text-xs text-muted">
              {part.global
                ? `${countWords(part.uses, sw.usedOn)}${global ? "" : ` ${sw.turnedOff}`}`
                : sw.fromNowOn}
            </span>
          </span>
        </label>
        {part.kind === "row" && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{w.layoutChoice.layout}</p>
            <RowLayoutChoice row={row} onLayout={(line, layout, dropped) => change((r) => setLineLayout(r, row.id, line, layout, newId, dropped))} />
          </div>
        )}
        {row.columns.map((column, index) => (
          <section key={column.id} className="flex flex-col gap-3" aria-label={part.kind === "row" ? fillWords(sw.column, { n: index + 1 }) : w.canvas.content}>
            {part.kind === "row" && <h3 className="text-sm font-medium">{fillWords(sw.column, { n: index + 1 })}</h3>}
            {column.blocks.map((block, n) => (
              <div key={block.id} className="flex flex-col gap-1">
                {block.type === "richText" ? (
                  <div className="flex flex-col gap-3">
                    <BindFields
                      blockType="richText"
                      bind={block.bind}
                      onChange={(bind) => change((r) => patchBlock<RichTextBlock>(r, block.id, { bind }))}
                    />
                    <RichTextEditor
                      value={block.doc}
                      onChange={(doc) =>
                        change((r) => updateBlock(r, block.id, (b) => (b.type === "richText" ? { ...b, doc } : b)))
                      }
                      label={part.kind === "row" ? fillWords(sw.columnText, { column: index + 1, n: n + 1 }) : fillWords(sw.text, { n: n + 1 })}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-5 rounded-md border border-border p-3">
                    {(block.type === "image" || block.type === "heading" || block.type === "button") && (
                      // A part saved to use again keeps a block's field binding (D118) like any copy; it is drawn where the page has the field.
                      <BindFields
                        blockType={block.type}
                        bind={block.bind}
                        onChange={(bind) => change((r) => patchBlock<ImageBlock | HeadingBlock | ButtonBlock>(r, block.id, { bind }))}
                      />
                    )}
                    {block.type === "image" ? (
                      <>
                        <ImageFields block={block} upload={upload} onChange={(next) => change((r) => updateBlock(r, block.id, () => next))} />
                        <ImageLinkFields block={block} onChange={(next) => change((r) => updateBlock(r, block.id, () => next))} />
                      </>
                    ) : block.type === "heading" ? (
                      <HeadingFields block={block} onChange={(next) => change((r) => updateBlock(r, block.id, () => next))} />
                    ) : block.type === "contentGrid" || block.type === "product" || block.type === "site" ? (
                      <p className="text-sm text-muted">{sw.whereUsedIn[block.type]}</p>
                    ) : block.type === "menu" ||
                      block.type === "search" ||
                      block.type === "advent" ||
                      block.type === "plans" ||
                      block.type === "extensions" ||
                      block.type === "domainSearch" ||
                      block.type === "themeStore" ||
                      block.type === "customField" ||
                      block.type === "fieldLoop" ||
                      block.type === "storePart" ? (
                      <p className="text-sm text-muted">{fillWords(sw.whereUsed, { block: w.blockNames[block.type] })}</p>
                    ) : block.type === "button" ? (
                      <ButtonFields block={block} onChange={(next) => change((r) => updateBlock(r, block.id, () => next))} />
                    ) : (
                      <SavedBlockFields block={block} upload={upload} onChange={(patch) => change((r) => patchBlock(r, block.id, patch))} />
                    )}
                  </div>
                )}
                {part.kind !== "block" && (
                  <button
                    type="button"
                    onClick={() => change((r) => removeBlock(r, block.id))}
                    className="w-fit text-xs text-muted underline hover:text-foreground"
                  >
                    {fillWords(sw.remove, { what: w.blockThis[block.type] })}
                  </button>
                )}
              </div>
            ))}
            {part.kind !== "block" && (
              <button
                type="button"
                onClick={() => change((r) => insertBlock(r, column.id, newBlock("richText", newId), Number.MAX_SAFE_INTEGER))}
                className="w-fit rounded-md border border-border px-3 py-1.5 text-xs"
              >
                {sw.addText}
              </button>
            )}
          </section>
        ))}
        {problems.length > 0 && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {problems.join(" ")}
          </p>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

/** A menu component's settings: which of the owner's menus, and how its links are laid out. */
/**
 * The Plans component's settings (D142): the currency and price shown, the highlighted plan, the comparison table and the buttons. A store's
 * own plans (D912, `own`) are priced in the shopper's country and bought through the cart, so they take no currency or button address.
 */
function PlansFields({
  block,
  plans: every,
  own = false,
  groups = [],
  onChange,
}: {
  block: PlansBlock;
  plans: PlanChoice[];
  own?: boolean;
  groups?: PlanGroup[];
  onChange: (patch: BlockPatch<PlansBlock>) => void;
}) {
  const id = useId();
  // A store's table of one product category (D914) recommends one of that category's plans.
  const group = groups.find((g) => g.id === block.categoryId);
  const plans = group ? every.filter((plan) => group.planIds.includes(plan.id)) : every;
  const currencies = planCurrencies(plans);
  const input = "min-h-10 rounded-md border border-border bg-background px-3 font-normal";
  const pw = useAdminText("builder").plans;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{pw.hint}</p>
      {plans.length === 0 && <p className="text-sm">{own ? pw.ownNone : pw.none}</p>}
      {!own && (
      <label htmlFor={`${id}-currency`} className="flex flex-col gap-1 text-sm font-medium">
        {pw.currency}
        <select
          id={`${id}-currency`}
          value={block.currency && currencies.includes(block.currency) ? block.currency : ""}
          onChange={(event) => onChange({ currency: event.target.value || undefined })}
          className={input}
        >
          <option value="">{pw.currencyMost}</option>
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency}
            </option>
          ))}
        </select>
      </label>
      )}
      {/* Which plans (D914): every plan by default; a store whose plans are for different products picks the category of one. */}
      {groups.length > 0 && (
        <label htmlFor={`${id}-group`} className="flex flex-col gap-1 text-sm font-medium">
          {pw.which}
          <Select
            id={`${id}-group`}
            value={group ? group.id : ""}
            onChange={(event) => {
              const next = groups.find((g) => g.id === event.target.value);
              // A recommended plan outside the chosen category is let go.
              onChange({ categoryId: next?.id, ...(next && block.highlightId && !next.planIds.includes(block.highlightId) ? { highlightId: undefined } : {}) });
            }}
          >
            <option value="">{pw.whichAll}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {`${g.name} (${g.planIds.length})`}
              </option>
            ))}
          </Select>
        </label>
      )}
      <label htmlFor={`${id}-interval`} className="flex flex-col gap-1 text-sm font-medium">
        {pw.prices}
        <select
          id={`${id}-interval`}
          value={block.switcher ? "switch" : (block.interval ?? "")}
          onChange={(event) => {
            // A switch (D481) keeps a yearly choice as where it starts; the others show one interval, or both.
            const kind = event.target.value;
            onChange(kind === "switch" ? { switcher: true, interval: block.interval === "year" ? "year" : undefined } : { switcher: undefined, interval: (kind || undefined) as PlansBlock["interval"] });
          }}
          className={input}
        >
          <option value="">{pw.monthlyYearly}</option>
          <option value="month">{pw.monthly}</option>
          <option value="year">{pw.yearly}</option>
          <option value="switch">{pw.switcher}</option>
        </select>
      </label>
      {/* Which side of the switch a visitor sees first (D481): monthly unless yearly is chosen. */}
      {block.switcher && (
        <Choices
          legend={pw.shownFirst}
          options={[
            { value: "month", label: pw.firstMonthly },
            { value: "year", label: pw.firstYearly },
          ]}
          value={block.interval === "year" ? "year" : "month"}
          onChange={(start) => onChange({ interval: start === "year" ? "year" : undefined })}
        />
      )}
      <Check
        label={pw.wholeAmounts}
        hint={pw.wholeAmountsHint}
        checked={block.decimals === "hide_whole"}
        onChange={(whole) => onChange({ decimals: whole ? "hide_whole" : undefined })}
      />
      <label htmlFor={`${id}-highlight`} className="flex flex-col gap-1 text-sm font-medium">
        {pw.recommend}
        <select
          id={`${id}-highlight`}
          value={plans.some((plan) => plan.id === block.highlightId) ? block.highlightId : ""}
          onChange={(event) => onChange({ highlightId: event.target.value || undefined })}
          className={input}
        >
          <option value="">{pw.noneChoice}</option>
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
            </option>
          ))}
        </select>
      </label>
      <Check
        label={pw.comparison}
        hint={pw.comparisonHint}
        checked={block.comparison === true}
        onChange={(comparison) => onChange({ comparison: comparison ? true : undefined })}
      />
      <Check
        label={pw.included}
        hint={pw.includedHint}
        checked={block.included !== false}
        onChange={(included) => onChange({ included: included ? undefined : false })}
      />
      <label htmlFor={`${id}-label`} className="flex flex-col gap-1 text-sm font-medium">
        {pw.buttonText}
        <input
          id={`${id}-label`}
          value={block.buttonLabel}
          maxLength={BUTTON_LABEL_MAX}
          placeholder={pw.buttonPlaceholder}
          onChange={(event) => onChange({ buttonLabel: event.target.value })}
          className={input}
        />
      </label>
      {!own && (
      <label htmlFor={`${id}-href`} className="flex flex-col gap-1 text-sm font-medium">
        {pw.buttonAddress}
        <input
          id={`${id}-href`}
          value={block.buttonHref}
          placeholder={"/sign-up"}
          onChange={(event) => onChange({ buttonHref: event.target.value })}
          className={input}
        />
        <span className="text-xs font-normal text-muted">{pw.buttonAddressHint}</span>
      </label>
      )}
    </div>
  );
}

function MenuFields({
  block,
  menus,
  menusHref,
  onChange,
}: {
  block: MenuBlock;
  menus: MenuPreview[];
  menusHref: string;
  onChange: (patch: BlockPatch<MenuBlock>) => void;
}) {
  const id = useId();
  const chosen = menus.find((menu) => menu.id === block.menuId);
  const w = useAdminText("builder");
  const mw = w.menu;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">
        {mw.hintBefore}{" "}
        <a href={menusHref} target="_blank" rel="noopener" className="underline">
          {mw.menus}
        </a>
        {mw.hintAfter}
      </p>
      {menus.length === 0 ? (
        <p className="text-sm">
          {mw.none}{" "}
          <a href={menusHref} target="_blank" rel="noopener" className="underline">
            {mw.create}
          </a>
          .
        </p>
      ) : (
        <label htmlFor={`${id}-menu`} className="flex flex-col gap-1 text-sm font-medium">
          {w.blockNames.menu}
          <select
            id={`${id}-menu`}
            value={chosen ? chosen.id : ""}
            onChange={(event) => onChange({ menuId: event.target.value || undefined })}
            className="min-h-10 rounded-md border border-border bg-background px-3 font-normal"
          >
            <option value="">{mw.choose}</option>
            {menus.map((menu) => (
              <option key={menu.id} value={menu.id}>
                {menu.name} ({countWords(menu.items.length, mw.links)})
              </option>
            ))}
          </select>
        </label>
      )}
      {block.menuId && !chosen && <p className="text-sm text-red-700">{mw.gone}</p>}
      <Choices
        legend={mw.linksLegend}
        options={[
          { value: "row" as const, label: w.row.side },
          { value: "column" as const, label: w.row.stack },
        ]}
        value={block.direction ?? "row"}
        onChange={(direction) => onChange({ direction: direction === "row" ? undefined : direction })}
      />
      <p className="text-xs text-muted">{mw.phones}</p>
    </div>
  );
}

/** Under a stand-in on the canvas: the sizes it is left out at on the site (D179). */
function HiddenNote({ hideAt }: { hideAt: Size[] | undefined }) {
  const w = useAdminText("builder");
  if (!hideAt?.length) return null;
  return <span className="block text-[10px] text-muted">{fillWords(w.standIns.notAt, { sizes: hideAt.map((size) => w.sizes[size]).join(", ") })}</span>;
}

/** The store's search on the canvas: a box, and where its results go. */
function SearchStandIn({ block }: { block: SearchBlock }) {
  const sw = useAdminText("builder").standIns;
  const shop = useAdminText("builder").shopStandIns;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center rounded-md border border-border bg-background px-3 text-sm text-muted">{shop.searchStore}</div>
      <p className="text-xs text-muted">{block.results === false ? sw.searchBox : sw.searchResults}</p>
    </div>
  );
}

/** A lock's email box on the canvas (D974): the box and its button as readers see them, with what happens next said under it. */
function UnlockStandIn({ block }: { block: UnlockBlock }) {
  const sw = useAdminText("builder").standIns;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-2" data-unlock-stand-in="">
      <div className="flex gap-2">
        <div className="flex min-h-11 flex-1 items-center rounded-md border border-border bg-background px-3 text-sm text-muted">{sw.unlockEmail}</div>
        <div className="flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground">{block.button ?? sw.unlockButton}</div>
      </div>
      {block.news !== false && <p className="text-xs text-muted">{block.newsText ?? sw.unlockNews}</p>}
      <p className="text-xs text-muted">{block.note ?? sw.unlockHow}</p>
    </div>
  );
}

/** Endings written as the field wants them, the same in every language. */
const TLD_EXAMPLE = "com, shop, store";

/** The domain search component's settings (D315): its words, the endings it suggests first, the prices' currency and the free names' button. */
function DomainSearchFields({ block, onChange }: { block: DomainSearchBlock; onChange: (patch: BlockPatch<DomainSearchBlock>) => void }) {
  const id = useId();
  const input = "min-h-10 rounded-md border border-border bg-background px-3 font-normal";
  const dw = useAdminText("builder").domainSearch;
  const field = (key: "heading" | "placeholder" | "buttonLabel" | "ctaLabel" | "ctaHref", label: string, placeholder: string, max: number, hint?: string) => (
    <label htmlFor={`${id}-${key}`} className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <input
        id={`${id}-${key}`}
        value={block[key] ?? ""}
        maxLength={max}
        placeholder={placeholder}
        onChange={(event) => onChange(key === "heading" || key === "placeholder" ? { [key]: event.target.value || undefined } : { [key]: event.target.value })}
        className={input}
      />
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{dw.hint}</p>
      {field("heading", dw.heading, dw.headingPlaceholder, 160)}
      {field("placeholder", dw.placeholder, dw.placeholderHint, 80)}
      {field("buttonLabel", dw.button, "", BUTTON_LABEL_MAX)}
      <label htmlFor={`${id}-tlds`} className="flex flex-col gap-1 text-sm font-medium">
        {dw.tlds}
        <input
          id={`${id}-tlds`}
          defaultValue={(block.tlds ?? []).join(", ")}
          placeholder={TLD_EXAMPLE}
          onBlur={(event) => {
            const tlds = event.target.value
              .split(",")
              .map((t) => t.trim().toLowerCase().replace(/^\./, ""))
              .filter((t) => /^[a-z][a-z0-9-]{1,62}(\.[a-z][a-z0-9-]{1,62})?$/.test(t))
              .slice(0, 8);
            onChange({ tlds: tlds.length > 0 ? tlds : undefined });
          }}
          className={input}
        />
        <span className="text-xs font-normal text-muted">{dw.tldsHint}</span>
      </label>
      <label htmlFor={`${id}-currency`} className="flex flex-col gap-1 text-sm font-medium">
        {dw.currency}
        <select id={`${id}-currency`} value={block.currency ?? ""} onChange={(event) => onChange({ currency: event.target.value || undefined })} className={input}>
          <option value="">{dw.currencyAuto}</option>
          {["EUR", "NOK", "SEK", "DKK"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      {field("ctaLabel", dw.cta, dw.ctaPlaceholder, BUTTON_LABEL_MAX)}
      {field("ctaHref", dw.ctaAddress, "/sign-up", 500, dw.ctaAddressHint)}
    </div>
  );
}

/** The domain search on the canvas (D315): what it is set to show, as the canvas asks no registrar. */
function DomainSearchStandIn({ block }: { block: DomainSearchBlock }) {
  const dw = useAdminText("builder").domainSearch;
  return (
    <div className="rounded-md border border-dashed border-border bg-surface p-4 text-sm">
      {block.heading && <p className="font-medium">{block.heading}</p>}
      <div className="mt-2 flex gap-2">
        <span className="flex-1 rounded-md border border-border px-3 py-2 text-muted">{block.placeholder || dw.placeholderHint}</span>
        <span className="rounded-md bg-foreground/75 px-3 py-2 text-background">{block.buttonLabel || "…"}</span>
      </div>
      <p className="mt-2 text-xs text-muted">{fillWords(dw.standIn, { currency: block.currency ? fillWords(dw.inCurrency, { currency: block.currency }) : "" })}</p>
    </div>
  );
}

/** Kaizen's plans on the canvas (D142): what the component is set to show, as the canvas reads no plans. */
function PlansStandIn({ block }: { block: PlansBlock }) {
  const pw = useAdminText("builder").plans;
  const parts = [
    block.currency ? fillWords(pw.pricesIn, { currency: block.currency }) : pw.mainCurrency,
    block.switcher ? pw.switchPrices : block.interval === "month" ? pw.monthlyPrices : block.interval === "year" ? pw.yearlyPrices : pw.bothPrices,
    ...(block.decimals === "hide_whole" ? [pw.wholePrices] : []),
    block.comparison ? pw.withComparison : pw.withoutComparison,
    ...(block.included === false ? [pw.withoutIncluded] : []),
  ];
  return (
    <div className="rounded-md border border-dashed border-border bg-surface p-4 text-sm">
      <p className="font-medium">{pw.title}</p>
      <p className="text-xs text-muted">{fillWords(pw.cards, { parts: parts.join(", ") })}</p>
    </div>
  );
}

/** A page's custom fields on the canvas (D118): which, as the canvas has no values. */
function CustomFieldStandIn({ block }: { block: CustomFieldBlock }) {
  return (
    <div className="rounded-md border border-dashed border-border bg-surface p-4">
      <FieldsStandIn value={block} entities={["page", "article"]} mode="either" />
    </div>
  );
}

/** A page's field loop on the canvas (D120): which repeater and how, as the canvas has no rows. */
function FieldLoopStandIn({ block }: { block: FieldLoopBlock }) {
  return (
    <div className="rounded-md border border-dashed border-border bg-surface p-4">
      <LoopStandIn value={block} entities={["page", "article"]} />
    </div>
  );
}

/** The shop's components and pieces in the account's language: the page hands them down (`storeParts`, D312), else `store-parts.ts`'s English. */
function usePartCopy() {
  const words = useHandedText("storeParts");
  return {
    part: (part: ShopPart): { name: string; hint: string } => words?.parts[part] ?? shopPartCopy(part),
    group: (group: (typeof PIECE_GROUPS)[number]): { name: string; hint: string } => words?.groups[group.route] ?? group,
  };
}

/** A part of a store feature that is off (D178), on the canvas: the site draws nothing for it until the feature is switched on again. */
function SwitchedOffStandIn({ block }: { block: PageBlock }) {
  const feature = partFeature(block);
  const w = useAdminText("builder");
  const sw = w.standIns;
  const features = useAdminText("common").features;
  const partCopy = usePartCopy();
  const name =
    block.type === "storePart" ? partCopy.part(block.part).name : block.type === "site" ? w.siteParts[block.part] : block.type === "product" ? w.productParts[block.part] : sw.thisPart;
  return (
    // Round 35 (D714): on a phone one dashed line; why and when it comes back from the small breakpoint up, and in the part's title.
    <div
      className="flex flex-col gap-1 rounded-md border border-dashed border-border bg-surface p-4 max-sm:px-3 max-sm:py-2"
      title={`${feature ? fillWords(sw.featureOff, { feature: requirementLabel(feature, features) }) : sw.leftOut} ${sw.comesBack}`}
    >
      <p className="text-sm font-medium max-sm:text-xs max-sm:font-normal max-sm:text-muted">{fillWords(sw.switchedOff, { name })}</p>
      <p className="text-xs text-muted max-sm:hidden">
        {feature ? fillWords(sw.featureOff, { feature: requirementLabel(feature, features) }) : sw.leftOut} {sw.comesBack}
      </p>
    </div>
  );
}

/** A working page's component on the canvas (D113): what it is, and that the site draws it with the shopper's own data. */
function StorePartStandIn({ block }: { block: StorePartBlock }) {
  const copy = usePartCopy().part(block.part);
  const sw = useAdminText("builder").standIns;
  return (
    <div className="flex flex-col gap-1 rounded-md border border-dashed border-border bg-surface p-4">
      <p className="text-sm font-medium">{copy.name}</p>
      <p className="text-xs text-muted">{copy.hint} {sw.shopPart}</p>
    </div>
  );
}

/** A menu component on the canvas: its links' texts as the site shows them; links under a link side by side are shown in a list under it on the site. */
/** A form component on the canvas (D705): the owner's form it shows, in the page's main language with the component's look. */
function FormStandIn({ block, lang, empty }: { block: FormBlock; lang: string | undefined; empty: string }) {
  const forms = useContext(FormsContext);
  const w = useAdminText("blocks").form;
  const picked = block.formId ? forms?.list.find((f) => f.id === block.formId) : undefined;
  if (!picked) return <p className="rounded-md bg-surface p-3 text-sm text-muted">{block.formId ? w.gone : empty}</p>;
  const note = picked.status === "archived" ? w.archived : picked.takesAnswers ? null : w.cannotDeliver;
  const look = picked.preview.type === "newsletter" ? { ...picked.preview, layout: block.layout, button: block.button } : { ...picked.preview, button: block.button };
  return (
    <div className="flex flex-col gap-2" data-form-standin={picked.id}>
      {note && <p className="rounded-md bg-surface p-3 text-sm text-muted">{note}</p>}
      {block.fieldStyle && <FormLookStyle />}
      <SiteForm form={look} store={null} lang={lang} preview look={block.fieldStyle && fieldStyleAttrs(block.fieldStyle)} />
    </div>
  );
}

function MenuStandIn({ block, menus }: { block: MenuBlock; menus: MenuPreview[] }) {
  const menu = menus.find((m) => m.id === block.menuId);
  const column = block.direction === "column";
  const mw = useAdminText("builder").menu;
  if (!menu) return <p className="rounded-md bg-surface p-3 text-sm text-muted">{mw.gone}</p>;
  if (menu.items.length === 0) return <p className="rounded-md bg-surface p-3 text-sm text-muted">{fillWords(mw.noLinks, { name: menu.name })}</p>;
  // Side by side, only the top links show on the line; a mark says a link has links under it.
  const shown = column ? menu.items : menu.items.filter((item) => item.depth === 0);
  const hasUnder = (index: number) => menu.items[menu.items.indexOf(shown[index]) + 1]?.depth > shown[index].depth;
  const effect = menuHoverStyle(block.itemHover);
  const list = (
    <ul className={`flex gap-x-4 gap-y-1 text-sm ${column ? "flex-col" : "flex-wrap items-center"}`}>
      {shown.map((item, index) => (
        <li key={index} style={column ? { paddingLeft: `${item.depth}rem` } : undefined} className={`flex min-h-9 items-center gap-1 font-medium ${effect ? "kz-mi" : ""}`}>
          {effect ? (
            // As on the site, so the effect can be tried here; the first link stands for the page shown.
            <a href="#" onClick={(event) => event.preventDefault()} data-active={index === 0 ? "" : undefined} className="flex min-h-9 items-center gap-1 px-2">
              {item.text}
              {!column && hasUnder(index) && <span aria-label={mw.under}>▾</span>}
            </a>
          ) : (
            <>
              {item.text}
              {!column && hasUnder(index) && <span aria-label={mw.under}>▾</span>}
            </>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <div>
      {effect ? (
        <div className="kz-menu relative" {...effect.attrs} {...(column && { "data-mh-col": "" })} style={effect.style as CSSProperties}>
          <MenuGlide slide={block.itemHover?.travel === "slide"} preview />
          {list}
        </div>
      ) : (
        list
      )}
      <HiddenNote hideAt={block.visibility?.hideAt} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Site components (D80)
// ---------------------------------------------------------------------------


/** A site component's own settings (D80): only those its part has. */
function SiteFields({
  block,
  onChange,
  context,
}: {
  block: SiteBlock;
  onChange: (patch: BlockPatch<SiteBlock>) => void;
  context: { upload: Upload | null; startVideo: StartVideo | null; menus?: MenuPreview[]; menusHref?: string };
}) {
  const lined = block.part === "markets" && block.display === "list";
  const w = useAdminText("builder");
  const sw = w.site;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{sw.help[block.part]} {sw.leftOut}</p>
      {block.part === "logo" && (
        <NumberField
          label={w.row.height}
          hint={fillWords(sw.logoHeight, { min: LOGO_HEIGHT.min, max: LOGO_HEIGHT.max })}
          value={block.height ?? 0}
          max={LOGO_HEIGHT.max}
          onChange={(height) => onChange({ height: height >= LOGO_HEIGHT.min ? height : undefined })}
        />
      )}
      {block.part === "logo" && <AnimatedLogoFields animation={block.animation} context={context} onChange={(animation) => onChange({ animation })} />}
      {block.part === "markets" && (
        <Choices
          legend={sw.shownAs}
          options={[
            { value: "dropdown" as const, label: sw.dropdown },
            { value: "list" as const, label: w.menu.linksLegend },
          ]}
          value={block.display ?? "dropdown"}
          onChange={(display) => onChange({ display: display === "dropdown" ? undefined : display, direction: undefined })}
        />
      )}
      {block.part === "languages" && <LanguageSwitcherFields block={block} onChange={onChange} />}
      {isDrawerPart(block.part) && (
        <MenuDrawerFields part={block.part} drawer={block.drawer} upload={context.upload} menus={context.menus} onChange={(drawer) => onChange({ drawer })} />
      )}
      {lined && (
        <Choices
          legend={w.menu.linksLegend}
          options={[
            { value: "row" as const, label: w.row.side },
            { value: "column" as const, label: w.row.stack },
          ]}
          value={block.direction ?? "row"}
          onChange={(direction) => onChange({ direction: direction === "row" ? undefined : direction })}
        />
      )}
      {/* The withdrawal link is for every visitor (D153): it cannot be hidden at any size (Advanced, Visibility). */}
      {block.part !== "menuButton" && block.part !== "withdrawal" && (
        <p className="text-xs text-muted">{sw.phones}</p>
      )}
    </div>
  );
}

/**
 * The phone menu a menu button opens, or the slide-out cart of the Cart component (D571): Homer picks its kind and the edge it comes in
 * from; its background is a column's (a colour, picture or gradient, a ready-made backdrop, layers and hue, D534), without effects,
 * since it is only seen as it opens. Only what differs from the part's standard (a side panel on the site's background, the menu's from
 * the left, the cart's from the right) is kept.
 */
function MenuDrawerFields({
  part,
  drawer,
  upload,
  menus,
  onChange,
}: {
  part: DrawerPart;
  drawer: MenuDrawer | undefined;
  upload: Upload | null;
  /** The owner's menus, for the menu button's choice of which it opens (D573). */
  menus?: MenuPreview[];
  onChange: (drawer: MenuDrawer | undefined) => void;
}) {
  const id = useId();
  const dw = useAdminText("builder").site.drawer;
  const words = dw.parts[part];
  const standard = DRAWER_PARTS[part];
  const look = menuLook(drawer, standard);
  const patch = (changes: Partial<MenuDrawer>) => onChange(ownDrawer({ ...drawer, ...changes }, standard));
  return (
    <div className="flex flex-col gap-5 border-t border-border pt-4">
      {part === "menuButton" && menus && menus.length > 0 && (
        <label htmlFor={`${id}-menu`} className="flex flex-col gap-1 text-sm font-medium">
          {dw.menu}
          <select
            id={`${id}-menu`}
            value={menus.some((menu) => menu.id === drawer?.menuId) ? drawer?.menuId : ""}
            onChange={(event) => patch({ menuId: event.target.value || undefined })}
            className="min-h-10 rounded-md border border-border bg-background px-3 font-normal"
          >
            <option value="">{dw.headerMenu}</option>
            {menus.map((menu) => (
              <option key={menu.id} value={menu.id}>
                {menu.name}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-muted">{dw.menuHint}</span>
        </label>
      )}
      <Choices
        legend={words.type}
        hint={dw.typeHint[look.type]}
        options={MENU_TYPES.map((value) => ({ value, label: dw.types[value] }))}
        value={look.type}
        onChange={(type) => patch({ type })}
      />
      {look.type !== "dropdown" && (
        <Choices
          legend={dw.side}
          options={MENU_SIDES.map((value) => ({ value, label: dw.sides[value] }))}
          value={look.side}
          onChange={(side) => patch({ side })}
        />
      )}
      <fieldset className="flex flex-col gap-3 border-t border-border pt-4">
        <legend className="float-left mb-1 w-full text-sm font-medium">{words.background}</legend>
        <p className="text-sm text-muted">{words.backgroundHint}</p>
        <BackgroundFields
          value={drawer?.background}
          upload={upload}
          // The menu takes no video, as a column does not.
          onChange={(background) => patch({ background: background?.type === "video" ? undefined : background })}
          backdropBlur={drawer?.backdropBlur}
          onBackdropBlur={(backdropBlur) => patch({ backdropBlur })}
          target="column"
          motion={undefined}
          onMotion={() => {}}
          still
          backdrop={{
            layers: drawer?.backgroundLayers,
            hue: drawer?.backgroundHue,
            // A backdrop's motion is left out: the menu does not move behind its links.
            onBackdrop: ({ background, backgroundLayers, backgroundHue, backdropBlur }) =>
              patch({ background, backgroundLayers, backgroundHue, backdropBlur }),
            onLayers: (backgroundLayers) => patch({ backgroundLayers }),
            onHue: (backgroundHue) => patch({ backgroundHue }),
          }}
        />
      </fieldset>
    </div>
  );
}

/**
 * The language switcher's look (D479): its languages side by side, one under another or in a list to open; each by its name, short code
 * or no words; with flags or not. Each is set at the screen size edited (D179), as a grid's display is.
 */
function LanguageSwitcherFields({ block, onChange }: { block: SiteBlock; onChange: (patch: BlockPatch<SiteBlock>) => void }) {
  const { size } = useSizeEdit();
  const look = switcherAt(block, size);
  const sw = useAdminText("builder").site.switcher;
  const own = valueAt(block, "langText", size) ?? "name";
  return (
    <>
      <Choices
        legend={sw.layout}
        mark={<SizeMark part={block} field="switcher" label={sw.layout} onPatch={onChange} />}
        muted={inheritedClass(sizeSource(block, size, "switcher"), size)}
        options={[
          { value: "row" as const, label: sw.row },
          { value: "column" as const, label: sw.column },
          { value: "dropdown" as const, label: sw.dropdown },
        ]}
        value={look.layout}
        onChange={(switcher) => onChange(setAt(block, size, { switcher: switcher === "row" && size === "xl" ? undefined : switcher }))}
      />
      <Choices
        legend={sw.text}
        mark={<SizeMark part={block} field="langText" label={sw.text} onPatch={onChange} />}
        muted={inheritedClass(sizeSource(block, size, "langText"), size)}
        options={[
          { value: "name" as const, label: sw.name },
          { value: "code" as const, label: sw.code },
          { value: "none" as const, label: sw.none },
        ]}
        value={own}
        onChange={(langText) => onChange(setAt(block, size, { langText: langText === "name" && size === "xl" ? undefined : langText }))}
      />
      <div className={`flex flex-wrap items-start gap-1 ${inheritedClass(sizeSource(block, size, "langFlag"), size)}`}>
        <Check
          label={sw.flag}
          hint={own === "none" ? sw.noneNeedsFlag : sw.flagHint}
          checked={look.flag}
          onChange={(langFlag) => onChange(setAt(block, size, { langFlag: !langFlag && size === "xl" ? undefined : langFlag }))}
        />
        <SizeMark part={block} field="langFlag" label={sw.flag} onPatch={onChange} />
      </div>
    </>
  );
}

/**
 * How a site component looks on the canvas (D80): a sketch of its part; the
 * preview draws it with the site's own logo, menus and details.
 */
function SiteStandIn({ block }: { block: SiteBlock }) {
  const shop = useAdminText("builder").shopStandIns;
  const icon = (d: string) => (
    <span className="flex size-10 items-center justify-center rounded-full border border-border">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
  const links = (names: string[]) => (
    <span className={`flex gap-3 text-sm ${block.direction === "column" ? "flex-col" : "flex-wrap items-center"}`}>
      {names.map((name) => (
        <span key={name}>{name}</span>
      ))}
    </span>
  );
  const phones = <HiddenNote hideAt={block.visibility?.hideAt} />;
  const body = (() => {
    switch (block.part) {
      case "logo":
        return (
          <span className="flex items-center gap-2 font-semibold" style={block.height ? { height: block.height } : undefined}>
            <span className="aspect-square h-full min-h-6 rounded-md bg-foreground/80" /> {"Logo"}
          </span>
        );
      case "menuButton":
        return <MenuButtonStandIn block={block} icon={icon("M4 7h16M4 12h16M4 17h16")} phonesOnly={shop.phonesOnly} />;
      case "search":
        return icon("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4");
      case "account":
        return icon("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0");
      case "wishlist":
        return icon("M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z");
      case "cart":
        return block.drawer ? (
          <MenuButtonStandIn block={block} icon={icon("M6 7h12l-1 13H7L6 7zM9 7a3 3 0 0 1 6 0")} phonesOnly={null} />
        ) : (
          icon("M6 7h12l-1 13H7L6 7zM9 7a3 3 0 0 1 6 0")
        );
      case "markets":
        return block.display === "list" ? links(["Norge", "Sverige", "Danmark"]) : <span className="text-sm">{"Norge ▾"}</span>;
      case "buyerSwitch":
        return <span className="rounded-full border border-border px-3 py-1 text-xs">{shop.buyer}</span>;
      case "colorMode":
        return icon("M12 3a6 6 0 009 9 9 9 0 11-9-9z");
      case "signUp":
        return <span className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background">{shop.startStore}</span>;
      case "business":
        return (
          <span className="flex flex-col gap-1 text-sm text-muted">
            <span>{shop.business}</span>
            <span>{shop.street}</span>
            <span className="underline">{"hello@example.com"}</span>
          </span>
        );
      case "cookies":
        return <span className="text-sm text-muted underline">{shop.cookies}</span>;
      case "withdrawal":
        return <span className="text-sm text-muted underline">{shop.withdraw}</span>;
      case "languages":
        // The switcher as it looks at the size edited (D479): each language by its name, code or flag; side by side, one under another, or a list to open.
        return <LanguageStandIn block={block} />;
    }
  })();
  return (
    <span className="block">
      {body}
      {phones}
    </span>
  );
}

/** The menu button (or a cart with a slide-out cart of its own) on the canvas: its icon, and the drawer it opens (its kind and edge). */
function MenuButtonStandIn({ block, icon, phonesOnly }: { block: SiteBlock; icon: ReactNode; phonesOnly: string | null }) {
  const dw = useAdminText("builder").site.drawer;
  const look = menuLook(block.drawer, isDrawerPart(block.part) ? DRAWER_PARTS[block.part] : undefined);
  return (
    <span className="flex items-center gap-2 text-xs text-muted">
      {icon} {phonesOnly && `${phonesOnly} · `}{dw.types[look.type]}
      {look.type !== "dropdown" && ` · ${dw.sides[look.side]}`}
    </span>
  );
}

/** The language switcher on the canvas (D479), at the size edited: two sample languages as the part shows them there. */
function LanguageStandIn({ block }: { block: SiteBlock }) {
  const { size } = useSizeEdit();
  const look = switcherAt(block, size);
  const samples = [
    { name: "English", code: "EN", flag: "/flags/gb.svg" },
    { name: "Norsk", code: "NB", flag: "/flags/no.svg" },
  ];
  const face = (sample: (typeof samples)[number]) => (
    <span className="inline-flex items-center gap-1.5">
      {look.flag && (
        // eslint-disable-next-line @next/next/no-img-element -- the site's own flag, a sketch on the canvas
        <img src={sample.flag} alt="" width={20} height={15} className="h-[15px] w-5 rounded-[2px] object-cover ring-1 ring-current/15" />
      )}
      {look.text === "name" && sample.name}
      {look.text === "code" && sample.code}
    </span>
  );
  if (look.layout === "dropdown") {
    return (
      <span className="inline-flex items-center gap-1 text-sm">
        {face(samples[0])} {"▾"}
      </span>
    );
  }
  return (
    <span className={`flex gap-x-4 gap-y-1 text-sm ${look.layout === "column" ? "flex-col" : "flex-wrap items-center"}`}>
      {samples.map((sample, index) => (
        <span key={sample.code} className={index === 0 ? "font-semibold" : undefined}>
          {face(sample)}
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Product components (D79)
// ---------------------------------------------------------------------------

const PRODUCT_PART_KEYS = Object.keys(PRODUCT_PARTS) as ProductPart[];
/** The parts with a heading of their own (their usual words are the shopper's language's, `productPart.headings`). */
const PART_HEADINGS: Partial<Record<ProductPart, true>> = { description: true, safety: true, related: true, reviews: true };

/** A product part's name in the account's language (a stand-in's corner label). */
function ProductPartName({ part }: { part: ProductPart }) {
  return useAdminText("builder").productParts[part];
}

/** A product component's own settings (D79): only those its part has. */
function ProductFields({ block, onChange }: { block: ProductBlock; onChange: (patch: BlockPatch<ProductBlock>) => void }) {
  const headed = block.part in PART_HEADINGS;
  const w = useBuilderPanelText();
  const pw = w.productPart;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">
        {pw.help[block.part]} {pw.forProduct}
      </p>
      {block.part === "title" && (
        <>
          <Check label={pw.heart} hint={pw.heartHint} checked={block.wishlist !== false} onChange={(on) => onChange({ wishlist: on ? undefined : false })} />
          <p className="text-xs text-muted">{pw.titleStyle}</p>
        </>
      )}
      {block.part === "price" && (
        <Check label={pw.large} hint={pw.largeHint} checked={block.large !== false} onChange={(on) => onChange({ large: on ? undefined : false })} />
      )}
      {block.part === "gallery" && (
        <Check label={pw.thumbnails} hint={pw.thumbnailsHint} checked={block.thumbnails !== false} onChange={(on) => onChange({ thumbnails: on ? undefined : false })} />
      )}
      {block.part === "buy" && (
        <NumberField
          label={pw.optionsFrom}
          hint={pw.optionsFromHint}
          value={block.optionsFrom ?? OPTIONS_FROM}
          min={2}
          max={2048}
          onChange={(n) => onChange({ optionsFrom: n === OPTIONS_FROM ? undefined : Math.min(2048, Math.max(2, n)) })}
        />
      )}
      {block.part === "buy" && (
        // How shoppers choose how many on this layout's pages (D430): the store's choice (Settings, Prices and quantity) unless set here.
        <label className="flex flex-col gap-1 text-sm font-medium">
          {pw.quantity}
          <select
            value={block.quantity ?? ""}
            onChange={(event) => onChange({ quantity: isQuantityPicker(event.target.value) ? event.target.value : undefined })}
            className="min-h-10 rounded-md border border-edge bg-card px-3 font-normal"
          >
            <option value="">{pw.quantityStore}</option>
            {QUANTITY_PICKERS.map((picker) => (
              <option key={picker} value={picker}>
                {pw.quantityPickers[picker]}
              </option>
            ))}
          </select>
          <span className="font-normal text-muted">{pw.quantityHint}</span>
        </label>
      )}
      {headed && (
        <>
          <Check label={w.heading.heading} checked={block.showHeading !== false} onChange={(on) => onChange({ showHeading: on ? undefined : false })} />
          {block.showHeading !== false && (
            <label className="flex flex-col gap-1 text-sm font-medium">
              {pw.headingText}
              <input
                value={block.heading ?? ""}
                maxLength={HEADING_MAX}
                onChange={(event) => onChange({ heading: event.target.value || undefined })}
                placeholder={fillWords(pw.headingPlaceholder, { heading: pw.headings[block.part as keyof typeof pw.headings] })}
                className={field}
              />
              <span className="font-normal text-xs text-muted">{pw.headingEmpty}</span>
            </label>
          )}
        </>
      )}
      {(block.part === "fields" || block.part === "field") && (
        <FieldsSettingsFields value={block} entities={["product"]} mode={block.part === "field" ? "field" : "group"} onChange={onChange} />
      )}
      {block.part === "loop" && (
        <LoopSettingsFields
          value={productLoopConfig(block)}
          entities={["product"]}
          onChange={(patch) => onChange(productLoopPatch(block, patch))}
        />
      )}
      {/* Request a quote (D431): beside or instead of Add to cart; the product question's own settings. */}
      {block.part === "buy" && <QuotePlacementField block={block} onChange={onChange} />}
      {block.part === "question" && <QuestionPartFields block={block} onChange={onChange} />}
      {block.part === "related" && (
        <>
          <NumberField
            label={w.grid.howMany}
            hint={fillWords(pw.relatedHint, { max: RELATED_MAX })}
            value={block.limit ?? 4}
            max={RELATED_MAX}
            onChange={(limit) => onChange({ limit: Math.max(1, limit) })}
          />
          <ColumnsFields part={block} fallback={(size) => (size === "sm" ? 2 : 4)} onChange={onChange} />
        </>
      )}
    </div>
  );
}

/**
 * How a product component looks on the canvas (D79): a sketch of its part,
 * as no product is chosen yet; the layout's preview shows it with one.
 */
function ProductStandIn({ block }: { block: ProductBlock }) {
  const shop = useAdminText("builder").shopStandIns;
  const lines = (n: number) => (
    <span className="flex flex-col gap-1.5">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`h-2.5 rounded bg-foreground/10 ${i === n - 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </span>
  );
  const heading = (fallback: string) =>
    block.showHeading !== false && <span className="font-medium">{block.heading || fallback}</span>;
  const body = (() => {
    switch (block.part) {
      case "back":
        return <span className="text-sm underline">{shop.back}</span>;
      case "gallery":
        return (
          <span className="flex flex-col gap-2">
            <span className="flex aspect-square items-center justify-center rounded-lg bg-foreground/10 text-muted">
              <svg viewBox="0 0 24 24" className="size-10" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="9" cy="10" r="1.5" />
                <path d="M21 16l-5-5-8 8" />
              </svg>
            </span>
            {block.thumbnails !== false && (
              <span className="flex gap-2">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-12 rounded-md bg-foreground/10" />
                ))}
              </span>
            )}
          </span>
        );
      case "title":
        return (
          <span className="flex items-start justify-between gap-4">
            <span data-kz-stand-in="title" className="font-heading text-3xl tracking-tight">
              {shop.productName}
            </span>
            {block.wishlist !== false && <span className="size-11 shrink-0 rounded-full border border-border" />}
          </span>
        );
      case "price":
        return (
          <span>
            <span className={block.large !== false ? "text-2xl font-semibold" : "font-semibold"}>499,00</span>{" "}
            <span className="text-sm text-muted">{shop.inclVat}</span>
          </span>
        );
      case "campaigns":
        return (
          <span className="block rounded-lg bg-accent p-3 text-sm text-accent-foreground">
            <span className="block font-medium">{shop.sale}</span>
            <span className="block opacity-90">{shop.campaignsNote}</span>
          </span>
        );
      case "rating":
        return <span className="block text-sm">{shop.rating}</span>;
      case "reviews":
        return (
          <span className="block rounded-lg border border-border p-4 text-sm">
            <span className="block font-medium">{shop.reviews}</span>
            <span className="block">{shop.review}</span>
            <span className="block opacity-80">{shop.reviewsNote}</span>
          </span>
        );
      case "notice":
        return <span className="block rounded-lg border border-border p-4 text-sm">{shop.notice}</span>;
      case "host":
        return <span className="text-sm">{shop.host}</span>;
      case "buy":
        return (
          <span className="flex flex-col gap-2">
            <span className="font-medium">{shop.variants}</span>
            <span className="divide-y divide-border rounded-lg border border-border">
              {[shop.variantOne, shop.variantTwo].map((name) => (
                <span key={name} className="flex items-center justify-between gap-4 p-3 text-sm">
                  <span>
                    {name}
                    <span className="block text-muted">{shop.inStock}</span>
                  </span>
                  <span className="button-primary rounded-button px-4 py-2 text-sm">{shop.addToCart}</span>
                </span>
              ))}
            </span>
            <span className="text-xs text-muted">{shop.bookingNote}</span>
          </span>
        );
      case "description":
        return (
          <span className="flex flex-col gap-2">
            {heading(shop.description)}
            {lines(3)}
          </span>
        );
      case "withdrawal":
        return <span className="text-sm">{shop.withdrawal}</span>;
      case "safety":
        return (
          <span className="flex flex-col gap-2 text-sm">
            {heading(shop.safety)}
            {lines(2)}
          </span>
        );
      case "fields":
      case "field":
        return <FieldsStandIn value={block} entities={["product"]} mode={block.part === "field" ? "field" : "group"} />;
      case "loop":
        return <LoopStandIn value={productLoopConfig(block)} entities={["product"]} />;
      case "question":
        // The product question (D431): its heading, a field or two and its button.
        return (
          <span className="flex flex-col gap-2">
            {block.showHeading !== false && <span className="font-medium">{block.heading || shop.question}</span>}
            <span className="h-9 rounded-md border border-border" />
            <span className="h-16 rounded-md border border-border" />
            <span className="w-fit button-primary rounded-button px-4 py-2 text-sm">{block.buttonLabel || shop.questionButton}</span>
          </span>
        );
      case "related": {
        const columns = block.columns ?? 4;
        return (
          <span className="flex flex-col gap-3">
            {heading(shop.related)}
            <span className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
              {Array.from({ length: Math.min(block.limit ?? 4, columns) }, (_, i) => (
                <span key={i} className="flex flex-col gap-2">
                  <span className="aspect-square rounded-lg bg-foreground/10" />
                  {lines(1)}
                </span>
              ))}
            </span>
          </span>
        );
      }
    }
  })();
  return (
    <span className="relative block rounded-md outline-1 outline-offset-4 outline-border outline-dashed">
      <span className="absolute -top-3 right-1 rounded bg-background px-1 text-[10px] font-medium tracking-wide text-muted uppercase">
        <ProductPartName part={block.part} />
      </span>
      {body}
    </span>
  );
}

// ---------------------------------------------------------------------------
// The Theme tab (D182)
// ---------------------------------------------------------------------------

/** The content widths a theme chooses between, in pixels (`theme.ts`' Narrow, Normal and Wide in rem). */
const PRESET_WIDTHS = { narrow: 896, normal: 1024, wide: 1280 } as const;

const withElement = (value: ThemeTabValue, key: ThemeElementKey, element: ThemeTabValue["elements"][ThemeElementKey], scope = SITE_SCOPE): ThemeTabValue => {
  const elements = { ...(scope === SITE_SCOPE ? value.elements : (value.sections?.[scope] ?? {})) };
  if (element) elements[key] = element;
  else delete elements[key];
  if (scope === SITE_SCOPE) return { ...value, elements };
  // A section style's elements (D242): one that says nothing is left out.
  const sections = { ...(value.sections ?? {}) };
  if (Object.keys(elements).length > 0) sections[scope] = elements;
  else delete sections[scope];
  return { ...value, sections };
};

/** The Theme tab's elements are the whole site's unless a section style is chosen (D242). */
const SITE_SCOPE = "";

/**
 * The theme's settings for a store's rows, headings, paragraphs, lists and buttons, and its content width and body
 * background, in the page builder's sidebar beside the building blocks. What is set here is the store's look for all of
 * its pages (a part's own setting wins where it sets one); it is drawn on the canvas at once and kept with Save.
 */
function ThemePanel({
  value,
  saved,
  settings,
  onChange,
  onSave,
  install,
}: {
  value: ThemeTabValue;
  saved: ThemeTabValue;
  settings: ThemeSettings;
  onChange: (value: ThemeTabValue) => void;
  /** Saves it; the problems that stopped it, or null once saved. */
  onSave: () => Promise<string[] | null>;
  install: InstallFont;
}) {
  const { size } = useSizeEdit();
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const preset = PRESET_WIDTHS[settings.layout.width];
  const showLight = settings.mode !== "dark" || settings.visitorSwitch;
  const showDark = settings.mode !== "light" || settings.visitorSwitch;

  const [scope, setScope] = useState(SITE_SCOPE);
  const [newStyle, setNewStyle] = useState("");
  const w = useAdminText("builder");
  const tw = w.theme;
  const styleName = useStyleName();
  const styles = sectionStyleChoices(value.sections);
  const scoped = scope === SITE_SCOPE ? value.elements : (value.sections?.[scope] ?? {});
  const save = async () => {
    const checked = themeElementsSchema.safeParse(value.elements);
    const sections = sectionStylesSchema.safeParse(value.sections ?? {});
    if (!checked.success || !sections.success) {
      setProblems([...new Set([...(checked.error?.issues ?? []), ...(sections.error?.issues ?? [])].map((issue) => issue.message))]);
      setDone(false);
      return;
    }
    setBusy(true);
    setProblems([]);
    setDone(false);
    try {
      const failed = await onSave();
      if (failed) setProblems(failed);
      else setDone(true);
    } catch {
      setProblems([tw.couldNotSave]);
    } finally {
      setBusy(false);
    }
  };
  const change = (next: ThemeTabValue) => {
    setDone(false);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-4" data-theme-panel="">
      <p className="text-xs text-muted">{tw.intro}</p>
      <div className="flex items-center gap-1 text-sm">
        <SizeSwitch label={w.sidebar.theme} />
        <span className="text-muted">{fillWords(tw.editedAt, { size: w.sizes[size] })}</span>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-medium">{tw.page}</legend>
        <ContentWidthField value={value.maxWidth} presetWidth={preset} onChange={(maxWidth) => change({ ...value, maxWidth })} />
        {showLight && (
          <ColorField
            label={settings.mode === "light" || !showDark ? tw.body : tw.bodyLight}
            value={value.background.light}
            onChange={(light) => change({ ...value, background: { ...value.background, light } })}
          />
        )}
        {showDark && (
          <ColorField
            label={showLight ? tw.bodyDark : tw.body}
            value={value.background.dark}
            onChange={(dark) => change({ ...value, background: { ...value.background, dark } })}
          />
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-md border border-border p-3" data-theme-hover="">
        <legend className="px-1 text-sm font-medium">{tw.hover}</legend>
        <HoverTimingFields
          value={value.hover}
          inherited={fillWords(tw.hoverInherited, { ms: HOVER_DURATION_DEFAULT })}
          onChange={(timing) => change({ ...value, hover: { ...(value.hover?.button && { button: value.hover.button }), ...timing } })}
        />
        <ButtonHoverField
          value={value.hover?.button}
          emptyLabel={tw.fade}
          onChange={(button) => change({ ...value, hover: { ...value.hover, button } })}
        />
        <p className="text-xs text-muted">{tw.hoverHint}</p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-md border border-border p-3" data-theme-scope="">
        <legend className="px-1 text-sm font-medium">{tw.elementsFor}</legend>
        <select
          aria-label={tw.elementsFor}
          value={scope}
          onChange={(event) => setScope(event.target.value)}
          className="min-h-10 rounded-md border border-border bg-background px-2 text-sm"
        >
          <option value={SITE_SCOPE}>{tw.wholeSite}</option>
          {styles.map((name) => (
            <option key={name} value={name}>
              {fillWords(tw.sectionStyle, { name: styleName(name) })}
              {value.sections?.[name] ? ` ${tw.set}` : ""}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted">
          {scope === SITE_SCOPE
            ? tw.siteScope
            : `${isCoreSectionStyle(scope) ? tw.coreHints[scope] : tw.ownStyle} ${tw.styleScope}`}
        </p>
        {scope === SITE_SCOPE && styles.length < SECTION_STYLES_MAX && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs">
              {tw.newStyle}
              <input
                value={newStyle}
                onChange={(event) => setNewStyle(event.target.value.toLowerCase())}
                placeholder={"banner"}
                className="min-h-9 w-36 rounded-md border border-border bg-background px-2 text-sm"
              />
            </label>
            <button
              type="button"
              disabled={!SECTION_STYLE_NAME.test(newStyle) || styles.includes(newStyle)}
              onClick={() => {
                setScope(newStyle);
                setNewStyle("");
              }}
              className="min-h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
            >
              {tw.addStyle}
            </button>
          </div>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        {THEME_ELEMENT_KEYS.map((key) => (
          <ThemeElementSection
            key={`${scope}:${key}`}
            elementKey={key}
            element={scoped[key]}
            onChange={(element) => change(withElement(value, key, element, scope))}
            install={install}
          />
        ))}
      </div>

      <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-col gap-2 border-t border-border bg-background px-4 py-3">
        {problems.length > 0 && (
          <ul role="alert" className="list-disc pl-5 text-sm text-red-700 dark:text-red-400">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={busy || !dirty}
            aria-busy={busy}
            className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? w.savedPart.saving : tw.save}
          </button>
          <button
            type="button"
            onClick={() => change(structuredClone(saved))}
            disabled={busy || !dirty}
            className="min-h-10 rounded-md border border-border px-4 text-sm disabled:opacity-50"
          >
            {tw.undo}
          </button>
          <span role="status" className="text-sm text-muted">
            {dirty ? tw.notSaved : done ? tw.saved : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

/** The content's largest width in pixels, for every row that sets none of its own; empty is the theme's Narrow, Normal or Wide. */
function ContentWidthField({ value, presetWidth, onChange }: { value: number | null; presetWidth: number; onChange: (value: number | null) => void }) {
  const id = useId();
  const [text, setText] = useState(value === null ? "" : String(value));
  const invalid = text !== "" && !(Number(text) >= CONTENT_MAX_MIN && Number(text) <= CONTENT_MAX_MAX);
  const w = useAdminText("builder");
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {w.row.maxWidth} <span className="font-normal text-muted">({fillWords(w.row.pixelsRange, { min: CONTENT_MAX_MIN, max: CONTENT_MAX_MAX })})</span>
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={CONTENT_MAX_MIN}
        max={CONTENT_MAX_MAX}
        placeholder={String(presetWidth)}
        value={text}
        aria-invalid={invalid}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          const number = Math.round(Number(next));
          if (next === "") onChange(null);
          else if (number >= CONTENT_MAX_MIN && number <= CONTENT_MAX_MAX) onChange(number);
        }}
        className="min-h-10 w-32 rounded-md border border-border bg-background px-2 text-sm"
      />
      <PixelRange
        value={value ?? presetWidth}
        min={CONTENT_MAX_MIN}
        max={CONTENT_MAX_MAX}
        step={8}
        label={fillWords(w.row.slider, { what: w.row.maxWidth })}
        onChange={(next) => {
          setText(String(next));
          onChange(next);
        }}
        className="max-w-64"
      />
      <p id={`${id}-hint`} className="text-xs text-muted">
        {fillWords(w.theme.widthHint, { n: presetWidth })}
      </p>
    </div>
  );
}

/** One element of the theme (a row, a heading level, paragraphs, lists or buttons) in a folding section; its fields are made when it is opened. */
function ThemeElementSection({
  elementKey,
  element,
  onChange,
  install,
}: {
  elementKey: ThemeElementKey;
  element: ThemeTabValue["elements"][ThemeElementKey];
  onChange: (element: ThemeTabValue["elements"][ThemeElementKey]) => void;
  install: InstallFont;
}) {
  const [open, setOpen] = useState(false);
  const w = useAdminText("builder");
  const { name, hint } = w.elements[elementKey];
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="rounded-md border border-border" data-theme-element={elementKey}>
      <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-2 px-3 text-sm font-medium">
        {name}
        {element && <span className="rounded bg-surface px-1.5 py-0.5 text-xs font-normal text-muted">{w.theme.setMark}</span>}
      </summary>
      {open && (
        <div className="flex flex-col gap-4 border-t border-border p-3">
          <p className="text-xs text-muted">{hint}</p>
          <ThemeElementFields elementKey={elementKey} element={element} onChange={onChange} install={install} />
          {element && (
            <button type="button" onClick={() => onChange(undefined)} className="min-h-9 self-start rounded-md border border-border px-3 text-sm">
              {fillWords(w.theme.clear, { name })}
            </button>
          )}
        </div>
      )}
    </details>
  );
}

/**
 * An element's fields: the same Typography, spacing, border, corners and shadow as the part it stands for has (a heading's, a
 * row's), each at the screen size being edited, and a row's colour. The element is edited as a part of that kind.
 */
function ThemeElementFields({
  elementKey,
  element,
  onChange,
  install,
}: {
  elementKey: ThemeElementKey;
  element: ThemeTabValue["elements"][ThemeElementKey];
  onChange: (element: ThemeTabValue["elements"][ThemeElementKey]) => void;
  install: InstallFont;
}) {
  const { size } = useSizeEdit();
  const part = elementAsPart(elementKey, element);
  const asPart = part as unknown as PartBase;
  const patch = (changes: Partial<PartBase>) => onChange(elementFromPart({ ...part, ...changes }));
  const sizedPatch = (changes: Partial<PartBase>) => patch(setAt(asPart, size, changes));
  const row = elementKey === "row";
  const heading = elementKey.startsWith("h") && elementKey.length === 2;
  const background = element?.background;
  const w = useAdminText("builder");
  return (
    <>
      {row && (
        <div className="flex flex-col gap-4">
          <RowWidthChoices
            width={element?.width ?? "content"}
            contentWidth={element?.contentWidth ?? "content"}
            // The theme says only what differs from the default: a row that keeps to the content's width needs nothing said.
            onWidth={(next) => patch({ width: next === "full" ? "full" : undefined, ...(next === "content" && { contentWidth: undefined }) } as Partial<PartBase>)}
            onContentWidth={(next) => patch({ contentWidth: next === "full" ? "full" : undefined } as Partial<PartBase>)}
          />
          <p className="text-xs text-muted">{w.theme.rowWidths}</p>
        </div>
      )}
      <TypographyFields
        part={part}
        familyDefault={heading ? w.dialogs.fonts.heading : w.dialogs.fonts.body}
        install={install}
        onChange={(changes) => patch(changes as Partial<PartBase>)}
      />
      <SpacingFields
        value={spacingAt(asPart, size)}
        defaults={row ? { padding: ROW_PADDING } : undefined}
        sized={{ part: asPart, onPatch: patch }}
        onChange={(style) => {
          const own = style.margin || style.padding ? style : undefined;
          if (size === "xl") patch({ style: own });
          else sizedPatch({ style });
        }}
      />
      <FrameFields value={viewAt(asPart, size)} sized={{ part: asPart, onPatch: patch }} onChange={sizedPatch} />
      {row &&
        (size === "xl" ? (
          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <ColorField
              label={w.background.colour}
              value={background?.color}
              placeholder={w.background.kinds.none}
              onChange={(color) => patch({ background: { type: "color", color, ...(background?.opacity !== undefined && { opacity: background.opacity }) } } as Partial<PartBase>)}
              onClear={() => patch({ background: undefined } as Partial<PartBase>)}
              opacity={
                background
                  ? { value: background.opacity, onChange: (opacity) => patch({ background: { ...background, opacity } } as Partial<PartBase>) }
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="border-t border-border pt-4">
            <BackgroundAtSize key={size} part={asPart as unknown as PageRow} size={size} onChange={sizedPatch} onPatch={patch} />
          </div>
        ))}
    </>
  );
}
