import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { courseText } from "@/lib/course-text";
import { lockText } from "@/lib/lock-text";

import { col, typedRow } from "./typed-rows";

/**
 * The withdrawal consent of a basket of passes (D981, D998): what opens straight after payment, so the right of withdrawal ends. A page's pass
 * says the page opens; a course's (a pass a course's gate sells, `docs/courses.md` C2) says the course opens; a basket of both says both. Read
 * only for a basket whose digital lines are all passes (`digitalPages`), by the cart and by Buy now, so the sentence a button showed is the one
 * the cart asks (`agreedAll()`).
 */
export async function passConsent(storeId: string, lang: string, passVariants: readonly string[]): Promise<string> {
  const page = lockText(lang).passConsent;
  if (passVariants.length === 0) return page;
  const row = await typedRow(
    z.object({ courses: col.int, passes: col.int }),
    sql`select count(*) filter (where exists (
               select 1 from commerce.courses c where c.store_id = v.store_id and c.gate ->> 'pass' = v.product_id::text
             ))::int as courses,
             count(*)::int as passes
        from commerce.product_variants v
        where v.store_id = ${storeId}::uuid and v.id = any(${`{${passVariants.join(",")}}`}::uuid[])`,
  );
  if (!row || row.courses === 0) return page;
  const course = courseText(lang).buyConsent;
  return row.courses === row.passes ? course : `${page} ${course}`;
}
