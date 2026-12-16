import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Lists that grow with a store's life read a bounded part of it (bloat review step 2.19, DQ-14): each read named here carries a limit,
 * an aggregate or a time bound, so a store with years of history draws the same rows as a new one. A named function that is gone fails,
 * so a rename updates the list.
 */

/** A function, and the words its read starts from (a table, or more where the function reads that table twice). */
type Bounded = { file: string; fn: string; reads: string; why: string };

const BOUNDED: Bounded[] = [
  { file: "src/server/pages.ts", fn: "listPages", reads: "commerce.pages", why: "the admin's page list, paged (step 2.17)" },
  { file: "src/server/analytics-speed.ts", fn: "speedReport", reads: "commerce.speed_samples", why: "the speed page's samples: 28 days, newest 20,000" },
  { file: "src/server/activity.ts", fn: "activityActions", reads: "commerce.audit_log", why: "the activity filter's actions: the last 90 days" },
  { file: "src/server/activity.ts", fn: "platformActivityFilters", reads: "distinct action from commerce.audit_log", why: "the platform log's filter, as a store's" },
  { file: "src/server/owner-assistant.ts", fn: "getConversation", reads: "from commerce.assistant_messages", why: "a conversation's newest 200 messages" },
  { file: "src/server/owner-assistant.ts", fn: "getConversation", reads: "from commerce.assistant_approvals", why: "the approvals of those messages' turns" },
  { file: "src/server/theme-store.ts", fn: "themeStorePage", reads: "commerce.design_preset_versions", why: "a theme's changelog: the newest 50 versions" },
];

/** A limit, an aggregate, or a bound on time. */
const BOUND = / limit |\bcount\(|\bsum\(|\bpercentile_|\bexists \(|> now\(\) - interval|\bday >|\bcreated_at >/i;

/** The body of the top-level function `name`: from its declaration to the first line that closes it. */
export function functionBody(source: string, name: string): string | null {
  const lines = source.split("\n");
  const head = lines.findIndex((line) => new RegExp(`^(?:export\\s+)?(?:async\\s+)?function\\s+${name}\\b`).test(line));
  if (head < 0) return null;
  let end = head + 1;
  while (end < lines.length && !/^\}/.test(lines[end])) end++;
  return lines.slice(head, end + 1).join("\n");
}

/** Where the template that opens just before `from` ends: past its closing backtick, nested `${…}` and templates skipped. */
function templateEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length) {
    const c = text[i];
    if (c === "\\") i += 2;
    else if (c === "`") return i + 1;
    else if (c === "$" && text[i + 1] === "{") i = expressionEnd(text, i + 2);
    else i++;
  }
  return i;
}

function expressionEnd(text: string, from: number): number {
  let depth = 1;
  let i = from;
  while (i < text.length && depth > 0) {
    const c = text[i];
    if (c === "`") i = templateEnd(text, i + 1);
    else {
      if (c === "{") depth++;
      else if (c === "}") depth--;
      i++;
    }
  }
  return i;
}

/** The statements of a body: each outermost sql`…` whose text starts a query (a fragment such as `and …` is not one). */
export function statements(body: string): string[] {
  const found: string[] = [];
  let at = body.indexOf("sql`");
  while (at >= 0) {
    const end = templateEnd(body, at + 4);
    const text = body.slice(at + 4, end - 1);
    if (/^\s*(select|with)\b/i.test(text)) found.push(text);
    at = body.indexOf("sql`", end);
  }
  return found;
}

/** The statements of `fn` whose text holds `reads` and carry no bound; null when the function or such a statement is gone. */
export function unbounded(source: string, fn: string, reads: string): string[] | null {
  const body = functionBody(source, fn);
  if (!body) return null;
  const found = statements(body).filter((text) => text.replace(/\s+/g, " ").includes(reads));
  if (found.length === 0) return null;
  return found.filter((text) => !BOUND.test(text)).map((text) => text.replace(/\s+/g, " ").trim().slice(0, 160));
}

describe("lists that grow with a store read a bounded part", () => {
  for (const { file, fn, reads, why } of BOUNDED) {
    it(`${file} ${fn}: ${reads} (${why})`, () => {
      const found = unbounded(readFileSync(join(process.cwd(), file), "utf8"), fn, reads);
      expect(found, `${fn} or its read "${reads}" is gone from ${file}: update BOUNDED`).not.toBeNull();
      expect(found, `${file} ${fn} reads "${reads}" with no limit, aggregate or time bound`).toEqual([]);
    });
  }

  it("notices a read with no bound, and skips a fragment", () => {
    const source = [
      "export async function sample(id: string) {",
      "  const until = sql`and created_at < (select created_at from commerce.things where id = ${id})`;",
      "  const a = await db().execute(sql`select * from commerce.things where store = ${id} ${until} order by 1`);",
      "  const b = await db().execute(sql`select * from commerce.things where ${cond ? sql`x = ${`y`}` : sql``} order by 1 limit ${50}`);",
      "  return [a, b];",
      "}",
    ].join("\n");
    expect(statements(functionBody(source, "sample")!)).toHaveLength(2);
    expect(unbounded(source, "sample", "commerce.things")).toHaveLength(1);
    expect(unbounded(source, "gone", "commerce.things")).toBeNull();
    expect(unbounded(source, "sample", "commerce.others")).toBeNull();
  });
});
