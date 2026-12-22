#!/usr/bin/env node
// The unit tests a change can reach, and every scan test (bloat review step 2.43): the pre-push run, and a step of the deploy gate.
//
//   node scripts/test-changed.mjs [<git reference>]     default origin/main; `pnpm test:changed`
//
// Vitest finds the related tests by their imports. A test that lists a directory is not found that way, so it is named *.scan.test.ts
// (src/lib/test-names.scan.test.ts) and always runs. A change the imports cannot show runs the whole suite (scripts/lib/test-changed.mjs),
// and so does a reference this clone does not have. A test that reads one named file without importing it is caught by the whole suite
// CI runs beside the deploy.
import { spawnSync } from "node:child_process";

import { gitRead } from "./lib/git-read.mjs";
import { changedFiles, listedTests, testEnv, testPlan, wholeSuiteCause } from "./lib/test-changed.mjs";

const ref = process.argv[2] || "origin/main";

/** Runs Vitest and answers its exit code. */
function vitest(...args) {
  const result = spawnSync("pnpm", ["exec", "vitest", "run", ...args], { stdio: "inherit", env: testEnv(process.env) });
  return result.status ?? 1;
}

const files = changedFiles(gitRead, ref);
let plan = testPlan(files);
let reached = [];
if (plan === "whole") {
  console.log(
    files === null
      ? `test:changed: ${ref} is not in this clone, running the whole unit suite`
      : `test:changed: ${wholeSuiteCause(files)} changed, running the whole unit suite`,
  );
} else {
  const listed = spawnSync(
    "pnpm",
    ["exec", "vitest", "list", "--config", "vitest.related.config.mts", "--changed", ref, "--filesOnly"],
    { encoding: "utf8", env: testEnv(process.env), maxBuffer: 64 * 1024 * 1024 },
  );
  if (listed.status === 0) reached = listedTests(listed.stdout);
  else {
    plan = "whole";
    console.log(`test:changed: Vitest could not say what the change reaches, running the whole unit suite\n${listed.stderr}`);
  }
}

if (plan === "related") console.log(`test:changed: ${reached.length} test files the change reaches, and every scan test`);
// Vitest's file filters are parts of a path and any one is enough, so one run takes both and no file runs twice.
const code = plan === "whole" ? vitest() : vitest(...reached, ".scan.test.");
console.log(plan === "whole" ? "test:changed: whole suite" : "test:changed: related tests and scans");
process.exit(code);
