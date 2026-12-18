import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A cached read on `cacheLife("tagged")` lives a week (bloat review step 2.15, D1024): only a refresh of its tag brings a change to
 * the site sooner. So every module that writes a table behind such a read refreshes that read's tag itself (`refreshTag(...)`, which
 * works from an action, a job and the AI manager alike), or is listed in its family's `held` with the one line that says why it
 * need not: its callers refresh the tag, or it writes only what no week-long read reads. A family is the tables its reads name and
 * the refreshes that reach them; `commerce.stores` itself stays with `store-writers.scan.test.ts`. The lists only shrink: a listed
 * module that now refreshes or no longer writes fails until it is taken off, and a new writer is never listed to pass.
 *
 * Held per family when the scan began (16 December 2026): store 7, extension facts 3, pages 12, platform 10, terms 2, fields 1,
 * content 2, designs 2, chat 3, cookies 3, affiliates 2, and none in the other thirteen: 47 in all. The writers it found that neither refreshed
 * nor had a caller that did were made to refresh (billing.ts's plans, content-entries.ts, submission-content.ts's withdrawal). The same
 * day the designs family took the theme store's prices and photographs, and lost designTags() (a store's own tags): designs held 4, 49 in all,
 * and signature-themes.ts was made to refresh. The store address family (storeSlugOf, a day until then) came last, holding none.
 */

const ROOT = process.cwd();
/** Test support writes tables to arrange a case; nothing is cached there. */
const TEST_SUPPORT = /(fixture|test-support)\.ts$/;

type Family = {
  name: string;
  /** The week-long reads the family holds (`file#function`, as `use-cache.scan.test.ts` names them). */
  reads: string[];
  /** The tables those reads name, in their own statements and the helpers they call. */
  tables: string[];
  /** Writes the tables cannot name: a column of a table many write, or a database function. */
  writes?: RegExp;
  /** What counts as a refresh of the reads' tags, directly or through a helper that includes them. */
  refreshes: RegExp;
  /** Writers that need not refresh, each with why. */
  held: Record<string, string>;
};

/** The platform's settings columns its week-long reads name (navigation, look, SEO, header and footer); `${` is a column chosen in code. */
const settingsColumns = (columns: string, chosen = false) =>
  new RegExp(
    String.raw`\bupdate\s+commerce\.platform_settings\s+set\s+(${chosen ? String.raw`\$\{|` : ""}[^\x60]*?\b(${columns})\s*=)|\binsert\s+into\s+commerce\.platform_settings\s*\([^)]*\b(${columns})\b`,
    "i",
  );

const FAMILIES: Family[] = [
  {
    name: "store",
    reads: ["src/server/stores.ts#loadStore", "src/server/content-grid.ts#customWhere", "src/server/site-facts.ts#siteFacts", "src/server/experiments-read.ts#runningTests"],
    tables: ["markets", "store_currencies", "page_roles", "return_settings", "menus", "payment_providers", "stripe_accounts"],
    refreshes: /\bstoreTag\(|\bdesignTags\(|\brefreshStoreById\(|\brefreshFeatureTags\(/,
    held: {
      "src/server/connect.ts":
        "card_payments also comes by Stripe's account.updated webhook, whose route refreshes the store (api/stripe/connect/[mode]/accounts); its other saves run while a page renders",
      "src/server/demo-content.ts": "removeDemoContent()'s action, [store]/demo-actions.ts, refreshes the store",
      "src/server/express-checkout.ts": "writes wallet_domains alone, which getStore() does not read",
      "src/server/menus.ts": "its callers refresh: [store]/menus and staging actions, site-tools.ts, store-drafts.ts, shopify-copy.ts, admin-api-content.ts",
      "src/server/return-settings.ts": "settings/returns/actions.ts and translate/actions.ts refresh the store",
      "src/server/settings.ts": "setStripeProvider()'s action, (gated)/actions.ts, refreshes the store",
      "src/server/store-translate.ts": "applyTranslations()'s action, translate/actions.ts, refreshes the store",
    },
  },
  {
    name: "extension facts",
    // The chat widget, the consent facts and the running tests ask extension_on(): their life ends by the next date too (extensionLife()).
    // A showroom's facts (D1047) say whether the store's showrooms open, from the store's own facts, and end by their next date the same way.
    reads: [
      "src/server/stores.ts#loadStore",
      "src/server/chat-agent.ts#chatWidgetFor",
      "src/server/experiments-read.ts#runningTests",
      "src/server/showroom.ts#showroomFacts",
      "src/server/site-facts.ts#siteFacts",
    ],
    tables: ["store_billing", "organisation_extensions", "plan_extension_grants"],
    // An account is complimentary while a platform owner owns it (D1046): a write that may make someone an owner of the platform. Erasure
    // writes false alone, to an account it has refused to erase while it was one (`account-erasure.ts`).
    writes: /\bextensions_launched_at\s*=|\bplatform_admin\s*=\s*\$\{/,
    refreshes: /\brefreshExtensionFacts\(|\brefreshEveryStore\(/,
    held: {
      "src/server/plan-claim.ts": "writes a plan code's discount alone, which the facts do not read",
      "src/server/private-mode.ts": "writes trial_paused_at alone, which the facts do not read; it refreshes the store for private mode",
      "src/server/store-trial.ts": "writes a trial's end alone; the facts read a plan's status, not its trial",
    },
  },
  {
    name: "pages",
    reads: [
      "src/server/page-reads.ts#findPublishedPage",
      "src/server/page-reads.ts#publishedPageNames",
      "src/server/page-reads.ts#publishedPageById",
      "src/server/page-reads.ts#publishedPageIndex",
      "src/server/site-layouts.ts#siteLayoutFor",
      "src/server/site-layouts.ts#headerLayoutById",
      "src/server/page-modals.ts#usesRememberedModals",
      "src/server/blogs.ts#storeBlogs",
      "src/server/blogs.ts#storeAuthors",
      "src/server/blogs.ts#blogCategoryIds",
      "src/server/seo.ts#storeClosedToAi",
      "src/server/product-layouts.ts#productLayoutById",
      "src/server/content-site.ts#findEntryPage",
      "src/server/experiments-read.ts#siteVersionContent",
      "src/server/experiments-read.ts#runningTests",
      "src/server/site-facts.ts#siteFacts",
    ],
    // The library's alt texts and small copies are drawn into a page's pictures (`withPageAlts()`).
    tables: ["pages", "page_redirects", "blogs", "blog_authors", "media"],
    refreshes: /\bpagesTag\(|\bPAGES_TAG\b|\bpageTag\(|\bdesignTags\(|\btagsAfterPublish\(|\brefreshFeatureTags\(/,
    held: {
      "src/server/ai-picture-marks.ts": "writes ai_marked_at alone, which no page reads",
      "src/server/alt-texts.ts": "the dispatcher refreshes each owner's pages once its queue empties (cron/cart-reminders); the media actions refresh",
      "src/server/demo-content.ts": "removeDemoContent()'s action, [store]/demo-actions.ts, refreshes the pages",
      "src/server/global-parts.ts": "spreadGlobals() runs inside savePage() and updateSavedPart(), whose callers refresh the pages",
      "src/server/home-takes.ts": "[store]/pages/home-actions.ts refreshes the pages",
      "src/server/media-compress.ts": "replacePicture() and replaceVideo()'s actions, media/actions.ts, refresh the pages",
      "src/server/media-library.ts": "a new file reaches a page only through a publish; media/actions.ts refreshes after an edit or a delete",
      "src/server/page-ai.ts": "writes a page's draft alone, which the site never reads",
      "src/server/replicate.ts": "writes a page's draft alone, which the site never reads",
      "src/server/store-copy-media.ts": "copyStoreMedia()'s caller, store-copy.ts, refreshes the copy's pages",
      "src/server/submission-content.ts": "writes the pages of a starter store it has just made, which nothing has read yet",
      "src/server/theme-detach.ts": "settings/design/actions.ts refreshes the store's design tags",
    },
  },
  {
    name: "platform",
    reads: ["src/server/platform-navigation.ts#loadSettings", "src/server/seo.ts#getPlatformSeo", "src/server/platform-roles.ts#getPlatformPageRoles", "src/server/site-layouts.ts#siteLayoutFor"],
    // Kaizena Flow's menus are rows of commerce.menus with no store.
    tables: ["platform_page_roles", "menus"],
    writes: settingsColumns("navigation|business|tracking|fonts|custom_css|theme|locales|header_menu_id|footer_menu_id|seo|header_id|footer_id", true),
    refreshes: /PLATFORM_NAVIGATION_TAG|PLATFORM_SEO_TAG|PAGES_TAG|refreshBuyPlatform\(/,
    held: {
      "src/server/content-packs.ts": "writes the menus of a demo store, never Kaizena Flow's",
      "src/server/demo-content.ts": "writes a store's menus, never Kaizena Flow's",
      "src/server/fonts.ts": "saveSiteFonts()'s platform action, platform/fonts/actions.ts, refreshes the navigation",
      "src/server/menus.ts": "Kaizena Flow's menus are saved by platform/menus/actions.ts and site-tools.ts, which refresh the navigation",
      "src/server/platform-roles.ts": "platform/pages/actions.ts and site-tools.ts refresh the platform's pages",
      "src/server/site-cookies.ts": "saveTracking()'s platform action, platform/cookies/actions.ts, refreshes the navigation",
      "src/server/site-css.ts": "saveSiteCss()'s platform callers, platform/pages/actions.ts and page-css-edit.ts, refresh the navigation",
      "src/server/site-layouts.ts": "chooseSiteLayout()'s platform callers, platform/pages/actions.ts and site-tools.ts, refresh the platform's pages",
      "src/server/store-translate.ts": "writes a store's menus, never Kaizena Flow's",
      "src/server/themes.ts": "platform/pages/actions.ts and platform-theme-installs.ts refresh the navigation",
    },
  },
  {
    name: "terms",
    reads: ["src/server/taxonomy.ts#siteTerms"],
    tables: ["terms"],
    refreshes: /\btermsTag\(/,
    held: {
      "src/server/demo-content.ts": "removeDemoContent()'s action, [store]/demo-actions.ts, refreshes the terms",
      "src/server/store-copy-media.ts": "copyStoreMedia()'s caller, store-copy.ts, refreshes the copy's terms",
    },
  },
  {
    name: "fields",
    reads: ["src/server/custom-fields.ts#activeFieldGroups", "src/server/custom-fields.ts#allActiveFieldGroups"],
    tables: ["field_groups"],
    refreshes: /\bfieldsTag\(/,
    held: { "src/server/field-translate.ts": "runs inside applyTranslations(), whose action, translate/actions.ts, refreshes the fields" },
  },
  {
    name: "content",
    reads: [
      "src/server/content-site.ts#gridEntries",
      "src/server/content-site.ts#findEntryPage",
      "src/server/content-site.ts#listIndexedEntries",
    ],
    tables: ["content_types", "content_entries"],
    refreshes: /\bcontentTag\(/,
    held: {
      "src/server/content-refs.ts": "runs inside the deletes of content-entries.ts and content-types.ts, which refresh",
      "src/server/content-types.ts": "its callers refresh: the store's and the platform's content/actions.ts, and content-tools.ts",
    },
  },
  { name: "text styles", reads: ["src/server/text-styles.ts#textStylesFor"], tables: ["text_styles"], refreshes: /\btextStylesTag\(/, held: {} },
  { name: "languages", reads: ["src/server/languages.ts#enabledLanguages"], tables: ["platform_languages"], refreshes: /\bLANGUAGES_TAG\b/, held: {} },
  {
    name: "designs",
    reads: [
      "src/server/design-presets.ts#designChoices",
      "src/server/design-presets.ts#publicDesignPreview",
      "src/server/theme-store.ts#themeStoreCards",
      "src/server/theme-store.ts#themePreviewNeighbours",
      "src/server/theme-store.ts#themeStorePage",
      "src/server/store-starters.ts#starterCards",
    ],
    // The cards' prices and photographs too (themePrices(), themeShotsFor()). designTags() is a store's own tags, not these.
    tables: ["design_presets", "design_preset_versions", "design_variations", "store_starters", "store_theme_installs", "theme_prices", "theme_shots"],
    refreshes: /\bDESIGNS_TAG\b|\bSTARTERS_TAG\b/,
    held: {
      "src/server/content-packs.ts": "the cron writes its picture queue, which no card reads; demo-stores/actions.ts refreshes the starters",
      "src/server/design-variations.ts": "drafts a theme's presets; Publish copies them into the version and refreshes (publishDesign())",
      "src/server/theme-installs.ts": "an install changes only the count of stores on a theme's page, which may lag a week; its callers refresh the store (designTags())",
      "src/server/theme-shots.ts":
        "the job's route refreshes the theme store when a look is photographed (api/cron/theme-shots); a look set aside keeps its pictures a week (KEEP_SUPERSEDED)",
    },
  },
  {
    name: "chat",
    reads: ["src/server/chat-agent.ts#getChatAgent", "src/server/chat-agent.ts#chatWidgetFor", "src/server/site-facts.ts#siteFacts", "src/server/docs-guide-settings.ts#getDocsGuide", "src/server/docs-guide-settings.ts#docsGuideProfile"],
    tables: ["chat_agents", "support_settings"],
    refreshes: /\bchatTag\(|\bDOCS_GUIDE_TAG\b/,
    held: {
      "src/server/support-inbound.ts": "writes the desk's inbound address key alone, which no site read reads",
      "src/server/support-settings.ts": "the store's and the platform's support/settings/actions.ts refresh the chat",
      "src/server/support.ts": "inserts a desk's row of defaults, which reads as no row does",
    },
  },
  { name: "AI", reads: ["src/server/docs-guide-settings.ts#docsGuideProfile", "src/server/chat-agent.ts#chatWidgetFor"], tables: ["ai_providers"], refreshes: /\baiTag\(|\bAI_TAG\b/, held: {} },
  { name: "recommendations", reads: ["src/server/recommend-settings.ts#getRecommendSettings", "src/server/site-facts.ts#siteFacts"], tables: ["recommendation_settings"], refreshes: /\brecommendTag\(/, held: {} },
  { name: "experiments", reads: ["src/server/experiments-read.ts#siteVersionContent", "src/server/experiments-read.ts#runningTests", "src/server/site-facts.ts#siteFacts"], tables: ["experiments", "experiment_variants"], refreshes: /\bexperimentsTag\(/, held: {} },
  {
    name: "cookies",
    // Both branches: a store's also ends by its A/B tests' extension's next date (extensionLife()).
    reads: ["src/server/site-facts.ts#siteFacts"],
    tables: ["cookie_scans", "cookie_notes", "page_gifts"],
    refreshes: /\bcookiesTag\(|\brefreshFeatureTags\(/,
    held: {
      "src/server/cookie-scan-runner.ts": "runScan()'s route, cron/cookie-scan, refreshes the site's cookies",
      "src/server/cookie-scans.ts": "the store's and the platform's settings/cookies actions and cron/cookie-scan refresh the cookies",
      "src/server/site-cookies.ts": "saveCookieNote()'s actions, the store's and the platform's cookies/actions.ts, refresh the cookies",
    },
  },
  { name: "comments", reads: ["src/server/blog-comments.ts#approvedComments"], tables: ["blog_comments"], refreshes: /\bcommentsTag\(/, held: {} },
  {
    name: "affiliates",
    reads: ["src/server/affiliates.ts#affiliateSite", "src/server/site-facts.ts#siteFacts"],
    tables: ["affiliate_settings", "creator_settings", "bonus_settings"],
    refreshes: /\baffiliateTag\(|\brefreshFeatureTags\(/,
    held: {
      "src/server/bonus.ts": "saveBonusSettings()'s callers, bonus/actions.ts and owner-tools.ts, refresh the referral program",
      "src/server/creators.ts": "saveCreatorSettings()'s action, creators/actions.ts, refreshes the referral program",
    },
  },
  { name: "referrals", reads: ["src/server/referrals.ts#referralPublicSettings"], tables: ["referral_settings"], refreshes: /\bREFERRALS_TAG\b/, held: {} },
  { name: "sign-up", reads: ["src/server/self-signup.ts#selfServeShown"], tables: [], writes: settingsColumns("self_serve_signup"), refreshes: /\bSIGNUP_TAG\b/, held: {} },
  {
    name: "site store",
    reads: ["src/server/site-store.ts#siteStoreCached"],
    tables: [],
    writes: /\bsite_from_store\s*=|\bset_site_from_store\(/,
    refreshes: /\bSITE_STORE_TAG\b/,
    held: {},
  },
  // No code marks a template today (a migration does); a writer that does must refresh it.
  // A store's address changes only when a sandbox is kept (`commerce.adopt_sandbox()`); its caller marks the store's id tag stale.
  {
    name: "store address",
    reads: ["src/server/stores.ts#storeSlugOf"],
    tables: [],
    writes: /\badopt_sandbox\(|\bupdate\s+commerce\.stores\s+set\s+slug\b/i,
    refreshes: /\bstoreIdTag\(/,
    held: {},
  },
  { name: "template", reads: ["src/server/stores.ts#templateStoreSlug"], tables: [], writes: /\bis_template\s*=\s*(true|false|\$)/i, refreshes: /\bTEMPLATE_TAG\b/, held: {} },
  { name: "forms", reads: ["src/server/form-site.ts#siteForm"], tables: ["forms"], refreshes: /\bformsTag\(/, held: {} },
  { name: "product settings", reads: ["src/server/product-settings.ts#productSettingsCached"], tables: ["product_settings"], refreshes: /\bproductSettingsTag\(/, held: {} },
  {
    name: "extension upsell",
    reads: ["src/server/public-extensions.ts#publicUpsellPercent"],
    tables: [],
    writes: settingsColumns("extension_upsell_percent"),
    refreshes: /\bEXTENSIONS_TAG\b/,
    held: {},
  },
];

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const files = ["src/server", "src/app", "src/lib", "src/components"]
  .flatMap(sources)
  .map((path) => relative(ROOT, join(ROOT, path)))
  .filter((path) => !TEST_SUPPORT.test(path))
  .sort();

const writesOf = (family: Family) =>
  new RegExp(
    [
      ...(family.tables.length > 0 ? [String.raw`\b(insert\s+into|update|delete\s+from)\s+commerce\.(${family.tables.join("|")})\b`] : []),
      ...(family.writes ? [family.writes.source] : []),
    ].join("|"),
    "i",
  );
const writersOf = (family: Family) => files.filter((path) => writesOf(family).test(read(path)));

const CACHED_READS = JSON.parse(read("src/server/use-cache.baseline.json")) as Record<string, { life: string | null }>;

describe("the families of week-long reads", () => {
  it("name cached reads that exist", () => {
    const missing = FAMILIES.flatMap((family) => family.reads.filter((name) => !(name in CACHED_READS)).map((name) => `${family.name}: ${name}`));
    expect(missing).toEqual([]);
  });

  it("hold every read that lives a week", () => {
    const held = new Set(FAMILIES.flatMap((family) => family.reads));
    const weekLong = Object.entries(CACHED_READS)
      .filter(([, { life }]) => life?.includes('"tagged"'))
      .map(([name]) => name);
    expect(
      weekLong.filter((name) => !held.has(name)),
      'a read on cacheLife("tagged") whose tables no family holds: add its tables and refreshes to a family, or keep it on "hours"',
    ).toEqual([]);
  });

  it("hold only reads that live a week", () => {
    const short = FAMILIES.flatMap((family) => family.reads.filter((name) => !CACHED_READS[name]?.life?.includes('"tagged"')).map((name) => `${family.name}: ${name}`));
    expect(short, 'a family names a read that is not on cacheLife("tagged"): move it, or take it off the family').toEqual([]);
  });

  it("find the writers", () => {
    expect(FAMILIES.reduce((sum, family) => sum + writersOf(family).length, 0)).toBeGreaterThan(50);
  });
});

describe.each(FAMILIES.map((family) => [family.name, family] as const))("the %s family's writers refresh its tags", (_, family) => {
  const writers = writersOf(family);

  it.each(writers)("%s refreshes or is held", (path) => {
    if (path in family.held) return;
    expect(family.refreshes.test(read(path)), `${path} writes ${family.name}'s tables without refreshing ${family.refreshes}`).toBe(true);
  });

  it("holds only writers that still do not refresh", () => {
    for (const path of Object.keys(family.held)) {
      expect(writers, `${path} no longer writes ${family.name}'s tables: take it off the list`).toContain(path);
      expect(family.refreshes.test(read(path)), `${path} refreshes ${family.name}'s tags itself now: take it off the list`).toBe(false);
    }
  });
});
