import type { AdminAreaMessages } from "@/lib/admin-text";
import type { PageNewer, PagePresence } from "@/lib/page-presence";
import type { DualChoice, DualKind } from "@/lib/dual-page";
import type { CssVersionActions } from "@/lib/css-versions";
import type { PageVersionItem } from "@/lib/page-versions";
import type { PreviewLinkAnswer, PreviewLinkItem } from "@/lib/preview-links";
import type { PickerList } from "@/lib/media-picker";
import type { CanvaField } from "@/lib/canva-paths";
import type { Breakpoints } from "@/lib/breakpoints";
import type { ColourSwatch } from "@/lib/colour";
import type { CSSProperties } from "react";
import type { FormState } from "./action-form";

import type { GridData } from "@/lib/content-grid";
import type { PagePass, PassInput } from "@/lib/content-lock";
import type { PageGiftItem } from "@/lib/page-gifts";
import type { PageIssue, ThemeSet } from "@/lib/page-a11y";
import type { FieldGroup, FieldLookups } from "@/lib/custom-fields";
import type { SiteFonts } from "@/lib/fonts-schema";
import type { PageType } from "@/lib/page-content";
import type { GridContentType } from "@/lib/content-types";
import type { MotionPlanResult } from "@/lib/motion-plan";
import type { TranslateResult } from "@/lib/page-translate-ai";
import type { DuplicateResult } from "@/lib/page-duplicate";
import type { PageLanguage } from "@/lib/page-translation";
import type { TemplateActions } from "@/lib/templates";
import type { PlanGroup } from "@/lib/store-plans";
import type { SectionResult, ThemeSectionsOffer } from "@/lib/theme-sections";
import type { ThemeStorePart } from "@/lib/theme-store-parts";
import type { VisibilityChoices } from "@/lib/visibility";
import type { Term, TermKind } from "@/lib/taxonomy";
import type { StandardMenus } from "@/lib/site-layout";
import type { StoreTheme, ThemeSettings } from "@/lib/theme";
import type { GridStore } from "@/server/content-grid";
import type { ShowroomRoomData } from "@/server/showroom-works";
import type { ItemLinkTargets } from "@/server/link-targets";
import type { PlanChoice } from "@/lib/plan-offer";
import type { ExtensionChoice } from "@/lib/extension-offer";
import type { BuilderForms } from "@/lib/form-records";
import type { MenuPreview } from "@/server/menus";
import type { EditablePage } from "@/server/pages";
import type { DeleteStyleResult, TextStyleResult } from "@/server/text-styles";
import type { TextStyle } from "@/lib/text-styles";
import type { SavedResult } from "@/server/saved-parts";
import type { TermsResult } from "@/server/taxonomy";
import type { AdventChoices, AdventPricesAnswer } from "@/server/advent-admin";
import type { SiteBoxMessages } from "@/lib/admin-messages/site-box.en";
import type { ShowroomSettingsMessages } from "@/lib/admin-messages/showroom-settings.en";
import type { ClaimChoices } from "@/server/claim-codes";

import type { StartFieldFile } from "./field-file-upload";
import type { Upload } from "./image-upload";
import type { PictureEditor, PictureMaker } from "./picture-maker";
import type { StartVideo } from "./video-upload";

/** A Christmas calendar's settings' actions (D928), bound to the store. */
export type AdventActions = {
  choices: (campaignIds: string[]) => Promise<AdventChoices>;
  prices: (start: string | null, asks: unknown) => Promise<AdventPricesAnswer>;
};

/** A site's text styles in the builder (D393): what it starts with, and the actions that save and delete one. */
export type TextStylesContext = {
  styles: TextStyle[];
  save: (payload: string) => Promise<TextStyleResult>;
  remove: (slug: string, confirmed: boolean) => Promise<DeleteStyleResult>;
};

export type PageSaveState =
  | { status: "saved"; page: EditablePage }
  /**
   * `code: "needs_confirmation"` (wave 1, 1e): publishing was held for blocking problems the owner has not acknowledged; `issues` lists them.
   * `code: "legal_page"` (D950): Unpublish was refused because the page is a legal page; `fix` is the admin screen where its place is changed.
   */
  | {
      status: "error";
      problems: string[];
      /** `code: "changed_elsewhere"` (D987): someone saved a newer version since the editor read the page; `newer` says who. */
      code?: "needs_confirmation" | "pay_page_block" | "legal_page" | "changed_elsewhere";
      issues?: PageIssue[];
      fix?: string;
      newer?: PageNewer;
    };

/**
 * A page's schedule as the editor shows it (D341, D340): the waiting one with its time in words and its way back, a way back that waits
 * after its publish ran, and the last leg that did not happen.
 */
export type ScheduleView = { waiting: { at: string; label: string; back: string | null } | null; going: string | null; failure: string | null };
/** Saves the editor's draft as Save draft does: true when it could (*Schedule* saves a changed draft first, D341). */
export type SaveDraft = () => Promise<boolean>;
/** A page's or theme's preview links (D340): the list, a new link good for some days, and revoking one. */
export type PreviewLinkActions = {
  list: (id: string) => Promise<PreviewLinkItem[]>;
  make: (id: string, days: number) => Promise<PreviewLinkAnswer>;
  revoke: (id: string, link: string) => Promise<PreviewLinkAnswer>;
};
export type ScheduleAnswer = { ok: true; view: ScheduleView; message: string } | { ok: false; problem: string };

/**
 * What the page editor and builder need from the pages' owner (D53):
 * Kaizen's own or a store's. The same editor serves both; only this
 * differs, filled in by each owner's routes with its server actions
 * (bound to the store, which each checks the editor belongs to).
 */
/** A component whose settings words an editor's words action answers on their own (`PageOwnerContext.panelWords`). */
export type LaterPart = "showroom" | "box";
/** What an editor's words action answers: the settings panel's words, or the words of the part it was asked for. */
export type LaterWordsAnswer = Partial<AdminAreaMessages> & { showroomSettings?: ShowroomSettingsMessages; siteBox?: SiteBoxMessages };

export type PageOwnerContext = {
  /** Null for Kaizen, else the store's id. */
  owner: string | null;
  /** The clock the builder's times are read on (versions, a version taken back): the store's zone, or `PLATFORM_TIME_ZONE` for Kaizena Flow's own (D812). */
  timeZone: string;
  /** A page, or an article in the blog (D57). */
  type: PageType;
  /** A new article's author: the signed-in person's name (D57). */
  defaultAuthor: string;
  /**
   * A store's article's blog and author record (D341): the store's blogs (its first first) and authors to choose from, and where they are
   * managed. Absent for pages and Kaizena Flow's articles.
   */
  blog?: { blogs: { id: string; title: string; address: string; main: boolean }[]; authors: { id: string; name: string }[]; manageHref: string } | null;
  /**
   * Publishing the draft at a set time, and putting the version before back at another (D341, D340): the store's time zone, and the
   * actions bound to the store and the kind of page. Absent where pages are not scheduled (product layouts, test versions, Kaizena Flow's
   * own pages).
   */
  schedule?: {
    zone: string;
    read: (id: string) => Promise<ScheduleView | null>;
    set: (id: string, day: string, time: string, back?: { day: string; time: string } | null) => Promise<ScheduleAnswer>;
    cancel: (id: string) => Promise<ScheduleAnswer>;
  } | null;
  /**
   * Links that open the draft without signing in (D340), for a store's pages and articles: listed, made and revoked through the actions
   * bound to the store and the kind of page. Absent elsewhere.
   */
  share?: PreviewLinkActions | null;
  /** Where the owner's pages are edited: `/admin/platform/pages` or `/admin/{store}/pages`. */
  adminBase: string;
  /**
   * What comes before a page's address on the site: "" for Kaizen's, `/s/{store}/{market}` for a store's,
   * or the full `https://{store}.{domain}/{market}` once it has its own host (P7); `/blog` after it for articles.
   */
  siteBase: string;
  /** The site's origin, for showing a page's full address; empty when `siteBase` is one. */
  origin: string;
  /** The languages the owner's pages are written in, the main one first (D55); Kaizen's are English only. */
  languages: PageLanguage[];
  /**
   * A store's countries (market codes, its own first, kept ones too), which a page or article may be limited to (D338); absent for
   * Kaizena Flow's own pages and a store with one country.
   */
  countries?: readonly string[];
  /**
   * Where a page or article may be locked (D974, `docs/locked-content.md`): absent for a layout, a header or a footer. `accountsOff`: the
   * store's customer accounts are off, so readers could not open a lock; `accountsHref` is where they are switched on. `pass`, on a store's
   * page or article while its shop is on (D981): the countries it keeps prices in, its main one first, and the action that reads and saves the
   * page's pass; absent on Kaizena Flow's own pages, which sell plans, not pages.
   */
  lock?: {
    accountsOff: boolean;
    accountsHref: string | null;
    pass?: PassContext;
    /** A store that sells to companies (its Business feature, D108): a members or paid page may open to a whole company (D993). */
    companies?: true;
    /** Gift links (D992): the page's links that open it to whoever follows them, listed, made and stopped; a page's or an article's, never a variant's. */
    gifts?: LockAction;
    /** The lock on the site and what it brought in over the last 30 days (D988), in the admin's words, for a published locked page. */
    result?: string;
  };
  /**
   * Whether the person may lock a page's layout (D986), and change a locked one: a store's `settings:write`, the platform's owners. Absent:
   * they may not, and a locked page opens in words and pictures only.
   */
  mayLockLayout?: boolean;
  /** The country the canvas draws the page as (the store's own, D338), named in the builder's bar; absent for Kaizena Flow's own pages. */
  viewCountry?: string;
  /** Addresses the owner's pages cannot take. */
  reserved: readonly string[];
  /** The owner's pages, for choosing a parent to nest a page under (`/projects/project-a`); only pages nest. */
  parents?: readonly { slug: string; title: string }[];
  /** The owner's content types (D326), for a grid of their entries. */
  contentTypes?: readonly GridContentType[];
  /** The owner's own description: the last fallback for a page without text. */
  defaultDescription: string;
  /** Lists the owner's media library for choosing a picture there instead of uploading one (D88); absent where an editor has none. */
  media?: PickerList;
  /** Uploads a picture; null where uploads are not set up. */
  upload: Upload | null;
  /**
   * Makes a picture by prompt in the site's look for any picture field (D283), where the site's AI has a picture model; absent or null
   * elsewhere (a theme's workspace, whose pictures are the theme's).
   */
  pictures?: PictureMaker | null;
  /** *Remove background* on any picture field (D413): the site's library edit route, where its AI has a model that edits pictures. */
  pictureEdit?: PictureEditor | null;
  /** *Edit in Canva* on any picture field (D898 C2): the site's Canva route and whether the person's Canva is connected; null without Canva. */
  canva?: CanvaField | null;
  /**
   * *Change with AI* (D351): the route a described change to the open page is sent to, where the site's AI has a text model and the page is a
   * page or an article; absent or null elsewhere. The answer is the page changed, unsaved, which the editor holds as one change.
   */
  aiChange?: { endpoint: string } | null;
  /**
   * Comments on the page (D975, `/api/page-comments`): the store's slug, or null for Kaizena Flow's own pages; absent where the team does
   * not comment (a sandbox, a theme's workspace).
   */
  comments?: { store: string | null } | null;
  /** The store's discounts with single-use codes, for a newsletter form's welcome code (D304 J3); absent on Kaizena Flow's own pages. */
  signupCodes?: { id: string; code: string }[];
  /**
   * The store's shared discount codes and the field's words, asked for when a button's *Discount* opens (D932, `ClaimCodesContext`); absent or
   * null where nothing can be claimed (Kaizena Flow's own pages, a store with its shop off).
   */
  claimChoices?: (() => Promise<ClaimChoices>) | null;
  /**
   * The words only the settings panel reads (`builderPanelTexts()`, `src/server/builder-panel-words.ts`), asked when the builder is idle after its
   * first paint or when the panel first opens (`LaterWords`); null where nothing answers, as in a unit test (the panel then reads English).
   * Asked with `"showroom"` it answers a showroom's settings words alone (D1047, `showroom-settings.{en,nb}.ts`), when those settings first
   * open: no editor carries them for a component few pages hold, and they are no server function of their own. An editor where a showroom
   * cannot be (a sandbox, a theme's workspace) answers the panel's words whatever it is asked. Asked with `"box"`, every editor answers the
   * boxed site's settings words alone (D1051, `site-box.{en,nb}.ts`), when the Theme tab's box or a page's layout first opens.
   */
  panelWords?: ((part?: LaterPart) => Promise<LaterWordsAnswer | null>) | null;
  /** The owner's forms (D705), for a `form` component, and where they are made; absent where an editor has none (a theme's workspace). */
  forms?: BuilderForms | null;
  /** Starts a row's background video upload from the browser; null where uploads are not set up. */
  startVideo: StartVideo | null;
  /** Stores whose products a content grid can show; empty on a store's pages, which show their own. */
  gridStores: GridStore[];
  /** The owner's own fonts, and the style that sets them, for the canvas (D59). */
  fonts: { site: SiteFonts; style: CSSProperties | undefined };
  /** The owner's menus (D85), for menu components, and those its standard header and footer show (new headers and footers start with them). */
  menus: MenuPreview[];
  standardMenus: StandardMenus;
  /** Where the owner's menus are edited. */
  menusHref: string;
  /** The owner's headers for a page's own (`PageContent.header`); pages only. */
  headers?: { choices: readonly { id: string; title: string; published: boolean }[] } | null;
  /**
   * The store's features as kept (D178): the builder offers only the parts of features that are on, and marks a part of one that is off
   * on the canvas. Absent for Kaizen's pages and a design profile's workspace (whose look serves any store), which offer every part.
   */
  features?: readonly string[];
  /**
   * The plans for the Plans component: Kaizena Flow's (D142) on its own pages and its own store's; a store's own plan products (D912) on
   * its pages while it sells subscriptions; null where the component is not offered.
   */
  plans: PlanChoice[] | null;
  /** The plans are the store's own (D912): only the Plans component is offered of the plan parts, and its button is the cart's. */
  ownPlans?: boolean;
  /**
   * A showroom (D1047) is offered: on a page or an article of a store with its shop on whose account has the Showroom extension, and on
   * Kaizena Flow's own pages and articles. Absent or false, the palette leaves it out and one already on the page says what opens it.
   */
  showroom?: boolean;
  /**
   * The Showroom's marker in the palette (D748 section 5, D1063): where a showroom would be offered but the account lacks the extension
   * and the catalogue offers it. Its line in the member's language, whether they may start the trial (the account's owner) and the press
   * that starts it. Absent or null: no marker.
   */
  showroomOffer?: ExtensionOffer | null;
  /**
   * The Christmas calendar is a paid extension (D1065) the store's account lacks: the palette leaves it out and offers its marker
   * (`adventOffer`) where the catalogue offers it. Absent or false: the calendar is offered as before (an account with it, Kaizena Flow's pages).
   */
  adventLocked?: boolean;
  adventOffer?: ExtensionOffer | null;
  /** The store's product categories holding plans (D914), for a Plans component that shows one category's; absent or empty offers no choice. */
  planGroups?: PlanGroup[];
  /** The extensions and bundles the Extensions component can switch off (D748 E8), where it is offered; absent elsewhere. */
  extensionChoices?: ExtensionChoice[] | null;
  /** Kaizena Flow's own store (D466), which serves Kaizena Flow's site (D484): its headers offer *Start your store* too. */
  house?: boolean;
  /**
   * The theme store's components the page may hold (D285): the list of themes on Kaizena Flow's own pages, and a theme's parts too on the
   * page chosen for a theme's page; absent or null on a store's pages and Kaizena Flow's articles, headers and footers.
   */
  themeStore?: { parts: readonly ThemeStorePart[] } | null;
  /** The owner's own CSS for every page of its site (D100), edited in the builder's CSS panel. */
  siteCss: string;
  /**
   * The site's text styles (D393, `docs/text-styles.md`): the library the builder's Styles tab edits and the *Style* menu applies, with its
   * saver and remover; absent or null where the page's owner keeps none (a theme's workspace).
   */
  textStyles?: TextStylesContext | null;
  /** The store's custom field groups (D118), for the builder's field components and the page's own fields; null for Kaizen, which has none yet. */
  fields: {
    groups: FieldGroup[];
    /** What the fields that point at products, pages, categories or tags choose from; empty when no field does. */
    lookups: FieldLookups;
    /** Starts a file's upload for a file field from the browser; null where uploads are not set up. */
    startFile: StartFieldFile | null;
  } | null;
  /** A store's theme for the canvas (D60): CSS for `[data-theme-canvas]` and its attributes; null for Kaizen. */
  theme: {
    css: string;
    attributes: Record<string, string>;
    /** Where its screen sizes start (D179), for the canvas's part rules. */
    breakpoints?: Breakpoints;
    /** The theme's settings, for the builder's Theme tab (D182), which edits the elements, content width and body background of a store's own theme. */
    settings?: ThemeSettings;
  } | null;
  /** Templates shared between stores and the marketplace (D125); null on Kaizen's own pages. */
  templates: TemplateActions | null;
  /**
   * The live theme's own sections (D272), offered on the Rows tab while a signature theme is live: listed when the builder opens and placed
   * as a template is (its pictures copied into the owner's library). Null where no page of this kind takes them (headers, footers, product
   * layouts, test versions).
   */
  themeSections?: { list: () => Promise<ThemeSectionsOffer>; place: (key: string) => Promise<SectionResult> } | null;
  /**
   * What the page checker needs to know (wave 1, 1e): the theme's colours, so text with no colour of its own is checked against its background,
   * and the page chosen for the checkout, which may not hold what the payment policy would break. Kaizen's own pages have no theme.
   */
  check: { theme: ThemeSet[]; checkoutPageId: string | null } | null;
  /** The colours colour fields offer as swatches (D180): the store theme's (`themeSwatches()`), Kaizen's own on its pages (`platformSwatches()`). */
  colours: ColourSwatch[];
  /** For a version made for an A/B test (D148): the kind of page it is a version of, so the builder offers what that kind holds; null otherwise. */
  variantOf: PageType | null;
  /** Where a store's A/B tests are made (D148), for the builder's "A/B test this"; null for Kaizen's pages and for anything but a store's page. */
  experimentsHref: string | null;
  /**
   * A design profile's workspace (D177): the builder saves drafts only, which are published with the profile from its own page, so it offers
   * no Publish, Unpublish, Duplicate, Delete or Save as template; `preview` is the profile's draft preview and `note` says where it is
   * published. Absent everywhere else.
   */
  draftOnly?: { preview: string; note: string };
  /**
   * Dual page (D412): where the site's editors are (`/admin/{store}` or `/admin/platform`), the kinds that can be opened beside this one
   * and created, and the documents of a kind to choose from. Absent where a second page is not offered (the staging set's copy, an A/B
   * test's version, a design profile's workspace, the theme store's pages).
   */
  dualPages?: { root: string; kinds: readonly DualKind[]; create: readonly DualKind[]; choices: (kind: DualKind) => Promise<DualChoice[]> } | null;
  /**
   * A page drawn at a place of its own rather than at its address (the theme store's pages, D285, edited from Themes): no Duplicate and no
   * Save as template, which would make a page of another kind, no address or categories of its own (it is shown at `address`), and *View*
   * opens the place (`view`; null: nowhere to open yet). Absent everywhere else.
   */
  place?: { view: string | null; address: string };
  /**
   * Where *View* opens a published page when its address is not where it can be seen: `{id}` stands for the page's id. The page builder's
   * sandbox (D457) opens its own preview of the published version, its store being private. Absent: the page's address on the site.
   */
  viewAt?: string;
  actions: {
    /** `acknowledged`: the checker's blocking problems the owner has seen and chose to publish with (issue ids), recorded in the audit log. */
    save: (id: string | null, payload: string, publish: boolean, acknowledged?: string[]) => Promise<PageSaveState>;
    unpublish: (id: string) => Promise<PageSaveState>;
    remove: (id: string) => Promise<{ problems: string[] } | void>;
    /**
     * Editing together (D987): the open editor's beat, every twenty seconds, with the newest version it read (null: it does not ask),
     * answered with the others on the page and a newer version; `leaving` when it closes. Absent where one person edits (the sandbox, a
     * theme's workspace).
     */
    presence?: (id: string, base: string | null, leaving: boolean) => Promise<PagePresence | null>;
    /** Makes a draft copy (D126): from what the editor holds (its JSON), or from the saved draft when none is given. */
    duplicate: (id: string, edited?: string) => Promise<DuplicateResult>;
    /**
     * A page's versions (D305): the list, newest first, and one version's content (its JSON) for the editor to hold as unsaved changes.
     * Absent where a page keeps none (a theme's workspace).
     */
    versions?: {
      list: (id: string) => Promise<PageVersionItem[]>;
      read: (id: string, version: string) => Promise<{ ok: true; content: string } | { ok: false; problem: string }>;
    };
    /** "Make my page cool" (D128): a motion plan for the rows the editor holds (their JSON); the editor applies it. */
    motion: (rowsJson: string) => Promise<MotionPlanResult>;
    createTerm: (input: { kind: TermKind; name: string; slug?: string; parentId?: string | null }) => Promise<TermsResult>;
    createPart: (input: unknown) => Promise<SavedResult>;
    updatePart: (id: string, input: unknown) => Promise<SavedResult>;
    deletePart: (id: string) => Promise<SavedResult>;
    /**
     * A grid's items as the site will show them, for the canvas. Asked with a showroom itself, a store's and Kaizena Flow's builders
     * answer its `room` too: its works as its room hangs them, for hanging them by hand from its settings (D1068).
     */
    gridPreview: (block: unknown, pageId: string | null) => Promise<(GridData & { room?: ShowroomRoomData }) | { problem: string }>;
    /** A store's product categories and tags, for a grid of its products. */
    gridTerms: (storeId: string) => Promise<Term[]>;
    /** What a custom grid item's link can point at (D155): the owner's pages, products, articles, categories and tags, by address. */
    linkTargets: () => Promise<ItemLinkTargets>;
    /**
     * What a part's conditions choose from (D179 phase 4): a store's groups, companies, products, categories, countries,
     * languages and currencies. Absent for Kaizen's pages (sign-in, language, time and address only) and a design profile's
     * workspace (whose ids would not reach a store).
     */
    visibilityChoices?: () => Promise<VisibilityChoices>;
    /** Saves what the builder's Theme tab holds (D182: the JSON of `ThemeTabValue`) on the store's theme; absent where the pages are not a store's own. */
    saveLibrary?: (payload: string) => Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }>;
    saveThemeTab?: (payload: string) => Promise<{ ok: true; theme: StoreTheme } | { ok: false; problems: string[] }>;
    /** Saves the owner's CSS for every page (D100); it is live at once. */
    saveSiteCss: (css: string) => Promise<{ ok: true } | { ok: false; problems: string[] }>;
    /** The site CSS's versions (D385), listed in the CSS panel and taken back into it as unsaved; absent where none are kept (a theme's workspace). */
    cssVersions?: CssVersionActions;
    /** Copies a Google Fonts family to Kaizen before a block uses it (D59). */
    installFont: (family: string) => Promise<{ ok: true } | { ok: false; problem: string }>;
    /** Translates texts with the owner's AI (D109); null where the owner has one language only (Kaizen's pages). */
    translate: ((request: unknown) => Promise<TranslateResult>) | null;
    /**
     * A Christmas calendar's settings (D928): the store's products to put behind its doors with each door's day price, and saving the day
     * prices as the store's campaigns. Absent where the calendar is not offered (Kaizena Flow's own pages, a theme's workspace).
     */
    advent?: AdventActions;
  };
};

/**
 * A page's lock in the builder (D981, D992): one server action (`pageLockAction`) reads and saves a paid page's pass, and lists, makes and
 * stops its gift links. A gift link's address is in the answer only when it is made.
 */
export type LockRequest = { read: string | null } | { save: PassInput } | { gifts: string } | { give: { page: string; days: number } } | { stop: { page: string; gift: string } };
export type LockAction = (request: LockRequest) => Promise<PageLockAnswer>;
export type PageLockAnswer =
  | { ok: true; pass: PagePass | null; ruled: string[]; canPrice: boolean }
  | { ok: true; gifts: PageGiftItem[]; url: string | null }
  | { ok: false; problem: string };

/** The page's pass in the builder (D981): the countries it is priced in (each with its currency), and its read and save. */
export type PassContext = {
  markets: { code: string; name: string; currency: string }[];
  action: LockAction;
};

/** An extension's marker where a part of it would be (D748 section 5): its line, whether the member may try it, and the press that does. */
export type ExtensionOffer = { pitch: string; owner: boolean; tryFree: (state: FormState, form: FormData) => Promise<FormState> };
