import { pageBlocks, withChildren, type PageContent, type PageType } from "@/lib/page-content";
import { pageIssues, refusedIssues } from "@/lib/page-a11y";
import { productBlocks } from "@/lib/product-layout";
import { siteLayoutProblem } from "@/lib/site-layout";
import { displayFactsProblem } from "@/lib/visibility";
import { lockOf, lockTypeProblem } from "@/lib/content-lock";

/** Whose pages: a store's id, or null for Kaizen's own. */
type PageOwner = string | null;

/**
 * What a page of a type may hold, beyond `pageInput`: checked when a page
 * is saved, when a global part (D98) changes the pages that use it, and in
 * the browser before a part is dropped on the other page of a dual page
 * (D412), so both ask the same question.
 */
export function pageRulesProblem(owner: PageOwner, kind: PageType, content: PageContent, variantOf: PageType | null = null, house = false): string | null {
  // A version made for an A/B test (D148) holds what the page it is a version of may hold: a page, a product layout, a header or a footer.
  const type: PageType = kind === "variant" ? (variantOf ?? "page") : kind;
  // Kaizena Flow's own store (D466) serves Kaizena Flow's site (D484): its pages may hold Kaizena Flow's own parts too, as the builder
  // offers them there (D469 step 4), its plans, the domain search, the list of themes and *Start your store*.
  const kaizen: PageOwner = house ? null : owner;
  return (
    ownerGridProblem(owner, content.rows) ??
    productLayoutProblem(owner, type, content) ??
    entryLayoutProblem(type, content) ??
    siteLayoutProblem(owner, type, content, house) ??
    searchProblem(owner, type, content) ??
    plansProblem(kaizen, type, content) ??
    domainSearchProblem(kaizen, content) ??
    themeStoreProblem(kaizen, type, content) ??
    customFieldProblem(owner, type, content) ??
    storePartProblem(owner, type, content) ??
    lockPlaceProblem(type, content) ??
    // Who sees a part (D179 phase 4): Kaizen's pages ask only what exists there, a header or footer no address parameters.
    displayFactsProblem(content.rows, owner === null ? "kaizen" : "store", type)
  );
}

/**
 * A lock (D974) is for a page or an article: never a header, footer or layout, and never a working page (the cart, the checkout, My
 * account), whose shop components every buyer must reach.
 */
function lockPlaceProblem(type: PageType, content: PageContent): string | null {
  const problem = lockTypeProblem(content.rows, type);
  if (problem) return problem;
  if (lockOf(content) && pageBlocks(content).some((block) => block.type === "storePart")) return "A working page (the cart, the checkout, My account) cannot be locked.";
  return null;
}

/** The store's search (D112) is drawn in a store's pages and articles: Kaizen has no store to search, and headers, footers and product layouts have their own components. */
function searchProblem(owner: PageOwner, type: PageType, content: PageContent): string | null {
  if (!pageBlocks(content).some((block) => block.type === "search")) return null;
  if (owner === null) return "Search belongs in a store's pages.";
  if (type !== "page" && type !== "article") return "Search belongs in a store's pages and articles.";
  return null;
}

/** Kaizena Flow's extensions are its own to sell; the Plans component shows a store's own plans on its pages and articles (D912). */
function plansProblem(owner: PageOwner, type: PageType, content: PageContent): string | null {
  if (owner !== null && pageBlocks(content).some((block) => block.type === "extensions")) return "Kaizena Flow's extensions belong on Kaizena Flow's own pages.";
  if (owner !== null && type !== "page" && type !== "article" && pageBlocks(content).some((block) => block.type === "plans")) {
    return "The Plans component belongs in a store's pages and articles.";
  }
  return null;
}

/** The domain search (D315) sells through Kaizena Flow's own sign-up: only Kaizena Flow's own pages hold it. */
function domainSearchProblem(owner: PageOwner, content: PageContent): string | null {
  if (owner !== null && pageBlocks(content).some((block) => block.type === "domainSearch")) return "The domain search belongs on Kaizena Flow's own pages.";
  return null;
}

/** The theme store's parts (D285) show the platform's themes: only Kaizena Flow's own pages hold them, never its articles, header or footer. */
function themeStoreProblem(owner: PageOwner, type: PageType, content: PageContent): string | null {
  if (!pageBlocks(content).some((block) => block.type === "themeStore")) return null;
  if (owner !== null) return "The theme store's parts belong on Kaizena Flow's own pages.";
  if (type !== "page") return "The theme store's parts belong in Kaizena Flow's pages, not its articles, header or footer.";
  return null;
}

/** Custom fields (D118) belong to the page or article they are on, so only a store's pages and articles hold the component: Kaizen has none, and headers, footers and product layouts (which have their own product part) show no page's fields. */
function customFieldProblem(owner: PageOwner, type: PageType, content: PageContent): string | null {
  if (!pageBlocks(content).some((block) => block.type === "customField" || block.type === "fieldLoop")) return null;
  if (owner === null) return "Custom fields belong in a store's pages and articles.";
  if (type !== "page" && type !== "article") {
    // A header, footer or product layout has no page of its own to take fields from: only the store's own fields (D120) can be shown there.
    const foreign = pageBlocks(content).some((block) => block.type === "fieldLoop" || (block.type === "customField" && block.source !== "store"));
    if (foreign) return "Custom fields belong in a store's pages and articles; in a header, footer or product layout the component can only show the store's own fields (choose The store), and a product layout has its own Custom fields part.";
  }
  return null;
}

/** A store's working pages (D113) are components of a store's pages, not of articles, headers, footers or Kaizen's own. */
function storePartProblem(owner: PageOwner, type: PageType, content: PageContent): string | null {
  if (!pageBlocks(content).some((block) => block.type === "storePart")) return null;
  if (owner === null || type !== "page") return "The cart, checkout, account and other shop components belong in a store's pages.";
  return null;
}

/**
 * Product components (D79) show the product a layout is used for, so only a
 * store's product layouts hold them, and a layout has no categories or tags.
 */
function productLayoutProblem(owner: PageOwner, type: PageType, content: PageContent): string | null {
  const parts = productBlocks(content).length > 0;
  if (type !== "product_layout") return parts ? "Product components belong in product layouts, which show a product." : null;
  if (owner === null) return "Product layouts are a store's.";
  if (content.categories.length > 0 || content.tags.length > 0) return "A product layout has no categories or tags.";
  return null;
}

/** A content type's entry page (D326) shows an entry: it has no categories or tags of its own. */
function entryLayoutProblem(type: PageType, content: PageContent): string | null {
  if (type === "entry_layout" && (content.categories.length > 0 || content.tags.length > 0)) return "An entry page has no categories or tags.";
  return null;
}

/**
 * A store's grids of products always show its own (D53), in the shopper's
 * market; Kaizen's name the store and market.
 */
function ownerGridProblem(owner: PageOwner, rows: PageContent["rows"]): string | null {
  for (const block of rows.flatMap((r) => r.columns.flatMap((c) => withChildren(c.blocks)))) {
    if (block.type !== "contentGrid" || block.source.type !== "products") continue;
    if (owner === null && (!block.source.storeId || !block.source.market)) {
      return "Choose the store and market for each content grid of products.";
    }
    if (owner === null && block.source.recommend) {
      return "Recommendations work on a store's own pages, not on Kaizena Flow's.";
    }
    if (owner !== null && block.source.storeId && block.source.storeId !== owner) {
      return "A content grid on a store's page shows that store's own products.";
    }
  }
  return null;
}

/**
 * What the checkout page may not hold (wave 1, 1e, docs/wave-1-trust.md 2.5): an `html` block or a video that embeds another
 * site, which the checkout's Content-Security-Policy would block and which are exactly the owner-script risk it is there for.
 * Refused, never asked about: for a page chosen for the checkout role when it is saved, when it is chosen, and when a global part
 * reaches it.
 */
export function payPageProblem(content: Pick<PageContent, "rows" | "title">): string | null {
  const refused = refusedIssues(pageIssues(content, { checkout: true }));
  if (refused.length === 0) return null;
  return `The checkout page cannot hold ${refused.length === 1 ? "this" : "these"}: ${[...new Set(refused.map((i) => i.where))].join(", ")}. Card payments run in the checkout's own secure form, and a block from another site would be blocked there. Use a picture or text instead.`;
}
