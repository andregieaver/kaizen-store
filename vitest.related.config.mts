import { defineConfig } from "vitest/config";

// @ts-expect-error TS5097: tsconfig allows no `.mts` in an import path, and Vite, which bundles this file, needs it.
import base from "./vitest.config.mts";

// Only to ask which tests a change reaches (`vitest list --changed`, scripts/test-changed.mjs, bloat review step 2.43); the tests found
// then run with vitest.config.mts. Vitest counts a project's setup files as imports of every test in it, and eager-lazy-views.ts imports
// much of the storefront: with them, a comment in src/lib/slug.ts reached 1,565 of 1,664 files, without them 328. Nothing is lost: a test
// that draws a lazy part reaches it through the part's own `import()`, and a change under src/test/ runs the whole suite.
type Project = { test: { setupFiles?: string[]; globalSetup?: string[] } };

export default defineConfig({
  resolve: base.resolve,
  test: {
    projects: ((base.test?.projects ?? []) as Project[]).map((project) => ({
      ...project,
      test: { ...project.test, setupFiles: undefined, globalSetup: undefined },
    })),
  },
});
