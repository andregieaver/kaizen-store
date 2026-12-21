"use server";

import { platformActionWords } from "@/server/platform-site-words";
import { fillWords } from "@/lib/admin-fill";
import { actionAdminLang } from "@/server/admin-request-lang";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePlatform } from "@/server/auth";
import type { PageSaveState } from "@/components/admin/page-context";
import { stopPageJob } from "@/server/page-jobs";
import { deletePage, getPageForEdit, pageTitles, platformMayLockLayout, savePage, unpublishPage } from "@/server/pages";
import { PAGES_TAG } from "@/lib/cache-tags";
import { tagsAfterPublish } from "@/server/page-refresh";
import type { DualChoice } from "@/lib/dual-page";
import { chooseSiteLayout, type SiteLayoutType } from "@/server/site-layouts";
import { createPlatformRolePage, createThemeStorePage, setPlatformPageRole, themeStorePageStates, themeStoreRoleOf } from "@/server/platform-roles";
import { isSpecialRole, isThemeStoreRole } from "@/lib/platform-roles";
import { THEMES_ADMIN, themeStorePageHref } from "@/lib/theme-admin-paths";
import type { FormState } from "@/components/admin/action-form";
import { createSavedPart, deleteSavedPart, updateSavedPart, type SavedResult } from "@/server/saved-parts";
import { saveSiteCss } from "@/server/site-css";
import { savePlatformThemeLibrary, savePlatformThemeTab } from "@/server/themes";
import { listKaizenTemplates, applyKaizenTemplate } from "@/server/templates";
import { placeThemeSection, themeSectionsFor } from "@/server/theme-sections";
import type { SectionResult, ThemeSectionsOffer } from "@/lib/theme-sections";
import type { TemplateItem, TemplateSource } from "@/lib/templates";
import { PLATFORM_NAVIGATION_TAG } from "@/server/platform-navigation";
import { createTerm, deleteTerm, listTerms, termsTag, updateTerm, type TermsResult } from "@/server/taxonomy";
import { gridData } from "@/server/content-grid";
import { showroomRoomData, type ShowroomRoomData } from "@/server/showroom-works";
import { itemLinkTargets, type ItemLinkTargets } from "@/server/link-targets";
import type { GridData } from "@/lib/content-grid";
import { PAGE_TYPES, pageBlockSchema, type PageType, termContentOf } from "@/lib/page-content";
import type { Term } from "@/lib/taxonomy";
import { translateRequest, type TranslateResult } from "@/lib/page-translate-ai";
import { PLATFORM_SITE_WORDS } from "@/lib/admin-words/platform-site";
import { WEBSITE_WORDS } from "@/lib/admin-words/website";
import { AiError, aiFor } from "@/server/ai";
import { translatePageTexts } from "@/server/page-translate";


const isId = (id: string) => z.uuid().safeParse(id).success;
/** Pages or articles (D57): the first, bound argument of the actions below. */
const isType = (type: unknown): type is PageType => PAGE_TYPES.includes(type as PageType);
const listOf = (type: PageType) => (type === "article" ? "/admin/platform/articles" : "/admin/platform/pages");

/**
 * Saves the editor's page (sent whole, as JSON) as a draft, or publishes
 * it. Everything is checked on the server again; nothing the browser sends
 * is trusted.
 */
export async function savePageAction(
  type: PageType,
  id: string | null,
  payload: string,
  publish: boolean,
  acknowledged?: string[],
): Promise<PageSaveState> {
  const admin = await requirePlatform("website");
  if (!isType(type) || (id !== null && !isId(id))) return { status: "error", problems: [(await platformActionWords()).unknownPage] };
  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return { status: "error", problems: [(await platformActionWords()).pageUnread] };
  }
  const acknowledgedIssues = Array.isArray(acknowledged) ? acknowledged.filter((a): a is string => typeof a === "string" && a.length <= 120).slice(0, 200) : undefined;
  // The platform's owners lock a page's layout, and change a locked one (D986); its other roles change a locked page's words.
  const result = await savePage(admin, null, id, json, { publish: publish === true, type, acknowledgedIssues, mayLock: platformMayLockLayout(admin) });
  if (!result.ok) return { status: "error", problems: result.problems, code: result.code, issues: result.issues, newer: result.newer };
  // Drafts are not on the site; publishing changes pages, menus, sitemap and llms.txt, and so does a global part's change (D98).
  // A publish refreshes the page, and the whole site only when what other pages show of it changed (bloat review step 2.14).
  if (publish) for (const tag of tagsAfterPublish(null, result.id, result.scope)) updateTag(tag);
  else if (result.pages) updateTag(PAGES_TAG);
  const page = await getPageForEdit(null, result.id, type);
  if (!page) return { status: "error", problems: [(await platformActionWords()).pageNotBack] };
  return { status: "saved", page };
}

export async function unpublishPageAction(type: PageType, id: string): Promise<PageSaveState> {
  const admin = await requirePlatform("website");
  if (!isType(type) || !isId(id)) return { status: "error", problems: [(await platformActionWords()).unknownPage] };
  // Kaizena Flow's own legal pages stay on the site (D950): the editor says why, with the way to the Legal pages card on Pages.
  const off = await unpublishPage(admin, null, id, type);
  if (!off.ok && off.code === "legal_page") return { status: "error", problems: off.problems, code: off.code, fix: "/admin/platform/pages" };
  updateTag(PAGES_TAG);
  const page = await getPageForEdit(null, id, type);
  if (!page) return { status: "error", problems: [(await platformActionWords()).pageGone] };
  return { status: "saved", page };
}

/** Deletes the page and goes back to the list; returns only when it could not. */
export async function deletePageAction(type: PageType, id: string): Promise<{ problems: string[] } | void> {
  const admin = await requirePlatform("website");
  if (!isType(type) || !isId(id)) return { problems: [(await platformActionWords()).unknownPage] };
  await deletePage(admin, null, id, type);
  updateTag(PAGES_TAG);
  // Its links went from Kaizena Flow's menus with it (PSI DATA-06).
  updateTag(PLATFORM_NAVIGATION_TAG);
  redirect(`${listOf(type)}?deleted=1`);
}

/**
 * Makes the page for one of the theme store's places (D285), a draft in its place, and opens it in the builder; the standard page shows
 * until it is published. Asked again, it opens the one there.
 */
export async function createThemeStorePageAction(role: string): Promise<FormState> {
  const admin = await requirePlatform("website");
  if (!isThemeStoreRole(role)) return { status: "error", messages: [(await platformActionWords()).unknownPage] };
  const result = await createThemeStorePage(admin, role);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(PAGES_TAG);
  redirect(themeStorePageHref(result.id));
}

/** Deletes a theme store page (D285) from its editor: the standard page shows again, and the way back is Themes. */
export async function deleteThemeStorePageAction(id: string): Promise<{ problems: string[] } | void> {
  const admin = await requirePlatform("website");
  if (!isId(id)) return { problems: [(await platformActionWords()).unknownPage] };
  if (!(await themeStoreRoleOf(id))) return { problems: [(await platformActionWords()).notThemeStorePage] };
  await deletePage(admin, null, id, "page");
  updateTag(PAGES_TAG);
  redirect(`${THEMES_ADMIN}?deleted=store-page`);
}

/** What Kaizen's page builder's Theme tab holds (D235): into Kaizen's theme, live on its site at once. */
export async function savePlatformThemeTabAction(payload: string) {
  const admin = await requirePlatform("website");
  const result = await savePlatformThemeTab(admin, readJson(payload));
  if (result.ok) {
    updateTag(PLATFORM_NAVIGATION_TAG);
    updateTag(PAGES_TAG);
  }
  return result;
}

/** Kaizen's saved colours and gradients (D235), from its page builder's colour fields; nothing else of the theme. */
export async function savePlatformLibraryAction(payload: string) {
  const admin = await requirePlatform("website");
  const result = await savePlatformThemeLibrary(admin, readJson(payload));
  if (result.ok) updateTag(PLATFORM_NAVIGATION_TAG);
  return result;
}

/** A payload the browser sent as JSON, or null (which the checks refuse). */
function readJson(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

/** Kaizen's own templates for its own builder (D236): its saved parts, always on; there is no "my stores" source. */
export async function kaizenTemplatesListAction(source: TemplateSource): Promise<TemplateItem[]> {
  await requirePlatform("website");
  return source === "marketplace" ? listKaizenTemplates() : [];
}

/** A copy of one of Kaizen's own templates for a Kaizen page (D236). */
export async function applyKaizenTemplateAction(id: string) {
  const admin = await requirePlatform("website");
  return applyKaizenTemplate(admin, String(id));
}

/** The live theme's sections for the Rows tab of Kaizena Flow's builder (D272), or null when it has none. */
export async function platformThemeSectionsAction(): Promise<ThemeSectionsOffer> {
  await requirePlatform("website");
  return themeSectionsFor(null);
}

/** One of the live theme's sections for a Kaizena Flow page, its pictures copied into Kaizena Flow's library (D272). */
export async function placePlatformThemeSectionAction(key: string): Promise<SectionResult> {
  const admin = await requirePlatform("website");
  return placeThemeSection(null, admin, String(key).slice(0, 60));
}

/** Kaizen's own templates are always on in its builder, and their sharing is always the marketplace's (D125, D236). */
export async function kaizenTemplateFixedAction(): Promise<{ ok: false; problems: string[] }> {
  await requirePlatform("website");
  return { ok: false, problems: [(await platformActionWords()).ownTemplates] };
}

/** Kaizen's own CSS for every one of its pages (D100): live at once. */
export async function savePlatformCssAction(css: unknown): Promise<{ ok: true } | { ok: false; problems: string[] }> {
  const admin = await requirePlatform("website");
  const result = await saveSiteCss(admin, null, css);
  if (result.ok) updateTag(PLATFORM_NAVIGATION_TAG);
  return result;
}

// ---------------------------------------------------------------------------
// Saved rows, columns and components (D46)
// ---------------------------------------------------------------------------

export async function createSavedPartAction(input: unknown): Promise<SavedResult> {
  const admin = await requirePlatform("website");
  return createSavedPart(admin, null, input);
}

export async function updateSavedPartAction(id: string, input: unknown): Promise<SavedResult> {
  const admin = await requirePlatform("website");
  if (!isId(id)) return { ok: false, problems: [(await platformActionWords()).unknownPart] };
  const result = await updateSavedPart(admin, null, id, input);
  if (result.ok && result.pages) updateTag(PAGES_TAG);
  return result;
}

export async function deleteSavedPartAction(id: string): Promise<SavedResult> {
  const admin = await requirePlatform("website");
  if (!isId(id)) return { ok: false, problems: [(await platformActionWords()).unknownPart] };
  const result = await deleteSavedPart(admin, null, id);
  if (result.ok && result.pages) updateTag(PAGES_TAG);
  return result;
}

// ---------------------------------------------------------------------------
// Kaizen's page and article categories and tags (D50, D57)
// ---------------------------------------------------------------------------

const termScope = (type: PageType) => ({ storeId: null, contentType: termContentOf(type) }) as const;

/** Listings and grids of pages show categories and tags. */
function termsChanged(type: PageType, result: TermsResult): TermsResult {
  if (result.ok) {
    updateTag(termsTag(termScope(type)));
    updateTag(PAGES_TAG);
  }
  return result;
}

const unknownTerm = async (): Promise<TermsResult> => ({ ok: false, problems: [(await platformActionWords()).unknownTerm] });

export async function createPageTermAction(type: PageType, input: unknown): Promise<TermsResult> {
  const admin = await requirePlatform("website");
  if (!isType(type)) return unknownTerm();
  return termsChanged(type, await createTerm(admin, termScope(type), input));
}

export async function updatePageTermAction(type: PageType, id: string, input: unknown): Promise<TermsResult> {
  const admin = await requirePlatform("website");
  if (!isType(type) || !isId(id)) return unknownTerm();
  return termsChanged(type, await updateTerm(admin, termScope(type), id, input));
}

export async function deletePageTermAction(type: PageType, id: string): Promise<TermsResult> {
  const admin = await requirePlatform("website");
  if (!isType(type) || !isId(id)) return unknownTerm();
  return termsChanged(type, await deleteTerm(admin, termScope(type), id));
}

// ---------------------------------------------------------------------------
// Content grids (D51): what the builder's preview shows
// ---------------------------------------------------------------------------

/**
 * A grid's items as the site will show them, for the canvas. Asked with a showroom itself, its works as its room hangs them, for
 * hanging them by hand (D1068): one action for both, so the builder's pages carry no second entry in the action manifest
 * (`scripts/route-budget.mjs`).
 */
export async function gridPreviewAction(block: unknown, pageId: string | null): Promise<(GridData & { room?: ShowroomRoomData }) | { problem: string }> {
  await requirePlatform("website");
  const parsed = pageBlockSchema.safeParse(block);
  const place = { pageId: pageId !== null && isId(pageId) ? pageId : null, owner: null };
  if (parsed.success && parsed.data.type === "showroom") return (await showroomRoomData(parsed.data, place)) ?? { problem: "" };
  if (!parsed.success || parsed.data.type !== "contentGrid") {
    return { problem: parsed.success ? (await platformActionWords()).notGrid : parsed.error.issues[0].message };
  }
  return gridData(parsed.data, place);
}

/** A store's product categories and tags, for a grid of its products. */
export async function gridTermsAction(storeId: string): Promise<Term[]> {
  await requirePlatform("website");
  if (!isId(storeId)) return [];
  return listTerms({ storeId, contentType: "product" });
}

/** What a custom grid item's link can point at (D155): Kaizen's own pages, articles, categories and tags, by address. */
export async function platformLinkTargetsAction(): Promise<ItemLinkTargets> {
  await requirePlatform("website");
  return itemLinkTargets(null);
}

/** Which of Kaizen's headers or footers its pages show (D80), or the standard one. */
export async function choosePlatformSiteLayoutAction(type: SiteLayoutType, _state: FormState, form: FormData): Promise<FormState> {
  const admin = await requirePlatform("website");
  const choice = String(form.get("layout") ?? "");
  if (choice !== "" && !z.uuid().safeParse(choice).success) return { status: "error", messages: [fillWords((await platformActionWords()).unknownLayout, { one: type })] };
  const result = await chooseSiteLayout(admin, null, type, choice || null);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(PAGES_TAG);
  return { status: "ok", messages: [fillWords(choice ? (await platformActionWords()).layoutChosen : (await platformActionWords()).layoutStandard, { one: type })] };
}

/** Chooses the page Kaizen's front page, blog or 404 page shows (D143), or the standard one; the site follows at once. */
export async function setPlatformPageRoleAction(role: string, _state: FormState, form: FormData): Promise<FormState> {
  const admin = await requirePlatform("website");
  // The Special pages only; the theme store's pages are made and taken away from Themes (D285).
  if (!isSpecialRole(role)) return { status: "error", messages: [(await platformActionWords()).unknownPage] };
  const choice = String(form.get("page") ?? "");
  if (choice !== "" && !isId(choice)) return { status: "error", messages: [(await platformActionWords()).unknownPage] };
  const result = await setPlatformPageRole(admin, role, choice || null);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(PAGES_TAG);
  const site = PLATFORM_SITE_WORDS[await actionAdminLang()];
  const name = site.tables.roles[role].name.toLowerCase();
  return { status: "ok", messages: [fillWords(choice ? site.actions.roleChosen : site.actions.roleStandard, { name })] };
}

/** Makes a starter page for one of Kaizen's places, published and in place, to change in the builder (D143). */
export async function createPlatformRolePageAction(role: string): Promise<FormState> {
  const admin = await requirePlatform("website");
  if (!isSpecialRole(role)) return { status: "error", messages: [(await platformActionWords()).unknownPage] };
  const result = await createPlatformRolePage(admin, role);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(PAGES_TAG);
  redirect(`/admin/platform/pages/${result.id}`);
}

/**
 * Translates a Kaizena Flow page's texts with Kaizena Flow's own AI (D312 P4), as a store's builder does (D109): it only suggests, into the
 * editor, and nothing is saved until the page is.
 */
export async function translatePlatformPageAction(request: unknown): Promise<TranslateResult> {
  const admin = await requirePlatform("website");
  const parsed = translateRequest.safeParse(request);
  if (!parsed.success) return { ok: false, problem: (await platformActionWords()).textsUnread };
  const connection = await aiFor(null, { feature: "page_translation", accountId: admin.id });
  if (!connection?.textModel) return { ok: false, problem: (await platformActionWords()).noTextModel };
  try {
    const { done, skipped } = await translatePageTexts(connection, { accountId: admin.id, storeId: null }, parsed.data);
    return { ok: true, done, skipped };
  } catch (error) {
    return { ok: false, problem: error instanceof AiError ? fillWords((await platformActionWords()).translateFailed, { message: error.message }) : (await platformActionWords()).translateRetry };
  }
}

/** Kaizena Flow's own documents of a kind to open beside another in the builder (D412); the theme store's pages are edited under Themes. */
export async function platformDualChoicesAction(kind: unknown): Promise<DualChoice[]> {
  await requirePlatform("website");
  if (kind !== "page" && kind !== "article" && kind !== "header" && kind !== "footer") return [];
  const theirs = new Set(kind === "page" ? (await themeStorePageStates()).flatMap((state) => (state.page ? [state.page.id] : [])) : []);
  return (await pageTitles(null, kind)).filter((page) => !theirs.has(page.id)).map((page) => ({ id: page.id, title: page.title }));
}

/** A page build or a page's pictures on Kaizena Flow's own site stopped from the Pages list (PSI UX-01), as `cancel_page_build` stops one. */
export async function stopPlatformPageJobAction(kind: string, id: string): Promise<FormState> {
  const admin = await requirePlatform("website");
  const answer = await stopPageJob(null, admin.id, kind, id, WEBSITE_WORDS[await actionAdminLang()].pageJobs);
  refresh();
  return answer;
}
