import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every read of the environment is in `env.ts` or its leaf for the browser (code review step 4.2, FD12): a `process.env` written anywhere
 * else in `src` fails here. Add a line to `envVar`'s list in `env.ts`, a reader with its checks there, or a public variable to
 * `public-env.ts`, and read it through that.
 */
const READERS = ["src/lib/env.ts", "src/lib/public-env.ts"];

/** Files that keep the words, each with why. */
const KEPT: Record<string, string> = {
  "src/instrumentation.ts": "the start hook runs on every runtime and loads nothing until it knows which; one more import is one more file every instance loads first",
  "src/db/statement-log.ts": "a script's switch (STATEMENT_LOG), read once at import by a file that imports only node:crypto",
  "src/lib/store-hosts-build.ts": "next.config.ts loads it to read the stores' hosts before anything is built",
  "src/lib/docs-api-samples.ts": "writes `process.env.NAME` into the sample code the docs show a developer; it reads nothing",
};

/** Names the build replaces with a constant where they are written, so dead branches are dropped; a reader function would hide them. */
const BUILD_CONSTANTS = ["NODE_ENV", "NEXT_PHASE", "NEXT_RUNTIME"];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

export function strayReads(text: string): string[] {
  return [...text.matchAll(/process\.env(?:\.([A-Za-z0-9_]+)|\b)/g)].filter((m) => !BUILD_CONSTANTS.includes(m[1] ?? "")).map((m) => m[0]);
}

describe("the environment is read in env.ts alone", () => {
  it("finds a read by name, a read of the whole environment and a read by a computed name, and lets the build's constants be", () => {
    expect(strayReads("const a = process.env.SECRET;")).toEqual(["process.env.SECRET"]);
    expect(strayReads("f(process.env)")).toEqual(["process.env"]);
    expect(strayReads("process.env[name]")).toEqual(["process.env"]);
    expect(strayReads('process.env.NODE_ENV === "production" || process.env.NEXT_PHASE')).toEqual([]);
  });

  it("has no process.env in src outside the readers", () => {
    const root = process.cwd();
    const skipped = new Set([...READERS, ...Object.keys(KEPT)]);
    const found = sources(path.join(root, "src")).flatMap((file) => {
      const name = path.relative(root, file).split(path.sep).join("/");
      if (skipped.has(name)) return [];
      return strayReads(readFileSync(file, "utf8")).map((read) => `${name}: ${read}`);
    });
    expect(found).toEqual([]);
  });

  it("keeps only files that still hold the words", () => {
    for (const name of Object.keys(KEPT)) expect(readFileSync(path.join(process.cwd(), name), "utf8")).toContain("process.env");
  });
});
