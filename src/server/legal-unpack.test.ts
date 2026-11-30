import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import Bunzip from "seek-bzip";
import { describe, expect, it } from "vitest";

/**
 * seek-bzip unpacks Lovdata's archive in the five-minute dispatcher (`legal-sources.ts`). Bundled there, its `new Buffer(n)` made Node
 * write DEP0005 at each Norwegian read (incident 0229864f); `patches/seek-bzip.patch` sizes them with `Buffer.alloc(n)` instead.
 */
describe("seek-bzip unpacks without the deprecated Buffer() (patches/seek-bzip.patch, incident 0229864f)", () => {
  it("unpacks a bzip2 file to its text", () => {
    const packed = Buffer.from("QlpoOTFBWSZTWVpl1R8AAAHVgAAQQAAABCKDlQAgACKYAeoQNA0NoZz2mPgCTwu5IpwoSC0y6o+A", "base64");
    expect(new TextDecoder().decode(new Uint8Array(Bunzip.decode(packed)))).toBe("Lov om angrerett\n");
  });

  it("never calls Buffer() or new Buffer() in the code the dispatcher loads", () => {
    const lib = dirname(createRequire(import.meta.url).resolve("seek-bzip"));
    for (const file of readdirSync(lib).filter((name) => name.endsWith(".js"))) {
      expect(readFileSync(join(lib, file), "utf8"), file).not.toMatch(/(?<![.\w])(new\s+)?Buffer\s*\(/);
    }
  });
});
