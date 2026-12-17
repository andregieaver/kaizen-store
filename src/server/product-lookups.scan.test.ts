import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A read of a product's pictures, variants or purchase options names the product's store (bloat review step 2.19's finding, D1035;
 * `selling_plans`, D1038). The three tables are indexed by `(store_id, product_id, …)`, so a lookup by `product_id` alone cannot use
 * the index and, on a platform of many stores, reads every store's rows. Their foreign keys are `(store_id, product_id)`:
 * `v.store_id = p.store_id` beside `v.product_id = p.id` never changes a row. The store counts only where the table's own `store_id` is
 * compared on the left (`=` or `in`): a mention, such as a column handed to a helper or another table's `va.store_id = v.store_id`, does not.
 */

const ROOT = join(__dirname, "..", "..");

/** Words that can follow a table's name where it has no alias. */
const NOT_ALIAS = new Set([
  "on", "where", "join", "left", "right", "inner", "cross", "using", "order", "group", "limit", "set", "values", "returning", "and", "or",
  "union", "select", "from", "lateral", "for", "natural", "full",
]);

/** The statement from just after `at` to the end of its parenthesis: a subquery's own text, or the whole statement's. */
function scopeFrom(text: string, at: number): string {
  let depth = 0;
  const stop = Math.min(text.length, at + 3000);
  for (let i = at; i < stop; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth < 0) return text.slice(at, i);
  }
  return text.slice(at, stop);
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Each place in `source` that looks a picture, variant or purchase option up by `product_id` without naming its store: its line and its words. */
export function unscopedLookups(source: string): { line: number; text: string }[] {
  const found: { line: number; text: string }[] = [];
  const table = /commerce\.(product_media|product_variants|selling_plans)\b(?:\s+(?:as\s+)?([a-z_][a-z0-9_]*))?/gi;
  for (let m = table.exec(source); m; m = table.exec(source)) {
    const bare = !m[2] || NOT_ALIAS.has(m[2].toLowerCase());
    const alias = bare ? m[1] : m[2];
    const scope = scopeFrom(source, m.index + (bare ? `commerce.${m[1]}`.length : m[0].length));
    const own = bare ? `(?:${escape(alias)}\\.)?` : `${escape(alias)}\\.`;
    const byProduct = new RegExp(`(?<![\\w.])${own}product_id\\s*(?:=|\\bin\\b)`, "i").test(scope);
    const namesStore = new RegExp(`(?<![\\w.])${own}store_id\\s*(?:=|\\bin\\b)`, "i").test(scope);
    if (byProduct && !namesStore) {
      found.push({ line: source.slice(0, m.index).split("\n").length, text: `${m[0]} ${scope.replace(/\s+/g, " ").trim().slice(0, 90)}` });
    }
  }
  return found;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe("a product's pictures, variants and purchase options are looked up with its store", () => {
  it("finds a lookup by product alone and passes one that names the store", () => {
    expect(unscopedLookups("select 1 from commerce.product_variants v where v.product_id = p.id and v.active")).toHaveLength(1);
    expect(unscopedLookups("(select url from commerce.product_media\n where product_id = p.id order by position limit 1)")).toHaveLength(1);
    expect(unscopedLookups("join commerce.product_variants v on v.product_id = p.id and v.active where p.store_id = $1")).toHaveLength(1);
    expect(unscopedLookups("from commerce.product_variants v where v.store_id = p.store_id and v.product_id = p.id")).toEqual([]);
    expect(unscopedLookups("(select url from commerce.product_media where store_id = p.store_id and product_id = p.id)")).toEqual([]);
    // A variant found by its id and its product read from it is no lookup by product.
    expect(unscopedLookups("join commerce.product_variants v on v.id = l.variant_id join commerce.products p on p.id = v.product_id")).toEqual([]);
    // Only the subquery's own words count: a store named outside it does not cover it.
    expect(unscopedLookups("where v.store_id = $1 and exists (select 1 from commerce.product_media m where m.product_id = v.product_id)")).toHaveLength(1);
    // Purchase options too (D1038), and a store only mentioned, not compared, does not count.
    expect(unscopedLookups("(select max(sp.discount_percent) from commerce.selling_plans sp where sp.product_id = p.id and sp.active)")).toHaveLength(1);
    expect(unscopedLookups("from commerce.selling_plans sp where sp.product_id = $1 and sp.active and ${plansOffered(sql`sp.store_id`)}")).toHaveLength(1);
    expect(unscopedLookups("from commerce.selling_plans sp where sp.store_id = $2 and sp.product_id = $1 and ${plansOffered(sql`sp.store_id`)}")).toEqual([]);
    // Its store on the right of another table's comparison ties that table to it, not it to the product's store.
    expect(unscopedLookups("from commerce.product_variants pv left join x va on va.store_id = pv.store_id where pv.product_id = p.id")).toHaveLength(1);
  });

  it("names the store in every lookup in src", () => {
    const found = sourceFiles(join(ROOT, "src")).flatMap((file) =>
      unscopedLookups(readFileSync(file, "utf8")).map((hit) => `${relative(ROOT, file)}:${hit.line}: ${hit.text}`),
    );
    expect(found, "name the product's store beside its id: v.store_id = p.store_id and v.product_id = p.id").toEqual([]);
  });
});
