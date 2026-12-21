"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { z } from "zod";

import type { FormState } from "@/components/admin/action-form";
import type { LaterPart, PageSaveState } from "@/components/admin/page-context";
import { PAGE_TYPE_COPY } from "@/components/admin/page-type-copy";
import type { GridData } from "@/lib/content-grid";
import { PAGE_TYPES, pageBlockSchema, type PageType, termContentOf } from "@/lib/page-content";
import type { Term } from "@/lib/taxonomy";
import { translateRequest, type TranslateResult } from "@/lib/page-translate-ai";
import { AiError, aiFor } from "@/server/ai";
import { db } from "@/db/client";
import { type Membership } from "@/server/auth";
import { BUILDER_READ, BUILDER_WRITE } from "@/lib/permissions";
import { NO_ACCESS, checkAnyPermission, checkPageTypeAccess, checkPermission, memberCan, requireAnyPermission } from "@/server/permissions";
import { adminLangOf } from "@/lib/admin-lang";
import { builderPanelTexts, type BuilderPanelTexts } from "@/server/builder-panel-words";
import type { SiteBoxMessages } from "@/lib/admin-messages/site-box.en";
import type { ShowroomSettingsMessages } from "@/lib/admin-messages/showroom-settings.en";
import { showroomSettingsWords, siteBoxWords } from "@/server/showroom-words";
import { showroomRoomData, type ShowroomRoomData } from "@/server/showroom-works";
import type { VisibilityChoices } from "@/lib/visibility";
import { ruleChoices } from "@/server/visibility";
import { fieldsTag, pageFacts, saveFieldData } from "@/server/custom-fields";
import { itemLinkTargets, type ItemLinkTargets } from "@/server/link-targets";
import { recommendedGridData } from "@/server/recommend-grid";
import { translatePageTexts } from "@/server/page-translate";
import { stopPageJob } from "@/server/page-jobs";
import { tagsAfterPublish } from "@/server/page-refresh";
import { deletePage, getPageForEdit, pageTitles, savePage, setFrontPage, setPageRole, setProductsPage, unpublishPage } from "@/server/pages";
import { pagesTag } from "@/lib/cache-tags";
import { isDualKind, type DualChoice } from "@/lib/dual-page";
import { requirementMet } from "@/lib/store-features";
import { createRolePage } from "@/server/page-roles";
import { runningTestOf, testOfVersionPage } from "@/server/experiment-admin";
import { isPageRole } from "@/lib/page-roles";
import { createSavedPart, deleteSavedPart, updateSavedPart, type SavedResult } from "@/server/saved-parts";
import { PART_SHARING, TEMPLATE_SOURCES, type PartSharing, type TemplateItem, type TemplateResult, type TemplateSource } from "@/lib/templates";
import type { SavedPart } from "@/lib/saved-parts";
import { applyTemplate, listTemplates, setPartSharing, setTemplateActive } from "@/server/templates";
import { saveSiteCss } from "@/server/site-css";
import { chooseSiteLayout, type SiteLayoutType } from "@/server/site-layouts";
import { storeTag } from "@/server/stores";
import { createTerm, deleteTerm, listTerms, termsTag, updateTerm, type TermsResult } from "@/server/taxonomy";
import { placeThemeSection, themeSectionsFor } from "@/server/theme-sections";
import type { SectionResult, ThemeSectionsOffer } from "@/lib/theme-sections";
import { WEBSITE_WORDS } from "@/lib/admin-words/website";
import { actionAdminLang } from "@/server/admin-request-lang";

/** The pages' refusals and answers in the account's language (D312 A7). */
const said = async () => WEBSITE_WORDS[await actionAdminLang()].pageActions;

/**
 * A store's pages (D53): the same editor as Kaizen's, through these
 * actions, each bound to the store's slug and checking the editor belongs
 * to it. Everything the browser sends is checked on the server again.
 */

const isId = (id: string) => z.uuid().safeParse(id).success;
/** Pages or articles (D57): bound after the store's slug in the actions below. */
const isType = (type: unknown): type is PageType => PAGE_TYPES.includes(type as PageType);

/** A store's page changes show on its storefront, its menus and grids. */
function pagesChanged(member: Membership) {
  updateTag(pagesTag(member.store.id));
}

export async function saveStorePageAction(
  storeSlug: string,
  type: PageType,
  id: string | null,
  payload: string,
  publish: boolean,
  acknowledged?: string[],
): Promise<PageSaveState> {
  const member = await checkPageTypeAccess(storeSlug, type, "write");
  if (!member) return { status: "error", problems: [NO_ACCESS] };
  if (!isType(type) || (id !== null && !isId(id))) return { status: "error", problems: [(await said()).unknownPage] };
  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return { status: "error", problems: [(await said()).unreadable] };
  }
  // A page in a running A/B test (D148), the original or a version, keeps what visitors are compared on until the test stops.
  if (publish === true && id !== null && type !== "article") {
    const test = await runningTestOf(member.store.id, id);
    if (test) return { status: "error", problems: [`This page is in the running A/B test "${test.name}". Publishing a change now would spoil its results: save it as a draft, or stop the test first.`] };
  }
  // A version made for an A/B test (D148) holds what the page it is a version of may hold.
  const variantOf = type === "variant" && id !== null ? ((await testOfVersionPage(member.store.id, id))?.targetType ?? null) : null;
  // The ids of the checker's problems the owner chose to publish with (wave 1, 1e); anything but a list of short texts is no acknowledgement.
  const acknowledgedIssues = Array.isArray(acknowledged) ? acknowledged.filter((a): a is string => typeof a === "string" && a.length <= 120).slice(0, 200) : undefined;
  // Who may change the store's settings may lock a page's layout, and change a locked one (D986).
  const mayLock = memberCan(member, "settings:write");
  const result = await savePage(member.account, member.store.id, id, json, { publish: publish === true, type, variantOf, acknowledgedIssues, mayLock });
  if (!result.ok) return { status: "error", problems: result.problems, code: result.code, issues: result.issues, newer: result.newer };
  // Custom fields (D118) come along with the page's JSON; the page is saved, and its fields are checked against the store's groups.
  const fields = typeof json === "object" && json !== null ? (json as { fields?: unknown }).fields : undefined;
  if ((type === "page" || type === "article") && fields !== undefined) {
    const locales = member.store.localization.locales;
    const problems = await db().transaction(async (tx) => {
      const facts = await pageFacts(tx, member.store.id, result.id, "draft");
      if (!facts) return [];
      return saveFieldData(tx, member.store.id, type, result.id, fields, { facts, locales, main: locales[0] ?? "", requireAll: false });
    });
    updateTag(fieldsTag(member.store.id));
    if (problems.length > 0) {
      return { status: "error", problems: [`The ${type} was saved, but not its custom fields:`, ...problems] };
    }
  }
  // A publish refreshes the page, and the whole site only when what other pages show of it changed (bloat review step 2.14); a global
  // part's change (D98) reaches live pages even when this page is only a draft.
  if (publish) for (const tag of tagsAfterPublish(member.store.id, result.id, result.scope)) updateTag(tag);
  else if (result.pages) pagesChanged(member);
  const page = await getPageForEdit(member.store.id, result.id, type);
  if (!page) return { status: "error", problems: [(await said()).notReadBack] };
  return { status: "saved", page };
}

export async function unpublishStorePageAction(storeSlug: string, type: PageType, id: string): Promise<PageSaveState> {
  const member = await checkPageTypeAccess(storeSlug, type, "write");
  if (!member) return { status: "error", problems: [NO_ACCESS] };
  if (!isType(type) || !isId(id)) return { status: "error", problems: [(await said()).unknownPage] };
  const test = await runningTestOf(member.store.id, id);
  if (test) return { status: "error", problems: [`This page is in the running A/B test "${test.name}". Stop the test before unpublishing it.`] };
  // A legal page stays on the site (D950): the editor says why, with the way to Legal pages.
  const off = await unpublishPage(member.account, member.store.id, id, type);
  if (!off.ok && off.code === "legal_page") {
    return { status: "error", problems: off.problems, code: off.code, fix: off.fixAt === "platform_pages" ? "/admin/platform/pages" : `/admin/${member.store.slug}/settings/legal` };
  }
  pagesChanged(member);
  const page = await getPageForEdit(member.store.id, id, type);
  if (!page) return { status: "error", problems: [(await said()).gone] };
  return { status: "saved", page };
}

/** Deletes the page and goes back to the list; returns only when it could not. */
export async function deleteStorePageAction(storeSlug: string, type: PageType, id: string): Promise<{ problems: string[] } | void> {
  const member = await checkPageTypeAccess(storeSlug, type, "write");
  if (!member) return { problems: [NO_ACCESS] };
  if (!isType(type) || !isId(id)) return { problems: [(await said()).unknownPage] };
  // A page that is in an A/B test, running or not, is held by the test (D148): delete the test first.
  const [tested] = await db().execute<Record<string, unknown>>(sql`
    select 1 as one from commerce.experiments e where e.store_id = ${member.store.id}::uuid and e.target_page_id = ${id}::uuid
    union all select 1 from commerce.experiment_variants v where v.store_id = ${member.store.id}::uuid and v.page_id = ${id}::uuid limit 1
  `);
  if (tested) return { problems: [(await said()).inTest] };
  await deletePage(member.account, member.store.id, id, type);
  pagesChanged(member);
  // A deleted front page (D54) gives the store its product list back.
  if (member.store.frontPageId === id || member.store.productsPageId === id || Object.values(member.store.pageRoles).includes(id)) updateTag(storeTag(member.store.slug));
  redirect(`/admin/${member.store.slug}/${PAGE_TYPE_COPY[type].segment}?deleted=1`);
}

/** Chooses the page shown as the store's front page (D54), or the product list. */
export async function setFrontPageAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { status: "error", messages: [NO_ACCESS] };
  const choice = String(form.get("frontPage") ?? "");
  if (choice !== "" && !isId(choice)) return { status: "error", messages: [(await said()).unknownPage] };
  const result = await setFrontPage(member.account, member.store.id, choice || null);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(storeTag(member.store.slug));
  return {
    status: "ok",
    messages: [choice ? (await said()).frontPage : (await said()).frontProducts],
  };
}

/** Chooses the page shown as the store's All products page at /products (D83), or the standard list. */
export async function setProductsPageAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { status: "error", messages: [NO_ACCESS] };
  const choice = String(form.get("productsPage") ?? "");
  if (choice !== "" && !isId(choice)) return { status: "error", messages: [(await said()).unknownPage] };
  const result = await setProductsPage(member.account, member.store.id, choice || null);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(storeTag(member.store.slug));
  return {
    status: "ok",
    messages: [choice ? (await said()).productsPage : (await said()).productsList],
  };
}

/** Chooses the page for one of the store's special places (D112): its blog, search page or 404 page, or the standard one. */
export async function setPageRoleAction(storeSlug: string, role: string, _state: FormState, form: FormData): Promise<FormState> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { status: "error", messages: [NO_ACCESS] };
  if (!isPageRole(role)) return { status: "error", messages: [(await said()).unknownPage] };
  const choice = String(form.get("page") ?? "");
  if (choice !== "" && !isId(choice)) return { status: "error", messages: [(await said()).unknownPage] };
  const result = await setPageRole(member.account, member.store.id, role, choice || null);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(storeTag(member.store.slug));
  pagesChanged(member);
  const words = WEBSITE_WORDS[await actionAdminLang()];
  const name = words.list.roles[role].toLowerCase();
  return { status: "ok", messages: [(choice ? words.pageActions.rolePage : words.pageActions.roleStandard).replace("{name}", name)] };
}

/** Makes a starter page for one of the store's special places, published and in place, to change in the builder (D112). */
export async function createRolePageAction(storeSlug: string, role: string): Promise<FormState> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { status: "error", messages: [NO_ACCESS] };
  if (!isPageRole(role)) return { status: "error", messages: [(await said()).unknownPage] };
  const result = await createRolePage(member, role);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(storeTag(member.store.slug));
  pagesChanged(member);
  redirect(`/admin/${member.store.slug}/pages/${result.id}`);
}

/** Which of the store's headers or footers it shows (D80), or the standard one; every page follows at once. */
export async function chooseStoreSiteLayoutAction(
  storeSlug: string,
  type: SiteLayoutType,
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { status: "error", messages: [NO_ACCESS] };
  const choice = String(form.get("layout") ?? "");
  if (choice !== "" && !isId(choice)) return { status: "error", messages: [`Unknown ${type}.`] };
  const result = await chooseSiteLayout(member.account, member.store.id, type, choice || null);
  if (!result.ok) return { status: "error", messages: result.problems };
  updateTag(pagesTag(member.store.id));
  return { status: "ok", messages: [choice ? `Saved. Your store shows this ${type} now.` : `Saved. Your store shows the standard ${type} now.`] };
}

/** The store's own CSS for every page of its storefront (D100): live at once. */
export async function saveStoreCssAction(storeSlug: string, css: unknown): Promise<{ ok: true } | { ok: false; problems: string[] }> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  const result = await saveSiteCss(member.account, member.store.id, css);
  if (result.ok) updateTag(storeTag(member.store.slug));
  return result;
}

// Saved rows, columns and components: the store's own (D46, D53).

export async function createStorePartAction(storeSlug: string, input: unknown): Promise<SavedResult> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  return createSavedPart(member.account, member.store.id, input);
}

export async function updateStorePartAction(storeSlug: string, id: string, input: unknown): Promise<SavedResult> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isId(id)) return { ok: false, problems: [(await said()).unknownPart] };
  const result = await updateSavedPart(member.account, member.store.id, id, input);
  if (result.ok && result.pages) pagesChanged(member);
  return result;
}

export async function deleteStorePartAction(storeSlug: string, id: string): Promise<SavedResult> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isId(id)) return { ok: false, problems: [(await said()).unknownPart] };
  const result = await deleteSavedPart(member.account, member.store.id, id);
  if (result.ok && result.pages) pagesChanged(member);
  return result;
}

// Templates (D125): saved parts shared with the owner's other stores or the marketplace. The server decides what
// the store may see; these only check what the browser sent.

const unknownTemplate = async (): Promise<{ ok: false; problems: string[] }> => ({ ok: false, problems: [(await said()).unknownTemplate] });

/** The templates the store may see from a source, active or not. */
export async function templatesListAction(storeSlug: string, source: TemplateSource): Promise<TemplateItem[]> {
  const member = await requireAnyPermission(storeSlug, BUILDER_READ);
  if (!TEMPLATE_SOURCES.includes(source)) return [];
  return listTemplates(member.store.id, member.account, source);
}

/** Switches a template on or off for the store's builder. */
export async function setTemplateActiveAction(storeSlug: string, id: string, active: boolean): Promise<TemplateResult> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isId(id) || typeof active !== "boolean") return unknownTemplate();
  return setTemplateActive(member.store.id, member.account, id, active);
}

/** A copy of a template for the page, with the other store's own things left out and its pictures copied here. */
export async function applyTemplateAction(storeSlug: string, id: string): Promise<TemplateResult<{ part: SavedPart }>> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isId(id)) return unknownTemplate();
  return applyTemplate(member.store.id, member.account, id);
}

/** The live theme's sections for the Rows tab (D272), or null when it has none. */
export async function storeThemeSectionsAction(storeSlug: string): Promise<ThemeSectionsOffer> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  return member ? themeSectionsFor(member.store.id) : null;
}

/** One of the live theme's sections for the page, its pictures copied into the store's library (D272). */
export async function placeStoreThemeSectionAction(storeSlug: string, key: string): Promise<SectionResult> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  if (!member) return { ok: false, problem: NO_ACCESS };
  return placeThemeSection(member.store.id, member.account, String(key).slice(0, 60));
}

/** Who can use one of the store's saved parts as a template; owners only. */
export async function setPartSharingAction(storeSlug: string, id: string, sharing: PartSharing): Promise<TemplateResult> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isId(id) || !PART_SHARING.includes(sharing)) return unknownTemplate();
  return setPartSharing(member.store.id, member.account, id, sharing);
}

// The store's page and article categories and tags (D50, D57).

const termScope = (member: Membership, type: PageType) => ({ storeId: member.store.id, contentType: termContentOf(type) }) as const;

function termsChanged(member: Membership, type: PageType, result: TermsResult): TermsResult {
  if (result.ok) {
    updateTag(termsTag(termScope(member, type)));
    pagesChanged(member);
  }
  return result;
}

const unknownTerm = async (): Promise<TermsResult> => ({ ok: false, problems: [(await said()).unknownTerm] });

export async function createStorePageTermAction(storeSlug: string, type: PageType, input: unknown): Promise<TermsResult> {
  const member = await checkPageTypeAccess(storeSlug, type, "write");
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isType(type)) return unknownTerm();
  return termsChanged(member, type, await createTerm(member.account, termScope(member, type), input));
}

export async function updateStorePageTermAction(storeSlug: string, type: PageType, id: string, input: unknown): Promise<TermsResult> {
  const member = await checkPageTypeAccess(storeSlug, type, "write");
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isType(type) || !isId(id)) return unknownTerm();
  return termsChanged(member, type, await updateTerm(member.account, termScope(member, type), id, input));
}

export async function deleteStorePageTermAction(storeSlug: string, type: PageType, id: string): Promise<TermsResult> {
  const member = await checkPageTypeAccess(storeSlug, type, "write");
  if (!member) return { ok: false, problems: [NO_ACCESS] };
  if (!isType(type) || !isId(id)) return unknownTerm();
  return termsChanged(member, type, await deleteTerm(member.account, termScope(member, type), id));
}

// Content grids (D51): the store's own pages and products, in its first market in the editor.

export async function storeGridPreviewAction(
  storeSlug: string,
  block: unknown,
  pageId: string | null,
): Promise<(GridData & { room?: ShowroomRoomData }) | { problem: string }> {
  const member = await requireAnyPermission(storeSlug, BUILDER_READ);
  const parsed = pageBlockSchema.safeParse(block);
  const place = { pageId: pageId !== null && isId(pageId) ? pageId : null, owner: member.store.id, market: member.store.markets[0]?.code };
  // Asked with a showroom itself: its works as its room hangs them, for hanging them by hand (D1068). One action for both, so the
  // builder's pages carry no second entry in the action manifest (`scripts/route-budget.mjs`).
  if (parsed.success && parsed.data.type === "showroom") return (await showroomRoomData(parsed.data, place)) ?? { problem: "" };
  if (!parsed.success || parsed.data.type !== "contentGrid") {
    return { problem: parsed.success ? (await said()).notGrid : parsed.error.issues[0].message };
  }
  // A grid that recommends (D139) previews what the page shows everyone before a shopper's own session.
  return recommendedGridData(parsed.data, place);
}

/** The store's own product categories and tags, whatever store the grid names. */
export async function storeGridTermsAction(storeSlug: string, _storeId: string): Promise<Term[]> {
  void _storeId;
  const member = await requireAnyPermission(storeSlug, BUILDER_READ);
  return listTerms({ storeId: member.store.id, contentType: "product" });
}

/** What a custom grid item's link can point at (D155): the store's own pages, products, articles, categories and tags, by address. */
export async function storeLinkTargetsAction(storeSlug: string): Promise<ItemLinkTargets> {
  const member = await requireAnyPermission(storeSlug, BUILDER_READ);
  return itemLinkTargets(member.store.id, member.store.localization.locales[0] ?? "en-GB");
}

/**
 * The builder's settings panel's words (`builderPanelTexts()`, bloat review step 2.27), bound to the store by its pages' context: asked when
 * the builder is idle after its first paint, or when the panel first opens. Null for someone who may open none of the builder's pages (the
 * panel then reads English). Asked with `"showroom"` it answers a showroom's settings words alone (D1047, `showroomSettingsWords()`), when
 * those settings first open: one action for both, so a component's own words are no server function more.
 */
export async function storePanelWordsAction(
  storeSlug: string,
  part?: LaterPart,
): Promise<BuilderPanelTexts | { showroomSettings: ShowroomSettingsMessages } | { siteBox: SiteBoxMessages } | null> {
  const member = await checkAnyPermission(storeSlug, BUILDER_READ);
  if (!member) return null;
  const lang = adminLangOf(member.account.adminLocale);
  if (part === "box") return { siteBox: await siteBoxWords(lang) };
  return part === "showroom" ? { showroomSettings: await showroomSettingsWords(lang) } : builderPanelTexts(lang);
}

/**
 * What a part's conditions choose from (D179 phase 4): the store's groups, products, categories, countries, languages and
 * currencies, and its companies only for staff who may read customers (D158).
 */
export async function storeVisibilityChoicesAction(storeSlug: string): Promise<VisibilityChoices> {
  const member = await requireAnyPermission(storeSlug, BUILDER_READ);
  return ruleChoices(member.store, memberCan(member, "customers:read"));
}

/**
 * A page's texts translated with the store's AI (D109): from the page as it
 * is in the editor, even unsaved. Only suggestions come back; the editor
 * puts them in the language's translation and staff save.
 */
export async function translateStorePageAction(storeSlug: string, request: unknown): Promise<TranslateResult> {
  const member = await checkAnyPermission(storeSlug, BUILDER_WRITE);
  if (!member) return { ok: false, problem: NO_ACCESS };
  const parsed = translateRequest.safeParse(request);
  if (!parsed.success) return { ok: false, problem: (await said()).textsUnreadable };
  const languages = member.store.localization.locales;
  const connection = await aiFor(member.store.id, { feature: "page_translation", accountId: member.account.id });
  if (!connection?.textModel) return { ok: false, problem: (await said()).noModel };
  if (languages.length < 2) return { ok: false, problem: (await said()).oneLanguage };
  try {
    const { done, skipped } = await translatePageTexts(connection, { accountId: member.account.id, storeId: member.store.id }, parsed.data);
    return { ok: true, done, skipped };
  } catch (error) {
    return { ok: false, problem: error instanceof AiError ? (await said()).aiFailedWith.replace("{problem}", error.message) : (await said()).aiFailed };
  }
}

/** The store's documents of a kind that this person may open beside another in the builder (D412). */
export async function storeDualChoicesAction(storeSlug: string, kind: unknown): Promise<DualChoice[]> {
  if (!isDualKind(kind)) return [];
  const member = await checkPageTypeAccess(storeSlug, kind, "read");
  // Product layouts are part of the online shop (D178 step 5).
  if (!member || (kind === "product_layout" && !requirementMet(member.store, "shop"))) return [];
  return (await pageTitles(member.store.id, kind)).map((page) => ({ id: page.id, title: page.title }));
}

/** A page build or a page's pictures stopped from the Pages list (PSI UX-01), as `cancel_page_build` stops a build. */
export async function stopPageJobAction(storeSlug: string, kind: string, id: string): Promise<FormState> {
  const member = await checkPermission(storeSlug, "website:write");
  if (!member) return { status: "error", messages: [NO_ACCESS] };
  const answer = await stopPageJob(member.store.id, member.account.id, kind, id, WEBSITE_WORDS[await actionAdminLang()].pageJobs);
  refresh();
  return answer;
}
