import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { changedFiles, lintPlan, listedTests, testEnv, testPlan, WHOLE_SUITE_PATHS } from "../../scripts/lib/test-changed.mjs";

/** The pre-push run and the deploy gate's related tests (bloat review step 2.43): what forces the whole suite, and what the tests are given. */
describe("pnpm test:changed", () => {
  it("runs the related tests for a change in the source", () => {
    expect(testPlan(["src/lib/money.ts"])).toBe("related");
    expect(testPlan([])).toBe("related");
  });

  it("runs the whole suite when the change cannot be read", () => {
    expect(testPlan(null)).toBe("whole");
  });

  it.each(["package.json", "pnpm-lock.yaml", "vitest.config.mts", "vitest.integration.config.mts", "tsconfig.json", "src/test/admin-english.ts", "test/x.ts", "supabase/migrations/x.sql"])(
    "runs the whole suite for %s",
    (file) => {
      expect(testPlan(["src/lib/money.ts", file])).toBe("whole");
    },
  );

  it("has a case for each kind of path that forces the whole suite", () => {
    expect(WHOLE_SUITE_PATHS).toHaveLength(7);
  });

  it("collects commits, staged, unstaged and new files once each", () => {
    const answers: Record<string, string> = {
      "rev-parse": "abc\n",
      "diff --name-only main...HEAD": "a.ts\nb.ts\n",
      "diff --name-only --cached": "b.ts\n",
      "diff --name-only": "c.ts\n",
      "ls-files": "supabase/migrations/new.sql\n",
    };
    const git = (args: string[]) => answers[args.join(" ")] ?? answers[args[0]] ?? null;
    expect(changedFiles(git, "main")).toEqual(["a.ts", "b.ts", "c.ts", "supabase/migrations/new.sql"]);
  });

  it("answers null for a reference that is missing or has no merge base", () => {
    expect(changedFiles(() => null, "gone")).toBeNull();
    expect(changedFiles((args: string[]) => (args.join(" ").includes("...") ? null : ""), "shallow")).toBeNull();
  });

  it("reads the files Vitest lists", () => {
    expect(listedTests("[db] src/db/a.test.ts\n[unit] src/lib/b.scan.test.ts\nsomething else\n")).toEqual(["src/db/a.test.ts", "src/lib/b.scan.test.ts"]);
    expect(listedTests("")).toEqual([]);
  });

  it("asks what a change reaches with the same projects, less their setup files", async () => {
    // Held in variables: tsconfig does not allow a `.mts` extension in an import path.
    const [basePath, relatedPath] = ["../../vitest.config.mts", "../../vitest.related.config.mts"];
    type Config = { default: { test: { projects: { test: Record<string, unknown> }[] } } };
    const base = ((await import(/* @vite-ignore */ basePath)) as Config).default.test.projects;
    const related = ((await import(/* @vite-ignore */ relatedPath)) as Config).default.test.projects;
    const facts = (projects: typeof base) => projects.map(({ test }) => [test.name, test.include, test.exclude]);
    expect(facts(related)).toEqual(facts(base));
    for (const { test } of related) expect([test.setupFiles, test.globalSetup]).toEqual([undefined, undefined]);
  });

  it("gives the tests none of the deploy job's keys", () => {
    expect(testEnv({ PATH: "/bin", DATABASE_URL: "postgres://production", VERCEL_TOKEN: "x", VERCEL_ORG_ID: "x", MIGRATE_EXPECT: "x" })).toEqual({ PATH: "/bin" });
  });

  it("is the script package.json names, and pnpm check runs it", () => {
    const { scripts } = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(scripts["test:changed"]).toBe("node scripts/test-changed.mjs");
    expect(scripts.check).toBe("node scripts/check.mjs");
    expect(readFileSync(join(process.cwd(), "scripts/check.mjs"), "utf8")).toContain('"pnpm", "test:changed"');
  });
});

describe("what pnpm check lints", () => {
  const exists = (file: string) => file !== "src/gone.ts";

  it("lints the changed files that still exist when there is no cache", () => {
    expect(lintPlan({ files: ["src/a.ts", "src/gone.ts", "docs/a.md"], cached: false, exists })).toEqual(["src/a.ts"]);
  });

  it("lints the whole tree with a cache, after a change of the rules, or when the change cannot be read", () => {
    expect(lintPlan({ files: ["src/a.ts"], cached: true, exists })).toBe("whole");
    expect(lintPlan({ files: ["eslint.config.mjs"], cached: false, exists })).toBe("whole");
    expect(lintPlan({ files: ["pnpm-lock.yaml"], cached: false, exists })).toBe("whole");
    expect(lintPlan({ files: null, cached: false, exists })).toBe("whole");
  });
});
