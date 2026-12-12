import { Fragment } from "react";
import { PolicyLink } from "./policy-link";

import { ReportContentLink } from "@/components/report-content-link";
import { accountsShown } from "@/lib/customer-accounts";
import { t, type Messages } from "@/lib/i18n";
import { currencyChoices, currencyName, languageChoices, languageName } from "@/lib/localization";
import { flagOf, languageCode } from "@/lib/language-flags";
import { languageSlug } from "@/lib/language-view";
import { marketSlug } from "@/lib/market-slug";
import type { AnimationFile } from "@/lib/animation";
import type { Market } from "@/lib/markets";
import type { PageContent } from "@/lib/page-content";
import { phoneMenuIds } from "@/lib/site-layout";
import { linkExists, menuHref, menuLabel, menuTree, shopLink, termNames, type BarIcon, type MenuEntry, type MenuNode } from "@/lib/navigation";
import { marketHome, marketLink, marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { darkBehindLogo, type HeaderBackground, type LogoPlace } from "@/lib/theme";
import { legalLinksFor } from "@/server/legal-links";
import { publishedPageNames } from "@/server/page-reads";
import { barIcon, barLinks, type Store } from "@/server/stores";
import { siteTerms } from "@/server/taxonomy";
import { termsIn } from "@/lib/term-texts";

import { BuyerSwitch } from "./buyer";
import { CartLink } from "./cart-link-live";
import { WishlistCount } from "./wishlist-heart";
import { Icon } from "./icons";
import { AnimatedLogo } from "./animated-logo";
import { LogoPicture } from "./logo-picture";
import { StoreColorSwitch } from "./store-color-switch";
import { ViewMenu, type ViewItem } from "./view-menu";
import { LanguageLinks, type LanguageLink } from "./language-links";
import type { MenuHover } from "@/lib/menu-hover";
import { MenuTreeView, type MenuLayout, type MenuLinkNode } from "./menu-view";
import { HidingBottomBar, HidingHeader, MobileMenu } from "./store-chrome";

/**
 * The storefront's header, footer and phone bottom bar (D30), from the
 * store's logo and menus. Rendered once per store and country, and cached
 * with the store; only the cart counts are per shopper.
 */

type Props = { store: Store; market: Market };

/** A store's menu by id (D85): its items, or none. */
export function storeMenu(store: Store, id: string | null | undefined): MenuEntry[] {
  return (id && store.menus.find((menu) => menu.id === id)?.items) || [];
}

/** What a store's menu links say in the shopper's language, and which of them the site can show (the header's menu and the phone's bar). */
async function menuWords(store: Store, market: Market) {
  const m = t(market.lang);
  // A website (D178 step 5: the online shop off) has no products, categories, tags, cart or My account to link to: those links are left out.
  const selling = featureOn(store, "shop");
  const builtIn = { home: store.frontPageId || !selling ? m.home : m.allProducts, products: m.allProducts, account: m.account.title, cart: m.cart, blog: m.blog };
  const [terms, pages, articles, blogTerms] = await Promise.all([
    selling ? siteTerms(store.id, "product") : Promise.resolve([]),
    publishedPageNames(store.id, market.locale),
    publishedPageNames(store.id, market.locale, "article"),
    siteTerms(store.id, "article"),
  ]);
  const names = {
    // A link with no text of its own is named as the market's language names the category or tag (D319).
    ...termNames(termsIn(terms, market.locale)),
    page: new Map(pages),
    article: new Map(articles),
    blogCategory: termNames(blogTerms).category,
  };
  const text = (item: MenuEntry) => menuLabel(item, market.locale, builtIn, names, market.code);
  // A link with nothing to say (no text of its own and no name to take) is left out too.
  const shown = (item: MenuEntry) =>
    (selling || !shopLink(item.link)) &&
    // A menu's My account link is left out while the store has customer accounts off (D365).
    (item.link.kind !== "account" || accountsShown(store)) &&
    linkExists(item.link, names) &&
    text(item) !== "";
  return { names, text, shown };
}

/**
 * A store's menu (D85) in the shopper's language: page, article, category
 * and tag links (D50, D54, D57) named after them, and left out once they are
 * gone (the links under one take its place).
 */
export async function MenuLinks({
  items,
  store,
  market,
  layout,
  linkClassName,
  justify,
  hover,
}: Props & { items: MenuEntry[]; layout: MenuLayout; linkClassName: string; justify?: string; hover?: MenuHover }) {
  if (items.length === 0) return null;
  const m = t(market.lang);
  const base = marketPath(store.slug, market.slug);
  const { names, text, shown } = await menuWords(store, market);
  const toNode = ({ item, children }: MenuNode<MenuEntry>, index: number): MenuLinkNode => {
    const { href, external } = menuHref(item.link, base, names);
    return {
      key: `${index}-${href}`,
      href,
      external,
      newTab: Boolean(item.newTab),
      text: text(item),
      ...(item.depth === 0 && item.mega && { mega: item.mega }),
      ...(item.image && { image: item.image }),
      children: children.map(toNode),
    };
  };
  const nodes = menuTree(items, shown).map(toNode);
  return <MenuTreeView nodes={nodes} layout={layout} linkClassName={linkClassName} newTabLabel={m.opensInNewTab} subLinksLabel={m.subLinksUnder} justify={justify} hover={hover} />;
}

/**
 * The logo, or the store's name without one. Where the theme puts it on a
 * dark background, the logo for dark backgrounds is shown instead (D60).
 * `animation`: a logo part's own animation (D538), played once a visit and
 * then the logo there.
 */
export function Brand({
  store,
  market,
  size,
  place = size === "header" ? "header" : "page",
  height,
  animation,
}: Props & { size: "header" | "footer"; place?: LogoPlace; height?: number; animation?: AnimationFile }) {
  const logo = store.navigation.logo;
  return (
    <PolicyLink policy="intent" href={marketHome(store.slug, market.slug)} className="flex min-w-0 items-center">
      {animation ? (
        <AnimatedLogo animation={animation} alt={store.name} name={store.slug} height={height} size={size} />
      ) : logo ? (
        <LogoPicture
          logo={logo}
          logoDark={store.navigation.logoDark}
          darkBehind={darkBehindLogo(store.theme.settings, place)}
          alt={store.name}
          priority={size === "header"}
          // A height set in a header or footer layout (D80), else the usual one.
          style={height ? { height } : undefined}
          className={`${height ? "max-w-none" : `${size === "header" ? "h-8 md:h-10" : "h-8"} max-w-44 md:max-w-56`} w-auto min-w-0 object-contain object-left`}
        />
      ) : (
        <span className="truncate text-lg font-semibold">{store.name}</span>
      )}
    </PolicyLink>
  );
}

/**
 * The languages and currencies a shopper in this country can choose, as links that keep the other choice (D109); a language takes its
 * currency with it while the currency follows the language (D479, `languageSlug()`).
 */
function viewChoices(store: Store, market: Market): { languages: ViewItem[]; currencies: ViewItem[] } {
  const own = { lang: market.ownLocale.split("-")[0], currency: market.nativeCurrency };
  const languages = languageChoices(store.localization, market).map((locale) => {
    const lang = locale.split("-")[0];
    return {
      key: locale,
      label: languageName(locale),
      lang,
      slug: languageSlug(market, store.localization, lang),
      current: lang === market.lang,
    };
  // Another language may be on a domain of its own (D313): the link is then a full address.
  }).map((item) => ({ ...item, base: marketLink(store.slug, market.slug, item.slug) }));
  const currencies = currencyChoices(store.localization, market.nativeCurrency).map((currency) => ({
    key: currency,
    label: currencyName(currency, market.locale),
    slug: marketSlug(market.code, { lang: market.lang, currency }, own),
    base: marketLink(store.slug, market.slug, marketSlug(market.code, { lang: market.lang, currency }, own)),
    current: currency === market.currency,
  }));
  return { languages: languages.length > 1 ? languages : [], currencies: currencies.length > 1 ? currencies : [] };
}

/** Whether a shopper in this country has a language or a currency to choose (D109, D178). */
export function hasViewChoices(store: Store, market: Market): boolean {
  const { languages, currencies } = viewChoices(store, market);
  return languages.length > 0 || currencies.length > 0;
}

/** Whether a shopper in this country has more than one language to choose (D479: the language switcher shows only then). */
export const hasLanguageChoice = (store: Store, market: Market): boolean => viewChoices(store, market).languages.length > 0;

/**
 * The store's language switcher (D479), the *Languages* part of its header or footer: each language this country is offered in, with its
 * name, short code and flag, as `LanguageLinks` draws them and the part's class (`languageSwitchStyle()`) shows them at each screen size.
 * Each goes to the page the shopper is on in that language (and its currency, while the currency follows the language), and is remembered
 * for the store's front door.
 */
export function LanguageSwitcher({ store, market, m, className }: Props & { m: Messages; className: string }) {
  const { languages } = viewChoices(store, market);
  if (languages.length === 0) return null;
  const items: LanguageLink[] = languages.map((item) => ({
    key: item.key,
    lang: item.lang ?? item.key.split("-")[0],
    name: item.label,
    code: languageCode(item.key),
    flag: flagOf(item.key),
    href: item.base,
    current: item.current,
  }));
  return <LanguageLinks label={m.chooseLanguage} items={items} className={className} samePage={{ here: marketPath(store.slug, market.slug) }} remember={store.id} />;
}

/** The language and currency choices (D109): each a menu, or with `list` a row of links. */
export function LocaleChoice({ store, market, m, className = "", list = false }: Props & { m: Messages; className?: string; list?: boolean }) {
  const { languages, currencies } = viewChoices(store, market);
  if (languages.length === 0 && currencies.length === 0) return null;
  const here = marketPath(store.slug, market.slug);
  return (
    <div className={`flex ${list ? "flex-col gap-3" : "items-center"} ${className}`}>
      {languages.length > 0 && (
        <ViewMenu icon={null} summary={market.lang.toUpperCase()} srLabel={m.chooseLanguage} items={languages} here={here} list={list} remember={store.id} />
      )}
      {currencies.length > 0 && (
        <ViewMenu icon={null} summary={market.currency} srLabel={m.chooseCurrency} items={currencies} here={here} list={list} />
      )}
    </div>
  );
}

export function MarketChoice({ store, market, m, className = "hidden md:block" }: Props & { m: Messages; className?: string }) {
  if (store.markets.length < 2) return null;
  return (
    <details className={`group relative ${className}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-button px-3 text-sm hover:bg-current/5 [&::-webkit-details-marker]:hidden">
        <Icon name="globe" className="size-5" />
        {market.name}
        <Icon name="chevron" className="size-4 transition-transform group-open:rotate-180" />
        <span className="sr-only">· {m.chooseMarket}</span>
      </summary>
      <ul className="absolute right-0 z-10 mt-2 min-w-44 rounded-lg border border-border bg-background p-1 text-foreground shadow-lg">
        {store.markets.map((other) => (
          <li key={other.slug}>
            <PolicyLink policy="never"
              href={marketHome(store.slug, other.slug)}
              hrefLang={other.lang}
              lang={other.lang}
              aria-current={other.code === market.code ? "page" : undefined}
              className="block rounded-md px-3 py-2 text-sm hover:bg-surface aria-[current=page]:font-semibold"
            >
              {other.name}
            </PolicyLink>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The store's notice (preview, demo or test payments), then its header; both slide away together. */
/** The header's background by the theme (D60); hovers use the text's own colour, so they suit each. */
export const HEADER_BACKGROUND: Record<HeaderBackground, string> = {
  page: "bg-background/95 backdrop-blur",
  surface: "bg-surface",
  accent: "bg-accent text-accent-foreground",
  inverse: "bg-foreground text-background",
};

/** The online shop's tools in the standard header: search, My account, wishlists and the cart (none in a website, D178 step 5). */
function ShopTools({ store, market }: Props) {
  const m = t(market.lang);
  const base = marketPath(store.slug, market.slug);
  return (
    <>
      <PolicyLink policy="intent" href={`${base}/search`} className="flex size-11 items-center justify-center rounded-full hover:bg-current/5">
        <Icon name="search" />
        <span className="sr-only">{m.search.title}</span>
      </PolicyLink>
      {/* No sign-in or account while the store has customer accounts off (D365). */}
      {accountsShown(store) && (
        <PolicyLink policy="intent"
          href={`${base}/account`}
          className="hidden size-11 items-center justify-center rounded-full hover:bg-current/5 kzb-md-flex"
        >
          <Icon name="user" />
          <span className="sr-only">{m.account.title}</span>
        </PolicyLink>
      )}
      <PolicyLink policy="intent" href={`${base}/wishlist`} className="relative flex size-11 items-center justify-center rounded-full hover:bg-current/5">
        <Icon name="heart" />
        <WishlistCount store={store.slug} market={market.slug} storeId={store.id} />
        <span className="sr-only">{m.wishlist.title}</span>
      </PolicyLink>
      {/* The bag an added product flies into (D964, `fly-to-cart.ts`): marked on the server, so the link's script is as it was. */}
      <span data-cart-link={store.flyToCart ? "" : undefined} className="contents">
        <CartLink storeId={store.id} storeSlug={store.slug} market={market.slug} lang={market.lang} href={marketPath(store.slug, market.slug, "/cart")} hinted={store.markets.length > 1} />
      </span>
    </>
  );
}

/**
 * What shoppers are told above the header: a store template (D175) says only that it is one, a preview that takes no orders; a store
 * not yet open, one that cannot take payment yet, or one taking test payments says so. A website (D178 step 5) takes no payments, so
 * nothing is said about them. Drawn by the site's header, and by a page's own header in its place.
 */
export function storeNotice(store: Store, market: Market): string | null {
  const m = t(market.lang);
  if (store.starter) return m.starterNotice;
  const selling = featureOn(store, "shop");
  return (
    [
      // A workspace (D748 E7) is never set up as a shop: its emails' pages (a contract, an invoice) say nothing of opening.
      !(store.setupCompletedAt || store.isTemplate || store.workspace) && m.previewNotice,
      selling && !store.paymentsOn && (store.setupCompletedAt || store.isTemplate) && m.demoNotice,
      selling && store.paymentsOn && store.paymentsTest && m.testNotice,
    ]
      .filter(Boolean)
      .join(" ") || null
  );
}

export function StoreHeader({ store, market, notice }: Props & { notice: string | null }) {
  const m = t(market.lang);
  const header = storeMenu(store, store.headerMenuId);
  const layout = store.theme.settings.layout;
  // The logo on the left with the menu beside it, or in the middle with the menu below (D60).
  const centred = layout.headerAlign === "center";

  const menuButton = (
    <button
      type="button"
      data-open-menu
      aria-haspopup="dialog"
      aria-controls="store-menu"
      className="-ml-2 flex size-11 items-center justify-center rounded-full kzb-md-hidden"
    >
      <Icon name="menu" />
      <span className="sr-only">{m.openMenu}</span>
    </button>
  );
  const menu = (className: string) =>
    header.length > 0 && (
      <nav aria-label={m.mainMenu} className={className}>
        <MenuLinks
          items={header}
          store={store}
          market={market}
          layout="row"
          justify={centred ? "justify-center" : ""}
          linkClassName="flex min-h-11 items-center rounded-button px-3 text-sm font-medium hover:bg-current/5"
        />
      </nav>
    );
  // A website (D178 step 5: the online shop off) has no search of products, My account, wishlists or cart in its header.
  const selling = featureOn(store, "shop");
  const tools = (
    <div className={`flex items-center gap-1 ${centred ? "justify-end" : "ml-auto"}`}>
      <MarketChoice store={store} market={market} m={m} />
      <LocaleChoice store={store} market={market} m={m} className="hidden kzb-md-flex" />
      {store.theme.settings.visitorSwitch && <StoreColorSwitch store={store} labels={m.colorMode} />}
      {selling && <ShopTools store={store} market={market} />}
    </div>
  );

  return (
    <HidingHeader>
      {notice && <p className="bg-foreground px-4 py-2 text-center text-sm text-background">{notice}</p>}
      {store.audience === "both" && (
        <div className={`border-b border-border ${HEADER_BACKGROUND[layout.headerBackground]}`}>
          <div className="mx-auto flex max-w-(--content-width) justify-end px-4 py-1">
            <BuyerSwitch storeId={store.id} labels={m.buyer} />
          </div>
        </div>
      )}
      <header className={`border-b border-border ${HEADER_BACKGROUND[layout.headerBackground]}`}>
        {centred ? (
          <>
            <div className="mx-auto grid h-16 max-w-(--content-width) grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
              <div className="flex items-center">{menuButton}</div>
              <Brand store={store} market={market} size="header" />
              {tools}
            </div>
            {menu("mx-auto hidden max-w-(--content-width) px-4 pb-2 md:block")}
          </>
        ) : (
          <div className="mx-auto flex h-16 max-w-(--content-width) items-center gap-2 px-4 md:gap-6">
            {menuButton}
            <Brand store={store} market={market} size="header" />
            {menu("hidden min-w-0 flex-1 md:block")}
            {tools}
          </div>
        )}
      </header>
    </HidingHeader>
  );
}

/**
 * The phone's slide-out menu, placed after the page's content (see `MobileMenu`). Its links are the header's menu (D573,
 * `phoneMenuIds()`: a built header's Menu component's, else the store's header menu), and each other menu a menu button in the
 * header opens, hidden until that button opens the menu (`data-menu-nav`).
 */
export function StoreMenu({ store, market, header }: Props & { header?: Pick<PageContent, "rows"> | null }) {
  const m = t(market.lang);
  const base = marketPath(store.slug, market.slug);
  const { standard, chosen } = phoneMenuIds(header, store.headerMenuId);
  const nav = (id: string | null, own: boolean) => {
    const items = storeMenu(store, id);
    return (
      items.length > 0 && (
        <nav key={id ?? ""} aria-label={m.mainMenu} data-menu-nav={own ? id : ""} hidden={own}>
          <MenuLinks items={items} store={store} market={market} layout="drawer" linkClassName="flex min-h-12 items-center border-b border-border text-lg" />
        </nav>
      )
    );
  };
  return (
    <MobileMenu
      title={<Brand store={store} market={market} size="header" place="page" />}
      labels={{ close: m.closeMenu, menu: m.menu }}
    >
      {nav(standard, false)}
      {chosen.map((id) => nav(id, true))}
      {/* A website (D178 step 5: the online shop off) has no My account or cart to link to. */}
      {featureOn(store, "shop") && (
        <ul className="flex flex-col">
          {accountsShown(store) && (
            <li>
              <PolicyLink policy="intent" href={`${base}/account`} className="flex min-h-12 items-center gap-3">
                <Icon name="user" /> {m.account.title}
              </PolicyLink>
            </li>
          )}
          <li>
            <PolicyLink policy="intent" href={`${base}/cart`} className="flex min-h-12 items-center gap-3">
              <Icon name="bag" /> {m.cart}
            </PolicyLink>
          </li>
        </ul>
      )}
      <LocaleChoice store={store} market={market} m={m} list className="mt-auto" />
      {store.markets.length > 1 && (
        <nav aria-label={m.chooseMarket} className="mt-auto">
          <p className="mb-2 text-sm text-muted">{m.chooseMarket}</p>
          <ul className="flex flex-wrap gap-2">
            {store.markets.map((other) => (
              <li key={other.slug}>
                <PolicyLink policy="never"
                  href={marketHome(store.slug, other.slug)}
                  hrefLang={other.lang}
                  lang={other.lang}
                  aria-current={other.code === market.code ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-button border border-border px-4 text-sm aria-[current=page]:border-foreground aria-[current=page]:font-semibold"
                >
                  {other.name}
                </PolicyLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </MobileMenu>
  );
}

/**
 * The way to the withdrawal function (D153, `docs/returns.md`): the EU asks it to be always accessible, so the standard footer
 * holds it, a footer built in the page builder holds it as a component, and one without it gets this under it.
 */
export function WithdrawalLink({ store, market }: Props) {
  return (
    <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/withdraw")} className="inline-flex min-h-6 w-fit items-center text-muted underline">
      {t(market.lang).returns.footerLink}
    </PolicyLink>
  );
}

/**
 * The standard link, under a footer that has none of its own: a store's footer from before the withdrawal function, or one
 * where the component is hidden on phones or only in a modal.
 */
export function WithdrawalStrip({ store, market }: Props) {
  return (
    <div className="border-t border-border bg-surface/40 px-4 py-3 text-sm">
      <div className="mx-auto max-w-(--content-width)">
        <WithdrawalLink store={store} market={market} />
      </div>
    </div>
  );
}

/**
 * Who sells (required on every page of a web shop, by e-commerce and
 * consumer law), the footer menu and the countries.
 */
export async function StoreFooter({
  store,
  market,
  afterSale,
  withdrawal = true,
}: Props & {
  /**
   * Whether an order can still be withdrawn from or returned (always while the online shop is on, D178 step 5): the published legal pages
   * the store needs are then read here and listed (wave 1, 1e), so a store with a footer of its own never reads them (bloat review step
   * 2.18). Left out (the admin's previews), no legal page is listed.
   */
  afterSale?: boolean;
  /** Whether the withdrawal link is drawn: always while the online shop is on, else while after-sale is open (D178 step 5). */
  withdrawal?: boolean;
}) {
  const legalPages = afterSale === undefined ? [] : await legalLinksFor(store, market, afterSale);
  const m = t(market.lang);
  const footer = storeMenu(store, store.footerMenuId);
  const details = store.details;
  const legal = [details.legalName ?? store.name, details.organisationNumber && `Org. ${details.organisationNumber}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <footer className="mt-auto border-t border-border bg-surface/40">
      <div className="mx-auto grid max-w-(--content-width) gap-8 px-4 py-10 text-sm sm:grid-cols-2 md:grid-cols-4">
        <div className="flex flex-col gap-3 sm:col-span-2">
          <Brand store={store} market={market} size="footer" />
          <address className="flex flex-col gap-1 not-italic text-muted">
            <span>{legal}</span>
            {details.postalAddress && <span>{details.postalAddress.replace(/\s*\n\s*/g, ", ")}</span>}
            {details.contactEmail && (
              <a href={`mailto:${details.contactEmail}`} className="inline-flex min-h-6 w-fit items-center underline">
                {details.contactEmail}
              </a>
            )}
          </address>
          {/* What the store stores in the browser, and the choice about it (D58). */}
          <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/cookies")} className="inline-flex min-h-6 w-fit items-center text-muted underline">
            {m.cookies}
          </PolicyLink>
          {/* Notices of illegal content go to Kaizena Flow, which hosts the store (DSA art. 16, D411). */}
          <ReportContentLink lang={market.lang} absolute />
          {/* The withdrawal function, always reachable (D153); in a website (D178 step 5) while an order can still be withdrawn from or returned. */}
          {withdrawal && <WithdrawalLink store={store} market={market} />}
          {/* The store's terms, privacy statement and the like, once the owner has published them (wave 1, 1e). */}
          {legalPages.length > 0 && (
            <nav aria-label={m.terms.legalNav}>
              <ul className="flex flex-col gap-1">
                {legalPages.map((page) => (
                  <li key={page.role}>
                    <PolicyLink policy="intent" href={page.href} className="inline-flex min-h-10 items-center text-muted underline">
                      {page.title}
                    </PolicyLink>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        {footer.length > 0 && (
          <nav aria-label={m.footerMenu}>
            <MenuLinks
              items={footer}
              store={store}
              market={market}
              layout="column"
              linkClassName="inline-flex min-h-10 items-center hover:underline"
            />
          </nav>
        )}
        <LocaleChoice store={store} market={market} m={m} list />
        {store.markets.length > 1 && (
          <nav aria-label={m.chooseMarket}>
            <ul className="flex flex-col gap-1">
              {store.markets.map((other) => (
                <li key={other.slug}>
                  <PolicyLink policy="never"
                    href={marketHome(store.slug, other.slug)}
                    hrefLang={other.lang}
                    lang={other.lang}
                    aria-current={other.code === market.code ? "page" : undefined}
                    className="inline-flex min-h-10 items-center hover:underline aria-[current=page]:font-semibold"
                  >
                    {other.name}
                  </PolicyLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </footer>
  );
}

/** The bar's icons (D949) that `Icon` does not draw, drawn as it draws its own; on the server only, so no shopper's script carries them. */
const BAR_ONLY = {
  page: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  tag: "M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  book: "M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zm0 0v16M8 7h7",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4",
  mail: "M3 6h18v12H3zm0 0l9 7 9-7",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zm0-10v6m0-9h.01",
  play: "M12 21a9 9 0 100-18 9 9 0 000 18zM10 8.5v7l6-3.5z",
  signIn: "M14 4h5v16h-5M10 8l4 4-4 4m4-4H3",
} as const satisfies Partial<Record<BarIcon, string>>;

/** A link's icon in the phone's bar (`BAR_ICONS` in `src/server/stores.ts`): `Icon`'s own where it has it (home, grid, bag, chat, user, heart, search, globe). */
export function BarIconView({ name, className = "size-6" }: { name: BarIcon; className?: string }) {
  const own = (BAR_ONLY as Partial<Record<BarIcon, string>>)[name];
  // The rest are `Icon`'s: the type check fails here for an icon in neither.
  if (!own) return <Icon name={name as Exclude<BarIcon, keyof typeof BAR_ONLY>} className={className} />;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={own} />
    </svg>
  );
}

/**
 * Phones: the way round the store, at the thumb; product pages put their own bar here. A store that chose a menu for it (D949,
 * `navigation.bottomMenuId`) has that menu's first top links (`barLinks()`), each with its icon (`barIcon()`), and the Menu button.
 */
export async function StoreBottomBar({ store, market }: Props) {
  const m = t(market.lang);
  const base = marketPath(store.slug, market.slug);
  const item = "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs";
  const cart = (
    <span data-cart-link={store.flyToCart ? "" : undefined} className="contents">
      <CartLink storeId={store.id} storeSlug={store.slug} market={market.slug} lang={market.lang} href={marketPath(store.slug, market.slug, "/cart")} variant="bar" hinted={store.markets.length > 1} />
    </span>
  );
  // The slide-out menu opens on any `data-open-menu` button.
  const menuButton = (
    <button type="button" data-open-menu aria-haspopup="dialog" aria-label={m.openMenu} className={item}>
      <Icon name="menu" />
      {m.menu}
    </button>
  );
  const chosen = storeMenu(store, store.navigation.bottomMenuId);
  if (chosen.length > 0) {
    const { names, text, shown } = await menuWords(store, market);
    const links = barLinks(chosen, shown);
    if (links.length > 0) {
      return (
        <HidingBottomBar>
          <nav aria-label={m.shortcuts} className="flex">
            {links.map((link, index) => {
              if (link.link.kind === "cart") return <Fragment key={`${index}-cart`}>{cart}</Fragment>;
              const { href, external } = menuHref(link.link, base, names);
              const body = (
                <>
                  <BarIconView name={barIcon(link)} />
                  <span className="max-w-full truncate px-1">{text(link)}</span>
                </>
              );
              return external || link.newTab ? (
                <a key={`${index}-${href}`} href={href} className={item} {...(link.newTab && { target: "_blank", rel: "noopener noreferrer" })}>
                  {body}
                </a>
              ) : (
                <PolicyLink key={`${index}-${href}`} policy="intent" href={href} className={item}>
                  {body}
                </PolicyLink>
              );
            })}
            {menuButton}
          </nav>
        </HidingBottomBar>
      );
    }
  }
  return (
    <HidingBottomBar>
      <nav aria-label={m.shortcuts} className="flex">
        <PolicyLink policy="intent" href={base || "/"} className={item}>
          <Icon name="home" />
          {m.home}
        </PolicyLink>
        {menuButton}
        {/* A website (D178 step 5: the online shop off) has no My account or cart to link to. */}
        {featureOn(store, "shop") && (
          <>
            {accountsShown(store) && (
              <PolicyLink policy="intent" href={`${base}/account`} className={item}>
                <Icon name="user" />
                {m.account.title}
              </PolicyLink>
            )}
            {cart}
          </>
        )}
      </nav>
    </HidingBottomBar>
  );
}
