import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { escapeLike } from "@/lib/order-search";

import { col, typedRows } from "./typed-rows";

/**
 * A store's published courses where search engines, AI assistants (`llms.txt`) and the site's search find them (D1000, `docs/courses.md` C3). Only what anyone may
 * read is named: a course's page, and its lessons that are open to every visitor (every lesson of a course for anyone, a free preview of
 * any other); a lesson behind the lock is in no sitemap, as it tells search engines not to index it. Small on purpose: the sitemap and the
 * search page load it, never the course modules.
 */

export type IndexedCourse = {
  slug: string;
  title: string;
  summary: string | null;
  updatedAt: string;
  image: string | null;
  lessons: { slug: string; updatedAt: string }[];
};

/** The store's published courses, in the owner's order, with their open lessons in order. */
export async function indexedCourses(storeId: string): Promise<IndexedCourse[]> {
  const rows = await typedRows(
    z.object({
      slug: col.text,
      title: col.text,
      summary: col.textOrNull,
      updated_at: col.timestamp,
      image_url: col.textOrNull,
      lessons: z.array(z.object({ slug: z.string(), updated_at: z.string() })),
    }),
    sql`
      select c.slug, c.title, c.summary, c.updated_at, c.image_url,
             coalesce((select json_agg(json_build_object('slug', l.slug, 'updated_at', l.updated_at) order by l.position)
                         from commerce.course_lessons l
                        where l.store_id = c.store_id and l.course_id = c.id and (c.gate is null or l.preview)), '[]'::json) as lessons
        from commerce.courses c
       where c.store_id = ${storeId}::uuid and c.status = 'published'
       order by c.sort_order, c.created_at desc
    `,
  );
  return rows.map((r) => ({
    slug: r.slug,
    title: r.title,
    summary: r.summary,
    updatedAt: r.updated_at,
    image: r.image_url,
    lessons: r.lessons.map((l) => ({ slug: l.slug, updatedAt: new Date(l.updated_at).toISOString() })),
  }));
}

export type FoundCourse = { slug: string; title: string; summary: string | null; lessons: number };

/** The most courses a search shows above the products. */
export const COURSES_FOUND = 5;

/**
 * The published courses a search finds by their words (keyword only, no model: D72): the name, the summary or a lesson's name holding what
 * was typed, or a name close to it; a name that holds it first.
 */
export async function searchCourses(storeId: string, query: string): Promise<FoundCourse[]> {
  const words = query.trim().toLowerCase().slice(0, 100);
  if (!words) return [];
  const like = `%${escapeLike(words)}%`;
  return (
    await typedRows(
      z.object({ slug: col.text, title: col.text, summary: col.textOrNull, lessons: col.int }),
      sql`
        select c.slug, c.title, c.summary,
               (select count(*)::int from commerce.course_lessons l where l.store_id = c.store_id and l.course_id = c.id) as lessons
          from commerce.courses c
         where c.store_id = ${storeId}::uuid and c.status = 'published'
           and (lower(c.title) like ${like}
                or lower(coalesce(c.summary, '')) like ${like}
                or exists (select 1 from commerce.course_lessons l where l.store_id = c.store_id and l.course_id = c.id and lower(l.title) like ${like})
                or extensions.word_similarity(${words}, lower(c.title)) >= 0.5)
         order by lower(c.title) like ${like} desc, extensions.word_similarity(${words}, lower(c.title)) desc, c.sort_order
         limit ${COURSES_FOUND}
      `,
    )
  ).map((r) => ({ slug: r.slug, title: r.title, summary: r.summary, lessons: r.lessons }));
}
