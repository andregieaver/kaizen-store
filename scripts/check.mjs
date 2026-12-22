#!/usr/bin/env node
// `pnpm check`, the pre-push rule (bloat review step 2.43): lint, the type check and the tests the change can reach, each timed by
// scripts/timed.mjs. It stops at the first that fails. Without lint's cache (a fresh clone) it lints the changed files only; CI lints all.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import { gitRead } from "./lib/git-read.mjs";
import { changedFiles, lintPlan } from "./lib/test-changed.mjs";

function timed(...args) {
  const result = spawnSync(process.execPath, ["scripts/timed.mjs", ...args], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const { lint } = JSON.parse(readFileSync("package.json", "utf8")).scripts;
const cache = /--cache-location (\S+)/.exec(lint)?.[1] ?? ".eslintcache";
const plan = lintPlan({ files: changedFiles(gitRead, "origin/main"), cached: existsSync(cache), exists: existsSync });

if (plan === "whole") timed("lint", "--", "pnpm", "lint");
else if (plan.length === 0) console.log("check: no changed file to lint");
else timed("lint-changed", "--", "pnpm", "exec", "eslint", "--max-warnings", "0", "--no-warn-ignored", ...plan);

timed("typecheck", "--warm-if=tsconfig.tsbuildinfo", "--", "pnpm", "typecheck");
timed("related-tests", "--", "pnpm", "test:changed");
