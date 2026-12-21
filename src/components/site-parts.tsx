import { PolicyLink } from "./policy-link";
import { Suspense, type ReactNode } from "react";

import { accountsShown } from "@/lib/customer-accounts";
import { t } from "@/lib/i18n";
import type { Market } from "@/lib/markets";
import { motionNeeds } from "@/lib/motion-attrs";
import { headerStageGradients, headerStageLook } from "@/lib/header-stages";
import { rowShows, type HeaderOverlay, type MenuDrawer, type PageBlock, type PageContent, type SiteBlock } from "@/lib/page-content";
import { drawerHasBackground } from "@/lib/drawer-background";
import { menuLookAttrs } from "@/lib/menu-drawer";
import { surfaceClass } from "@/lib/background-surface";
import { flowRows } from "@/lib/page-modal";
import { localizePage } from "@/lib/page-translation";
import { languageSwitchStyle } from "@/lib/part-css";
import { partFeatureOn } from "@/lib/part-features";
import { marketPath, marketHome } from "@/lib/paths";
import { siteBlocks } from "@/lib/site-layout";
import { themeLayersOf } from "@/lib/section-styles";
import type { GridPlace } from "@/server/content-grid";
import { bindStoreFields } from "@/server/field-binding";
import type { PlatformChrome } from "@/server/platform-navigation";
import type { SiteLayout } from "@/server/site-layouts";
import type { Store } from "@/server/stores";

import { ReportContentLink } from "./report-content-link";
import { LanguageSwitch, SearchBox } from "./lazy/blocks";
import { BuyerSwitch } from "./buyer";
import { StoreColorSwitch } from "./store-color-switch";
import { CartLink } from "./cart-link-live";
import { Icon } from "./icons";
import { ArticleStyles, PageRowView } from "./page-article";
import { GradientLayer } from "./page-parts";
import { DrawerBackground } from "./drawer-background";
import { MotionSheet, MotionSupport } from "./motion-support";
import { builtIn, Brand as KaizenBrand, legalPages } from "./platform-layout";
import { PLATFORM_LANG_FACTS, langOfLocale, pageLocaleOf, platformPath, type PlatformLang } from "@/lib/platform-lang";
import { platformText } from "@/lib/platform-text";
import { linksIn } from "@/lib/platform-links";
import { HidingHeader } from "./store-chrome";
import { HEADER_BACKGROUND, Brand as StoreBrand, LanguageSwitcher, LocaleChoice, MarketChoice, WithdrawalLink, hasLanguageChoice, hasViewChoices } from "./store-layout";
import { WishlistCount } from "./wishlist-heart";

/**
 * The site's header and footer built in the page builder (D80): rows of
 * components, among them the site's own parts (logo, menus, search,
 * account, wishlist, cart, countries, buyer switch, sign-up, business
 * details, cookies link), drawn here with the store and its country or
 * with Kaizen's settings. A part with nothing to show draws nothing.
 */

/** Where a header or footer is drawn: a store's, in one of its countries, or Kaizen's. */
export type SiteContext =
  /** `withdrawal`: whether the withdrawal link is drawn (D178 step 5: with the online shop off, only while after-sale is open); drawn unless false. */
  | { kind: "store"; store: Store; market: Market; place: "header" | "footer"; withdrawal?: boolean }
  | { kind: "kaizen"; chrome: PlatformChrome; place: "header" | "footer"; lang?: PlatformLang };

const ICON_LINK = "flex size-11 items-center justify-center rounded-full hover:bg-current/5";
/** Links side by side with room between them, onto more lines where they do not fit. */
const LINK_ROW = "flex flex-wrap items-center gap-x-4 gap-y-1";
const COLUMN_LINK = "inline-flex min-h-10 items-center hover:underline";

/** Whether a part has anything to show here: its owner's, with links or countries to show. */
export function sitePartShows(block: SiteBlock, ctx: SiteContext): boolean {
  if (ctx.kind === "kaizen") {
    if (["search", "wishlist", "cart", "markets", "buyerSwitch", "colorMode"].includes(block.part)) return false;
    // The site's languages (D312), while it offers more than one.
    if (block.part === "languages") return ctx.chrome.langs.length > 1;
    return true;
  }
  const { store } = ctx;
  // A part of a store feature that is off draws nothing (D178): the business or private switch with Sell to businesses off.
  if (!partFeatureOn(block, store)) return false;
  switch (block.part) {
    case "signUp":
      // Kaizena Flow's *Start your store*: only on Kaizena Flow's own store, which serves its site (D484).
      return store.house;
    case "languages":
      // The language switcher (D479): while a visitor here has more than one language to choose.
      return hasLanguageChoice(store, ctx.market);
    case "account":
      // No sign-in or account while the store has customer accounts off (D365).
      return accountsShown(store);
    case "markets":
      // Countries, languages or currencies (D109): whichever have more than one choice here (D178: with one country, the languages and currencies still).
      return store.markets.length > 1 || hasViewChoices(store, ctx.market);
    case "buyerSwitch":
      return store.audience === "both";
    case "colorMode":
      // Only while the store lets visitors choose (D99).
      return store.theme.settings.visitorSwitch;
    case "withdrawal":
      // With the online shop off (D178 step 5), only while an order can still be withdrawn from or returned.
      return ctx.withdrawal !== false;
    default:
      return true;
  }
}

/** One site part, drawn with the site; hiding it on phones is its wrapper's (`blockBox`). */
export function SitePartView({ block, ctx }: { block: SiteBlock; ctx: SiteContext }): ReactNode {
  if (!sitePartShows(block, ctx)) return null;
  return ctx.kind === "store" ? <StorePart block={block} ctx={ctx} /> : <KaizenPart block={block} ctx={ctx} />;
}

/**
 * The phone menu button: the slide-out menu opens on any `data-open-menu` button, in the look this one asks for (`menuLookAttrs()`:
 * its kind and edge). A drawer with a background of its own carries it here, hidden, for the menu to draw behind its links as it opens
 * (`data-menu-look`); its pictures are not loaded until then.
 */
function MenuButton({ label, block }: { label: string; block: SiteBlock }) {
  const drawer = block.drawer;
  const look = drawerHasBackground(drawer) ? `menu-look-${block.id}` : undefined;
  return (
    <>
      <button
        type="button"
        data-open-menu
        {...menuLookAttrs(drawer)}
        {...(look && { "data-menu-look": look })}
        {...(drawer?.menuId && { "data-menu-nav": drawer.menuId })}
        aria-haspopup="dialog"
        aria-controls="store-menu"
        className="flex size-11 items-center justify-center rounded-full kzb-md-hidden"
      >
        <Icon name="menu" />
        <span className="sr-only">{label}</span>
      </button>
      {look && drawer && <DrawerLook id={look} drawer={drawer} />}
    </>
  );
}

/** A drawer's own background, ready for the menu to copy behind its links as it opens (`DrawerBackground`). */
function DrawerLook({ id, drawer }: { id: string; drawer: MenuDrawer }) {
  return (
    <div hidden id={id} data-menu-surface={surfaceClass(drawer) ?? ""} {...(drawer.backdropBlur && { "data-menu-blur": String(drawer.backdropBlur) })}>
      <DrawerBackground drawer={drawer} />
    </div>
  );
}

const logoHeight = (block: SiteBlock) => block.height;

function StorePart({ block, ctx }: { block: SiteBlock; ctx: Extract<SiteContext, { kind: "store" }> }) {
  const { store, market, place } = ctx;
  const m = t(market.lang);
  const base = marketPath(store.slug, market.slug);
  const column = block.direction === "column";
  switch (block.part) {
    case "logo":
      return <StoreBrand store={store} market={market} size={place} height={logoHeight(block)} animation={block.animation} />;
    case "menuButton":
      return <MenuButton label={m.openMenu} block={block} />;
    case "search": {
      const icon = (
        <PolicyLink policy="intent" href={`${base}/search`} className={block.searchField ? `${ICON_LINK} kzb-md-hidden` : ICON_LINK}>
          <Icon name="search" />
          <span className="sr-only">{m.search.title}</span>
        </PolicyLink>
      );
      if (!block.searchField) return icon;
      // The field itself on larger screens (code review FF8): a plain form to the search page, which suggests once its script loads.
      const labels = { label: m.search.label, placeholder: m.search.placeholder, submit: m.search.submit, suggestions: m.search.suggestions, showAll: m.search.showAll("#") };
      return (
        <>
          <div className="hidden w-64 kzb-md-flex">
            <SearchBox store={store.slug} market={market.slug} base={base} labels={labels} compact />
          </div>
          {icon}
        </>
      );
    }
    case "account":
      return (
        <PolicyLink policy="intent" href={`${base}/account`} className={ICON_LINK}>
          <Icon name="user" />
          <span className="sr-only">{m.account.title}</span>
        </PolicyLink>
      );
    case "wishlist":
      return (
        <PolicyLink policy="intent" href={`${base}/wishlist`} className={`relative ${ICON_LINK}`}>
          <Icon name="heart" />
          <WishlistCount store={store.slug} market={market.slug} storeId={store.id} />
          <span className="sr-only">{m.wishlist.title}</span>
        </PolicyLink>
      );
    case "cart":
      return (
        <span data-cart-link={store.flyToCart ? "" : undefined} className="contents">
          <CartLink storeId={store.id} storeSlug={store.slug} market={market.slug} lang={market.lang} href={marketPath(store.slug, market.slug, "/cart")} hinted={store.markets.length > 1} />
        </span>
      );
    case "markets":
      // With one country offered (D178) the list is of the languages and currencies, where there is a choice of them.
      if (block.display === "list" && store.markets.length < 2) return <LocaleChoice store={store} market={market} m={m} list />;
      return block.display === "list" ? (
        <nav aria-label={m.chooseMarket}>
          <ul className={column ? "flex flex-col gap-1" : "flex flex-wrap gap-x-4 gap-y-1"}>
            {store.markets.map((other) => (
              <li key={other.slug}>
                <PolicyLink policy="never"
                  href={marketHome(store.slug, other.slug)}
                  hrefLang={other.lang}
                  lang={other.lang}
                  aria-current={other.slug === market.slug ? "page" : undefined}
                  className={`${COLUMN_LINK} aria-[current=page]:font-semibold`}
                >
                  {other.name}
                </PolicyLink>
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <div className="flex flex-wrap items-center">
          <MarketChoice store={store} market={market} m={m} className="" />
          <LocaleChoice store={store} market={market} m={m} />
        </div>
      );
    case "buyerSwitch":
      return <BuyerSwitch storeId={store.id} labels={m.buyer} />;
    case "colorMode":
      return <StoreColorSwitch store={store} labels={m.colorMode} />;
    case "business": {
      const details = store.details;
      const legal = [details.legalName ?? store.name, details.organisationNumber && `Org. ${details.organisationNumber}`]
        .filter(Boolean)
        .join(" · ");
      return <Business legal={legal} address={details.postalAddress} email={details.contactEmail} />;
    }
    case "cookies":
      // What the store stores in the browser, and the choice about it (D58); spaced, never run together.
      return (
        <span className={LINK_ROW}>
          <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/cookies")} className="inline-flex min-h-6 w-fit items-center text-muted underline">
            {m.cookies}
          </PolicyLink>
          {/* Notices of illegal content go to Kaizena Flow, which hosts the store (DSA art. 16, D411). */}
          <ReportContentLink lang={market.lang} absolute />
        </span>
      );
    case "withdrawal":
      // The withdrawal function, always reachable (D153).
      return <WithdrawalLink store={store} market={market} />;
    case "languages":
      // The language switcher (D479), shaped as the part says at each screen size.
      return <LanguageSwitcher store={store} market={market} m={m} className={languageSwitchStyle(block).className} />;
    case "signUp": {
      // Kaizena Flow's own store (D484): its sign-up, in the visitor's language where Kaizena Flow's site has it.
      const lang = langOfLocale(market.lang) ?? "en";
      return (
        <PolicyLink policy="sight" href={platformPath(lang, "/sign-up")} className="flex min-h-10 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background">
          {builtIn(lang).signUp}
        </PolicyLink>
      );
    }
  }
}

function KaizenPart({ block, ctx }: { block: SiteBlock; ctx: Extract<SiteContext, { kind: "kaizen" }> }) {
  const { chrome, place } = ctx;
  const lang = ctx.lang ?? "en";
  const m = t(PLATFORM_LANG_FACTS[lang].messages);
  const nav = builtIn(lang);
  switch (block.part) {
    case "logo":
      return <KaizenBrand chrome={chrome} size={place} height={logoHeight(block)} animation={block.animation} lang={lang} />;
    case "menuButton":
      return <MenuButton label={m.openMenu} block={block} />;
    case "account":
      return (
        <PolicyLink policy="intent" href="/admin" className={ICON_LINK}>
          <Icon name="user" />
          <span className="sr-only">{nav.signIn}</span>
        </PolicyLink>
      );
    case "signUp":
      return (
        <PolicyLink policy="sight" href={platformPath(lang, "/sign-up")} className="flex min-h-10 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background">
          {nav.signUp}
        </PolicyLink>
      );
    case "business": {
      const b = chrome.business;
      const legal = [b.legalName || "Kaizena Flow", b.organisationNumber && platformText(lang).site.orgNumber(b.organisationNumber)].filter(Boolean).join(" · ");
      return <Business legal={legal} address={b.postalAddress} email={b.contactEmail} />;
    }
    case "cookies":
      // Kaizena Flow's terms, privacy notice and data processing agreement go where the cookie link is, once published (D408):
      // a theme's footer has no part of their own, and every page of a web service must reach them.
      return (
        <span className={LINK_ROW}>
          {legalPages(chrome, lang).map((page) => (
            <PolicyLink policy="intent" key={page.slug} href={platformPath(lang, `/${page.slug}`)} className="inline-flex min-h-6 w-fit items-center text-muted underline">
              {page.title}
            </PolicyLink>
          ))}
          <PolicyLink policy="intent" href={platformPath(lang, "/cookies")} className="inline-flex min-h-6 w-fit items-center text-muted underline">
            {m.cookies}
          </PolicyLink>
          <ReportContentLink lang={PLATFORM_LANG_FACTS[lang].messages} />
        </span>
      );
    case "languages":
      // The page in each of the site's languages (D312), where the owner places it: nothing is added under the footer by itself. Shaped as
      // the part says (D479), as a store's.
      return (
        <Suspense fallback={null}>
          <LanguageSwitch lang={lang} offered={chrome.langs} className={languageSwitchStyle(block).className} />
        </Suspense>
      );
    default:
      return null;
  }
}

/** Who sells or runs the site (required on every page of a web shop or service). */
function Business({ legal, address, email }: { legal: string; address: string | null | undefined; email: string | null | undefined }) {
  return (
    <address className="flex flex-col gap-1 not-italic text-muted">
      <span>{legal}</span>
      {address && <span>{address.replace(/\s*\n\s*/g, ", ")}</span>}
      {email && (
        <a href={`mailto:${email}`} className="inline-flex min-h-6 w-fit items-center underline">
          {email}
        </a>
      )}
    </address>
  );
}

/**
 * A header's stages drawn with a gradient (D533): each a layer behind the header's rows that `globals.css` shows only at
 * its stage, on a page the header lies over. The header holds them (`stageLayersClass()`), so they sit over its own colour. A
 * gradient is drawn by the motion sheet, linked here (D1021): the header's rows do not say so for its stages.
 */
export function HeaderStageLayers({ overlay }: { overlay: HeaderOverlay | undefined }) {
  const gradients = headerStageGradients(overlay);
  if (gradients.length === 0) return null;
  return (
    <>
      <MotionSheet />
      {gradients.map(({ stage, gradient }) => (
        <div key={stage} data-header-stage={stage}>
          <GradientLayer gradient={gradient} />
        </div>
      ))}
    </>
  );
}
const stageLayersClass = (overlay: HeaderOverlay | undefined) => (headerStageGradients(overlay).length > 0 ? "relative isolate" : "");

/** A header's or footer's rows, with its site parts drawn for the site. */
export function SiteRows({ content, ctx, place }: { content: PageContent; ctx: SiteContext; place: GridPlace }) {
  // A part with nothing to show leaves no space behind (null), as a product's does (D79).
  const render = (block: PageBlock) =>
    block.type === "site" ? (sitePartShows(block, ctx) ? <SitePartView block={block} ctx={ctx} /> : null) : undefined;
  const rows = content.rows.filter(rowShows);
  // Motion (D128): a header's or footer's first row plays its entrances by CSS at once; the runtime only if something needs it.
  const first = flowRows(rows)[0];
  return (
    <>
      <ArticleStyles rows={rows} place={place} />
      {rows.map((row) => (
        <PageRowView key={row.id} styled row={row} place={place} renderBlock={render} first={row === first} late={ctx.place === "footer"} />
      ))}
      <MotionSupport needs={motionNeeds(rows)} />
    </>
  );
}

/** The notice over a store's header (preview, demo or test payments), which every header keeps. */
function Notice({ text }: { text: string | null }) {
  return text ? <p className="bg-foreground px-4 py-2 text-center text-sm text-background">{text}</p> : null;
}

/**
 * A store's own header (D80), in its country's language: the notice, then
 * its rows on the theme's header background, sliding away as the standard
 * header does. A store selling to both kinds of buyer keeps the switch over
 * it unless the header has its own.
 */
export async function StoreSiteHeader({
  store,
  market,
  notice,
  layout,
  withdrawal = true,
  pageOwn = false,
}: {
  store: Store;
  market: Market;
  notice: string | null;
  layout: SiteLayout;
  withdrawal?: boolean;
  /** A page's own header (`PageContent.header`), drawn by the page in place of the site's. */
  pageOwn?: boolean;
}) {
  const m = t(market.lang);
  // Blocks taking their content from the store's own custom fields (D120) show it; nothing is read when there are none.
  const content = await bindStoreFields(localizePage(layout.content, market.locale), store, market);
  const background = HEADER_BACKGROUND[store.theme.settings.layout.headerBackground];
  const ownSwitch = siteBlocks(content).some((block) => block.part === "buyerSwitch");
  return (
    <HidingHeader overlay={content.overlay && headerStageLook(content.overlay)} pageOwn={pageOwn}>
      <Notice text={notice} />
      {store.audience === "both" && !ownSwitch && (
        <div className={`border-b border-border ${background}`}>
          <div className="mx-auto flex max-w-(--content-width) justify-end px-4 py-1">
            <BuyerSwitch storeId={store.id} labels={m.buyer} />
          </div>
        </div>
      )}
      <header className={`site-header border-b border-border ${background} ${stageLayersClass(content.overlay)}`.trim()}>
        <HeaderStageLayers overlay={content.overlay} />
        <SiteRows
          content={content}
          ctx={{ kind: "store", store, market, place: "header", withdrawal }}
          place={{ pageId: layout.id, owner: store.id, market: market.slug, theme: themeLayersOf(store.theme.settings) }}
        />
      </header>
    </HidingHeader>
  );
}

/**
 * A footer revealed on scroll (D184): it sticks to the bottom of the screen under the page (which covers it, see the layouts), so
 * the page's end lifts off it. `FooterRevealGuard` pins it only where the page is a screen tall; a short page shows it where it always is, and on phones it
 * stops above the bottom bar.
 */
const revealed = (content: Pick<PageContent, "footerReveal">) => (content.footerReveal ? "footer-reveal" : "");

/** A store's own footer (D80), in its country's language. */
export async function StoreSiteFooter({ store, market, layout, withdrawal = true }: { store: Store; market: Market; layout: SiteLayout; withdrawal?: boolean }) {
  const content = await bindStoreFields(localizePage(layout.content, market.locale), store, market);
  return (
    <footer data-reveal={content.footerReveal ? "" : undefined} className={`site-footer mt-auto border-t border-border bg-surface/40 text-sm ${revealed(content)}`}>
      <SiteRows
        content={content}
        ctx={{ kind: "store", store, market, place: "footer", withdrawal }}
        place={{ pageId: layout.id, owner: store.id, market: market.slug, theme: themeLayersOf(store.theme.settings) }}
      />
    </footer>
  );
}

/** Kaizen's own header (D80). */
/** `theme`: the layers to draw it in when they are not Kaizena Flow's live theme's (an installed theme's preview, D252). */
type KaizenLayers = GridPlace["theme"];

export function KaizenSiteHeader({
  chrome,
  layout,
  theme,
  lang = "en",
  pageOwn = false,
}: {
  chrome: PlatformChrome;
  layout: SiteLayout;
  theme?: KaizenLayers;
  lang?: PlatformLang;
  /** A page's own header (`PageContent.header`), drawn by the page in place of the site's. */
  pageOwn?: boolean;
}) {
  const overlay = layout.content.overlay;
  return (
    <HidingHeader overlay={overlay && headerStageLook(overlay)} pageOwn={pageOwn}>
      <header className={`site-header border-b border-border bg-background/95 backdrop-blur ${stageLayersClass(overlay)}`.trim()}>
        <HeaderStageLayers overlay={overlay} />
        {/* In the language drawn (D312 P4): the texts written for it over the English, and its links to the site in it too. */}
        <SiteRows content={linksIn(localizePage(layout.content, pageLocaleOf(lang)), lang)} ctx={{ kind: "kaizen", chrome, place: "header", lang }} place={{ pageId: layout.id, owner: null, theme, lang }} />
      </header>
    </HidingHeader>
  );
}

/** Kaizen's own footer (D80). */
export function KaizenSiteFooter({ chrome, layout, theme, lang = "en" }: { chrome: PlatformChrome; layout: SiteLayout; theme?: KaizenLayers; lang?: PlatformLang }) {
  return (
    <footer data-reveal={layout.content.footerReveal ? "" : undefined} className={`site-footer mt-auto border-t border-border bg-surface/40 text-sm ${revealed(layout.content)}`}>
      <SiteRows content={linksIn(localizePage(layout.content, pageLocaleOf(lang)), lang)} ctx={{ kind: "kaizen", chrome, place: "footer", lang }} place={{ pageId: layout.id, owner: null, theme, lang }} />
    </footer>
  );
}
