import { lockOf } from "@/lib/content-lock";
import { boxMark, ownBoxCss } from "@/lib/part-css";
import type { Metadata } from "next";

import { JsonLdScript } from "@/components/json-ld";
import { PageArticle, pageRoomClass } from "@/components/page-article";
import { PageEditLink } from "@/components/page-edit-link";
import { CustomCss } from "@/components/custom-css";
import { KaizenSiteHeader } from "@/components/site-parts";
import { HeaderOverlayMark, PageHeaderMark } from "@/components/store-chrome";
import { pageExcerpt } from "@/lib/page-content";
import { headerOverlays } from "@/lib/site-layout";
import type { PageContent } from "@/lib/page-content";
import { PLATFORM_LANG_FACTS, pageLocaleOf, platformPath, type PlatformLang } from "@/lib/platform-lang";
import { localizePage } from "@/lib/page-translation";
import { linksIn } from "@/lib/platform-links";
import { siteUrl } from "@/lib/site";
import { pageJsonLd } from "@/lib/structured-data";
import type { ThemeStorePart } from "@/lib/theme-store-parts";
import type { PublishedPage } from "@/server/page-reads";
import { PLATFORM_DEFAULTS } from "@/server/seo";
import { getPlatformChrome } from "@/server/platform-navigation";
import { headerLayoutById, siteLayoutFor } from "@/server/site-layouts";

/**
 * One of Kaizen's published pages as the site shows it (D42): at its own address, or, chosen for a place of its own
 * (D143), as its front page, blog or 404 page, or the theme store's list or a theme's page (D285), which it then draws at the
 * place's address.
 */

/**
 * A page of Kaizena Flow's as it reads in `lang` (D312 P4): its texts in that language where they are written, else the English, and its
 * links to the site's own pages in that language too (`linksIn()`), so a visitor stays in it.
 */
export function inPlatformLang(content: PageContent, lang: PlatformLang): PageContent {
  return linksIn(localizePage(content, pageLocaleOf(lang)), lang);
}

/**
 * The page's own search and sharing texts, over Kaizen's; `url` is its English address (D312: the address in `lang` is the canonical one,
 * and `languages` its addresses in the site's languages, from `languageMeta()`).
 */
export function platformPageMetadata(page: PublishedPage, url: string, { lang = "en", languages }: { lang?: PlatformLang; languages?: Record<string, string> } = {}): Metadata {
  const c = inPlatformLang(page.content, lang);
  const title = c.seo.title || c.title;
  const description = c.seo.description || pageExcerpt(c) || PLATFORM_DEFAULTS.description;
  const images = c.thumbnail
    ? [{ url: c.thumbnail.url, alt: c.thumbnail.alt || c.title, width: c.thumbnail.width, height: c.thumbnail.height }]
    : [{ url: "/og.png", alt: "Kaizena Flow", width: 1200, height: 630 }];
  return {
    // The page's own search title is used as written; otherwise "Title · Kaizen".
    title: c.seo.title ? { absolute: c.seo.title } : c.title,
    description,
    alternates: { canonical: platformPath(lang, url), ...(languages && { languages }) },
    ...(!c.searchEngines && { robots: { index: false } }),
    openGraph: { type: "article", siteName: "Kaizena Flow", locale: PLATFORM_LANG_FACTS[lang].ogLocale, url: platformPath(lang, url), title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export async function PlatformPageView({
  page,
  url,
  front = false,
  query,
  themeSlug,
  themeParts,
  inThemeStore = false,
  jsonLd = true,
  lang = "en",
}: {
  page: PublishedPage;
  /** The language the site is drawn in (D312); `url` stays the English address. */
  lang?: PlatformLang;
  url: string;
  front?: boolean;
  /** The address's parameters, read only by a part shown by conditions (D179 phase 4). */
  query?: Promise<Record<string, string | string[] | undefined>>;
  /** On the page chosen for a theme's page (D285): the theme the address names, which its theme store components draw. */
  themeSlug?: string;
  /** With it, the parts that have something for that theme (`themePartsWith()`). */
  themeParts?: readonly ThemeStorePart[];
  /** Drawn by the theme store's own route (`GridPlace.inThemeStore`), whose links are paths in it. */
  inThemeStore?: boolean;
  /** The page's own structured data; off where the route writes its own (a theme's page describes the theme). */
  jsonLd?: boolean;
}) {
  const c = inPlatformLang(page.content, lang);
  const origin = siteUrl();
  // Kaizen's header may lie over its pages (D80), over a front page's first row too. A page with a header of its own (`PageContent.header`,
  // the special pages' *Header*) draws it above itself, and the site's gives way to it (`PageHeaderMark`), as on a store's page.
  const [site, chosen] = await Promise.all([siteLayoutFor(null, "header"), page.content.header ? headerLayoutById(null, page.content.header) : null]);
  const own = chosen && chosen.id !== site?.id ? chosen : null;
  const header = own ?? site;
  const over = headerOverlays(header?.content.overlay, { front, categories: c.categories, tags: c.tags, rows: c.rows });
  const chrome = own ? await getPlatformChrome() : null;
  return (
    <>
    {own && chrome && (
      <>
        <PageHeaderMark />
        <CustomCss css={own.content.css} name={`header-${own.id}`} />
        <KaizenSiteHeader chrome={chrome} layout={own} lang={lang} pageOwn />
      </>
    )}
    {/* Room above the first row where it draws no box; none under the last, so the page meets the footer. */}
    <main
      id="main"
      className={`w-full flex-1 ${pageRoomClass(c, "pt-10", "")}`}
      data-header-overlay={over ? "" : undefined}
      {...boxMark("page", [...c.categories, ...c.tags], c.box)}
    >
      {c.box && <style>{ownBoxCss(c.box)}</style>}
      {over && <HeaderOverlayMark />}
      {jsonLd && (
        <JsonLdScript
          data={pageJsonLd({
            origin,
            url: `${origin}${platformPath(lang, url)}`,
            title: c.title,
            description: c.seo.description || pageExcerpt(c),
            locked: lockOf(c) !== null,
            image: c.thumbnail?.url ?? null,
            publishedAt: page.publishedAt,
          })}
        />
      )}
      {/* Words are edited in place only in English, the page as written (D192): another language's are the builder's translate mode's. */}
      <PageArticle content={c} place={{ pageId: page.id, owner: null, query, lang, ...(themeSlug && { themeSlug, themeParts }), ...(inThemeStore && { inThemeStore }) }} editable={lang === "en"} />
      <PageEditLink pageId={page.id} textEditable={lang === "en"} />
    </main>
    </>
  );
}
