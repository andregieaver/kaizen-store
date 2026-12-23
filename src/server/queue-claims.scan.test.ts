import ts from "typescript";
import { describe, expect, it } from "vitest";

import { SRC, files, read, rel } from "@/test/import-walk";

/**
 * A select that locks its rows and stops at a limit stands where Postgres works it out once: as a CTE, the way every job claims its batch
 * (`with due as materialized (select … limit n for update skip locked) update … from due where t.id = due.id`), or as the one value a
 * column is compared with. In `in (…)`, `any (…)`, `from (…)` or a join, Postgres may run it again for each row of the outer table; every
 * run passes over the rows the statement has changed already and finds the next ones, so the limit is no limit: a job's run grew as large
 * as its backlog. `queue-claims.int.test.ts` runs each queue's own claim. What a name stands for (`in (${due})`) is not seen.
 */

/** A row lock of any strength; `of x`, `skip locked` and `nowait` may follow. */
const LOCK = /\bfor\s+(?:no\s+key\s+update|update|key\s+share|share)\b/gi;
const LIMIT = /\blimit\b|\bfetch\s+(?:first|next)\b/i;
/** What stands before a select that is worked out once: a CTE's name, a comparison with one value, or `array`. */
const ONCE = /(?:\bas(?:\s+(?:not\s+)?materialized)?|[=<>]|\barray)\s*$/i;

/** `text` as long as it was, its lines kept and the rest of it blank. */
const blank = (text: string) => text.replace(/[^\n]/g, " ");

/** The outermost templates of `source`, each with the code of its `${…}` blanked and the words of the templates in there kept in place. */
function templates(source: string): { at: number; text: string }[] {
  const tree = ts.createSourceFile("source.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: { at: number; text: string }[] = [];
  const visit = (node: ts.Node): void => {
    if (!ts.isTemplateExpression(node) && !ts.isNoSubstitutionTemplateLiteral(node)) return ts.forEachChild(node, visit);
    const at = node.getStart(tree);
    let text = blank(source.slice(at, node.end));
    const keep = (from: number, to: number) => {
      text = text.slice(0, from - at) + source.slice(from, to) + text.slice(to - at);
    };
    const words = (part: ts.Node): void => {
      if (ts.isNoSubstitutionTemplateLiteral(part) || ts.isTemplateTail(part)) keep(part.getStart(tree) + 1, part.end - 1);
      else if (ts.isTemplateHead(part) || ts.isTemplateMiddle(part)) keep(part.getStart(tree) + 1, part.end - 2);
      ts.forEachChild(part, words);
    };
    words(node);
    found.push({ at, text: text.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, blank) });
  };
  visit(tree);
  return found;
}

/** The parentheses around `at`, or null where there are none. */
function around(text: string, at: number): { open: number; close: number } | null {
  let depth = 0;
  let open = at;
  while (--open >= 0) {
    if (text[open] === ")") depth++;
    else if (text[open] === "(" && depth-- === 0) break;
  }
  if (open < 0) return null;
  depth = 0;
  let close = at;
  while (++close < text.length) {
    if (text[close] === "(") depth++;
    else if (text[close] === ")" && depth-- === 0) break;
  }
  return { open, close };
}

/** A select's own words, without those of the parentheses in it. */
function own(words: string): string {
  let depth = 0;
  return [...words].filter((c) => (c === "(" ? depth++ === 0 : c === ")" ? --depth === 0 : depth === 0)).join("");
}

/** Each select in parentheses that locks its rows and stops at a limit: its line, whether it is worked out once, and its words. */
function lockedBatches(source: string): { line: number; once: boolean; text: string }[] {
  return templates(source).flatMap(({ at, text }) =>
    [...text.matchAll(LOCK)].flatMap((lock) => {
      const paren = around(text, lock.index);
      if (!paren || !LIMIT.test(own(text.slice(paren.open + 1, paren.close)))) return [];
      const line = source.slice(0, at + paren.open).split("\n").length;
      const before = text.slice(0, paren.open);
      return [{ line, once: ONCE.test(before), text: `${before.slice(-40)}${text.slice(paren.open, paren.close + 1)}`.replace(/\s+/g, " ").trim() }];
    }),
  );
}

describe("a locked batch is picked once", () => {
  const seen = files(SRC)
    .filter((file) => read(file).match(LOCK))
    .flatMap((file) => lockedBatches(read(file)).map((batch) => ({ ...batch, file: rel(file) })));

  it("in every statement in src", () => {
    const again = seen.filter((batch) => !batch.once).map(({ file, line, text }) => `src/${file}:${line}: ${text.slice(0, 160)}`);
    expect(again, "pick the rows in a CTE and join it: with due as materialized (select … limit n for update skip locked) update … from due").toEqual([]);
  });

  it("reads the claims there are", () => {
    expect(seen.length).toBeGreaterThan(20);
  });

  it("notices each place a select may run again, however its lock and its limit are written", () => {
    const once = (statement: string) => lockedBatches(`const q = sql\`${statement}\`;`).map((batch) => batch.once);
    const select = "select id from q where due_at <= now() order by due_at limit 20 for update skip locked";
    for (const statement of [
      `update q set taken = true where id in (${select}) returning id`,
      `with claimed as (update q set taken = true where id in (${select}) returning id) select * from claimed`,
      `update q set taken = true where id = any (${select})`,
      `update q set taken = true from (${select}) due where q.id = due.id`,
      `update q set taken = true from other join (${select}) due on due.id = other.id where q.id = due.id`,
      `delete from q using (${select}) due where q.id = due.id`,
      "update q set taken = true where id in (select a.id from q a join s on s.id = a.s_id order by a.due_at limit 20 for update of a skip locked)",
      "update q set taken = true where id in (select id from q order by due_at for no key update limit 20)",
      "update q set taken = true where id in (select id from q order by due_at fetch first 20 rows only for share nowait)",
      "update q set taken = true where id in (select id from q -- (the oldest\n order by due_at limit ${n} ${only ? sql`for update of q` : sql``})",
      "update q set taken = true where id in (select id from q ${only ? sql`where store_id = ${store(1)}` : sql``} order by due_at limit ${Math.max(n, 1)} for update)",
    ]) {
      expect(once(statement), statement).toEqual([false]);
    }
    for (const statement of [
      `with due as (${select}) update q set taken = true from due where q.id = due.id`,
      `with due as materialized (${select}) update q set taken = true from due where q.id = due.id`,
      `with due as not materialized (${select}) update q set taken = true from due where q.id = due.id`,
      "update q set taken = true where id = (select id from q order by due_at limit 1 for update skip locked)",
      "update q set taken = true where (a, b) = (select a, b from q order by due_at limit 1 for update skip locked)",
      `update q set taken = true where id = any (array(${select}))`,
    ]) {
      expect(once(statement), statement).toEqual([true]);
    }
    // No batch of that kind: a whole statement, a lock with no limit of its own, a limit with no lock, and words in a comment or in code.
    for (const statement of [
      select,
      "update q set taken = true where id in (select id from q where store_id = (select id from s limit 1) for update)",
      "update q set taken = true where id in (select id from q order by due_at limit 20)",
      "update q set taken = true where id in (select id from q /* limit 20 */ for update)",
      "update q set taken = true where id in (select id from q where n < ${limit} for update)",
    ]) {
      expect(once(statement), statement).toEqual([]);
    }
    expect(lockedBatches(`/** Never \`where id in (${select})\`. */\nconst a = 1;`)).toEqual([]);
  });

  it("names the line the select starts on", () => {
    expect(lockedBatches("const a = 1;\nconst q = sql`\n  update q set taken = true\n  where id in (\n    select id from q limit 1 for update\n  )`;")).toMatchObject([{ line: 4, once: false }]);
  });
});
