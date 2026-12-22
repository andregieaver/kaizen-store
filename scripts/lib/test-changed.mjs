// What `pnpm test:changed` runs for a change (bloat review step 2.43), as pure parts: src/lib/test-changed.scan.test.ts holds them.

/**
 * A change to one of these reaches tests the import graph cannot name, so the whole unit suite runs: what every test is run with, and
 * the migrations, which the database tests replay from disk without importing them.
 */
export const WHOLE_SUITE_PATHS = [
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^vitest.*\.config\.mts$/,
  /^tsconfig.*\.json$/,
  /^src\/test\//,
  /^test\//,
  /^supabase\//,
];

/** The first changed path that needs the whole suite, or null. */
export const wholeSuiteCause = (files) => files.find((file) => WHOLE_SUITE_PATHS.some((path) => path.test(file))) ?? null;

/**
 * 'whole' or 'related' for the changed files (repo-relative paths); null means they could not be read.
 * @param {string[] | null} files
 */
export const testPlan = (files) => (files === null || wholeSuiteCause(files) !== null ? "whole" : "related");

/**
 * Everything that differs from the reference: its commits, the staged, the unstaged and the new files. Null when git cannot tell
 * (the reference is not in this clone, or a shallow clone has no merge base).
 * @param {(args: string[]) => string | null} git runs git and answers its output, or null when it failed
 * @param {string} ref
 */
export function changedFiles(git, ref) {
  if (git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]) === null) return null;
  const lists = [
    git(["diff", "--name-only", `${ref}...HEAD`]),
    git(["diff", "--name-only", "--cached"]),
    git(["diff", "--name-only"]),
    git(["ls-files", "--others", "--exclude-standard"]),
  ];
  if (lists.includes(null)) return null;
  return [...new Set(lists.join("\n").split("\n").map((line) => line.trim()).filter(Boolean))];
}

/** The test files in the output of `vitest list --filesOnly`: one line each, `[project] path`. */
export const listedTests = (output) => [...output.matchAll(/^\[[^\]]+\] (\S+\.test\.ts)\s*$/gm)].map((match) => match[1]);

/**
 * The environment the tests get: without production's database and keys, which the deploy gate's job holds. A unit test needs neither.
 * @param {Record<string, string | undefined>} env
 */
export const testEnv = (env) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => name !== "DATABASE_URL" && name !== "MIGRATE_EXPECT" && !name.startsWith("VERCEL")));

const LINTED = /\.(ts|tsx|mjs|js|jsx)$/;

/**
 * What `pnpm check` lints: 'whole' when the cache is there (it makes the whole tree quick), when the rules or the packages changed or
 * when the changes cannot be read; otherwise the changed files that still exist.
 * @param {{ files: string[] | null, cached: boolean, exists: (file: string) => boolean }} facts
 */
export function lintPlan({ files, cached, exists }) {
  if (cached || files === null || files.includes("eslint.config.mjs") || files.includes("pnpm-lock.yaml")) return "whole";
  return files.filter((file) => LINTED.test(file) && exists(file));
}
