import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * `pnpm test:changed` (bloat review step 2.43) finds tests by what they import, and always runs every `*.scan.test.ts`. A test that lists
 * a directory, or walks the source through one of the shared walkers, reads files it does not import, so it must carry that name.
 */
const root = process.cwd();
const LISTS = /\b(readdirSync|readdir|opendirSync|globSync)\s*\(/;
const WALKERS = /from "[^"]*(scripts\/lib|\/test)\/(import-walk|surface-count|copy-count|route-load|docs-count|unused-scan|ratchet-count|rule-names)(\.mjs)?"/;

describe("tests that read the tree are named scans", () => {
  it("names every test that lists a directory *.scan.test.ts", () => {
    const misnamed = readdirSync(join(root, "src"), { recursive: true })
      .map((file) => `src/${String(file).replaceAll("\\", "/")}`)
      .filter((file) => file.endsWith(".test.ts") && !file.endsWith(".scan.test.ts") && !file.endsWith(".int.test.ts"))
      .filter((file) => {
        const text = readFileSync(join(root, file), "utf8");
        return LISTS.test(text) || WALKERS.test(text);
      });
    expect(misnamed, "A test that lists a directory must be named *.scan.test.ts, so pnpm test:changed always runs it.").toEqual([]);
  });
});
