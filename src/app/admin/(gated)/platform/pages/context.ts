import { pickPlatformMediaAction } from "../media/actions";
import { headerChoices, listMenuPages, platformMayLockLayout } from "@/server/pages";
import { getAccount } from "@/server/auth";
import "server-only";

import { themeSwatches } from "@/lib/colour";
import { breakpointsOf } from "@/lib/breakpoints";
import { themeSetsOf } from "@/lib/page-a11y";
import { themeAttributes, themeCss } from "@/lib/theme";
import type { PageOwnerContext } from "@/components/admin/page-context";
import { PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { PAGE_TYPE_COPY } from "@/components/admin/page-type-copy";
import { reservedPageSlugs, type PageType } from "@/lib/page-content";
import { pageLanguages } from "@/lib/page-translation";
import { PLATFORM_PAGE_LOCALES } from "@/lib/platform-lang";
import { siteUrl } from "@/lib/site";
import { listGridStores } from "@/server/content-grid";
import { listContentTypes } from "@/server/content-types";
import { siteFontStyle } from "@/server/fonts";
import { uploadsEnabled } from "@/server/media";
import { canMakePictures } from "@/server/picture-maker";
import { canEditPictures } from "@/server/picture-editor";
import { canvaForField } from "@/server/canva";
import { canChangePages } from "@/server/page-change-ai";
import { platformMenuPreviews } from "@/server/menus";
import { getPlatformChrome, getPlatformFonts } from "@/server/platform-navigation";
import { PLATFORM_DEFAULTS } from "@/server/seo";

import { startPlatformVideoUploadAction, uploadPlatformImageAction } from "../upload-actions";
import { installPlatformFontAction } from "../fonts/actions";
import {
  createPageTermAction,
  createSavedPartAction,
  deletePageAction,
  deleteSavedPartAction,
  savePlatformCssAction,
  savePlatformLibraryAction,
  savePlatformThemeTabAction,
  gridPreviewAction,
  gridTermsAction,
  kaizenTemplateFixedAction,
  kaizenTemplatesListAction,
  applyKaizenTemplateAction,
  placePlatformThemeSectionAction,
  platformLinkTargetsAction,
  platformThemeSectionsAction,
  savePageAction,
  unpublishPageAction,
  updateSavedPartAction,
  translatePlatformPageAction,
  platformDualChoicesAction,
} from "./actions";
import { CREATE_KINDS } from "@/lib/dual-page";
import { duplicatePageAction } from "./duplicate-action";
import { pagePresenceAction } from "@/app/admin/(gated)/page-presence-actions";
import { pageLockAction } from "@/app/admin/(gated)/page-lock-actions";
import { platformCssVersionAction, platformCssVersionsAction, platformPageVersionAction, platformPageVersionsAction } from "./version-actions";
import { planChoices } from "@/lib/plan-offer";
import { extensionChoices } from "@/lib/extension-offer";
import { getPublicExtensions } from "@/server/public-extensions";
import { getPublicPlans } from "@/server/public-plans";

import { platformClaimChoicesAction } from "./claim-action";
import { platformPanelWordsAction } from "./panel-words-action";
import { planMotionAction } from "./motion-action";
import { deletePlatformTextStyleAction, savePlatformTextStyleAction } from "./text-style-actions";
import { listTextStyles } from "@/server/text-styles";
import { builderForms } from "@/server/forms-admin";

/** The page editor's context for Kaizen's own pages (D42, D53) or articles (D57); `author` starts a new article. */
export async function platformPageContext(type: PageType = "page", author = ""): Promise<PageOwnerContext> {
  const copy = PAGE_TYPE_COPY[type];
  const [gridStores, fonts, menus, chrome, plans] = await Promise.all([listGridStores(), getPlatformFonts(), platformMenuPreviews(), getPlatformChrome(), getPublicPlans()]);
  return {
    owner: null,
    timeZone: PLATFORM_TIME_ZONE,
    type,
    defaultAuthor: author,
    adminBase: `/admin/platform/${copy.segment}`,
    // A second document beside this one (D412): Kaizena Flow's pages, articles, header and footer.
    dualPages: type === "variant" ? null : { root: "/admin/platform", kinds: CREATE_KINDS.kaizen, create: CREATE_KINDS.kaizen, choices: platformDualChoicesAction },
    siteBase: copy.sitePrefix,
    origin: siteUrl(),
    // English and then the site's other languages (D312 P4): the builder's translate mode writes their texts over the page.
    languages: pageLanguages(PLATFORM_PAGE_LOCALES),
    // Kaizena Flow's own pages and articles may be locked (D974): readers sign in to its own store (D467), whose accounts stay on.
    // Gift links (D992) through the store's lock action, bound to no store: the platform's website area.
    ...((type === "page" || type === "article") && { lock: { accountsOff: false, accountsHref: null, gifts: pageLockAction.bind(null, null, type) } }),
    // The platform's owners lock a page's layout, and change a locked one (D986).
    mayLockLayout: platformMayLockLayout(await getAccount()),
    reserved: reservedPageSlugs(null, type),
    // The pages a new or edited page can be nested under (`/projects/project-a`).
    parents: (await listMenuPages(null, "page")).map(({ slug, title }) => ({ slug, title })),
    defaultDescription: PLATFORM_DEFAULTS.description,
    upload: uploadsEnabled() ? uploadPlatformImageAction : null,
    media: pickPlatformMediaAction,
    // Pictures made by prompt in Kaizena Flow's own look (D283), while its AI has a picture model.
    pictures: (await canMakePictures(null)) ? { endpoint: "/admin/platform/media/make" } : null,
    // Remove background on picture fields (D413), while Kaizena Flow's AI has a model that edits pictures.
    pictureEdit: (await canEditPictures(null)) ? { endpoint: "/admin/platform/media/edit" } : null,
    // *Edit in Canva* on picture fields (D898 C2), through Kaizena Flow's library's Canva route.
    canva: await canvaForField("/admin/platform/media/canva", null, "website:write"),
    aiChange: (type === "page" || type === "article") && (await canChangePages(null)) ? { endpoint: "/admin/platform/pages/change" } : null,
    comments: { store: null },
    startVideo: uploadsEnabled() ? startPlatformVideoUploadAction : null,
    // Kaizena Flow's own forms (D705), for a form component.
    forms: await builderForms(null, "en", "/admin/platform/forms"),
    gridStores,
    fonts: { site: fonts, style: siteFontStyle(fonts) },
    menus,
    standardMenus: { header: chrome.headerMenuId, footer: chrome.footerMenuId },
    menusHref: "/admin/platform/menus",
    // A page's own header (21 November 2026): Kaizena Flow's headers, on pages only.
    headers: type === "page" ? { choices: await headerChoices(null) } : null,
    plans: planChoices(plans),
    // A showroom (D1047) on Kaizena Flow's own pages and articles hangs a chosen store's products, as a product grid there shows them.
    showroom: type === "page" || type === "article",
    // A button's *Discount* (D934): one of Kaizena Flow's plan codes, claimed at sign-up.
    claimChoices: platformClaimChoicesAction,
    panelWords: platformPanelWordsAction,
    extensionChoices: extensionChoices(await getPublicExtensions()),
    // Kaizena Flow's own content types (D326 H4), whose published entries a grid can list.
    contentTypes: (await listContentTypes(null)).map(({ key, name, fields }) => ({ key, name, fields })),
    // The list of themes on any of Kaizena Flow's pages (D285); a theme's parts only on the page edited as a theme's page (from Themes).
    themeStore: type === "page" ? { parts: ["list"] } : null,
    // Kaizen's own theme (D235), as a store's is given: its Theme tab, its saved colours, and the theme under every part.
    theme: {
      css: themeCss(chrome.theme.settings, "[data-theme-canvas]"),
      attributes: themeAttributes(chrome.theme.settings),
      breakpoints: breakpointsOf(chrome.theme.settings),
      settings: chrome.theme.settings,
    },
    // Kaizen's own templates (D236): its saved parts, page layouts among them, always on; previewed in Kaizen's look.
    templates: {
      list: kaizenTemplatesListAction,
      setActive: kaizenTemplateFixedAction,
      use: applyKaizenTemplateAction,
      setSharing: kaizenTemplateFixedAction,
      previewStore: null,
    },
    // The live theme's own sections (D272), as in a store's builder, for Kaizena Flow's pages and articles.
    themeSections: type === "page" || type === "article" ? { list: platformThemeSectionsAction, place: placePlatformThemeSectionAction } : null,
    // The page checker reads contrast against Kaizen's colours (wave 1, 1e); Kaizen has no checkout page.
    check: { theme: themeSetsOf(chrome.theme.settings), checkoutPageId: null },
    colours: themeSwatches(chrome.theme.settings),
    variantOf: null,
    experimentsHref: null,
    fields: null,
    siteCss: chrome.customCss,
    textStyles: { styles: await listTextStyles(null), save: savePlatformTextStyleAction, remove: deletePlatformTextStyleAction },
    actions: {
      save: savePageAction.bind(null, type),
      unpublish: unpublishPageAction.bind(null, type),
      remove: deletePageAction.bind(null, type),
      duplicate: duplicatePageAction.bind(null, type),
      versions: { list: platformPageVersionsAction.bind(null, type), read: platformPageVersionAction.bind(null, type) },
      presence: pagePresenceAction.bind(null, null, type),
      motion: planMotionAction.bind(null, type),
      createTerm: createPageTermAction.bind(null, type),
      createPart: createSavedPartAction,
      updatePart: updateSavedPartAction,
      deletePart: deleteSavedPartAction,
      gridPreview: gridPreviewAction,
      gridTerms: gridTermsAction,
      linkTargets: platformLinkTargetsAction,
      installFont: installPlatformFontAction,
      saveSiteCss: savePlatformCssAction,
      cssVersions: { list: platformCssVersionsAction, read: platformCssVersionAction },
      saveThemeTab: savePlatformThemeTabAction,
      saveLibrary: savePlatformLibraryAction,
      translate: translatePlatformPageAction,
    },
  };
}
