import type { Metadata } from "next";
import { Suspense } from "react";

import { MenuEditor, type MenuUse } from "@/components/admin/menu-editor";
import { BAR_ICONS } from "@/server/stores";
import { STORE_KINDS } from "@/components/admin/menu-links";
import { PAGE_TYPE_COPY } from "@/components/admin/page-type-copy";
import { t } from "@/lib/i18n";
import type { PageType } from "@/lib/page-content";
import { termTargets } from "@/lib/taxonomy";
import { requirePermission } from "@/server/permissions";
import { listStoreMenus, menuUses } from "@/server/menus";
import { listMenuProducts } from "@/server/navigation";
import { uploadsEnabled } from "@/server/media";
import { listMenuPages } from "@/server/pages";
import { listTerms } from "@/server/taxonomy";
import { PageHeader } from "@/components/admin/ui";
import { AdminTextScope } from "@/components/admin/admin-text";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { fillWords } from "@/lib/admin-fill";
import { areaTexts } from "@/lib/admin-area";
import { WEBSITE_WORDS } from "@/lib/admin-words/website";
import { WEBSITE_MENUS_WORDS } from "@/lib/admin-words/website-menus";
import { WEBSITE_PICK_WORDS } from "@/lib/admin-words/website-pick";

import { uploadImageAction } from "../products/actions";
import { deleteMenuAction, saveMenuAction } from "./actions";
import { stageMenuAction } from "../staging/actions";
import { openStagingOf } from "@/server/site-staging";
import { ButtonLink } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Menus" };

/**
 * The store's menus (D85), edited one at a time as in WordPress: `?menu=`
 * chooses one (`new` for a new one; the first one without). Menus show
 * wherever they are chosen: the standard header and footer, and menu
 * components in pages, headers and footers.
 */
export default async function MenusPage({ params, searchParams }: PageProps<"/admin/[store]/menus">) {
  const { store, account } = await requirePermission((await params).store, "website:read");
  const lang = adminLangOf(account.adminLocale);
  const w = WEBSITE_WORDS[lang].menusPage;
  return (
    <AdminTextScope texts={areaTexts(lang, { websitePick: WEBSITE_PICK_WORDS, websiteMenus: WEBSITE_MENUS_WORDS })}>
    <div className="flex flex-col gap-6">
      <PageHeader title={w.title} description={<><span className="sm:hidden">{w.lead}</span><span className="max-sm:hidden">{fillWords(w.description, { store: store.name })}</span></>} />
      {/* The menu chosen in the address is read per request. */}
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-card" />}>
        <Menus storeSlug={store.slug} searchParams={searchParams} />
      </Suspense>
    </div>
    </AdminTextScope>
  );
}

async function Menus({ storeSlug, searchParams }: { storeSlug: string; searchParams: PageProps<"/admin/[store]/menus">["searchParams"] }) {
  const { store, account } = await requirePermission(storeSlug, "website:read");
  const lang = adminLangOf(account.adminLocale);
  const w = WEBSITE_WORDS[lang].menusPage;
  const { menu: wanted, staged: stagedParam } = await searchParams;
  // A change staged for the open staging set (D358): kept in the set and saved when it goes live, never here.
  const staging = stagedParam === "1" ? await openStagingOf(store.id) : null;
  const [menus, uses, products, terms, pages, articles, blogTerms] = await Promise.all([
    listStoreMenus(store.id),
    menuUses(store.id),
    listMenuProducts(store.id, store.localization.locales[0] ?? "en-GB"),
    listTerms({ storeId: store.id, contentType: "product" }),
    listMenuPages(store.id),
    listMenuPages(store.id, "article"),
    listTerms({ storeId: store.id, contentType: "article" }),
  ]);
  const chosen = wanted === "new" ? null : (menus.find((m) => m.id === wanted) ?? menus[0] ?? null);
  const base = `/admin/${store.slug}/menus`;

  const names = new Intl.DisplayNames([ADMIN_LANG_FACTS[lang].locale], { type: "language" });
  const languages = [...new Map(store.markets.map((m) => [m.locale, m])).values()].map((market) => {
    const m = t(market.lang);
    return {
      locale: market.locale,
      name: names.of(market.locale) ?? market.locale,
      defaults: {
        home: store.frontPageId ? m.home : m.allProducts,
        products: m.allProducts,
        account: m.account.title,
        cart: m.cart,
        blog: m.blog,
      },
    };
  });

  const use = chosen ? uses.get(chosen.id) : undefined;
  const usedIn: MenuUse[] = [
    ...(use?.standard ?? []).map((place) => ({
      label: place === "header" ? w.header : place === "footer" ? w.footer : w.bottomBar,
      href: `/admin/${store.slug}/settings/navigation`,
    })),
    ...(use?.pages ?? []).map((page) => ({
      label: `${w.pageTypes[page.type as PageType] ?? w.pageTypes.page}: ${page.title || w.untitled}`,
      href: `/admin/${store.slug}/${PAGE_TYPE_COPY[page.type as PageType]?.segment ?? "pages"}/${page.id}`,
    })),
  ];

  const stagedMenu = staging && chosen ? staging.menus[chosen.id] : undefined;
  const sw = WEBSITE_WORDS[lang].staging;
  return (
    <>
    {staging && chosen && (
      <div className="flex flex-wrap items-center gap-3 rounded-panel border border-warning-line bg-warning-soft p-3 text-sm text-warning-text" data-staged-menu>
        <span className="flex-1">{sw.stagedMenuNote}</span>
        <ButtonLink kind="quiet" size="dense" href={`/admin/${store.slug}/staging`}>
          {sw.backToStaging}
        </ButtonLink>
      </div>
    )}
    <MenuEditor
      key={`${chosen?.id ?? "new"}${staging ? ":staged" : ""}`}
      menus={menus.map(({ id, name }) => ({ id, name }))}
      menu={
        stagedMenu && chosen
          ? { id: chosen.id, name: stagedMenu.name, items: stagedMenu.items as typeof chosen.items }
          : (chosen ?? { id: null, name: menus.length === 0 ? w.mainMenu : "", items: [] })
      }
      uses={usedIn}
      basePath={base}
      languages={languages}
      // A label for one country over its language (D338), for a store with several countries.
      countries={store.keptMarkets.length > 1 ? store.keptMarkets.map((m) => ({ code: m.code, locale: m.ownLocale, name: m.name })) : []}
      kinds={STORE_KINDS.map((k) => ({ ...k, label: w.kinds[k.kind as keyof typeof w.kinds] ?? k.label }))}
      targets={{
        // A store's pages by address (D54); a page shows in the menu once it is published.
        page: pages.map((p) => ({ value: p.slug, title: p.title, note: p.published ? undefined : w.notPublished })),
        product: products.map((p) => ({ value: p.handle, title: p.title, note: p.status === "draft" ? w.draft : undefined })),
        ...termTargets(terms),
        // Articles by address and blog categories (D57).
        article: articles.map((a) => ({ value: a.slug, title: a.title, note: a.published ? undefined : w.notPublished })),
        blogCategory: termTargets(blogTerms).category,
      }}
      copy={{
        siteLinks: w.siteLinks,
        sections: w.sections,
        urlHint: w.urlHint,
        urlPlaceholder: w.urlPlaceholder,
      }}
      save={staging && chosen ? stageMenuAction.bind(null, store.slug) : saveMenuAction.bind(null, store.slug)}
      upload={uploadsEnabled() ? uploadImageAction.bind(null, store.slug) : null}
      barIcons={BAR_ICONS}
      remove={deleteMenuAction.bind(null, store.slug)}
    />
    </>
  );
}
