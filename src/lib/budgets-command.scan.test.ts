import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BUDGET_STEPS, databaseProblem, planBudgets } from "../../scripts/lib/budgets.mjs";
import { htmlFileOf, linkedSheets, overBudget } from "../../scripts/stylesheet-budget.mjs";

/**
 * `pnpm budgets` (scripts/budgets.mjs, incident 9b3d2c37) runs before a push the budget checks CI holds after its quick gate. Its list is
 * held to ci.yml here: a budget step CI runs that the command leaves out fails, so main no longer turns red on a check nobody could run first.
 */
const root = process.cwd();
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");

/** The labels ci.yml records with timed.mjs that are not budgets, each with its reason. */
const NOT_BUDGETS: Record<string, string> = {
  lint: "pnpm check",
  typecheck: "pnpm check",
  unit: "pnpm check (every scan test is also in the command's scans step)",
  e2e: "the end-to-end tests, not a budget",
  "cold-loads": "a route that does not load, not a figure",
  hosts: "the end-to-end tests on the stores' own hosts",
  "route-rules-hosts": "the hosts job's rules against a build of its own settings and seed (D1041), which pnpm build does not make",
  "signed-in": "the signed-in end-to-end tests (their figures are held inside Playwright)",
};
const isNotBudget = (label: string) =>
  label in NOT_BUDGETS || /^(install|build|int|gate|trial|release|deploy|migrate|smoke)(-|$)/.test(label);

describe("pnpm budgets", () => {
  it("runs every budget check ci.yml runs, with the same command", () => {
    const labels = [...new Set([...ci.matchAll(/node scripts\/timed\.mjs ([^\s]+)/g)].map((match) => match[1]))];
    const known = new Set(BUDGET_STEPS.map((step) => step.label));
    const missing = labels.filter((label) => !isNotBudget(label) && !label.includes("${{") && !known.has(label));
    expect(missing, "a budget check in ci.yml that pnpm budgets does not run: add it to scripts/lib/budgets.mjs").toEqual([]);
    for (const step of BUDGET_STEPS.filter((s) => s.needs === "build" || s.needs === "e2e" || s.label === "query-budget")) {
      expect(ci, `${step.label}: ci.yml no longer runs ${step.command.join(" ")}`).toContain(step.command.join(" "));
    }
  });

  it("names only test files and scripts that exist", () => {
    for (const step of BUDGET_STEPS) {
      for (const arg of step.command.filter((a) => /^(src|scripts|docs)\//.test(a))) expect(existsSync(join(root, arg)), arg).toBe(true);
    }
    expect(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.budgets).toBe("node scripts/budgets.mjs");
  });

  it("gives the integration tests only a database on this machine", () => {
    expect(databaseProblem("postgres://postgres:postgres@localhost:5432/postgres")).toBeNull();
    expect(databaseProblem("postgres://postgres:postgres@postgres:5432/postgres")).toBeNull();
    expect(databaseProblem(undefined)).toMatch(/no DATABASE_URL/);
    expect(databaseProblem("postgres://u:p@db.example.supabase.co:5432/postgres")).toMatch(/not a local database/);
  });

  it("runs what the machine can and says why it left the rest", () => {
    const bare = planBudgets({ hasBuild: false });
    expect(bare.run.map((s) => s.label)).toEqual(["scans", "docs"]);
    expect(bare.skipped.find((s) => s.label === "route-budget")?.reason).toMatch(/pnpm build/);
    expect(bare.skipped.find((s) => s.label === "server-budget")?.reason).toMatch(/end-to-end/);

    const full = planBudgets({ databaseUrl: "postgres://localhost/x", hasBuild: true, buildStale: true });
    expect(full.run.map((s) => s.needs)).not.toContain("e2e");
    expect(full.run).toHaveLength(BUDGET_STEPS.length - 1);
    expect(full.warnings).toHaveLength(1);

    expect(planBudgets({ databaseUrl: "postgres://localhost/x", hasBuild: false, only: ["db"] }).run.map((s) => s.label)).toEqual(["query-budget", "int-budgets"]);
  });

  it("holds the spec's stylesheet budgets from the build, with the spec's figures (incident 65d4c30e)", () => {
    const spec = readFileSync(join(root, "e2e/performance.spec.ts"), "utf8");
    expect(spec).toContain('from "../scripts/stylesheet-budgets.json"');
    expect(spec).not.toMatch(/"\/admin\/sign-in": \{ raw:/);

    const html =
      '<link rel="stylesheet" href="/_next/static/chunks/a.css" data-precedence="next"/><link rel="stylesheet" href="/_next/static/chunks/a.css"/>' +
      '<link rel="stylesheet" href="/_next/static/chunks/b.css?v=1&amp;x=2"/><link rel="stylesheet" href="/api/fonts/css/mona-sans?v=1"/>' +
      '<link rel="preload" href="/_next/static/chunks/c.css"/>';
    expect(linkedSheets(html)).toEqual(["/_next/static/chunks/a.css", "/_next/static/chunks/b.css"]);
    expect(htmlFileOf("/")).toBe("index.html");
    expect(htmlFileOf("/s/demo/no")).toBe("s/demo/no.html");

    const budget = { raw: 227_000, brotli: 30_500 };
    expect(overBudget("/", { files: 1, raw: 226_994, brotli: 30_215 }, budget)).toBeNull();
    expect(overBudget("/", { files: 1, raw: 227_000, brotli: 30_215 }, budget)).toMatch(/raw/);
    expect(overBudget("/", { files: 1, raw: 1, brotli: 30_500 }, budget)).toMatch(/Brotli/);
    expect(overBudget("/", { files: 0, raw: 0, brotli: 0 }, budget)).toMatch(/no stylesheet/);
  });
});
