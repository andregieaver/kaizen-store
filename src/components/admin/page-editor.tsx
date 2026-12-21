"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";

import { applicableGroups } from "@/components/admin/entity-field-groups";
import { fieldFileUploader } from "@/components/admin/field-file-upload";
import { SearchSnippetFields } from "@/components/admin/seo-fields";
import { CountriesField, EntityFields, PageLockField, TermPicker } from "@/components/admin/lazy/builder-fields";
import { LaterWords } from "@/components/admin/later-words";
import { samePageLayout } from "@/lib/layout-lock";
import { LayoutLockField, LayoutOpenBar } from "./layout-lock-note";
import { HeaderOverlayFields, LanguageField, PageHeaderField } from "./page-editor-sections";
import { PageBoxField, useCanvasBox } from "./site-box-fields";
import { useLivePage } from "./page-live";
import { usePagePresence } from "./page-presence";
import { CoEditBar, CssPanel } from "@/components/admin/lazy/builder-panels";
import { NO_VERSION, type PagePresence } from "@/lib/page-presence";
import { gateOf, lockKind } from "@/lib/content-lock";
import { changesFrom, EMPTY_DATA, EMPTY_LOOKUPS, withParents, type FieldData } from "@/lib/custom-fields";
import {
  ALT_MAX,
  AUTHOR_MAX,
  LAYOUT_TYPES,
  EXCERPT_FIELD_MAX,
  PAGE_SLUG_MAX,
  joinPagePath,
  pageParentPath,
  pageSegment,
  PAGE_TITLE_MAX,
  newPageContent,
  pageExcerpt,
  pageParts,
  pageSlugFromTitle,
  pageSlugProblem,
  sitePartsFor,
  type PageContent,
  type PageRow,
  type PageType,
  type PageThumbnail,
} from "@/lib/page-content";
import { knownClassNames } from "@/lib/css-completions";
import { layoutOf, type PageLayout } from "@/lib/page-layout";
import { partFromRows } from "@/lib/saved-part-canvas";
import { blockingIssues, issueId, pageIssues, type PageIssue } from "@/lib/page-a11y";
import type { MotionPlan } from "@/lib/motion-plan";
import { ChevronDown, ChevronUp, History, Redo2, Replace, Sparkles, Undo2, WandSparkles, X } from "lucide-react";
import { formatDualWith, withCopiedTranslations, type DualSide, type DualWith } from "@/lib/dual-page";
import { PAGE_TYPE_COPY } from "./page-type-copy";
import { emptyHistory, historyKey, record, redo as redoStep, undo as undoStep, type History as EditHistory } from "@/lib/edit-history";
import type { PageVersionItem } from "@/lib/page-versions";
import { draftKey } from "@/lib/browser-draft";

import { copyRow, newBlock, newRow, seededIds, type NewId } from "@/lib/page-rows";
import { DEFAULT_PRODUCT_LAYOUT } from "@/lib/product-layout";
import { defaultFooter, defaultHeader, type StandardMenus } from "@/lib/site-layout";
import { applyTranslated, translationItems, type TranslateMode } from "@/lib/page-translate-ai";
import {
  localizePage,
  translationOf,
  translationProgress,
  withTranslation,
  type PageLanguage,
} from "@/lib/page-translation";
import { replaceInPage, type FindOptions } from "@/lib/page-find-replace";
import {
  currentGlobal,
  editedGlobals,
  refreshUses,
  sameJson,
  settleUses,
  switchUse,
  type GlobalPart,
} from "@/lib/global-parts";
import { globalsOf, type SavedPart } from "@/lib/saved-parts";
import type { Term } from "@/lib/taxonomy";
import type { EditablePage, PageState } from "@/server/pages";

import { useAdminLang, useAdminText } from "./admin-text";
import { adminDate } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import { useCountryName } from "./country-name";
import { PhoneRow, PhoneRows } from "./phone-row";
import { ADMIN_LANG_FACTS } from "@/lib/admin-lang";
import type { Upload } from "./image-upload";
import type { PageOwnerContext, PageSaveState } from "./page-context";
import { ColourLibraryProvider } from "./colour-library";
import { ColourSwatches } from "./colour-field";
import { LibraryButton, MediaPickerProvider } from "./media-picker";
import { PictureEditorProvider, PictureMakerProvider } from "./picture-maker";
import { CanvaFieldProvider, EditInCanvaButton } from "./canva-field";
import { FormsContext, SignupCodesContext } from "./block-fields";
import { ClaimCodesContext } from "./page-builder-fields-base";
import { Button, ButtonLink } from "./ui/button";
import { newId, PageBuilder, type DualBuilder } from "./page-builder";
import { PageIssuesPanel } from "./page-issues-panel";
import {
  AiChangeDialog,
  DualCreateDialog,
  DualOpenDialog,
  FindReplaceDialog,
  MakeCoolDialog,
  PageVersionsDialog,
  PublishWithIssuesDialog,
  SaveTemplateDialog,
} from "./lazy/builder-dialogs";
import { defaultTemplateName } from "./template-name";
import { ScheduleButton } from "./schedule-dialog";
import { DraftOffer, useLeaveGuard } from "./leave-guard";
import { useBrowserDraft } from "./use-browser-draft";
import { ShareButton } from "./share-links";
import { CommentsButton } from "./page-comments";
import { TextStylesProvider, useTextStylesState } from "./text-styles";

const input = "min-h-10 w-full rounded-md border border-line bg-card px-3 text-sm font-normal";
const label = "flex flex-col gap-1 text-sm font-medium";
const card = "flex flex-col gap-4 rounded-lg border border-line bg-card p-5";
const small = "min-h-9 rounded-pill border border-edge px-3 text-sm disabled:opacity-40";
const hint = "text-xs font-normal text-muted";

/** Whether a change keeps the page's layout (D986); its lock is left out, which who may lock it sets in the page settings. */
const keepsLayout = (before: PageContent, after: PageContent) => samePageLayout(before, { ...after, layoutLocked: before.layoutLocked });

/** A new page starts with one full-width row holding an empty text block. */
function startingRows(type: PageType, owner: string | null, menus: StandardMenus, id: NewId): PageRow[] {
  // A product layout (D79), header or footer (D80) starts as the standard one, to change from.
  if (type === "product_layout") return DEFAULT_PRODUCT_LAYOUT.rows.map((row) => copyRow(row, id));
  if (type === "header") return defaultHeader(owner, menus).rows.map((row) => copyRow(row, id));
  if (type === "footer") return defaultFooter(owner, menus).rows.map((row) => copyRow(row, id));
  const row = newRow("1", id);
  row.columns[0].blocks.push(newBlock("richText", id));
  return [row];
}

/** How a dual page's frame (D412) reaches one of its editors: its save, what Publish both asks first, and its CSS. */
export type DualEditorHandle = {
  save: (publish: boolean, acknowledged?: string[]) => Promise<DualSaveOutcome>;
  /** The page checker's blocking problems (wave 1, 1e) Publish asks about first. */
  blocking: () => PageIssue[];
  setCss: (css: string) => void;
  /** The owner's saved parts as changed on the other page (D98): this page's sidebar and uses follow. */
  takeParts: (parts: SavedPart[]) => void;
};
/** A save asked by the frame: done, refused with its problems, or waiting on the checker's question. */
export type DualSaveOutcome = { ok: true } | { ok: false; problems: string[]; issues?: PageIssue[] };
/** What the frame shows of an editor's page. */
export type DualEditorState = { name: string; dirty: boolean; css: string; noun: string; classNames: readonly string[] };

/** What an editor needs to be one of the two of a dual page (D412), from its `DualPageEditor`. */
export type EditorDual = {
  side: DualSide;
  active: boolean;
  onActivate: () => void;
  /** Closes this page's half (D424): the half is empty then, for another document; null where it cannot be closed. */
  onClose: (() => void) | null;
  /** This document drawn again on the other canvas, at another screen size (D424), and how that view is closed; null where it is not. */
  mirror: { onClose: () => void } | null;
  /** Save both and Publish both, drawn in the active editor's bar in place of its own Save and Publish. */
  barStart: ReactNode;
  /** Ctrl or Cmd + S: both are saved. */
  saveBoth: () => void;
  /** Custom CSS opens the frame's one panel, on this page. */
  openCss: () => void;
  /** The site's CSS as written in the frame's panel, drawn on both canvases. */
  siteCss: string;
  register: (side: DualSide, handle: DualEditorHandle) => () => void;
  onState: (side: DualSide, state: DualEditorState) => void;
  /** The first save of a new page: its id, for the address. */
  onCreated: (side: DualSide, id: string) => void;
  /** The owner's saved parts changed on this page: the frame hands them to the other. */
  onParts: (side: DualSide, parts: SavedPart[]) => void;
  /** The kind of document, as the frame names it. */
  kindName: string;
  /** Opens another document as the second one, in place of the one there (asking first about changes not saved). */
  openSecond: (doc: DualWith) => void;
  /** Whether either page has changes not saved, which leaving for a new page asks about. */
  dirtyAny: boolean;
  /** The ids of both documents (null while new), never offered by Open beside. */
  ids: readonly (string | null)[];
};

/**
 * A page (D42), Kaizen's or a store's (D53), held whole in the browser:
 * title, address, picture, search texts, who may read it, and its content:
 * rows of columns of blocks, built in `PageBuilder` (D43). Save keeps a
 * draft; Publish puts the page on the site. What differs between owners
 * comes in `context`.
 */
export function PageEditor({
  page,
  startSeed,
  notice = null,
  savedParts,
  terms: initialTerms,
  gridTerms = {},
  fieldData: initialFieldData = EMPTY_DATA,
  fieldRoles = [],
  context,
  dual = null,
  template = null,
  insight = null,
  openPart = null,
}: {
  /** A part whose settings open with the builder (`?part={id}`, the heatmap's "Edit this part", E2.3, D713). */
  openPart?: string | null;
  /**
   * How the page performs (ecosystem plan E2.3, D713): the server's strip under its title and address, streamed in its own Suspense boundary
   * so the editor never waits for it; null where the person may not read analytics, or the page has no visitors to measure.
   */
  insight?: ReactNode;
  /**
   * A saved template (D412 step 5) edited as one of a dual page's documents: its name and its rows (the part's content as `partRows()`
   * draws it), saved back into it (`updatePart`); nothing to publish, no address, versions or schedule.
   */
  template?: SavedPart | null;
  /** One of the two documents of a dual page (D412); null on a page alone. */
  dual?: EditorDual | null;
  page: EditablePage | null;
  /** A new page's seed for its first rows' ids (`seededIds()`), made on the server, so the browser draws the ids the server drew. */
  startSeed?: string;
  /** Said when the editor opens, such as "Draft saved." after a new page's first save. */
  notice?: string | null;
  /** The owner's saved rows, columns and components, for the builder's Saved tab (D46). */
  savedParts: SavedPart[];
  /** No longer used: Kaizen's saved parts reach a store through the builder's Templates tab (D125). */
  library?: SavedPart[];
  /** The owner's page and article categories and tags, for content grids (D57); this type's are `terms`. */
  gridTerms?: Partial<Record<PageType, Term[]>>;
  /** The owner's page categories and tags (D50). */
  terms: Term[];
  /** What is entered in the page's custom fields (D118), and the special pages it is chosen for (which group rules may ask about). */
  fieldData?: FieldData;
  fieldRoles?: string[];
  context: PageOwnerContext;
}) {
  const { actions, origin, defaultDescription, upload, reserved, adminBase, siteBase } = context;
  const w = useAdminText("builder");
  const unsavedWords = useAdminText("common").unsaved;
  const ew = w.editor;
  // Round 27 (D700): the page's settings as rows on a phone.
  const pw = w.phone;
  const prow = { change: pw.change, done: pw.done, flat: true } as const;
  const adminLang = useAdminLang();
  const dateLocale = ADMIN_LANG_FACTS[adminLang].locale;
  const [terms, setTerms] = useState(initialTerms);
  // The address a title makes, kept under the page's parent; the platform's reserved addresses are only for the top level.
  const slugFromTitle = (title: string, current = "") =>
    joinPagePath(pageParentPath(current), pageSlugFromTitle(title, pageParentPath(current) ? [] : reserved));
  const router = useRouter();
  const [saved, setSaved] = useState<EditablePage | null>(page);
  // What is being edited: a page, or an article in the blog (D57), which starts with its writer as author.
  const noun =
    context.type === "product_layout"
      ? "layout"
      : context.type === "header" || context.type === "footer"
        ? context.type
        : context.type === "variant"
          ? "version"
          : context.type === "article"
            ? "article"
            : "page";
  // A product layout (D79), header or footer (D80) is only its name and its rows: no address, picture, search texts or categories.
  const layout = LAYOUT_TYPES.includes(context.type) || template !== null;
  // A version made for an A/B test (D148) is made and removed with its test, never duplicated, unpublished or deleted on its own.
  const isVersion = context.type === "variant";
  // What a version stands in for (D148): a page, a product layout, a header or a footer, which decides what the builder offers for it.
  const shape: PageType = context.variantOf ?? context.type;
  // The owner's saved parts, and its globals (D98) as this editor knows them: what the page's uses are compared with.
  const [parts, setParts] = useState<SavedPart[]>(savedParts);
  const known = useRef<Map<string, GlobalPart>>(globalsOf(savedParts));
  const [content, setContent] = useState<PageContent>(() => {
    const start = page?.draft ?? {
      ...newPageContent(),
      rows: startingRows(context.type, context.owner, context.standardMenus, (startSeed ? seededIds(startSeed) : null) ?? newId),
      ...(context.type === "article" && context.defaultAuthor ? { author: context.defaultAuthor } : {}),
    };
    // Uses of globals as they are now; a use of one deleted is the page's own.
    const globals = globalsOf(savedParts);
    return refreshUses(start, globals, (id) => !globals.has(id));
  });
  // The page as last changed, to tell whether a save's answer may replace it.
  const latest = useRef(content);
  useEffect(() => {
    latest.current = content;
  }, [content]);
  // Undo and redo (D305): what the page was before each change; letters typed or a slider dragged close together are one step.
  const [history, setHistory] = useState<EditHistory<PageContent>>(emptyHistory);
  // A saved part is on the canvas being edited (D46): undo and redo are the page's, so they rest until the page comes back.
  const [partEditing, setPartEditing] = useState(false);
  const remember = (kind: string) => {
    const before = latest.current;
    setHistory((h) => record(h, before, kind, Date.now()));
  };
  // The page's versions (D305).
  const [versionsOpen, setVersionsOpen] = useState(false);
  // Find and replace (D307).
  const [findOpen, setFindOpen] = useState(false);
  // On a phone the bar folds to its main buttons (D573), so the page being edited has the room; More shows the rest.
  const [barOpen, setBarOpen] = useState(false);
  const more = barOpen ? "" : "max-md:hidden";
  // The address follows the title until it is edited, and never once the page is live.
  const [slugFollows, setSlugFollows] = useState(
    !page || (!page.published && page.draft.slug === pageSlugFromTitle(page.draft.title, reserved)),
  );
  const [dirty, setDirty] = useState(false);
  const [fieldData, setFieldData] = useState(initialFieldData);
  const [problems, setProblems] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(notice);
  // Unpublish refused because the page is a legal page (D950): why, and the screen where its place is changed, shown in the bar.
  const [held, setHeld] = useState<{ text: string; fix: string | null } | null>(null);
  // The changes kept in this browser (code review 1.16, D787), per owner and page, offered back after a crash, a closed tab or a session
  // that timed out; a saved template of a dual page keeps none. A draft is of the version saved when it was made (`updatedAt`).
  const [opened] = useState(() => ({ content, fields: initialFieldData, slugFollows }));
  const keptValue = useMemo(() => ({ content, fields: fieldData, slugFollows }), [content, fieldData, slugFollows]);
  const canvasBox = useCanvasBox(context.type, content, context.theme?.settings?.layout.box);
  const browserDraft = useBrowserDraft({
    key: template ? null : draftKey("page", context.owner ?? "platform", context.type, saved?.id ?? "new"),
    base: () => saved?.updatedAt ?? "new",
    value: keptValue,
    dirty,
    opened: () => opened,
  });
  const [busy, startBusy] = useTransition();
  // Editing together (D987): the others with the page open and a newer version saved since it was read, heard every twenty seconds.
  // The base is the newest version the editor read (none yet: NO_VERSION); null where a page keeps no versions, which asks nothing.
  const [presence, setPresence] = useState<PagePresence>({ others: [], newer: null });
  const versionBase = saved?.version === undefined ? null : (saved.version ?? NO_VERSION);
  usePagePresence(template ? null : (actions.presence ?? null), saved?.id ?? null, versionBase, setPresence);
  // Live (D989): one draft shared with the others on the page, and the parts they hold.
  const live = useLivePage({ live: template || dual ? null : (presence.live ?? null), others: presence.others.length, saved, setSaved, content, setContent, setDirty, say: setMessage, words: ew });
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Publishing with a blocking problem asks first (wave 1, 1e): the problems the owner is being asked about, or none.
  const [asking, setAsking] = useState<PageIssue[] | null>(null);
  // The language being written (D55): the main one builds the page; another only says its texts.
  const [main, ...others] = context.languages;
  const [locale, setLocale] = useState(main.locale);
  // The CSS panel (D100): the page's own CSS, and the site's as written there (saved from the panel).
  // The CSS panel: null until first opened, when its script is fetched (`lazy/builder-panels`); drawn from then on.
  const [cssOpen, setCssOpen] = useState<boolean | null>(null);
  // Saving the page's layout as a template (D127).
  const [templateOpen, setTemplateOpen] = useState(false);
  // "Make my page cool" (D128): the AI manager adds motion; the rows from before are kept for one undo, and the canvas plays it.
  const [coolOpen, setCoolOpen] = useState(false);
  // *Change with AI* (D351): a described change to the page, held as one change the person can undo.
  const [changeOpen, setChangeOpen] = useState(false);
  // Dual page (D412): *Open beside* and *Create new*.
  const [besideOpen, setBesideOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [coolUndo, setCoolUndo] = useState<{ before: PageRow[]; after: PageRow[] } | null>(null);
  const [motionRequest, setMotionRequest] = useState(0);
  const [ownSiteCss, setSiteCss] = useState(context.siteCss);
  // A dual page's site CSS is the frame's (D412): one site, one panel.
  const siteCss = dual ? dual.siteCss : ownSiteCss;
  // The site's text styles (D393) as this editor holds them, and the colours a new one starts from (the theme's accent and text).
  const textStyles = useTextStylesState(context.textStyles);
  const styleStarter = {
    accent: context.colours.find((swatch) => swatch.name === "Accent")?.colour ?? "#2563eb",
    text: context.colours.find((swatch) => swatch.name === "Text")?.colour ?? "#111111",
  };
  // What the CSS editor offers after a `.` (D394): the classes given to this page's parts and the site's text styles.
  const cssClassNames = useMemo(
    () => knownClassNames(pageParts(content.rows).map((part) => (part as { className?: string }).className), textStyles.styles.map((style) => style.slug)),
    [content.rows, textStyles.styles],
  );
  const language = context.languages.find((l) => l.locale === locale) ?? main;
  const translating = language.locale !== main.locale;
  // A locked layout (D986): words and pictures only, until who may change the layout opens every tool for this visit.
  const [layoutOpen, setLayoutOpen] = useState(false);
  const layoutLocked = content.layoutLocked === true;
  const wordsOnly = layoutLocked && !layoutOpen;

  /**
   * Changes the page; while translating, the change is made to the page as
   * it reads in that language, and what then differs from the main
   * language's texts becomes its translation.
   */
  const edit = (update: (page: PageContent) => PageContent, kind = "edit") => {
    const nextOf = (current: PageContent): PageContent => {
      let next: PageContent;
      if (!translating) next = update(current);
      else {
        const edited = update(localizePage(current, locale));
        next = withTranslation(current, locale, translationOf(current, edited));
      }
      // A change to one use of a global reaches the page's other uses of it at once (D98).
      return settleUses(current, next, known.current);
    };
    // Words and pictures only (D986): a change to the layout is not made, and the page says why. The server holds every save to it.
    if (wordsOnly && !keepsLayout(content, nextOf(content))) {
      setMessage(ew.layoutRefused);
      return;
    }
    remember(kind);
    setContent((current) => {
      const next = nextOf(current);
      return wordsOnly && !keepsLayout(current, next) ? current : next;
    });
    setDirty(true);
    setMessage(null);
  };
  const change = (next: Partial<PageContent>) => edit((current) => ({ ...current, ...next }));
  // The page's CSS is the same in every language, so it changes the page itself, also while translating.
  const changeCss = (css: string) => {
    // The page's CSS is layout (D986).
    if (wordsOnly) {
      setMessage(ew.layoutRefused);
      return;
    }
    remember("css");
    setContent((current) => ({ ...current, css: css || undefined }));
    setDirty(true);
    setMessage(null);
  };
  // Rows change by function: a text block's editor reports from an earlier render.
  const changeRows = (update: (rows: PageRow[]) => PageRow[]) => edit((current) => ({ ...current, rows: update(current.rows) }));
  /**
   * Puts the plan's motion on the page (nothing the owner already animated is changed) and shows it on the canvas. The plan's code is
   * the dialog's, loaded with it, so it is not in the builder's first scripts.
   */
  const applyCool = async (plan: MotionPlan) => {
    const before = content.rows;
    const result = (await import("@/lib/motion-plan")).applyMotionPlan(before, plan);
    if (result.changed === 0) {
      setMessage(ew.coolNothing);
      return;
    }
    changeRows(() => result.rows);
    setCoolUndo({ before, after: result.rows });
    setMotionRequest((n) => n + 1);
    setMessage(`${plan.summary}${plan.aiUsed ? "" : ` ${ew.coolNoAi}`}`);
  };
  const undoCool = () => {
    if (!coolUndo) return;
    changeRows(() => coolUndo.before);
    setCoolUndo(null);
    setMessage(ew.coolRemoved);
  };
  /** Takes back the last change, or puts back the one last taken back. */
  const step = (direction: "undo" | "redo") => {
    const moved = (direction === "undo" ? undoStep : redoStep)(history, content);
    if (!moved) return;
    setHistory(moved.history);
    setContent(live.rebase(moved.value));
    setDirty(true);
    setMessage(null);
  };
  /** A kept version (D305) in the editor, as unsaved changes: one step Undo takes back. */
  const takeVersion = (json: string, item: PageVersionItem) => {
    let parsed: PageContent;
    try {
      parsed = JSON.parse(json) as PageContent;
    } catch {
      setProblems([ew.versionUnreadable]);
      return;
    }
    remember("version");
    setContent(refreshUses(parsed, known.current, (id) => !known.current.has(id)));
    setDirty(true);
    setMessage(
      fillWords(ew.versionTaken, {
        when: adminDate(context.timeZone, item.at, "dayTime", dateLocale),
      }),
    );
  };
  /** The changes kept in this browser, back in the editor as unsaved changes: one step Undo takes back. */
  const restoreDraft = () => {
    const kept = browserDraft.restore();
    if (!kept) return;
    remember("restore");
    setContent(refreshUses(kept.content, known.current, (id) => !known.current.has(id)));
    setFieldData(kept.fields);
    setSlugFollows(kept.slugFollows);
    setDirty(true);
    setMessage(unsavedWords.restored);
  };
  /** The page as the language being written reads. */
  const view = translating ? localizePage(content, locale) : content;
  /** Replaces the words in the texts chosen, in the language being written: one step of its own (never joined to typing), which Undo takes back. */
  const replaceWords = (query: string, replacement: string, options: FindOptions, only: ReadonlySet<string>) => {
    const outcome = replaceInPage(view, query, replacement, options, only);
    if (outcome.replaced > 0) edit((current) => replaceInPage(current, query, replacement, options, only).content, "replace");
    const kept = outcome.tooLong.length;
    setMessage(`${outcome.replaced === 0 ? ew.replacedNone : countWords(outcome.replaced, ew.replaced)}${kept > 0 ? ` ${countWords(kept, ew.tooLong)}` : ""}`);
  };

  // The custom field groups this page or article gets now (D118): they follow its categories and tags as they change.
  const fieldGroups =
    context.type === "page" || context.type === "article"
      ? applicableGroups(context.fields?.groups ?? [], {
          entity: context.type,
          categories: withParents(content.categories, terms),
          tags: content.tags,
          roles: fieldRoles,
        })
      : [];
  const pictureUpload = upload
    ? // The fields form loads where it is drawn (bloat review step 2.30): its shrinking is fetched with the first picture.
      async (file: File) =>
        (await import("@/components/admin/fields-form")).shrinkAndUpload(file, async (image, thumbnail) => {
          const data = new FormData();
          data.set("image", image);
          data.set("name", file.name);
          data.set("thumbnail", thumbnail);
          data.set("compressed", "1");
          const outcome = await upload(data);
          return outcome.ok ? { ok: true, url: outcome.url, thumbnailUrl: null } : { ok: false, problem: outcome.problem };
        })
    : null;

  // The Theme tab keeps its own changes with Save theme; Save and Publish keep them too (D195), so nothing set there stays only on the canvas.
  const theme = useRef<{ dirty: boolean; save: () => Promise<string[] | null> }>({ dirty: false, save: async () => null });
  const [themeDirty, setThemeDirty] = useState(false);
  // Leaving with unsaved changes asks first, by a link in the admin and the browser's Back too (`useLeaveGuard`, D787).
  const guard = useLeaveGuard(dirty || themeDirty);

  // The page checker (wave 1, 1e): what a reader, a screen reader or the checkout's policy would meet, as the page stands now. A checker that
  // throws on odd content is not allowed to stop the editor: the tab then says it is not available, and the server asks again on publish.
  const checkout = context.check?.checkoutPageId != null && saved?.id === context.check.checkoutPageId;
  const issues = useMemo<PageIssue[] | null>(() => {
    try {
      return pageIssues(content, { ...(context.check && { theme: { sets: context.check.theme } }), checkout, siteCss: `${textStyles.css}\n${context.siteCss}`, ...(shape === "footer" && { footer: { storeId: context.owner } }) });
    } catch {
      return null;
    }
  }, [content, context.check, checkout, shape, context.owner, context.siteCss, textStyles.css]);

  // Saves the page (as a draft, or published); true when it was saved. *Schedule* (D341) saves a changed draft first through it.
  const save = async (publish: boolean, acknowledged?: string[]): Promise<boolean> => (await saveNow(publish, acknowledged)).ok;
  // A saved template is saved back into itself (D412 step 5): the canvas's rows as its content again, its name from the title field.
  // Publishing has nothing more to do for a template; its own translations stay as they are (as the builder's Saved dialog keeps them).
  const saveTemplate = async (): Promise<DualSaveOutcome> => {
    if (!template) return { ok: true };
    const shaped = partFromRows(template, content.rows);
    if (!shaped.ok) {
      const problem = w.partCanvas.problems[shaped.problem];
      setProblems([problem]);
      return { ok: false, problems: [problem] };
    }
    const result = await actions.updatePart(template.id, {
      kind: template.kind,
      content: template.kind === "page" ? { ...(shaped.content as PageLayout), css: content.css ?? "" } : shaped.content,
      name: content.title.trim() || template.name,
      global: template.kind === "page" ? false : template.global,
      sharing: template.sharing,
    });
    if (!result.ok) {
      setProblems(result.problems);
      return { ok: false, problems: result.problems };
    }
    if (result.parts.length > 0) updateParts(result.parts);
    setDirty(false);
    setMessage(w.dual.templateSaved);
    return { ok: true };
  };
  // The save itself, with why it was not: a dual page's frame (D412) asks the checker's question for both pages at once.
  // `over` (D987): saved over a newer version someone saved since the page was read, by sending no base.
  const saveNow = async (publish: boolean, acknowledged?: string[], over = false): Promise<DualSaveOutcome> => {
      setProblems([]);
      if (template) return saveTemplate();
      if (theme.current.dirty) {
        const failed = await theme.current.save().catch(() => [w.theme.couldNotSave]);
        if (failed) {
          setProblems(failed);
          return { ok: false, problems: failed };
        }
      }
      const sent = content;
      // The globals changed here (D98): the server takes them from this page to every page using them.
      const globalEdits = editedGlobals(sent, known.current);
      const fields = fieldGroups.length > 0 ? changesFrom(fieldGroups.flatMap((g) => g.fields), fieldData, context.languages.map((l) => l.locale)) : undefined;
      const outcome: PageSaveState = await actions.save(saved?.id ?? null, JSON.stringify({ ...sent, globalEdits, fields, base: over ? undefined : (versionBase ?? undefined) }), publish, acknowledged);
      if (outcome.status === "error" && outcome.code === "changed_elsewhere") {
        // Someone saved a newer version (D987): the bar over the canvas says who, with the ways on.
        setPresence((now) => ({ ...now, newer: outcome.newer ?? { by: null, mine: false } }));
        return { ok: false, problems: [] };
      }
      if (outcome.status === "error") {
        // The server holds the same question as the dialog: something it found that this editor did not is asked about now.
        if (outcome.code === "needs_confirmation" && outcome.issues && outcome.issues.length > 0) {
          if (!dual) setAsking(outcome.issues);
          return { ok: false, problems: [], issues: outcome.issues };
        }
        setProblems(outcome.problems);
        return { ok: false, problems: outcome.problems };
      }
      if (globalEdits.length > 0) {
        const now = new Map(known.current);
        for (const id of globalEdits) {
          const global = now.get(id);
          if (global) now.set(id, currentGlobal(sent, global));
        }
        known.current = now;
        setParts((list) => list.map((p) => (now.has(p.id) && globalEdits.includes(p.id) ? ({ ...p, ...now.get(p.id)! } as SavedPart) : p)));
      }
      // The server brings the page's other uses up to date; take its version unless the page changed meanwhile.
      if (latest.current === sent && !sameJson(outcome.page.draft, sent)) setContent(outcome.page.draft);
      setDirty(false);
      setSaved(outcome.page);
      live.announce(outcome.page, sent);
      setPresence((now) => ({ ...now, newer: null }));
      // An article in another of the store's blogs (D341) is at that blog's address, not under /blog.
      const blogAddress = context.blog?.blogs.find((b) => b.id === sent.blogId && !b.main)?.address;
      const base = blogAddress ? siteBase.replace(/\/blog$/, blogAddress) : siteBase;
      setMessage(publish ? fillWords(ew.publishedAt, { address: context.place ? context.place.address : `${base}/${outcome.page.slug}` }) : ew.draftSaved);
      // A new page moves to its own address; the editor there says what happened. In a dual page the frame writes the address (D412).
      if (!saved) {
        if (dual) dual.onCreated(dual.side, outcome.page.id);
        else router.replace(`${adminBase}/${outcome.page.id}?saved=${publish ? "published" : "draft"}`);
      }
      return { ok: true };
  };
  const submit = (publish: boolean, acknowledged?: string[]) =>
    startBusy(async () => {
      setHeld(null);
      await save(publish, acknowledged);
    });

  // Publish: a blocking problem (the checkout page's refusals are the server's to say) is asked about first; a draft is never held back.
  const requestPublish = () => {
    const blocking = issues ? blockingIssues(issues).filter((i) => i.rule !== "pay_page_block") : [];
    if (blocking.length > 0) setAsking(blocking);
    else submit(true);
  };

  // Ctrl/Cmd + S saves the draft.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // In a dual page only the active page's editor answers the keys (D412); saving saves both.
    if (dual && !dual.active) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (dual) dual.saveBoth();
      else if (!busy) submit(false);
      return;
    }
    // Ctrl/Cmd + Shift + H opens find and replace.
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "h") {
      event.preventDefault();
      setFindOpen(true);
      return;
    }
    // Ctrl/Cmd + Z and Shift + Z (or Ctrl + Y) undo and redo the page, except in a field or a text, which undo their own typing.
    const which = historyKey(event);
    if (!which || event.defaultPrevented || partEditing) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target && (target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])") || target.closest("dialog[open]"))) return;
    event.preventDefault();
    step(which);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const unpublish = () =>
    startBusy(async () => {
      if (!saved) return;
      setHeld(null);
      const outcome = await actions.unpublish(saved.id);
      if (outcome.status === "error" && outcome.code === "legal_page") setHeld({ text: outcome.problems.join(" "), fix: outcome.fix ?? null });
      else if (outcome.status === "error") setProblems(outcome.problems);
      else {
        setSaved(outcome.page);
        setMessage(ew.unpublished[noun]);
      }
    });

  const remove = () =>
    startBusy(async () => {
      if (!saved) return;
      setDirty(false);
      const outcome = await actions.remove(saved.id);
      if (outcome) setProblems(outcome.problems);
    });

  // A copy as a draft (D126) of what the editor holds now, unsaved changes too; the person lands in the copy's editor.
  const duplicate = () =>
    startBusy(async () => {
      if (!saved) return;
      setProblems([]);
      const outcome = await actions.duplicate(saved.id, JSON.stringify(content));
      if (!outcome.ok) {
        setProblems(outcome.problems);
        return;
      }
      // The original keeps its own unsaved changes: leaving for the copy must not ask about them.
      setDirty(false);
      router.push(`${adminBase}/${outcome.id}`);
    });

  // The owner's saved parts changed (one saved, changed or deleted): a global changed or deleted under Saved (the server
  // has changed the pages using it) reaches this page's uses of it at once.
  const updateParts = (next: SavedPart[], tell = true) => {
    // The other page of a dual page uses the same saved parts (D412).
    if (tell && dual) dual.onParts(dual.side, next);
    const before = new Map(parts.map((p) => [p.id, p]));
    const globals = globalsOf(next);
    const changed = new Map([...globals].filter(([id]) => before.get(id)?.global && before.get(id)?.updatedAt !== next.find((p) => p.id === id)?.updatedAt));
    const gone = new Set([...known.current.keys()].filter((id) => !globals.has(id)));
    known.current = globals;
    setParts(next);
    if (changed.size > 0 || gone.size > 0) setContent((current) => refreshUses(current, changed, (id) => gone.has(id)));
  };

  const liveSlug = saved?.published ? saved.slug : null;
  const moving = liveSlug !== null && content.slug !== liveSlug && pageSlugProblem(content.slug, reserved) === null;
  const excerpt = pageExcerpt(view);
  // "A/B test this" (D148): a test is of the page as it is published, so changes not yet published come first. The new-test form takes the part.
  const testPart = (target: { kind: "row" | "column" | "block"; id: string }) => {
    if (!saved || !context.experimentsHref) return;
    if (dirty || saved.state === "changed") {
      setProblems([ew.publishFirst]);
      return;
    }
    router.push(`${context.experimentsHref}?page=${saved.id}&kind=${target.kind}&part=${encodeURIComponent(target.id)}`);
  };

  const state: PageState | null = saved ? (dirty && saved.published ? "changed" : saved.state) : null;

  // The page's lock (D974, D979): its keys and plans, or null.
  const gate = gateOf(content);
  // One of the two of a dual page (D412): the frame saves through this editor, asks its checker first, and shows its name and CSS.
  const dw = w.dual;
  const pageName = content.title.trim() || `${dual?.kindName ?? ""} (${dw.untitled.toLowerCase()})`;
  const dualSave = useEffectEvent((publish: boolean, acknowledged?: string[]) => saveNow(publish, acknowledged));
  // A saved template is never published: nothing to ask before Publish both.
  const dualBlocking = useEffectEvent(() => (issues && !template ? blockingIssues(issues).filter((i) => i.rule !== "pay_page_block") : []));
  const dualCss = useEffectEvent((css: string) => changeCss(css));
  // Saved parts changed on the other page reach this one's sidebar and uses (D98).
  const takeParts = useEffectEvent((next: SavedPart[]) => updateParts(next, false));
  const dualRegister = dual?.register;
  const dualOnState = dual?.onState;
  const dualSide = dual?.side ?? null;
  useEffect(() => {
    if (!dualRegister || !dualSide) return;
    return dualRegister(dualSide, {
      save: (publish, acknowledged) => dualSave(publish, acknowledged),
      blocking: () => dualBlocking(),
      setCss: (css) => dualCss(css),
      takeParts: (next) => takeParts(next),
    });
  }, [dualRegister, dualSide]);
  useEffect(() => {
    if (dualOnState && dualSide) dualOnState(dualSide, { name: pageName, dirty: dirty || themeDirty, css: content.css ?? "", noun, classNames: cssClassNames });
  }, [dualOnState, dualSide, pageName, dirty, themeDirty, content.css, noun, cssClassNames]);
  /**
   * Over a canvas of a dual page: what it shows, the page's name, and its Close. It stays at the top of its half while the page
   * scrolls under it (the owner, 12 December 2026), on the admin's own ground so the page does not show through; its half's
   * top padding is taken back (`-top-2`), as a sticky inset counts from inside it.
   */
  const canvasHeader = (line: string, onClose: (() => void) | null, closeLabel: string) => (
    <div
      className="flex items-start justify-between gap-2 px-1 lg:sticky lg:-top-2 lg:z-40 lg:-mx-3 lg:-mt-2 lg:bg-sunken lg:px-4 lg:py-2"
      data-dual-header=""
    >
      <div className="min-w-0">
        <p className="text-xs text-muted">{line}</p>
        <p className="truncate font-medium text-ink">{pageName}</p>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          title={closeLabel}
          className="flex size-9 shrink-0 items-center justify-center rounded-pill text-muted hover:bg-sunken hover:text-ink"
          data-dual-close=""
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
  const builderDual: DualBuilder | null = dual
    ? {
        side: dual.side,
        active: dual.active,
        onActivate: dual.onActivate,
        header: canvasHeader(`${dual.kindName} · ${dual.active ? dw.editing : dw.pointToEdit}`, dual.onClose, dw.close),
        mirror: dual.mirror ? { header: canvasHeader(`${dw.mirrorKind} · ${dw.mirrorHint}`, dual.mirror.onClose, dw.mirrorClose) } : null,
        source: () => ({ rows: latest.current.rows, translations: latest.current.translations }),
        onCopy: (update, translations) =>
          edit((current) => ({ ...current, rows: update(current.rows), translations: withCopiedTranslations(current.translations, translations) }), "copy"),
        owner: context.owner,
        kind: context.type,
        variantOf: context.variantOf ?? null,
      }
    : null;

  // Leaving for another editor asks first about changes not saved, on either page of a dual page (`guard.leave`): nothing here is kept on the way.
  const leaveFor = (address: string) =>
    guard.leave(() => {
      setDirty(false);
      router.push(address);
    });
  const openBeside = (doc: DualWith) => {
    setBesideOpen(false);
    setCreateOpen(false);
    if (dual) {
      dual.openSecond(doc);
      return;
    }
    leaveFor(`${adminBase}/${saved?.id ?? "new"}?with=${encodeURIComponent(formatDualWith(doc))}`);
  };
  const openMirror = () => leaveFor(`${adminBase}/${saved?.id ?? "new"}?with=mirror`);
  const createAlone = (kind: DualWith["kind"]) => {
    setCreateOpen(false);
    if (kind === "template" || !context.dualPages) return;
    leaveFor(`${context.dualPages.root}/${PAGE_TYPE_COPY[kind].segment}/new`);
  };

  return (
    // The site's text styles (D393): the Style menu's library, drawn on the canvas as it changes.
    <TextStylesProvider value={context.textStyles} state={textStyles} starter={styleStarter}>
    {/* Every colour field offers the theme's colours (D180). */}
    <ColourSwatches value={context.colours}>
    <MediaPickerProvider list={context.media}>
    {/* Every picture field can make its picture by prompt in the site's look (D283) where the site's AI has a picture model. */}
    <PictureMakerProvider maker={context.pictures}>
    {/* And take a picture's background away with the site's AI (D413), where it has a model that edits pictures. */}
    <PictureEditorProvider editor={context.pictureEdit}>
    {/* And edit it in the person's own Canva (D898 C2), where Canva is set up. */}
    <CanvaFieldProvider canva={context.canva}>
    <SignupCodesContext value={context.signupCodes ?? null}>
    <ClaimCodesContext value={context.claimChoices ?? null}>
    <FormsContext value={context.forms ?? null}>
    {/* The store's saved colours and gradients (D183), kept on its theme; none on Kaizen's own pages. */}
    <ColourLibraryProvider
      initial={context.theme?.settings?.library}
      save={
        context.actions.saveLibrary
          ? async (library) => {
              const result = await context.actions.saveLibrary!(JSON.stringify(library));
              return result.ok ? null : result.problems;
            }
          : null
      }
    >
    {/* Full width (see `AdminMain`): a left sidebar, the content and a right sidebar, a quarter, a half and a quarter. */}
    <div className={dual ? "flex flex-col gap-3" : `flex flex-col gap-6 pb-28 ${problems.length > 0 ? "" : "lg:pb-0"}`}>
      <PageBuilder
        dual={builderDual}
        // A new language starts with its dialogs closed.
        key={locale}
        lang={language.locale.split("-")[0]}
        rows={view.rows}
        onRows={changeRows}
        onPartEditing={setPartEditing}
        live={live.canvas}
        translate={translating ? { name: language.name, mainName: main.name, source: content.rows } : null}
        wordsOnly={wordsOnly ? { onLayout: context.mayLockLayout ? () => setLayoutOpen(true) : null } : null}
        viewNote={
          <>
            {layoutLocked && layoutOpen && (
              <LaterWords load={context.panelWords ?? null} open has="builderPanel">
                <LayoutOpenBar onBack={() => setLayoutOpen(false)} />
              </LaterWords>
            )}
            {(presence.newer || presence.others.length > 0 || live.canvas) && (
              <LaterWords load={context.panelWords ?? null} open has="builderPanel">
                <CoEditBar
                  presence={presence}
                  live={live.canvas?.peers}
                  dirty={dirty}
                  busy={busy}
                  onLoad={() => window.location.reload()}
                  onSaveOver={() => startBusy(async () => void (await saveNow(false, undefined, true)))}
                />
              </LaterWords>
            )}
            <ViewNote country={context.viewCountry} language={language.name} markets={content.markets} />
          </>
        }
        css={[textStyles.css, siteCss, content.css ?? ""]}
        saved={parts}
        onSaved={updateParts}
        // A variant (D967) brings its texts in other languages: the page and its translations change as one.
        onSwitchUse={(id, global) => edit((current) => switchUse(current, id, global))}
        templates={context.templates}
        // A signature theme's own sections (D272), not while translating: a section is placed in the page's main language.
        themeSections={translating ? null : (context.themeSections ?? null)}
        pageType={context.type}
        motionRequest={motionRequest}
        pageCss={content.css ?? ""}
        onPageCss={(css) => changeCss(css ?? "")}
        productParts={shape === "product_layout"}
        fieldGroups={context.fields?.groups ?? null}
        onTestPart={context.experimentsHref && saved?.published ? testPart : undefined}
        openPart={translating ? null : openPart}
        panelWords={context.panelWords ?? null}
        checks={
          issues
            ? { count: issues.length, panel: <PageIssuesPanel issues={issues} /> }
            : { count: 0, panel: <p className="text-sm text-muted">{ew.checksUnavailable}</p> }
        }
        shopParts={shape === "page" && context.owner !== null}
        // The basket's notes (D558) only on a page chosen for the cart, checkout, a category or a tag.
        noteRoles={fieldRoles}
        siteParts={shape === "header" || shape === "footer" ? sitePartsFor(context.owner, context.house === true) : null}
        upload={upload}
        startVideo={context.startVideo}
        fonts={{ ...context.fonts, install: context.actions.installFont, theme: context.theme }}
        // The Theme tab (D182): a store's own pages only.
        onThemeState={(state) => {
          // A change on the Theme tab is a change not saved too: *Saved* gives way to *Unsaved changes* at once (D787).
          if (state.dirty && !theme.current.dirty) setMessage(null);
          theme.current = state;
          setThemeDirty(state.dirty);
        }}
        box={canvasBox}
        themeTab={context.theme?.settings && context.actions.saveThemeTab ? { settings: context.theme.settings, save: context.actions.saveThemeTab } : null}
        grid={{
          pageId: saved?.id ?? null,
          owner: context.owner,
          pageTerms: context.type === "page" ? terms : (gridTerms.page ?? []),
          pageChoices: context.parents ?? [],
          articleTerms: context.type === "article" ? terms : (gridTerms.article ?? []),
          stores: context.gridStores,
          menus: context.menus,
          menusHref: context.menusHref,
          plans: context.plans,
          ownPlans: context.ownPlans,
          planGroups: context.planGroups ?? [],
          showroom: context.showroom === true,
          showroomOffer: context.showroomOffer ?? null,
          adventLocked: context.adventLocked === true,
          adventOffer: context.adventOffer ?? null,
          showroomWords: context.panelWords ?? null,
          timeZone: context.timeZone,
          extensionChoices: context.extensionChoices ?? null,
          themeStore: context.themeStore ?? null,
          features: context.features ?? null,
          shape,
          contentTypes: context.contentTypes ?? [],
          actions,
        }}
        aside={
          <>
            {others.length > 0 && (
              <LanguageField
                languages={context.languages}
                value={locale}
                onChange={setLocale}
                progress={(l) => translationProgress(content, l)}
              />
            )}
            {others.length > 0 && actions.translate && (
              <TranslateWithAi
                languages={context.languages}
                current={locale}
                content={content}
                translate={actions.translate}
                onTranslated={(target, done) => {
                  setContent((current) => withTranslation(current, target, applyTranslated(current, current.translations?.[target] ?? {}, done)));
                  setDirty(true);
                  setMessage(null);
                }}
                onShow={setLocale}
              />
            )}
            <section aria-label={layout ? ew.name : ew.titleAndAddress} className={`${card} max-sm:-order-1`}>
              <label className={label}>
                {template ? w.dual.templateName : layout ? ew.nameOf[noun] : translating ? fillWords(ew.titleIn, { lang: language.name }) : ew.title}
                <input
                  value={view.title}
                  maxLength={PAGE_TITLE_MAX}
                  onChange={(event) => {
                    const title = event.target.value;
                    // The address is one for all languages, made from the main title.
                    change(
                      slugFollows && !translating
                        ? { title, slug: slugFromTitle(title, content.slug) }
                        : { title },
                    );
                  }}
                  placeholder={
                    context.type === "article"
                      ? ew.placeholders.article
                      : context.type === "header"
                        ? ew.placeholders.header
                        : context.type === "footer"
                          ? ew.placeholders.footer
                          : layout
                            ? ew.placeholders.layout
                            : ew.placeholders.page
                  }
                  className={`${input} min-h-12 text-xl font-medium`}
                />
              </label>
              {template ? (
                <p className={hint}>{w.dual.templateHint}</p>
              ) : layout ? (
                // Round 45 (D743): a header's or footer's note on who sees it is left out on a phone.
                <p className={`${hint} ${context.type === "header" || context.type === "footer" ? "max-sm:hidden" : ""}`}>
                  {context.type === "product_layout"
                    ? ew.layoutHint
                    : context.type === "variant"
                      ? ew.versionHint[shape === "product_layout" ? "product_layout" : shape === "header" ? "header" : shape === "footer" ? "footer" : "page"]
                      : ew.siteLayoutHint[context.type === "footer" ? "footer" : "header"]}
                </p>
              ) : translating ? (
                <p className={hint}>{fillWords(ew.addressSame, { slug: content.slug, main: main.name })}</p>
              ) : context.place ? (
                <p className={hint}>{fillWords(ew.placeHint, { address: context.place.address })}</p>
              ) : (
              <SlugField
                slug={content.slug}
                follows={slugFollows}
                origin={origin}
                siteBase={siteBase}
                reserved={reserved}
                parents={context.type === "page" ? (context.parents ?? []) : []}
                own={saved?.slug ?? null}
                onChange={(slug) => {
                  setSlugFollows(false);
                  change({ slug });
                }}
                onFollow={() => {
                  setSlugFollows(!liveSlug);
                  change({ slug: slugFromTitle(content.title, content.slug) });
                }}
              />
              )}
              {moving && !translating && !layout && !context.place && (
                <p className="rounded-md bg-sunken p-3 text-sm">
                  {ew.movingBefore} <strong>{siteBase}/{liveSlug}</strong> {ew.movingMiddle} <strong>{siteBase}/{content.slug}</strong> {ew.movingAfter}
                </p>
              )}
            </section>
            {/* How the page performs (E2.3, D713): the server's strip, in the main language only. */}
            {!translating && insight}
            {/* Round 45 (D743): on a phone reveal on scroll is a row saying On or Off. */}
            {!translating && context.type === "footer" && (
              <div className="max-sm:overflow-hidden max-sm:rounded-panel">
              <PhoneRow flat last title={ew.reveal} sub={content.footerReveal ? pw.revealOn : pw.revealOff} change={pw.change} done={pw.done}>
              <section className="flex flex-col gap-3 rounded-panel border border-line bg-card p-4">
                <h2 className="text-title text-ink">{ew.reveal}</h2>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(content.footerReveal)}
                    onChange={(event) => change({ footerReveal: event.target.checked || undefined })}
                    className="mt-0.5 size-4"
                  />
                  <span>
                    {ew.fixedFooter}
                    <span className="block text-xs text-muted">{ew.fixedFooterHint}</span>
                  </span>
                </label>
              </section>
              </PhoneRow>
              </div>
            )}
            {!translating && context.type === "header" && (
              <HeaderOverlayFields
                value={content.overlay}
                kaizen={context.owner === null}
                terms={terms}
                onChange={(overlay) => change({ overlay })}
                onTerms={setTerms}
                create={actions.createTerm}
                manageHref={`${adminBase.replace(/\/headers$/, "/pages")}/categories`}
              />
            )}
            {/* Round 27 (D700): on a phone the page's settings are rows under the page, each saying what is chosen. */}
            <div className="flex flex-col gap-6 max-sm:order-2 max-sm:gap-3">
            <h2 className="px-0.5 text-sm text-muted sm:hidden">{pw.pageSettings}</h2>
            <PhoneRows>
            {!translating && !layout && (
            <>
            {context.type === "article" && (
              <PhoneRow title={ew.author} sub={content.author || undefined} {...prow}>
              <section aria-labelledby="author-heading" className={card}>
                <h2 id="author-heading" className="text-title text-ink">
                  {ew.author}
                </h2>
                {context.blog && <ArticleBlogFields choices={context.blog} blogId={content.blogId} authorId={content.authorId} onChange={change} />}
                <div className="flex flex-col gap-1">
                  <label className={label}>
                    {ew.writtenBy}
                    <input
                      value={content.author ?? ""}
                      maxLength={AUTHOR_MAX}
                      onChange={(event) => change({ author: event.target.value })}
                      placeholder={ew.name}
                      aria-describedby="author-hint"
                      className={input}
                    />
                  </label>
                  <span id="author-hint" className={hint}>
                    {context.owner === null ? ew.authorHintKaizen : ew.authorHint}
                  </span>
                </div>
                {/* The thin bar at the top of the screen that fills as the article is read (D962); on unless turned off. */}
                <Switch
                  checked={content.readingBar !== false}
                  onChange={(on) => change({ readingBar: on ? undefined : false })}
                  title={ew.readingBar}
                  help={ew.readingBarHint}
                />
              </section>
              </PhoneRow>
            )}
            {!context.place && (
              <PhoneRow
                title={ew.terms}
                sub={(content.categories?.length ?? 0) + (content.tags?.length ?? 0) > 0 ? countWords((content.categories?.length ?? 0) + (content.tags?.length ?? 0), pw.termsCount) : pw.noTerms}
                {...prow}
              >
              <section aria-labelledby="terms-heading" className={card}>
                <h2 id="terms-heading" className="text-title text-ink">
                  {ew.terms}
                </h2>
                <TermPicker
                  terms={terms}
                  value={{ categories: content.categories, tags: content.tags }}
                  onChange={(ids) => change(ids)}
                  onTerms={setTerms}
                  create={actions.createTerm}
                  manageHref={`${adminBase}/categories`}
                />
              </section>
              </PhoneRow>
            )}
            {/* Drawn only when a group applies: an empty one draws nothing, but the server would still preload the custom-fields form's
                scripts for every page (the builder's scripts by idle, 14 December 2026). */}
            {fieldGroups.length > 0 && (
            <EntityFields
              groups={fieldGroups}
              data={fieldData}
              onChange={(next) => {
                setFieldData(next);
                setDirty(true);
                setMessage(null);
              }}
              locales={context.languages.map((l) => l.locale)}
              main={main.locale}
              languageNames={Object.fromEntries(context.languages.map((l) => [l.locale, l.name]))}
              upload={pictureUpload}
              fileUpload={context.fields?.startFile ? fieldFileUploader(context.fields.startFile) : null}
              lookups={context.fields?.lookups ?? EMPTY_LOOKUPS}
              locale={locale}
            />
            )}
            <PhoneRow title={ew.picture} sub={content.thumbnail ? pw.pictureSet : pw.noPicture} {...prow}>
            <ThumbnailField
              value={content.thumbnail}
              upload={upload}
              onChange={(thumbnail) => change({ thumbnail })}
            />
            </PhoneRow>
            <PhoneRow
              title={ew.whoMayRead}
              sub={gate ? { email: ew.lockedSub, members: ew.lockedMembersSub, pass: ew.lockedPassSub }[lockKind(gate)] : content.searchEngines && content.aiAssistants && !content.markets ? pw.everyone : pw.someOff}
              {...prow}
            >
            <section aria-labelledby="visibility-heading" className={card}>
              <h2 id="visibility-heading" className="text-title text-ink">
                {ew.whoMayRead}
              </h2>
              <Switch
                checked={content.searchEngines}
                onChange={(searchEngines) => change({ searchEngines })}
                title={ew.searchEngines}
                help={ew.searchEnginesHint}
              />
              <Switch
                checked={content.aiAssistants}
                onChange={(aiAssistants) => change({ aiAssistants })}
                title={ew.aiAssistants}
                help={ew.aiAssistantsHint}
              />
              {context.countries && (
                <CountriesField countries={context.countries} value={content.markets} onChange={(markets) => change({ markets })} />
              )}
              {context.lock && (
                // Its words are the settings panel's, asked once the builder is idle (D979): drawn when they come.
                <LaterWords load={context.panelWords ?? null} open has="builderPanel">
                  <PageLockField
                    lock={context.lock}
                    gate={gate}
                    plans={context.plans}
                    title={pageName}
                    locale={main.locale}
                    newId={newId}
                    onRows={changeRows}
                    pageId={saved?.id ?? null}
                    timeZone={context.timeZone}
                  />
                </LaterWords>
              )}
            </section>
            </PhoneRow>
            {/* A locked layout (D986): who may lock it locks it here; the others see what it means where they edit. */}
            {context.mayLockLayout && (
              <PhoneRow title={ew.whoMayEdit} sub={layoutLocked ? ew.layoutLockedSub : ew.layoutFreeSub} {...prow}>
                <section aria-labelledby="who-may-edit-heading" className={card}>
                  <h2 id="who-may-edit-heading" className="text-title text-ink">
                    {ew.whoMayEdit}
                  </h2>
                  <LaterWords load={context.panelWords ?? null} open has="builderPanel">
                    <LayoutLockField
                      locked={layoutLocked}
                      onChange={(locked) => {
                        change({ layoutLocked: locked ? true : undefined });
                        setLayoutOpen(false);
                      }}
                    />
                  </LaterWords>
                </section>
              </PhoneRow>
            )}
            {context.type === "page" && context.headers && context.headers.choices.length > 0 && (
              <PhoneRow
                title={ew.pageHeader}
                sub={context.headers.choices.find((choice) => choice.id === content.header)?.title ?? ew.pageHeaderSite}
                {...prow}
              >
                <PageHeaderField headers={context.headers} value={content.header} onChange={(header) => change({ header })} />
              </PhoneRow>
            )}
            {(context.type === "page" || context.type === "article" || context.type === "product_layout") && (
              // Its own layout (D1051): as the site, boxed or full width; a row of its own, drawn once its words come.
              <PageBoxField value={content.box} onChange={(box) => change({ box })} load={context.panelWords ?? undefined} row={prow} card={card} />
            )}
            </>
            )}
            {translating && view.thumbnail && (
              <PhoneRow title={ew.picture} sub={view.thumbnail.alt || undefined} {...prow}>
              <section aria-labelledby="thumbnail-alt-heading" className={card}>
                <h2 id="thumbnail-alt-heading" className="text-title text-ink">
                  {ew.picture}
                </h2>
                <label className={label}>
                  {fillWords(w.translate.altIn, { lang: language.name })}
                  <textarea
                    value={view.thumbnail.alt}
                    maxLength={ALT_MAX}
                    rows={2}
                    onChange={(event) => view.thumbnail && change({ thumbnail: { ...view.thumbnail, alt: event.target.value } })}
                    className={`${input} py-2`}
                  />
                  <span className={hint}>{fillWords(ew.inMainAlt, { main: main.name, alt: content.thumbnail?.alt || ew.noDescription })}</span>
                </label>
              </section>
              </PhoneRow>
            )}
            {!layout && (
            <PhoneRow title={ew.excerpt} sub={view.excerpt ? pw.excerptSet : pw.noExcerpt} {...prow}>
            <section aria-labelledby="excerpt-heading" className={card}>
              <h2 id="excerpt-heading" className="text-title text-ink">
                {ew.excerpt}
              </h2>
              <label className={label}>
                {ew.excerptLabel}
                <textarea
                  value={view.excerpt ?? ""}
                  maxLength={EXCERPT_FIELD_MAX}
                  rows={3}
                  onChange={(event) => change({ excerpt: event.target.value || undefined })}
                  className={`${input} py-2`}
                />
                <span className={hint}>{ew.excerptHint}</span>
              </label>
            </section>
            </PhoneRow>
            )}
            {!layout && (
            <PhoneRow title={ew.searchSharing} sub={view.seo?.title || view.seo?.description ? pw.ownWords : pw.fromText} {...prow}>
            <section aria-labelledby="search-heading" className={card}>
              <h2 id="search-heading" className="text-title text-ink">
                {ew.searchSharing}
              </h2>
              <SearchSnippetFields
                value={view.seo}
                onChange={(seo) => change({ seo })}
                fallback={{
                  title: view.title || ew.titleOf[noun],
                  description: excerpt || defaultDescription,
                }}
                url={`${origin}${siteBase}/${content.slug}`}
                lang={language.locale}
              />
              <p className={hint}>{ew.searchHint}</p>
            </section>
            </PhoneRow>
            )}
            </PhoneRows>
            </div>
          </>
        }
      />

      {problems.length > 0 && (
        <div role="alert" className="rounded-lg border border-danger-text p-4 text-sm">
          <p className="font-medium">{dual ? `${pageName}: ` : ""}{ew.notSavedFix}</p>
          <ul className="mt-2 list-disc pl-5">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <SaveTemplateDialog
        open={templateOpen}
        create={actions.createPart}
        layout={layoutOf(content, context.type)}
        defaultName={defaultTemplateName(content.title)}
        // Kaizen's own parts are always the marketplace's (D125): nothing to choose there.
        canShare={context.templates !== null && context.templates.previewStore !== null}
        onClose={() => setTemplateOpen(false)}
        onSaved={(next) => {
          updateParts(next);
          setMessage(w.templates.savedAsTemplate);
        }}
      />

      {!dual && cssOpen !== null && (
      <CssPanel
        open={cssOpen}
        onClose={() => setCssOpen(false)}
        noun={noun}
        siteName={context.owner === null ? ew.kaizenSite : ew.yourStore}
        pageCss={content.css ?? ""}
        onPageCss={changeCss}
        siteCss={siteCss}
        onSiteCss={setSiteCss}
        saveSiteCss={actions.saveSiteCss}
        versions={actions.cssVersions}
        classNames={cssClassNames}
        timeZone={context.timeZone}
      />
      )}

      <FindReplaceDialog open={findOpen} onClose={() => setFindOpen(false)} content={view} onReplace={replaceWords} />

      {context.dualPages && (
        <>
          <DualOpenDialog
            open={besideOpen}
            onClose={() => setBesideOpen(false)}
            kinds={context.dualPages.kinds}
            choices={context.dualPages.choices}
            current={dual ? dual.ids : [saved?.id ?? null]}
            onOpen={openBeside}
            templates={parts}
          />
          <DualCreateDialog
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            kinds={context.dualPages.create}
            onSideBySide={(kind) => openBeside({ kind, id: null })}
            onItsOwn={createAlone}
          />
        </>
      )}

      {saved && actions.versions && (
        <PageVersionsDialog
          open={versionsOpen}
          onClose={() => setVersionsOpen(false)}
          list={() => actions.versions!.list(saved.id)}
          read={(version) => actions.versions!.read(saved.id, version)}
          onUse={takeVersion}
          current={content}
          timeZone={context.timeZone}
        />
      )}

      {guard.dialog}

      {asking && (
        // Its words are the settings panel's (`issues`), asked when the builder is idle.
        <LaterWords load={context.panelWords ?? null} open has="builderPanel">
          <PublishWithIssuesDialog
            issues={asking}
            busy={busy}
            onFixFirst={() => setAsking(null)}
            onPublishAnyway={() => {
              const seen = asking.map(issueId);
              setAsking(null);
              submit(true, seen);
            }}
          />
        </LaterWords>
      )}

      {/* A dual page shows the active page's bar only, with Save both and Publish both (D412). */}
      {(!dual || dual.active) && (
      <div data-editor-bar="" data-bottom-bar="" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur">
        {browserDraft.offer && (
          <div className="px-4 pt-3">
            <DraftOffer at={browserDraft.offer.at} onRestore={restoreDraft} onDiscard={browserDraft.discard} />
          </div>
        )}
        {held && (
          <div className="px-4 pt-3">
            <HeldNotice text={held.text} fix={held.fix} onClose={() => setHeld(null)} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          {dual ? (
            <>
              {dual.barStart}
              {context.schedule && saved && (context.type === "page" || context.type === "article" || context.type === "header" || context.type === "footer") && (
                <ScheduleButton pageId={saved.id} noun={context.type} schedule={context.schedule} dirty={dirty} saveDraft={() => save(false)} />
              )}
              {context.share && saved && (context.type === "page" || context.type === "article") && <ShareButton id={saved.id} noun={context.type} actions={context.share} timeZone={context.timeZone} />}
              {context.comments && saved && <CommentsButton source={{ kind: "team", store: context.comments.store, page: saved.id }} words={w.comments} zone={context.timeZone} lang={adminLang} />}
            </>
          ) : context.draftOnly ? (
            // A design profile's workspace (D177): every save is the profile's draft, published with the profile from its own page.
            <button
              type="button"
              onClick={() => submit(false)}
              disabled={busy}
              className="min-h-11 rounded-pill bg-brand px-5 font-medium text-brand-ink disabled:opacity-50"
            >
              {busy ? w.savedPart.saving : w.savedPart.save}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => submit(false)}
                disabled={busy}
                className="min-h-11 rounded-pill border border-edge px-4 font-medium disabled:opacity-50"
              >
                {ew.saveDraft}
              </button>
              <button
                type="button"
                onClick={requestPublish}
                disabled={busy}
                className="min-h-11 rounded-pill bg-brand px-5 font-medium text-brand-ink disabled:opacity-50"
              >
                {busy ? w.savedPart.saving : saved?.published ? ew.publishChanges : ew.publish}
              </button>
              {/* Publishing the draft at a set time and putting it back at another (D341, D340): once the page has been saved. */}
              {context.schedule && saved && (context.type === "page" || context.type === "article" || context.type === "header" || context.type === "footer") && (
                <span className={`contents ${more}`}>
                  <ScheduleButton pageId={saved.id} noun={context.type} schedule={context.schedule} dirty={dirty} saveDraft={() => save(false)} />
                </span>
              )}
              {/* Links that open the draft without signing in (D340). */}
              {context.share && saved && (context.type === "page" || context.type === "article") && (
                <span className={`contents ${more}`}>
                  <ShareButton id={saved.id} noun={context.type} actions={context.share} timeZone={context.timeZone} />
                </span>
              )}
              {/* The team's comments, and a client's through a preview link (D975): once the page has been saved. */}
              {context.comments && saved && (
                <span className={`contents ${more}`}>
                  <CommentsButton source={{ kind: "team", store: context.comments.store, page: saved.id }} words={w.comments} zone={context.timeZone} lang={adminLang} />
                </span>
              )}
            </>
          )}
          <div className="flex items-center" role="group" aria-label={ew.undoRedo}>
            <button
              type="button"
              onClick={() => step("undo")}
              disabled={history.past.length === 0 || partEditing}
              aria-label={ew.undo}
              title={ew.undoKey}
              className="flex size-11 items-center justify-center rounded-pill hover:bg-sunken disabled:opacity-40"
            >
              <Undo2 aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => step("redo")}
              disabled={history.future.length === 0 || partEditing}
              aria-label={ew.redo}
              title={ew.redoKey}
              className="flex size-11 items-center justify-center rounded-pill hover:bg-sunken disabled:opacity-40"
            >
              <Redo2 aria-hidden className="size-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setFindOpen(true)}
            aria-haspopup="dialog"
            aria-label={ew.findReplace}
            title={ew.findReplaceKey}
            className={`flex size-11 items-center justify-center rounded-pill hover:bg-sunken ${more}`}
          >
            <Replace aria-hidden className="size-5" />
          </button>
          {/* Phones only: fold the bar to its main buttons, or show the rest. */}
          <button
            type="button"
            onClick={() => setBarOpen((open) => !open)}
            aria-expanded={barOpen}
            aria-controls="editor-bar-more"
            aria-label={barOpen ? ew.barLess : ew.barMore}
            title={barOpen ? ew.barLess : ew.barMore}
            data-editor-bar-toggle=""
            className="ml-auto flex size-11 items-center justify-center rounded-pill border border-edge hover:bg-sunken md:hidden"
          >
            {barOpen ? <ChevronDown aria-hidden className="size-5" /> : <ChevronUp aria-hidden className="size-5" />}
          </button>
          <p role="status" aria-live="polite" className={`text-sm ${barOpen ? "" : "max-md:sr-only"}`}>
            {message ?? (dirty || themeDirty ? ew.unsaved : template ? w.dual.templateSaved : context.draftOnly ? (saved ? ew.savedInProfile : ew.notSavedYet) : state ? ew.states[state] : ew.notSavedYet)}
            {/* One undo, only while nothing else has been changed since. */}
            {coolUndo && coolUndo.after === content.rows && (
              <button type="button" onClick={undoCool} className="ml-2 underline">
                {ew.undo}
              </button>
            )}
          </p>
          {!translating && !wordsOnly && (
            <button
              type="button"
              onClick={() => setCoolOpen(true)}
              aria-label={w.cool.label}
              title={w.cool.label}
              className={`flex size-11 items-center justify-center rounded-pill border border-edge hover:bg-sunken ${more}`}
            >
              <WandSparkles aria-hidden className="size-5" />
            </button>
          )}
          {!translating && context.aiChange && (
            <>
              <button
                type="button"
                onClick={() => setChangeOpen(true)}
                aria-label={w.aiChange.label}
                title={w.aiChange.label}
                data-open-ai-change=""
                className={`flex size-11 items-center justify-center rounded-pill border border-edge hover:bg-sunken ${more}`}
              >
                <Sparkles aria-hidden className="size-5" />
              </button>
              <AiChangeDialog
                open={changeOpen}
                onClose={() => setChangeOpen(false)}
                endpoint={context.aiChange.endpoint}
                type={context.type}
                content={content}
                onApply={(next, done) => {
                  edit(() => next, "ai-change");
                  setMessage(fillWords(w.aiChange.done, { done: done.join(" ") }));
                }}
              />
            </>
          )}
          <MakeCoolDialog
            open={coolOpen}
            onClose={() => setCoolOpen(false)}
            run={() => actions.motion(JSON.stringify(content.rows))}
            onApply={applyCool}
          />
          {!wordsOnly && (
          <button
            type="button"
            onClick={() => (dual ? dual.openCss() : setCssOpen((open) => !open))}
            aria-expanded={dual ? undefined : cssOpen === true}
            aria-controls="css-panel"
            className={`flex min-h-11 items-center gap-2 rounded-pill border border-edge px-4 text-sm font-medium hover:bg-sunken ${more}`}
          >
            <span aria-hidden className="font-mono">{"{ }"}</span>
            {ew.customCss}
            {(content.css || siteCss.trim()) && <span className="size-2 rounded-full bg-insight-solid" title={ew.hasCss} />}
          </button>
          )}
          {context.draftOnly ? (
            <div id="editor-bar-more" className={`ml-auto flex flex-wrap items-center gap-3 text-sm ${more}`}>
              <span className="text-muted">{context.draftOnly.note}</span>
              <a href={context.draftOnly.preview} target="_blank" rel="noopener" className="underline">
                {ew.previewTheDraft}{dirty ? ` ${ew.lastSaved}` : ""}
              </a>
            </div>
          ) : (
          <div id="editor-bar-more" className={`ml-auto flex flex-wrap items-center gap-3 text-sm ${more}`}>
            {context.dualPages && (
              <>
                <button type="button" onClick={() => setBesideOpen(true)} aria-haspopup="dialog" className="underline" data-dual-open-beside="">
                  {dw.openBeside}
                </button>
                <button type="button" onClick={() => setCreateOpen(true)} aria-haspopup="dialog" className="underline" data-dual-create="">
                  {dw.createNew}
                </button>
                {/* The same page twice (D424): as on a computer and as on a phone, side by side; one page alone only. */}
                {!dual && !template && (
                  <button type="button" onClick={openMirror} className="underline" data-dual-mirror-open="">
                    {dw.mirrorOpen}
                  </button>
                )}
              </>
            )}
            {saved && !template && (
              <a href={`${adminBase}/${saved.id}/preview`} target="_blank" rel="noopener" className="underline">
                {ew.previewDraft}{dirty ? ` ${ew.lastSaved}` : ""}
              </a>
            )}
            {context.place
              ? liveSlug &&
                context.place.view && (
                  <a href={context.place.view} className="underline">
                    {ew.view[noun]}
                  </a>
                )
              : liveSlug &&
                !layout && (
                  <a href={context.viewAt && saved ? context.viewAt.replace("{id}", saved.id) : `${siteBase}/${liveSlug}`} className="underline">
                    {ew.view[noun]}
                  </a>
                )}
            {saved && actions.versions && !template && (
              <button type="button" onClick={() => setVersionsOpen(true)} aria-haspopup="dialog" className="flex items-center gap-1 underline">
                <History aria-hidden className="size-4" />
                {ew.versions}
              </button>
            )}
            {!isVersion && !template && !context.place && (
              <button
                type="button"
                onClick={() => setTemplateOpen(true)}
                aria-haspopup="dialog"
                className="underline"
              >
                {ew.saveAsTemplate}
              </button>
            )}
            {saved && !isVersion && !template && !context.place && (
              <button type="button" onClick={duplicate} disabled={busy} className="underline disabled:opacity-50">
                {w.tools.duplicate}
              </button>
            )}
            {saved?.published && !isVersion && !template && (
              <button type="button" onClick={unpublish} disabled={busy} className="underline disabled:opacity-50">
                {ew.unpublish}
              </button>
            )}
            {saved &&
              !isVersion &&
              !template &&
              (confirmDelete ? (
                <span className="flex items-center gap-2">
                  {ew.deleteForGood}
                  <button
                    type="button"
                    onClick={remove}
                    disabled={busy}
                    className="min-h-9 rounded-pill bg-danger-soft px-3 text-danger-text disabled:opacity-50"
                  >
                    {ew.deleteThis[noun]}
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="underline">
                    {w.dialogs.keepIt}
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} className="text-danger-text underline">
                  {w.tools.delete}
                </button>
              ))}
          </div>
          )}
        </div>
      </div>
      )}
    </div>
    </ColourLibraryProvider>
    </FormsContext>
    </ClaimCodesContext>
    </SignupCodesContext>
    </CanvaFieldProvider>
    </PictureEditorProvider>
    </PictureMakerProvider>
    </MediaPickerProvider>
    </ColourSwatches>
    </TextStylesProvider>
  );
}

/**
 * Unpublish refused because the page is a legal page (D950), where Unpublish was pressed: what the page is and what to do, the screen
 * where its place is changed as the one button, and OK to put it away. The page stays published, so nothing else changes.
 */
function HeldNotice({ text, fix, onClose }: { text: string; fix: string | null; onClose: () => void }) {
  const ew = useAdminText("builder").editor;
  return (
    <div role="alert" data-unpublish-held="" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-panel border border-warning-line bg-warning-soft p-3 text-sm">
      <p className="min-w-0 flex-1 basis-72">
        <span className="font-medium">{ew.held.title}</span> {text}
      </p>
      <span className="flex items-center gap-3">
        {fix && (
          <ButtonLink href={fix} kind="strong" size="dense">
            {ew.held.open}
          </ButtonLink>
        )}
        <Button kind="quiet" size="dense" onClick={onClose}>
          {ew.held.close}
        </Button>
      </span>
    </div>
  );
}

function SlugField({
  slug,
  follows,
  origin,
  siteBase,
  reserved,
  parents,
  own,
  onChange,
  onFollow,
}: {
  slug: string;
  /** The owner's pages this one can be nested under (`projects`), and this page's own saved address, which it cannot be nested under. */
  parents: readonly { slug: string; title: string }[];
  own: string | null;
  follows: boolean;
  origin: string;
  siteBase: string;
  reserved: readonly string[];
  onChange: (slug: string) => void;
  onFollow: () => void;
}) {
  const id = useId();
  const sw = useAdminText("builder").editor.slug;
  const problem = slug ? pageSlugProblem(slug, reserved) : null;
  const parent = pageParentPath(slug);
  // Not under itself or a page nested under it; a parent that has since been deleted stays chosen until it is changed.
  const choices = parents.filter((p) => own === null || (p.slug !== own && !p.slug.startsWith(`${own}/`)));
  const known = parent === "" || choices.some((p) => p.slug === parent);
  const parentId = `${id}-parent`;
  return (
    <div className="flex flex-col gap-1">
      {(choices.length > 0 || parent !== "") && (
        <div className="mb-1 flex flex-col gap-1">
          <label htmlFor={parentId} className="text-sm font-medium">
            {sw.parent}
          </label>
          <select
            id={parentId}
            value={parent}
            onChange={(event) => onChange(joinPagePath(event.target.value, pageSegment(slug)))}
            className="min-h-10 rounded-md border border-line bg-transparent px-2 text-sm"
          >
            <option value="">{sw.none}</option>
            {!known && <option value={parent}>/{parent}</option>}
            {choices.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title} (/{p.slug})
              </option>
            ))}
          </select>
        </div>
      )}
      <label htmlFor={id} className="text-sm font-medium">
        {sw.address}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-md border border-line focus-within:outline-2">
          <span aria-hidden className="shrink-0 pl-3 text-sm text-muted">
            /{parent ? `${parent}/` : ""}
          </span>
          <input
            id={id}
            value={pageSegment(slug)}
            maxLength={PAGE_SLUG_MAX}
            onChange={(event) => onChange(joinPagePath(parent, event.target.value.toLowerCase().replace(/[\s/]+/g, "-")))}
            spellCheck={false}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${id}-hint`}
            className="min-h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
          />
        </div>
        {!follows && (
          <button type="button" onClick={onFollow} className={small}>
            {sw.fromTitle}
          </button>
        )}
      </div>
      <span id={`${id}-hint`} className={problem ? "text-xs text-danger-text" : hint}>
        {problem ?? (
          <>
            <span className="block break-all text-ink">
              {origin.replace(/^https?:\/\//, "")}
              {siteBase}/{slug}
            </span>
            {follows ? sw.follows : sw.rule}
          </>
        )}
      </span>
    </div>
  );
}

/** Whose view the canvas draws (D338): a country and a language, and the countries a limited page is for. */
function ViewNote({ country, language, markets }: { country: string | undefined; language: string; markets: string[] | undefined }) {
  const ew = useAdminText("builder").editor;
  const name = useCountryName();
  if (!country) return null;
  return (
    <p className="text-caption text-muted" data-view-note="">
      {fillWords(ew.viewNote, { country: name(country), language })}
      {markets && markets.length > 0 && <> {fillWords(ew.viewFor, { countries: markets.map(name).join(", ") })}</>}
    </p>
  );
}

/** A page's *Header* (`PageContent.header`), for the special pages: the site's (following it), or one of the site's headers. */
function Switch({
  checked,
  onChange,
  title,
  help,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  help: string;
}) {
  const id = useId();
  const sw = useAdminText("builder").editor.switch;
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={`${id}-help`}
        className="mt-0.5 size-5 shrink-0 accent-brand"
      />
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-sm font-medium">
          {fillWords(checked ? sw.welcome : sw.keptOut, { title })}
        </label>
        <span id={`${id}-help`} className={hint}>
          {help}
        </span>
      </div>
    </div>
  );
}

function ThumbnailField({
  value,
  upload,
  onChange,
}: {
  value: PageThumbnail | null;
  upload: Upload | null;
  onChange: (value: PageThumbnail | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const tw = useAdminText("builder").editor.thumb;
  // Words other parts of the admin have too: the common upload words, and the image component's description.
  const ui = useAdminText("common").ui;
  const altPlaceholder = useAdminText("builder").image.descriptionPlaceholder;

  const choose = async (file: File | undefined) => {
    if (!file || !upload) return;
    setBusy(true);
    setProblem(null);
    try {
      const { shrinkImage } = await import("@/lib/image-resize");
      const [image, thumbnail] = await Promise.all([shrinkImage(file, 1600), shrinkImage(file, 480)]);
      const size = await createImageBitmap(image);
      const ext = image.type === "image/webp" ? "webp" : "jpg";
      const data = new FormData();
      data.set("image", new File([image], `page.${ext}`, { type: image.type }));
      // Its name as it was on the owner's computer, for the media library (D88).
      data.set("name", file.name);
      data.set("thumbnail", new File([thumbnail], `page-480.${ext}`, { type: thumbnail.type }));
      // Compressed until it was as small as it could be while it looked the same (D213).
      data.set("compressed", "1");
      const outcome = await upload(data);
      if (outcome.ok) onChange({ url: outcome.url, width: size.width, height: size.height, alt: value?.alt ?? "" });
      else setProblem(outcome.problem);
      size.close();
    } catch {
      setProblem(fillWords(ui.unreadable, { name: file.name }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="thumbnail-heading" className={card}>
      <div>
        <h2 id="thumbnail-heading" className="text-title text-ink">
          {tw.title}
        </h2>
        <p className="text-sm text-muted">{tw.intro}</p>
      </div>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin preview of the uploaded picture
        <img src={value.url} alt="" className="aspect-[1200/630] w-full rounded-md border border-line object-cover" />
      ) : (
        <div className="flex aspect-[1200/630] w-full items-center justify-center rounded-md border border-dashed border-line bg-sunken text-sm text-muted">
          {tw.none}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {upload ? (
          <label className="cursor-pointer rounded-md border border-line px-3 py-2 focus-within:outline-2">
            {busy ? ui.uploading : value ? tw.replace : tw.upload}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        ) : (
          <p className="text-muted">{ui.uploadsOff}</p>
        )}
        <LibraryButton onPicked={(picture) => onChange({ url: picture.url, width: picture.width, height: picture.height, alt: value?.alt || picture.alt })} />
        {/* The page's picture edited in the person's own Canva (D898 C2), its description kept. */}
        <EditInCanvaButton current={value} onEdited={(picture) => onChange({ url: picture.url, width: picture.width, height: picture.height, alt: value?.alt ?? "" })} />
        {value && (
          <button type="button" onClick={() => onChange(null)} className="rounded-pill px-3 py-2 underline">
            {tw.remove}
          </button>
        )}
      </div>
      {value && (
        <label className={label}>
          {tw.alt}
          <textarea
            value={value.alt}
            maxLength={ALT_MAX}
            rows={2}
            onChange={(event) => onChange({ ...value, alt: event.target.value })}
            placeholder={altPlaceholder}
            className={`${input} py-2`}
          />
          <span className={hint}>{tw.altHint}</span>
        </label>
      )}
      {problem && (
        <p role="alert" className="text-sm text-danger-text">
          {problem}
        </p>
      )}
    </section>
  );
}

/**
 * Which language is being written (D55): the main one builds the page, and
 * each other one has its own texts over it, with how many are done.
 */
/**
 * Translate with AI (D109): the page's texts go to the store's AI, which
 * writes each language's translation, or brings it up to date. What comes
 * back is put in the page as a draft translation, to read and change like
 * any text, and saved with the page; a text the AI could not translate
 * (too long, or with a claim the text did not have) stays in the main language.
 */
function TranslateWithAi({
  languages,
  current,
  content,
  translate,
  onTranslated,
  onShow,
}: {
  languages: PageLanguage[];
  current: string;
  content: PageContent;
  translate: NonNullable<PageOwnerContext["actions"]["translate"]>;
  onTranslated: (locale: string, done: Record<string, string | string[]>) => void;
  onShow: (locale: string) => void;
}) {
  const [main, ...others] = languages;
  const aw = useAdminText("builder").editor.ai;
  // Translating into the language being written, or into every other language.
  const [target, setTarget] = useState<string>(others.some((l) => l.locale === current) ? current : "all");
  const [mode, setMode] = useState<TranslateMode>("missing");
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const targets = target === "all" ? others : others.filter((l) => l.locale === target);
  const first = targets[0];
  // What there is to do, so the button says so and is off when there is nothing.
  const counts = targets.map((language) => ({ language, texts: translationItems(content, language.locale, mode).length }));
  const total = counts.reduce((sum, c) => sum + c.texts, 0);

  const run = () =>
    start(async () => {
      setResult(null);
      const lines: string[] = [];
      let ok = true;
      for (const { language } of counts) {
        const items = translationItems(content, language.locale, mode);
        if (items.length === 0) continue;
        const outcome = await translate({ from: main.name, to: language.name, items });
        if (!outcome.ok) {
          ok = false;
          lines.push(`${language.name}: ${outcome.problem}`);
          break;
        }
        onTranslated(language.locale, outcome.done);
        const done = Object.keys(outcome.done).length;
        lines.push(fillWords(aw.translated, { lang: language.name, done, of: items.length }));
        for (const skipped of outcome.skipped.slice(0, 5)) lines.push(fillWords(aw.leftIn, { main: main.name, label: skipped.label, reason: skipped.reason }));
        if (outcome.skipped.length > 5) lines.push(fillWords(aw.more, { n: outcome.skipped.length - 5, main: main.name }));
      }
      setResult({ ok, lines });
      if (ok && targets.length === 1 && first) onShow(first.locale);
    });

  return (
    <section aria-labelledby="translate-ai-heading" className={card}>
      <h2 id="translate-ai-heading" className="text-title text-ink">
        {aw.title}
      </h2>
      <label className={label}>
        {aw.into}
        <select value={target} onChange={(event) => setTarget(event.target.value)} disabled={busy} className={input}>
          {others.length > 1 && <option value="all">{aw.allOthers}</option>}
          {others.map((language) => (
            <option key={language.locale} value={language.locale}>
              {language.name}
            </option>
          ))}
        </select>
      </label>
      <div role="radiogroup" aria-label={aw.which} className="flex flex-col gap-2 text-sm">
        <label className="flex items-start gap-2">
          <input type="radio" name="translate-mode" checked={mode === "missing"} onChange={() => setMode("missing")} disabled={busy} className="mt-1" />
          <span>{aw.missing}</span>
        </label>
        <label className="flex items-start gap-2">
          <input type="radio" name="translate-mode" checked={mode === "all"} onChange={() => setMode("all")} disabled={busy} className="mt-1" />
          <span>{aw.everything}</span>
        </label>
      </div>
      <button type="button" onClick={run} disabled={busy || total === 0} className={small}>
        {busy ? aw.translating : total === 0 ? aw.nothing : countWords(total, aw.translate)}
      </button>
      <div role="status" aria-live="polite" className="flex flex-col gap-1 text-xs">
        {result?.lines.map((line, index) => (
          <p key={index} className={result.ok ? "text-muted" : "text-danger-text"}>
            {line}
          </p>
        ))}
        {result?.ok && <p className="text-muted">{aw.readOver}</p>}
      </div>
      <p className={hint}>{fillWords(aw.hint, { main: main.name })}</p>
    </section>
  );
}

/**
 * An article's blog and author record (D341), above the free-text author name: the store's blogs (the first is the one an article belongs
 * to without naming any, so choosing it writes nothing) and authors (none: the name typed below is shown).
 */
function ArticleBlogFields({
  choices,
  blogId,
  authorId,
  onChange,
}: {
  choices: NonNullable<PageOwnerContext["blog"]>;
  blogId: string | undefined;
  authorId: string | undefined;
  onChange: (patch: Partial<PageContent>) => void;
}) {
  const bw = useAdminText("blogEditor").editor;
  const main = choices.blogs.find((b) => b.main);
  const current = choices.blogs.some((b) => b.id === blogId) ? blogId! : (main?.id ?? "");
  return (
    <div className="flex flex-col gap-3">
      {choices.blogs.length > 1 && (
        <label className={label}>
          {bw.blog}
          <select value={current} onChange={(event) => onChange({ blogId: event.target.value === main?.id ? undefined : event.target.value })} className={input}>
            {choices.blogs.map((blog) => (
              <option key={blog.id} value={blog.id}>
                {blog.title} ({blog.address})
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={label}>
        {bw.author}
        <select value={authorId ?? ""} onChange={(event) => onChange({ authorId: event.target.value || undefined })} className={input}>
          <option value="">{bw.authorNone}</option>
          {choices.authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
      </label>
      <a href={choices.manageHref} className="w-fit rounded-pill text-sm underline">
        {choices.authors.length === 0 ? bw.manageAuthors : bw.manageBlogs}
      </a>
    </div>
  );
}
