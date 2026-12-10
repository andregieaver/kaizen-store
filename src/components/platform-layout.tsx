import { PolicyLink } from "./policy-link";
import type { PageContent } from "@/lib/page-content";
import { phoneMenuIds } from "@/lib/site-layout";
import { Suspense } from "react";

import { ReportContentLink } from "@/components/report-content-link";
import { t } from "@/lib/i18n";
import type { AnimationFile } from "@/lib/animation";
import { menuTree, platformMenuLink, type MenuNode, type PlatformMenuEntry } from "@/lib/navigation";
import { PLATFORM_LANG_FACTS, pageLocaleOf, platformPath, type PlatformLang } from "@/lib/platform-lang";
import { PLATFORM_LEGAL_KINDS, PLATFORM_LEGAL_SLUGS } from "@/lib/platform-legal-slugs";
import { platformText } from "@/lib/platform-text";
import type { PlatformChrome } from "@/server/platform-navigation";
import { barIcon, barLinks } from "@/server/stores";

import { Icon } from "./icons";
import { BarIconView } from "./store-layout";
import { LanguageSwitch } from "./lazy/blocks";
import { AnimatedLogo } from "./animated-logo";
import { LogoPicture } from "./logo-picture";
import type { MenuHover } from "@/lib/menu-hover";
import { MenuTreeView, type MenuLayout, type MenuLinkNode } from "./menu-view";
import { HidingBottomBar, HidingHeader, MobileMenu } from "./store-chrome";

/**
 * Kaizen's own header, footer and phone bottom bar (D42), built like a
 * store's (D30) from the logo, menus and business details set under
 * Platform → Header and footer. Cached with those settings and the pages;
 * nothing here is per visitor.
 */

/** `lang` is the language the page is drawn in (D312): the site's own links stay in it (`platformPath()`). */
type Props = { chrome: PlatformChrome; lang?: PlatformLang };

/** The shopper catalogue's chrome words (menus, the phone's bar) and the site's own (D312), in `lang`. */
function words(lang: PlatformLang) {
  return { m: t(PLATFORM_LANG_FACTS[lang].messages), nav: platformText(lang).nav };
}

/** The built-in links' names (home, sign-up, sign-in, the blog) in `lang`, as menus show them. */
export function builtIn(lang: PlatformLang = "en") {
  return platformText(lang).nav;
}

/** One of Kaizen's menus by id (D85): its items, or none. */
export function platformMenu(chrome: PlatformChrome, id: string | null | undefined): PlatformMenuEntry[] {
  return (id && chrome.menus.find((menu) => menu.id === id)?.items) || [];
}

/** One of Kaizen's menus (D85); links to pages not published, or categories gone, are left out (the links under one take its place). */
export function MenuLinks({
  items,
  chrome,
  layout,
  linkClassName,
  justify,
  hover,
  lang = "en",
}: Props & { items: PlatformMenuEntry[]; layout: MenuLayout; linkClassName: string; justify?: string; hover?: MenuHover }) {
  const resolved = new Map(items.map((item) => [item, platformMenuLink(item, chrome.pages, builtIn(lang), chrome.terms, chrome.blog, pageLocaleOf(lang))]));
  const toNode = ({ item, children }: MenuNode<PlatformMenuEntry>, index: number): MenuLinkNode => {
    const link = resolved.get(item)!;
    return {
      key: `${index}-${link.href}`,
      ...link,
      href: platformPath(lang, link.href),
      newTab: Boolean(item.newTab),
      ...(item.depth === 0 && item.mega && { mega: item.mega }),
      ...(item.image && { image: item.image }),
      children: children.map(toNode),
    };
  };
  const nodes = menuTree(items, (item) => resolved.get(item) !== null).map(toNode);
  return <MenuTreeView nodes={nodes} layout={layout} linkClassName={linkClassName} newTabLabel={words(lang).m.opensInNewTab} subLinksLabel={words(lang).m.subLinksUnder} justify={justify} hover={hover} />;
}

/** The logo, or Kaizen's name without one; `height` is one set in a header or footer layout (D80), `animation` the logo part's own (D538). */
export function Brand({ chrome, size, height, animation, lang = "en" }: Props & { size: "header" | "footer"; height?: number; animation?: AnimationFile }) {
  const logo = chrome.navigation.logo;
  return (
    <PolicyLink policy="intent" href={platformPath(lang, "/")} className="flex min-w-0 items-center">
      {animation ? (
        <AnimatedLogo animation={animation} alt="Kaizena Flow" name="kaizena-flow" height={height} size={size} />
      ) : logo ? (
        // Kaizen's pages follow the device's light or dark mode, so its dark-background logo does too (D60).
        <LogoPicture
          logo={logo}
          logoDark={chrome.navigation.logoDark}
          darkBehind={{ light: false, dark: true }}
          alt="Kaizena Flow"
          priority={size === "header"}
          style={height ? { height } : undefined}
          className={`${height ? "max-w-none" : `${size === "header" ? "h-8 md:h-10" : "h-8"} max-w-44 md:max-w-56`} w-auto min-w-0 object-contain object-left`}
        />
      ) : (
        <span className="truncate text-lg font-semibold">Kaizena Flow</span>
      )}
    </PolicyLink>
  );
}

export function PlatformHeader({ chrome, lang = "en" }: Props) {
  const { m, nav } = words(lang);
  const header = platformMenu(chrome, chrome.headerMenuId);
  return (
    <HidingHeader>
      <header className="border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 md:gap-6">
          <button
            type="button"
            data-open-menu
            aria-haspopup="dialog"
            aria-controls="store-menu"
            className="-ml-2 flex size-11 items-center justify-center rounded-full md:hidden"
          >
            <Icon name="menu" />
            <span className="sr-only">{m.openMenu}</span>
          </button>

          <Brand chrome={chrome} size="header" lang={lang} />

          {header.length > 0 && (
            <nav aria-label={m.mainMenu} className="hidden min-w-0 flex-1 md:block">
              <MenuLinks
                items={header}
                chrome={chrome}
              lang={lang}
                layout="row"
                linkClassName="flex min-h-11 items-center rounded-full px-3 text-sm font-medium hover:bg-surface"
              />
            </nav>
          )}

          <div className="ml-auto flex items-center gap-1">
            <PolicyLink policy="intent" href="/admin" className="flex size-11 items-center justify-center rounded-full hover:bg-surface">
              <Icon name="user" />
              <span className="sr-only">{nav.signIn}</span>
            </PolicyLink>
            <PolicyLink policy="sight"
              href={platformPath(lang, "/sign-up")}
              className="hidden min-h-10 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background sm:flex"
            >
              {nav.signUp}
            </PolicyLink>
          </div>
        </div>
      </header>
    </HidingHeader>
  );
}

/** The phone's slide-out menu, placed after the page's content (see `MobileMenu`). */
export function PlatformMenu({ chrome, lang = "en", header }: Props & { header?: Pick<PageContent, "rows"> | null }) {
  const { m, nav } = words(lang);
  // The header's menu and each other menu a menu button in it opens (D573), as a store's (`StoreMenu`).
  const { standard, chosen } = phoneMenuIds(header, chrome.headerMenuId);
  const menuNav = (id: string | null, own: boolean) => {
    const items = platformMenu(chrome, id);
    return (
      items.length > 0 && (
        <nav key={id ?? ""} aria-label={m.mainMenu} data-menu-nav={own ? id : ""} hidden={own}>
          <MenuLinks items={items} chrome={chrome} lang={lang} layout="drawer" linkClassName="flex min-h-12 items-center border-b border-border text-lg" />
        </nav>
      )
    );
  };
  return (
    <MobileMenu title={<Brand chrome={chrome} size="header" lang={lang} />} labels={{ close: m.closeMenu, menu: m.menu }}>
      {menuNav(standard, false)}
      {chosen.map((id) => menuNav(id, true))}
      <ul className="flex flex-col">
        <li>
          <PolicyLink policy="sight" href={platformPath(lang, "/sign-up")} className="flex min-h-12 items-center gap-3">
            <Icon name="home" /> {nav.signUp}
          </PolicyLink>
        </li>
        <li>
          <PolicyLink policy="intent" href="/admin" className="flex min-h-12 items-center gap-3">
            <Icon name="user" /> {nav.signIn}
          </PolicyLink>
        </li>
      </ul>
      {/* The site's languages (D312) at the menu's foot, as a store's menu ends with its own: a phone's header has no room for them. */}
      {chrome.langs.length > 1 && (
        <Suspense fallback={null}>
          <LanguageSwitch lang={lang} offered={chrome.langs} menu />
        </Suspense>
      )}
    </MobileMenu>
  );
}

/** Kaizena Flow's published terms, privacy notice and data processing agreement, in that order, each titled in `lang`. */
export function legalPages(chrome: PlatformChrome, lang: PlatformLang): { slug: string; title: string }[] {
  const locale = pageLocaleOf(lang);
  const bySlug = new Map([...chrome.pages.values()].map((page) => [page.slug, page]));
  return PLATFORM_LEGAL_KINDS.flatMap((kind) => {
    const page = bySlug.get(PLATFORM_LEGAL_SLUGS[kind]);
    return page ? [{ slug: page.slug, title: (locale && page.titles?.[locale]) || page.title }] : [];
  });
}

/** Who runs Kaizen (required on every page of a web service) and the footer menu. */
export function PlatformFooter({ chrome, lang = "en" }: Props) {
  const { m } = words(lang);
  const b = chrome.business;
  const legal = [b.legalName || "Kaizena Flow", b.organisationNumber && platformText(lang).site.orgNumber(b.organisationNumber)]
    .filter(Boolean)
    .join(" · ");
  return (
    <footer className="mt-auto border-t border-border bg-surface/40">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 md:grid-cols-4">
        <div className="flex flex-col gap-3 sm:col-span-2">
          <Brand chrome={chrome} size="footer" lang={lang} />
          <address className="flex flex-col gap-1 not-italic text-muted">
            <span>{legal}</span>
            {b.postalAddress && <span>{b.postalAddress.replace(/\s*\n\s*/g, ", ")}</span>}
            {b.contactEmail && (
              <a href={`mailto:${b.contactEmail}`} className="inline-flex min-h-6 w-fit items-center underline">
                {b.contactEmail}
              </a>
            )}
          </address>
          {/* What the site stores in the browser, and the choice about it (D58). */}
          <PolicyLink policy="intent" href={platformPath(lang, "/cookies")} className="inline-flex min-h-6 w-fit items-center text-muted underline">
            {m.cookies}
          </PolicyLink>
          {/* Notices of illegal content on a store (DSA art. 16, D411). */}
          <ReportContentLink lang={PLATFORM_LANG_FACTS[lang].messages} />
          {/* Kaizena Flow's own legal pages (D312 P5), once published, by their titles in the page's language. */}
          {legalPages(chrome, lang).map((page) => (
            <PolicyLink policy="intent" key={page.slug} href={platformPath(lang, `/${page.slug}`)} className="inline-flex min-h-6 w-fit items-center text-muted underline">
              {page.title}
            </PolicyLink>
          ))}
          {/* The site's languages (D312): this standard footer's own; a footer of the owner's has them where its Languages part is. */}
          {chrome.langs.length > 1 && (
            <Suspense fallback={null}>
              <LanguageSwitch lang={lang} offered={chrome.langs} />
            </Suspense>
          )}
        </div>
        {platformMenu(chrome, chrome.footerMenuId).length > 0 && (
          <nav aria-label={m.footerMenu} className="sm:col-span-2">
            <MenuLinks
              items={platformMenu(chrome, chrome.footerMenuId)}
              chrome={chrome}
              lang={lang}
              layout="column"
              linkClassName="inline-flex min-h-10 items-center hover:underline"
            />
          </nav>
        )}
      </div>
    </footer>
  );
}

/** Phones: the way round the site, at the thumb; the menu chosen for the bar, or Home, Menu and Sign in. */
export function PlatformBottomBar({ chrome, lang = "en" }: Props) {
  const { m, nav } = words(lang);
  const item = "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs";
  // Kaizena Flow's choice of menu for the bar (D949), as a store's (`StoreBottomBar`): its first top links, then the Menu button.
  const chosen = platformMenu(chrome, chrome.navigation.bottomMenuId);
  const resolved = chosen.map((entry) => ({ entry, link: platformMenuLink(entry, chrome.pages, builtIn(lang), chrome.terms, chrome.blog, pageLocaleOf(lang)) }));
  const links = barLinks(resolved.map(({ entry, link }) => ({ ...entry, resolved: link })), (entry) => entry.resolved !== null);
  return (
    <HidingBottomBar>
      <nav aria-label={m.shortcuts} className="flex">
        {links.length > 0 ? (
          links.map((entry, index) => {
            const link = entry.resolved!;
            const body = (
              <>
                <BarIconView name={barIcon(entry)} />
                <span className="max-w-full truncate px-1">{link.text}</span>
              </>
            );
            return link.external || entry.newTab ? (
              <a key={`${index}-${link.href}`} href={platformPath(lang, link.href)} className={item} {...(entry.newTab && { target: "_blank", rel: "noopener noreferrer" })}>
                {body}
              </a>
            ) : (
              <PolicyLink key={`${index}-${link.href}`} policy="intent" href={platformPath(lang, link.href)} className={item}>
                {body}
              </PolicyLink>
            );
          })
        ) : (
          <PolicyLink policy="intent" href={platformPath(lang, "/")} className={item}>
            <Icon name="home" />
            {nav.home}
          </PolicyLink>
        )}
        {/* The slide-out menu opens on any `data-open-menu` button. */}
        <button type="button" data-open-menu aria-haspopup="dialog" aria-label={m.openMenu} className={item}>
          <Icon name="menu" />
          {m.menu}
        </button>
        {links.length === 0 && (
          <PolicyLink policy="intent" href="/admin" className={item}>
            <Icon name="user" />
            {nav.signIn}
          </PolicyLink>
        )}
      </nav>
    </HidingBottomBar>
  );
}
