import { ArticleView } from "@/components/article-view";
import { ScopedCss } from "@/components/custom-css";
import { PreviewBreakpoints } from "@/components/part-styles";
import { FontLinks } from "@/components/font-links";
import { PageArticle } from "@/components/page-article";
import { ProductLayoutView } from "@/components/product-parts";
import { StoreSiteFooter, StoreSiteHeader } from "@/components/site-parts";
import { siteFontFamilies } from "@/lib/fonts";
import { t } from "@/lib/i18n";
import type { PageContent, PageType } from "@/lib/page-content";
import { themeAttributes, themeCss } from "@/lib/theme";
import { bindPage } from "@/lib/field-binding";
import { CONTENT_WORDS } from "@/lib/admin-words/content";
import { SCREENS_WORDS } from "@/lib/admin-words/screens";
import { getProduct, listProducts } from "@/server/catalog";
import { requestAdminLang } from "@/server/admin-request-lang";
import { listEntries } from "@/server/content-entries";
import { typeOfLayout } from "@/server/content-types";
import { shownEntryFields } from "@/server/custom-fields";
import { siteFontStyle } from "@/server/fonts";
import type { Store } from "@/server/stores";

/**
 * A page's content drawn as the store's site will draw it, inside the admin (D127): the store's own CSS and the
 * page's kept inside the box, and each kind of page as the site draws it (a product layout with one of the store's
 * products, a header or footer in the store's first country, an article under its heading, a page as its rows).
 * Shared by the draft preview and the template preview. With `themed` the store's theme and fonts are applied too,
 * as the builder's canvas does, for a page that has no admin around it.
 */
export function PageDrawing({
  store,
  type,
  id,
  content,
  publishedAt,
  asked,
  themed = false,
  pins = false,
}: {
  store: Store;
  type: PageType;
  /** The page's id, or the template's: where a grid or form on it is placed. */
  id: string;
  content: PageContent;
  /** When an article was first published; null for a draft. */
  publishedAt: string | null;
  /** A product layout's preview (D79): `product`, the handle of the product it is shown with. */
  asked?: string | string[] | undefined;
  themed?: boolean;
  /** A preview link's review page (D975): rows and components marked for a client's comments. */
  pins?: boolean;
}) {
  const market = store.markets[0];
  const place = { pageId: id, owner: store.id, market: market?.code, ...(pins && { pins }) };
  const drawing = (
    // Whatever it draws stays inside the preview, even `position: fixed`.
    <div data-site-css="" className="flex flex-col gap-6 [contain:paint]">
      <ScopedCss css={[store.customCss, content.css]} root="[data-site-css]" />
      <PreviewBreakpoints owner={store.id} />
      {type === "product_layout" ? (
        <LayoutPreview store={store} layout={content} asked={asked} />
      ) : type === "entry_layout" ? (
        <EntryLayoutPreview store={store} id={id} layout={content} />
      ) : (type === "header" || type === "footer") && market ? (
        // As the store draws it (D80), in its first country, with its own logo, menus and details.
        <div className="overflow-hidden rounded-lg border border-border">
          {type === "header" ? (
            <StoreSiteHeader store={store} market={market} notice={null} layout={{ id, content }} />
          ) : (
            <StoreSiteFooter store={store} market={market} layout={{ id, content }} />
          )}
        </div>
      ) : type === "article" ? (
        // As the blog will show it (D57), in the store's main language.
        <ArticleView
          content={content}
          date={publishedAt}
          byline={content.author || store.name}
          lang={market?.lang ?? "en"}
          locale={market?.locale ?? "en-GB"}
          timeZone={store.timeZone}
          place={place}
          inAdmin
        />
      ) : (
        <PageArticle content={content} place={place} inAdmin />
      )}
    </div>
  );
  if (!themed) return drawing;
  // The site's fonts (D59) and the store's theme (D60), as the builder's canvas draws them.
  return (
    <div
      style={siteFontStyle(store.fonts)}
      className="min-w-0 bg-background text-foreground"
      {...themeAttributes(store.theme.settings)}
      data-theme-canvas=""
    >
      <FontLinks families={siteFontFamilies(store.fonts)} />
      <style>{themeCss(store.theme.settings, "[data-theme-canvas]")}</style>
      {drawing}
    </div>
  );
}

/**
 * A product layout's saved draft with one of the store's products (D79), in
 * its main market: the first product unless one is chosen.
 */
async function LayoutPreview({
  store,
  layout,
  asked,
}: {
  store: Store;
  layout: PageContent;
  asked: string | string[] | undefined;
}) {
  const market = store.markets[0];
  const products = market ? await listProducts(store.id, market) : [];
  const chosen = products.find((p) => p.handle === asked) ?? products[0];
  const product = chosen && market ? await getProduct(store.id, market, chosen.handle) : null;
  const w = SCREENS_WORDS[await requestAdminLang()].layoutPreview;
  if (!market || !product) return <p className="text-sm text-muted">{w.noProduct}</p>;
  return (
    <>
      <form className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1 font-medium">
          {w.shownWith}
          <select
            name="product"
            defaultValue={product.handle}
            className="min-h-10 rounded-md border border-border bg-background px-3"
          >
            {products.map((p) => (
              <option key={p.handle} value={p.handle}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-10 rounded-md border border-border px-4 font-medium">
          {w.show}
        </button>
      </form>
      <div className="rounded-lg border border-border py-8">
        <ProductLayoutView layout={layout} ctx={{ store, market, product, m: t(market.lang) }} inAdmin />
      </div>
    </>
  );
}

/**
 * A type's entry layout (D326) drawn with its first published entry: its bound blocks showing that entry's fields, as an entry's page
 * draws it. With no published entry, the blocks follow their fallback rule.
 */
async function EntryLayoutPreview({ store, id, layout }: { store: Store; id: string; layout: PageContent }) {
  const market = store.markets[0];
  const type = await typeOfLayout(store.id, id);
  const [first] = type ? await listEntries(store.id, type.id) : [];
  const fields = market && first?.published ? await shownEntryFields(store.id, first.id, market.locale, market.lang, market.slug) : [];
  const w = CONTENT_WORDS[await requestAdminLang()].layout;
  return (
    <>
      {!first?.published && <p className="text-sm text-muted">{w.previewNoEntry}</p>}
      <PageArticle content={bindPage(layout, fields)} place={{ pageId: null, owner: store.id, market: market?.code }} inAdmin />
    </>
  );
}
