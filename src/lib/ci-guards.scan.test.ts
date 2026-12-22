import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The guards of bloat review step 1.8 hold what a server entry loads and carries (code review step 4.5): the route-load graph and the
 * dependency scan run with the unit tests; the trace sizes and the route budget run in CI's e2e job after its build. A workflow edit
 * that drops one, lets it fail quietly or moves it before the build would leave its budget unheld with nothing red: this test fails.
 */
const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), "utf8");
const ci = read(".github/workflows/ci.yml");

/** A workflow's jobs, each with its own text: a job starts at two spaces in, under `jobs:` (the same split as ci-once.scan.test.ts). */
const jobsOf = (text: string) => {
  const body = text.slice(text.indexOf("\njobs:") + 1);
  return body.split(/\n(?=  [a-z][a-z0-9-]*:\n)/).slice(1).map((job) => ({ name: job.slice(2, job.indexOf(":")), text: job }));
};

/** A job's steps: each starts at six spaces in. */
const stepsOf = (job: string) => job.split(/\n(?= {6}- )/).slice(1);

/** A step's command, bare or through the recorder (`node scripts/timed.mjs <label> ... -- `, step 1.20); a writing run is no check. */
const runs = (step: string, command: string) => {
  const found = new RegExp(`run: (?:node scripts/timed\\.mjs [^\\n]*?-- )?${command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)([^\\n]*)`).exec(step);
  return found !== null && !/--(?:write|first)\b/.test(found[1]);
};

/** What would let a step fail without failing its job, or skip it. */
const quiet = (step: string) => /continue-on-error:\s*true|\|\|\s*true|\|\|\s*exit 0|^\s*(?:- )?if:/m.test(step);

const job = (name: string) => {
  const found = jobsOf(ci).find((each) => each.name === name);
  if (!found) throw new Error(`.github/workflows/ci.yml has no job "${name}"`);
  return found.text;
};

const SCRIPT_GUARDS = [
  { command: "node scripts/trace-sizes.mjs --check", script: "scripts/trace-sizes.mjs", budget: "scripts/trace-budgets.json" },
  { command: "node scripts/route-budget.mjs", script: "scripts/route-budget.mjs", budget: "scripts/route-budget.json" },
];

const TEST_GUARDS = [
  { test: "src/server/route-load.graph.scan.test.ts", budget: "src/server/route-load.baseline.json" },
  { test: "src/lib/dependencies.scan.test.ts", budget: null },
];

describe("CI keeps the guards of bloat review step 1.8", () => {
  it("has each guard and its budget file", () => {
    for (const { script, budget } of SCRIPT_GUARDS) {
      expect(existsSync(join(root, script)), script).toBe(true);
      expect(existsSync(join(root, budget)), budget).toBe(true);
    }
    for (const { test, budget } of TEST_GUARDS) {
      expect(existsSync(join(root, test)), test).toBe(true);
      if (budget) expect(existsSync(join(root, budget)), budget).toBe(true);
    }
  });

  it("runs each script guard in the e2e job, after its build, where a breach fails the job", () => {
    const steps = stepsOf(job("e2e"));
    const build = steps.findIndex((step) => runs(step, "pnpm build"));
    expect(build, "the e2e job builds").toBeGreaterThanOrEqual(0);
    for (const { command } of SCRIPT_GUARDS) {
      const at = steps.findIndex((step) => runs(step, command));
      expect(at, `the e2e job runs ${command}`).toBeGreaterThan(build);
      expect(quiet(steps[at]), `${command} may not be skipped or allowed to fail`).toBe(false);
    }
  });

  it("runs the test guards with the unit tests, unfiltered and unskipped", () => {
    // `pnpm test` is the whole unit run: a file filter or a project choice there would leave a guard out.
    expect((JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts.test).toBe("vitest run");
    const unit = stepsOf(job("static")).filter((step) => runs(step, "pnpm test"));
    expect(unit, "the static job runs pnpm test once").toHaveLength(1);
    expect(unit[0]).not.toMatch(/--(?:project|exclude|testNamePattern|shard)\b|\s-t\s/);
    expect(quiet(unit[0]), "the unit run may not be skipped or allowed to fail").toBe(false);
    // The unit project takes every src test but components and db; the guards live elsewhere and are not integration tests.
    const config = read("vitest.config.mts");
    expect(config).toContain('include: ["src/**/*.test.ts"]');
    for (const { test } of TEST_GUARDS) {
      expect(test, test).not.toMatch(/^src\/(?:components|db)\/|\.int\.test\.ts$/);
      expect(read(test), `${test} may not skip its cases`).not.toMatch(/\b(?:describe|it|test)\.(?:skip|todo|only)\b|\bskipIf\(/);
    }
  });

  it("notices a dropped or quiet guard", () => {
    const e2e = (extra: string) => `jobs:\n  e2e:\n    steps:\n      - run: pnpm build\n${extra}`;
    const steps = (text: string) => stepsOf(jobsOf(text)[0].text);
    expect(steps(e2e("      - run: node scripts/route-budget.mjs\n")).some((step) => runs(step, "node scripts/route-budget.mjs"))).toBe(true);
    expect(steps(e2e("      - run: node scripts/route-budget.mjs --write\n")).some((step) => runs(step, "node scripts/route-budget.mjs"))).toBe(false);
    expect(quiet("      - name: x\n        continue-on-error: true\n        run: node scripts/route-budget.mjs\n")).toBe(true);
    expect(quiet("      - run: node scripts/route-budget.mjs || true\n")).toBe(true);
    expect(quiet("      - if: false\n        run: node scripts/route-budget.mjs\n")).toBe(true);
  });
});
