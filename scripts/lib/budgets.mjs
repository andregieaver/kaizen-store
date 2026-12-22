// The budget checks CI holds, as one list (incident 9b3d2c37): scripts/budgets.mjs runs them before a push, and
// src/lib/budgets-command.scan.test.ts fails when a budget step of .github/workflows/ci.yml is missing here, so the two never drift.
//
// Each step needs nothing, a database (DATABASE_URL on this machine) or a build (.next/BUILD_ID); the e2e run's own step
// is named so the summary says it was left to CI.

const INT = ["pnpm", "exec", "vitest", "run", "--config", "vitest.integration.config.mts"];

/** @typedef {{ label: string, needs: "none" | "db" | "build" | "e2e", command: string[], what: string }} BudgetStep */

/** @type {BudgetStep[]} */
export const BUDGET_STEPS = [
  {
    label: "scans",
    needs: "none",
    command: ["pnpm", "exec", "vitest", "run", "scan.test.ts", "graph.test.ts", "src/lib/store-nav.scan.test.ts", "src/lib/bundle-budget.test.ts", "src/lib/trace-sizes.scan.test.ts"],
    what: "every scan test (ratchet, copies, unused, surface, strings, docs, routes' imports) and the menu's size",
  },
  { label: "docs", needs: "none", command: ["node", "scripts/docs-ratchet.mjs", "--check"], what: "the written rules against their baseline" },
  // First and alone, as CI's integration shard 1 runs it: it counts rows on a freshly seeded database.
  { label: "query-budget", needs: "db", command: [...INT, "src/server/query-budget.int.test.ts"], what: "statements of the idle jobs and cold frames" },
  {
    label: "int-budgets",
    needs: "db",
    command: [...INT, "src/server/admin-statements.int.test.ts", "src/server/order-writes.int.test.ts", "src/server/shop-journey.int.test.ts"],
    what: "the admin's statements, one order's writes and the shop journey's scans",
  },
  { label: "trace-sizes", needs: "build", command: ["node", "scripts/trace-sizes.mjs", "--check"], what: "megabytes traced beside each function" },
  { label: "route-budget", needs: "build", command: ["node", "scripts/route-budget.mjs"], what: "chunk bytes at start, the manifest, routing rules" },
  { label: "render-modes", needs: "build", command: ["node", "scripts/render-modes.mjs"], what: "which routes are static and their holes" },
  {
    label: "stylesheet-audiences",
    needs: "build",
    command: ["node", "docs/audits/bloat-review-2026-11/scripts/stylesheet-audiences.mjs"],
    what: "classes no store page can draw",
  },
  {
    label: "stylesheet-budget",
    needs: "build",
    command: ["node", "scripts/stylesheet-budget.mjs"],
    what: "the stylesheet bytes of the store home, the site's front page and the sign-in (e2e/performance.spec.ts's budgets)",
  },
  { label: "bundle-budget", needs: "build", command: ["node", "scripts/bundle-budget.mjs"], what: "every route's first scripts" },
  { label: "server-budget", needs: "e2e", command: ["node", "scripts/server-budget.mjs"], what: "statements per store page, counted after Playwright" },
];

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "postgres"]);

/**
 * Whether DATABASE_URL may take the integration tests: they write stores and orders, so only a database on this machine (or CI's
 * service, `postgres`) is used. Returns the reason it is not, or null.
 * @param {string | undefined} url
 */
export function databaseProblem(url) {
  if (!url) return "no DATABASE_URL (point it at an empty Postgres and run node scripts/db-setup.mjs --seed)";
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    return "DATABASE_URL is not a URL";
  }
  return LOCAL_HOSTS.has(host) ? null : `DATABASE_URL points at ${host}, not a local database: the integration tests write to it`;
}

/**
 * Which steps run and which are left out, and why.
 * @param {{ databaseUrl?: string, hasBuild: boolean, buildStale?: boolean, only?: string[] }} state
 */
export function planBudgets({ databaseUrl, hasBuild, buildStale = false, only }) {
  const dbProblem = databaseProblem(databaseUrl);
  /** @type {BudgetStep[]} */
  const run = [];
  /** @type {{ label: string, reason: string }[]} */
  const skipped = [];
  for (const step of BUDGET_STEPS) {
    if (only && only.length > 0 && !only.includes(step.label) && !only.includes(step.needs)) continue;
    const reason =
      step.needs === "db" && dbProblem
        ? dbProblem
        : step.needs === "build" && !hasBuild
          ? "no build (.next/BUILD_ID): run pnpm build first"
          : step.needs === "e2e"
            ? "needs the end-to-end run before it; CI's e2e job runs it"
            : null;
    if (reason) skipped.push({ label: step.label, reason });
    else run.push(step);
  }
  const warnings = buildStale && run.some((step) => step.needs === "build") ? ["the build is older than the last commit: its figures may not be this change's"] : [];
  return { run, skipped, warnings };
}
