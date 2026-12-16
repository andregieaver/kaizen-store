import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

import { readDb } from "@/db/client";
import { articlePath, blogOfArticle } from "@/lib/blogs";
import { pagesTag } from "@/lib/cache-tags";
import { pageKnowledgeText } from "@/lib/knowledge";
import { parsePageContent } from "@/lib/page-content";
import { localizePage } from "@/lib/page-translation";
import type { SiteDoc } from "@/lib/site-search";

import { storeBlogs } from "./blogs";
import { owned } from "./owned";
import { col, typedRows } from "./typed-rows";

/** The most documents a search reads, and the most of each one's words: enough for a website, a bound for a large blog. */
const MAX_DOCS = 400;
const MAX_TEXT = 6000;

const docRow = z.object({ id: col.uuid, type: z.enum(["page", "article"]), slug: col.text, published: z.unknown() });

/**
 * A store's published pages and articles as its site search reads them (D1027 part 3), in a language (`locale`; null, the pages' own):
 * each one's title and the words any visitor reads (`pageKnowledgeText()`: no part for members only), at its address; a blog's own
 * listing page is left out (the blog is at its address). Pages as the store lists them, then articles newest first. Cached with the
 * pages for an hour, as the published-page list is: a publish of a page's body alone does not refresh `pages:{store}` (bloat review step 2.14).
 */
export async function siteSearchDocs(storeId: string, locale: string | null): Promise<SiteDoc[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(pagesTag(storeId));
  const [rows, blogs] = await Promise.all([
    typedRows(
      docRow,
      sql`
        select id, type, slug, published from commerce.pages
        where ${owned(storeId)} and type in ('page', 'article') and published_at is not null
        order by (type = 'article'), case when type = 'page' then created_at end,
          case when type = 'article' then coalesce(first_published_at, published_at) end desc, slug
        limit ${MAX_DOCS}
      `,
      readDb(),
    ),
    storeBlogs(storeId),
  ]);
  const listings = new Set(blogs.flatMap((blog) => (blog.listingPageId ? [blog.listingPageId] : [])));
  return rows.flatMap((row): SiteDoc[] => {
    const content = parsePageContent(row.published);
    if (!content || listings.has(row.id)) return [];
    const local = localizePage(content, locale);
    const blog = row.type === "article" ? blogOfArticle(blogs, content) : null;
    const path = row.type === "page" ? `/${row.slug}` : blog ? articlePath(blog, row.slug) : `/blog/${row.slug}`;
    const text = pageKnowledgeText(local).replace(/\s+/g, " ").trim().normalize("NFC").slice(0, MAX_TEXT);
    return [{ id: row.id, kind: row.type, path, title: local.title.normalize("NFC"), text, ...(content.markets?.length ? { markets: content.markets } : {}) }];
  });
}
