import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fullCatalog } from "@/lib/ui-catalog-all";

/**
 * A `*-text.ts` reader that lays a language's `registeredTexts()` over a catalogue group (`adventText()`, `lockText()`, `courseText()`, …)
 * shows English unless `loadLanguages()` keeps that group's `ui:<group>.` keys (D995: the course's were forgotten). This finds every such
 * reader in `src/lib`, checks its group is kept (`KEPT_UI_GROUPS`, or the withdrawal page's `RETURNS_KEYS`), and reads it in a language
 * whose every text is translated.
 */

vi.mock("server-only", () => ({}));

const dialect = new PgDialect();
const LANG = "de";
const mark = (text: string) => `DE ${text}`;

vi.mock("@/db/client", () => ({
  readDb: () => ({
    execute: vi.fn(async (query: Parameters<typeof dialect.sqlToQuery>[0]) => {
      const text = dialect.sqlToQuery(query).sql;
      if (text.includes("p.stamp")) return [{ stamp: "1", lang: LANG, n: 1, v: "2026-12-18 10:00:00" }];
      if (text.includes("where lang = any")) return fullCatalog().map((e) => ({ lang: LANG, key: e.key, text: mark(e.source) }));
      return [{ stamp: "1" }];
    }),
  }),
}));

const LIB = join(process.cwd(), "src/lib");

type Reader = { file: string; name: string; group: string };

function readers(): Reader[] {
  return readdirSync(LIB)
    .filter((file) => file.endsWith("-text.ts"))
    .flatMap((file) => {
      const source = readFileSync(join(LIB, file), "utf8");
      if (!source.includes("registeredTexts(")) return [];
      const group = /overlayMessages\(\s*"ui",\s*\{\s*(\w+)\s*:/.exec(source)?.[1];
      const name = /export function (\w+)\(lang: string\)/.exec(source)?.[1];
      if (!group || !name) throw new Error(`${file} reads registeredTexts() in a shape this test does not know: name its group as overlayMessages("ui", { group: … }) in an exported reader(lang)`);
      return [{ file, name, group }];
    });
}

function leaves(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [];
}

beforeEach(() => {
  const scope = globalThis as Record<string, unknown>;
  const timer = scope.__kaizenUiTimer as ReturnType<typeof setTimeout> | undefined;
  if (timer) clearTimeout(timer);
  delete scope.__kaizenUiState;
  delete scope.__kaizenUiTimer;
  delete scope.__kaizenUiRegistry;
});

describe("the catalogue groups read through registeredTexts()", () => {
  it("finds the readers it guards", () => {
    expect(readers().map((r) => r.group)).toEqual(expect.arrayContaining(["advent", "lock", "course", "returns"]));
  });

  it("keeps every reader's group in loadLanguages(), and that group is in the translated catalogue", async () => {
    const { KEPT_UI_GROUPS, RETURNS_KEYS } = await import("./ui-text-read");
    const kept = new Set<string>(KEPT_UI_GROUPS);
    const catalogued = new Set(fullCatalog().map((e) => e.key));
    for (const { file, group } of readers()) {
      const keyed = group === "returns" ? [...RETURNS_KEYS].length > 0 : kept.has(group);
      expect(keyed, `${file} reads the "${group}" group: add it to KEPT_UI_GROUPS in src/server/ui-text-read.ts`).toBe(true);
      expect([...catalogued].some((key) => key.startsWith(`ui:${group}.`)), `${file}: put the "${group}" group in fullCatalog() (src/lib/ui-catalog-all.ts)`).toBe(true);
    }
  });

  it("each reader shows a translated language's words, not English", async () => {
    const read = await import("./ui-text-read");
    await read.startUi();
    for (const { file, name } of readers()) {
      const reader = (await import(/* @vite-ignore */ join(LIB, file)))[name] as (lang: string) => unknown;
      const words = leaves(reader(LANG));
      expect(words.length, file).toBeGreaterThan(0);
      expect(words.filter((word) => !word.startsWith("DE ")), `${file}: ${name}("${LANG}") still shows English`).toEqual([]);
    }
  });
});
