#!/usr/bin/env node
// Every budget check CI holds, before a push (incident 9b3d2c37, docs/rules/budgets.md):
//
//   pnpm budgets                  what this machine can run: the scans always, the database's budgets with a local DATABASE_URL,
//                                 the build's with .next (run pnpm build first)
//   pnpm budgets --only=db,docs   only these steps (a label, or none, db or build)
//
// It runs every step even after one fails, then prints which passed, failed and were left out, and exits 1 when any failed.
// Each failing check prints the command that lowers or accepts its figure (docs/rules/budgets.md, Every budget).
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { planBudgets } from "./lib/budgets.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const only = process.argv
  .find((arg) => arg.startsWith("--only="))
  ?.slice("--only=".length)
  .split(",")
  .filter(Boolean);

const buildId = join(root, ".next", "BUILD_ID");
const hasBuild = existsSync(buildId);
let buildStale = false;
if (hasBuild) {
  const commit = spawnSync("git", ["log", "-1", "--format=%ct"], { cwd: root, encoding: "utf8" });
  const committedAt = Number(commit.stdout.trim()) * 1000;
  buildStale = Number.isFinite(committedAt) && statSync(buildId).mtimeMs < committedAt;
}

const { run, skipped, warnings } = planBudgets({ databaseUrl: process.env.DATABASE_URL, hasBuild, buildStale, only });
for (const warning of warnings) console.warn(`budgets: ${warning}`);

const results = [];
for (const step of run) {
  console.log(`\n▶ ${step.label}: ${step.what}\n  ${step.command.join(" ")}`);
  const started = Date.now();
  const child = spawnSync(step.command[0], step.command.slice(1), { cwd: root, stdio: "inherit" });
  results.push({ label: step.label, ok: child.status === 0, seconds: Math.round((Date.now() - started) / 1000) });
}

console.log("\nBudgets");
for (const result of results) console.log(`  ${result.ok ? "pass" : "FAIL"}  ${result.label} (${result.seconds} s)`);
for (const step of skipped) console.log(`  left  ${step.label}: ${step.reason}`);
const failed = results.filter((result) => !result.ok);
if (failed.length > 0) {
  console.log(`\n${failed.length} failed: ${failed.map((result) => result.label).join(", ")}. Each prints the command that lowers or accepts its figure.`);
  process.exit(1);
}
