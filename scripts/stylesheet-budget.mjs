#!/usr/bin/env node
// The stylesheet budgets of e2e/performance.spec.ts, read from the build (incident 65d4c30e): the store home, Kaizena Flow's front page
// and the admin's sign-in are prerendered, so the sheets their HTML links are in .next and `pnpm budgets` can hold them before a push,
// not only Playwright after it. Both read scripts/stylesheet-budgets.json; the spec stays the word on the served pages.
//
//   node scripts/stylesheet-budget.mjs     after pnpm build; exits 1 when a page's sheets reach their budget, raw or Brotli
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { brotliCompressSync } from "node:zlib";

/** A stylesheet the build serves: its own under `/_next/static/`, or the motion sheet (D1021, written to public/kaizen/ by the build). */
export const BUILT_SHEET = /^\/(?:_next\/static\/|kaizen\/motion\.[0-9a-f]{8}\.css$)/;

/** The build's stylesheets an HTML document links (`BUILT_SHEET`), once each, as the spec counts them (the fonts' route is not counted). */
export function linkedSheets(html) {
  return [
    ...new Set(
      [...html.matchAll(/<link\b[^>]*>/g)]
        .map((match) => match[0])
        .filter((tag) => /\srel="stylesheet"/.test(tag))
        .map((tag) => /\shref="([^"]+)"/.exec(tag)?.[1])
        .map((href) => href?.replaceAll("&amp;", "&").split(/[?#]/)[0])
        .filter((href) => Boolean(href) && BUILT_SHEET.test(href)),
    ),
  ];
}

/** Where the build keeps a path's prerendered HTML. */
export const htmlFileOf = (path) => (path === "/" ? "index.html" : `${path.slice(1)}.html`);

/** A reason the figures break the budget (the spec's `toBeLessThan`), or null. */
export function overBudget(path, { raw, brotli, files }, budget) {
  if (files < 1) return `${path} links no stylesheet under /_next/static/`;
  if (raw >= budget.raw) return `${path}'s stylesheets are ${raw} bytes raw, at or above ${budget.raw}`;
  if (brotli >= budget.brotli) return `${path}'s stylesheets are ${brotli} bytes Brotli, at or above ${budget.brotli}`;
  return null;
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const budgets = JSON.parse(readFileSync(join(root, "scripts/stylesheet-budgets.json"), "utf8"));
  const problems = [];
  console.log("| Page | Files | Raw (budget) | Brotli (budget) |\n| --- | --- | --- | --- |");
  for (const [path, budget] of Object.entries(budgets)) {
    const file = join(root, ".next/server/app", htmlFileOf(path));
    if (!existsSync(file)) {
      problems.push(`${path} is no longer prerendered (${file}): hold it in e2e/performance.spec.ts only, and remove it here`);
      continue;
    }
    const bodies = linkedSheets(readFileSync(file, "utf8")).map((href) =>
      readFileSync(href.startsWith("/_next/") ? join(root, ".next", href.slice("/_next/".length)) : join(root, "public", href)),
    );
    const measured = {
      files: bodies.length,
      raw: bodies.reduce((sum, body) => sum + body.length, 0),
      brotli: bodies.reduce((sum, body) => sum + brotliCompressSync(body).length, 0),
    };
    console.log(`| ${path} | ${measured.files} | ${measured.raw} (${budget.raw}) | ${measured.brotli} (${budget.brotli}) |`);
    const problem = overBudget(path, measured, budget);
    if (problem) problems.push(problem);
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(`stylesheet-budget: ${problem}`);
    console.error("Take the new rules out of the one stylesheet (an inline style, or a class another part already uses); a budget only falls (docs/rules/budgets.md).");
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
