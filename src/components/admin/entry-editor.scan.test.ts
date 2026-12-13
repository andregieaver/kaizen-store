import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as fields from "@/lib/custom-fields";
import * as types from "@/lib/content-types";
import { chain, reach, SRC } from "@/test/import-walk";

/**
 * The content entry editor (`entry-editor.tsx`) is a client part: what it imports is in its route's first scripts. Through
 * `content-types.ts` it reached the page model (`page-content.ts`) and carried its 50 kB chunk (`scripts/bundle-budget.mjs`, run 2268);
 * an entry's title, slug and group of fields now come from `custom-fields.ts`, which reaches neither the page model nor zod.
 */
describe("the content entry editor's imports (D326)", () => {
  const PAGE_MODEL = join(SRC, "lib/page-content.ts");

  it("reach neither the page model nor zod", () => {
    const seen = reach(join(SRC, "components/admin/entry-editor.tsx"));
    expect(seen.has(PAGE_MODEL) ? chain(seen, PAGE_MODEL) : []).toEqual([]);
    expect(seen.has("zod") ? chain(seen, "zod") : []).toEqual([]);
  });

  it("use the same helpers content-types gives everything else", () => {
    expect([types.entrySlugOf, types.entryTitle, types.typeAsGroup, types.ENTRY_SLUG_MAX]).toEqual([
      fields.entrySlugOf,
      fields.entryTitle,
      fields.typeAsGroup,
      fields.ENTRY_SLUG_MAX,
    ]);
    expect(fields.entrySlugOf("Nytt innlegg!")).toBe("nytt-innlegg");
    expect(fields.entrySlugOf("")).toBe("entry");
  });
});
