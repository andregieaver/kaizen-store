import { pickMediaAction } from "../media/actions";
import { typeAsGroup, type ContentType } from "@/lib/content-types";
import { listContentTypes } from "@/server/content-types";
import { headerChoices, listMenuPages } from "@/server/pages";
import "server-only";

import { LOCKABLE_TYPES } from "@/lib/content-lock";

import { themeSwatches } from "@/lib/colour";
import { breakpointsOf } from "@/lib/breakpoints";

import type { PageOwnerContext } from "@/components/admin/page-context";
import { PAGE_TYPE_COPY } from "@/components/admin/page-type-copy";
import { t } from "@/lib/i18n";
import { reservedChoiceSlugs } from "@/lib/store-address";
import { reservedPageSlugs, type PageType } from "@/lib/page-content";
import { pageLanguages } from "@/lib/page-translation";
import { marketPath, storeBase, storeHref, storeOrigin } from "@/lib/paths";
import { siteUrl } from "@/lib/site";
import { themeSetsOf } from "@/lib/page-a11y";
import { themeAttributes, themeCss } from "@/lib/theme";
import { siteFontStyle } from "@/server/fonts";
import { uploadsEnabled } from "@/server/media";
import { canMakePictures } from "@/server/picture-maker";
import { canEditPictures } from "@/server/picture-editor";
import { canvaForField } from "@/server/canva";
import { canChangePages } from "@/server/page-change-ai";
import { EMPTY_LOOKUPS, needsLookups } from "@/lib/custom-fields";
import { allActiveFieldGroups, fieldLookups } from "@/server/custom-fields";
import { storeMenuPreviews } from "@/server/menus";
import type { Store } from "@/server/stores";

import { startFieldFileUploadAction } from "../fields/actions";
import { startVideoUploadAction, uploadImageAction } from "../products/actions";
import { installStoreFontAction, saveLibraryAction, saveThemeTabAction } from "../settings/design/actions";
import {
  createStorePageTermAction,
  createStorePartAction,
  deleteStorePageAction,
  deleteStorePartAction,
  saveStoreCssAction,
  translateStorePageAction,
  saveStorePageAction,
  setPartSharingAction,
  setTemplateActiveAction,
  storeGridPreviewAction,
  storeGridTermsAction,
  storeLinkTargetsAction,
  storePanelWordsAction,
  storeVisibilityChoicesAction,
  templatesListAction,
  unpublishStorePageAction,
  updateStorePartAction,
  applyTemplateAction,
  placeStoreThemeSectionAction,
  storeThemeSectionsAction,
  storeDualChoicesAction,
} from "./actions";
import { CREATE_KINDS, DUAL_KINDS } from "@/lib/dual-page";
import { featureOn, requirementMet } from "@/lib/store-features";
import { planGroups, storePlansData } from "@/lib/store-plans";
import { getStorePlans } from "@/server/store-plans";
import { listTerms } from "@/server/taxonomy";
import { duplicateStorePageAction } from "./duplicate-action";
import { deleteStoreTextStyleAction, saveStoreTextStyleAction } from "./text-style-actions";
import { listTextStyles } from "@/server/text-styles";
import { cancelScheduleAction, readScheduleAction, scheduleAction } from "./schedule-actions";
import { adventChoicesAction, adventPricesAction } from "./advent-actions";
import { pageLockAction } from "../../page-lock-actions";
import { changePageLinkAction, listPageLinksAction } from "./share-actions";
import { authorsNow, blogsNow } from "@/server/blogs";
import { blogPath, blogTitle } from "@/lib/blogs";
import { pagePresenceAction } from "@/app/admin/(gated)/page-presence-actions";
import { storeCssVersionAction, storeCssVersionsAction, storePageVersionAction, storePageVersionsAction } from "./version-actions";
import { planMotionAction } from "./motion-action";
import { claimChoicesAction } from "./claim-actions";
import { HOUSE_STORE_SLUG } from "@/lib/house-store";
import { memberHolds } from "@/server/permissions";
import { signupCodeChoices } from "@/server/discounts";
import { builderForms } from "@/server/forms-admin";
import { planChoices } from "@/lib/plan-offer";
import { extensionChoices } from "@/lib/extension-offer";
import { getPublicExtensions } from "@/server/public-extensions";
import { extensionOffer } from "@/server/extension-marker";
import { getPublicPlans } from "@/server/public-plans";
import { storeExtensionOn } from "@/lib/extensions";

/** Where a store's pages (or articles, D57) are edited. */
export const storePagesBase = (store: Pick<Store, "slug">, type: PageType = "page") =>
  `/admin/${store.slug}/${PAGE_TYPE_COPY[type].segment}`;

/**
 * The page editor's context for a store's pages (D53): the same editor as
 * Kaizen's, with the store's actions (bound to it), its first market for
 * addresses and previews, and its own reserved addresses.
 */
export async function storePageContext(
  store: Store,
  type: PageType = "page",
  author = "",
  variantOf: PageType | null = null,
  /** For an entry layout (D326): the type it draws, whose public fields its blocks can take. */
  entryType: ContentType | null = null,
): Promise<PageOwnerContext> {
  const market = store.markets[0];
  const menus = await storeMenuPreviews(store, market?.locale ?? "nb-NO", market?.lang ?? "nb");
  const allGroups = await allActiveFieldGroups(store.id);
  // An entry layout's blocks take the entry's public fields (the type as one group, offered where a page's would be) or the store's own.
  const fieldGroups =
    type === "entry_layout"
      ? [
          ...(entryType ? [{ ...typeAsGroup({ ...entryType, fields: entryType.fields.filter((f) => f.access === "public") }), entities: ["page" as const] }] : []),
          ...allGroups.filter((g) => g.entities.includes("store")).map((g) => ({ ...g, entities: ["store" as const] })),
        ]
      : allGroups;
  // What the store has to choose from, listed only when some field points at it.
  const lookups = needsLookups(fieldGroups) ? await fieldLookups(store.id) : EMPTY_LOOKUPS;
  const bind = <A extends unknown[], R>(action: (slug: string, ...args: A) => R) => action.bind(null, store.slug);
  // Where a showroom (D1047) may hang: a page or an article (a version of one too) of a store with its shop on.
  const showroomPlace = ["page", "article"].includes(variantOf ?? type) && featureOn(store, "shop");
  // The actions for pages or articles (D57): the type is bound after the store.
  const typed = <A extends unknown[], R>(action: (slug: string, type: PageType, ...args: A) => R) =>
    action.bind(null, store.slug, type);
  return {
    owner: store.id,
    timeZone: store.timeZone,
    // The store's features (D178): the builder offers only the parts of those that are on.
    features: store.features,
    type,
    defaultAuthor: author,
    // An article's blog and author record (D341), chosen in the editor's sidebar.
    blog:
      type === "article"
        ? await (async () => {
            const [blogs, authors] = await Promise.all([blogsNow(store.id), authorsNow(store.id)]);
            const main = store.localization.locales[0];
            return {
              blogs: blogs.map((b) => ({ id: b.id, title: blogTitle(b, main ?? "en", main, t(market?.lang ?? "en").blog), address: blogPath(b), main: b.main })),
              authors: authors.map((a) => ({ id: a.id, name: a.name })),
              // The editor's link says Authors while the store has none, else Blogs: each opens its own page.
              manageHref: authors.length === 0 ? `/admin/${store.slug}/articles/authors` : `/admin/${store.slug}/articles/blogs`,
            };
          })()
        : null,
    // Publishing a page's, article's, header's or footer's draft at a set time, and putting it back at another (D341, D340), on the store's
    // clock.
    schedule:
      (type === "page" || type === "article" || type === "header" || type === "footer") && !variantOf
        ? { zone: store.timeZone, read: typed(readScheduleAction), set: typed(scheduleAction), cancel: typed(cancelScheduleAction) }
        : null,
    // Links that open a page's or article's draft without signing in (D340).
    share:
      (type === "page" || type === "article") && !variantOf
        ? { list: typed(listPageLinksAction), make: typed(changePageLinkAction), revoke: typed(changePageLinkAction) }
        : null,
    adminBase: storePagesBase(store, type),
    // A second document beside this one (D412): the store's kinds (product layouts while the shop is on), never for an A/B test's version.
    dualPages:
      type === "variant"
        ? null
        : {
            root: `/admin/${store.slug}`,
            kinds: DUAL_KINDS.filter((kind) => kind !== "product_layout" || requirementMet(store, "shop")),
            create: CREATE_KINDS.store.filter((kind) => kind !== "product_layout" || requirementMet(store, "shop")),
            choices: storeDualChoicesAction.bind(null, store.slug),
          },
    // A full address once the store has its own host (P7), and origin then empty.
    siteBase: storeHref(store.slug, market ? marketPath(store.slug, market.slug) : storeBase(store.slug)) + PAGE_TYPE_COPY[type].sitePrefix,
    origin: storeOrigin(store.slug) ? "" : siteUrl(),
    // One page in every language the store sells in, its own country's first (D55).
    languages: pageLanguages(store.localization.locales),
    // The countries a page or article may be limited to (D338), and the one the canvas draws it as.
    ...((type === "page" || type === "article") && store.keptMarkets.length > 1 && { countries: store.keptMarkets.map((m) => m.code) }),
    viewCountry: store.markets[0]?.code,
    // A page or article may be locked (D974): readers open it by signing in, so it waits for customer accounts. One may be sold (D981) while
    // the store's shop is on: not a version of a page in an A/B test, whose lock is its page's, nor Kaizena Flow's own store's.
    ...(LOCKABLE_TYPES.includes(variantOf ?? type) && {
      lock: {
        accountsOff: store.customerAccounts === "off",
        accountsHref: `/admin/${store.slug}/settings/checkout`,
        ...((type === "page" || type === "article") && !variantOf && !store.house && featureOn(store, "shop") && store.keptMarkets.length > 0 && {
          pass: { markets: store.keptMarkets.map((m) => ({ code: m.code, name: m.name, currency: m.nativeCurrency })), action: typed(pageLockAction) },
        }),
        // A whole company (D993) while the store sells to companies (its Business feature); never Kaizena Flow's own store, read as the platform.
        ...(!store.house && featureOn(store, "business") && { companies: true as const }),
        // Gift links (D992): a page or an article, never a version of one in an A/B test (the same action as the pass).
        ...((type === "page" || type === "article") && !variantOf && { gifts: typed(pageLockAction) }),
      },
    }),
    // Who may change the store's settings locks a page's layout, and changes a locked one (D986).
    mayLockLayout: await memberHolds(store.slug, "settings:write"),
    // A language or currency the store keeps is a short address of its own (D181), never a page's.
    reserved: [...reservedPageSlugs(store.id, type), ...(type === "page" ? reservedChoiceSlugs(store.address) : [])],
    // The pages a new or edited page can be nested under (`/projects/project-a`).
    parents: (await listMenuPages(store.id, "page")).map(({ slug, title }) => ({ slug, title })),
    // The store's content types (D326), for a grid of their entries.
    contentTypes: (await listContentTypes(store.id)).map(({ key, name, fields }) => ({ key, name, fields })),
    defaultDescription:
      (market && store.seo.description[market.locale]) || (market ? t(market.lang).storeSummary(store.name, market.name) : store.name),
    upload: uploadsEnabled() ? uploadImageAction.bind(null, store.slug) : null,
    media: pickMediaAction.bind(null, store.slug),
    // Pictures made by prompt in the store's look (D283), through its own route, while its AI has a picture model.
    pictures: (await canMakePictures(store.id)) ? { endpoint: `/admin/${store.slug}/media/make` } : null,
    // Remove background on picture fields (D413), through the library's edit route, while its AI has a model that edits pictures.
    pictureEdit: (await canEditPictures(store.id)) ? { endpoint: `/admin/${store.slug}/media/edit` } : null,
    // *Edit in Canva* on picture fields (D898 C2), through the library's Canva route, for a member who may change the website.
    canva: await canvaForField(`/admin/${store.slug}/media/canva`, store.slug, "website:write"),
    aiChange: (type === "page" || type === "article") && (await canChangePages(store.id)) ? { endpoint: `/admin/${store.slug}/pages/change` } : null,
    comments: { store: store.slug },
    // A newsletter form's welcome code is one of the store's discounts with single-use codes (D304 J3).
    signupCodes: await signupCodeChoices(store.id),
    // A button can claim one of the store's shared codes (D932) while its shop is on: the codes and their words come when the field opens.
    // A button's *Discount* (D932): the store's codes while its shop is on; Kaizena Flow's own store claims its plans' codes (D934).
    claimChoices: featureOn(store, "shop") || store.slug === HOUSE_STORE_SLUG ? bind(claimChoicesAction) : null,
    // The settings panel's words come when the builder is idle after its first paint, or when the panel first opens (not with the page);
    // a showroom's settings ask the same action for their own words when they open (D1047).
    panelWords: bind(storePanelWordsAction),
    // The store's forms (D705), for a form component.
    forms: await builderForms(store.id, store.markets[0]?.lang ?? "en", `/admin/${store.slug}/forms`),
    startVideo: uploadsEnabled() ? startVideoUploadAction.bind(null, store.slug) : null,
    // A store's grids show its own products.
    gridStores: [],
    fonts: { site: store.fonts, style: siteFontStyle(store.fonts) },
    menus,
    standardMenus: { header: store.headerMenuId, footer: store.footerMenuId },
    menusHref: `/admin/${store.slug}/menus`,
    // A page's own header (21 November 2026): the store's headers, on pages only.
    headers: type === "page" ? { choices: await headerChoices(store.id) } : null,
    // Kaizena Flow's own store (D469, step 4 of the plan) has Kaizena Flow's own parts: its plans, a domain search and the list of themes.
    // Any other store selling subscriptions has its own plans (D912), priced in its first country for the builder's choices.
    plans: store.house
      ? planChoices(await getPublicPlans())
      : featureOn(store, "subscriptions") && store.markets[0]
        ? planChoices(storePlansData((await getStorePlans(store.id, store.markets[0])).plans))
        : null,
    ownPlans: !store.house,
    // A showroom (D1047) hangs the store's products on a page or an article (a version of one too), while its account has the extension.
    showroom: showroomPlace && storeExtensionOn(store, "showroom"),
    // Its marker in the palette (D1063) where it would be, while the account lacks it and the catalogue offers it.
    showroomOffer: showroomPlace && !storeExtensionOn(store, "showroom") ? await extensionOffer(store.slug, "showroom") : null,
    // The Christmas calendar (D1065), a paid extension: left out of the palette while the account lacks it, with its marker where offered.
    adventLocked: !storeExtensionOn(store, "advent"),
    adventOffer: showroomPlace && !storeExtensionOn(store, "advent") ? await extensionOffer(store.slug, "advent") : null,
    // The product categories holding the store's plans (D914), for a Plans component that shows one product's plans.
    planGroups: !store.house && featureOn(store, "subscriptions") && store.markets[0]
      ? planGroups((await getStorePlans(store.id, store.markets[0])).plans, await listTerms({ storeId: store.id, contentType: "product" }))
      : [],
    extensionChoices: store.house ? extensionChoices(await getPublicExtensions()) : null,
    house: store.house,
    ...(store.house && type === "page" ? { themeStore: { parts: ["list"] as const } } : {}),
    theme: {
      css: themeCss(store.theme.settings, "[data-theme-canvas]"),
      attributes: themeAttributes(store.theme.settings),
      breakpoints: breakpointsOf(store.theme.settings),
      settings: store.theme.settings,
    },
    // Templates shared between stores and the marketplace (D125), bound to the store.
    // What the page checker needs (wave 1, 1e): the theme's colours, and the page chosen for the checkout.
    check: { theme: themeSetsOf(store.theme.settings), checkoutPageId: store.pageRoles.checkout ?? null },
    colours: themeSwatches(store.theme.settings),
    variantOf,
    // Tests of a page, a product layout, a header or a footer, and of their parts (D148).
    // "A/B test this" only while the account has A/B testing (D748).
    experimentsHref:
      (type === "page" || type === "product_layout" || type === "header" || type === "footer") && storeExtensionOn(store, "ab_testing") ? `/admin/${store.slug}/experiments/new` : null,
    templates: {
      list: bind(templatesListAction),
      setActive: bind(setTemplateActiveAction),
      use: bind(applyTemplateAction),
      setSharing: bind(setPartSharingAction),
      // A page with nothing but the template on it, for the builder's frame (D127).
      previewStore: store.slug,
    },
    // A signature theme's own sections (D272), for pages and articles: what the theme designed its demo store's pages with.
    themeSections:
      (type === "page" || type === "article") && !variantOf
        ? { list: bind(storeThemeSectionsAction), place: bind(placeStoreThemeSectionAction) }
        : null,
    fields: {
      groups: fieldGroups,
      lookups,
      startFile: uploadsEnabled() ? startFieldFileUploadAction.bind(null, store.slug) : null,
    },
    siteCss: store.customCss,
    textStyles: { styles: await listTextStyles(store.id), save: bind(saveStoreTextStyleAction), remove: bind(deleteStoreTextStyleAction) },
    actions: {
      save: typed(saveStorePageAction),
      unpublish: typed(unpublishStorePageAction),
      remove: typed(deleteStorePageAction),
      duplicate: typed(duplicateStorePageAction),
      versions: { list: typed(storePageVersionsAction), read: typed(storePageVersionAction) },
      presence: typed(pagePresenceAction),
      motion: typed(planMotionAction),
      createTerm: typed(createStorePageTermAction),
      createPart: bind(createStorePartAction),
      updatePart: bind(updateStorePartAction),
      deletePart: bind(deleteStorePartAction),
      gridPreview: bind(storeGridPreviewAction),
      gridTerms: bind(storeGridTermsAction),
      linkTargets: bind(storeLinkTargetsAction),
      visibilityChoices: bind(storeVisibilityChoicesAction),
      installFont: bind(installStoreFontAction),
      saveThemeTab: bind(saveThemeTabAction),
      saveLibrary: bind(saveLibraryAction),
      saveSiteCss: bind(saveStoreCssAction),
      cssVersions: { list: bind(storeCssVersionsAction), read: bind(storeCssVersionAction) },
      translate: bind(translateStorePageAction),
      // A Christmas calendar (D928) sits on a page or an article of a store with its shop on.
      ...((type === "page" || type === "article") && !variantOf && featureOn(store, "shop") && { advent: { choices: bind(adventChoicesAction), prices: bind(adventPricesAction) } }),
    },
  };
}
