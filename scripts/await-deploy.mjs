#!/usr/bin/env node
/**
 * Waits for production to run the pushed commit (wave 11 unit J, D389; PSI 2026-10-28's first finding: production was 56 commits behind
 * while CI was green). After CI deploys a commit (its own build, D999's prebuilt deploy, or Vercel's deploy hook), this reads
 * `/api/health` (its `commit` is the deployment's commit) until production reports the commit, or a later one that includes it (another push deployed after this one),
 * and fails the job, saying what production reports, when it does not within the time.
 *
 *   PRODUCTION_URL      the site's address (default https://kaizenaflow.com)
 *   EXPECTED_COMMIT     the commit to wait for (default GITHUB_SHA)
 *   DEPLOY_WAIT_SECONDS how long to wait (default 1200)
 *   PUSHED_AT           when the commit was pushed (CI passes the head commit's timestamp); the wait's own start when not set. Once
 *                       production runs the commit, `Push to live: N s` says how long that took (and goes to $GITHUB_STEP_SUMMARY)
 *   SMOKE_PAGES         the pages to request once production runs it, separated by commas, each a path or a full https:// address
 *                       (default `/,/s/demo/no`: Kaizena Flow's home and the template store's Norwegian front page)
 *
 * Once production runs it, the routes that answer outsiders are each called once without a token (`SMOKE_CHECKS`): each must refuse
 * with 401. A route whose module cannot load answers 500 to everyone on Vercel, where every function starts fresh, while a local server
 * that served other pages first loads it in another order and works (D440: the Admin API's import cycle); this is where that shows.
 * Then `SMOKE_PAGES` are requested, one after the other and each twice, and each must answer 200: the job, not a visitor, pays the
 * first draw of these pages, and the log shows each one's status, bytes and cache headers. Last, every open, public store's pages production
 * names (`/api/health/smoke`'s `warm`: front pages D1010, then each store's sitemap D1013) are requested once, `WARM_AT_ONCE` at a time for at
 * most `WARM_SECONDS`, so no visitor meets their first render in Dublin; these are logged and never fail the job.
 *
 * Once production runs it, the build's own figures from the same answer (`build`: seconds, peak memory, the machine's, the ten builds
 * before; bloat review step 1.21) are printed against their ceiling, and go to $GITHUB_STEP_SUMMARY. This does not fail the job yet.
 *
 * It reads nothing secret and prints only commits, paths, statuses and numbers.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { buildVerdict } from "./lib/build-stats.mjs";

/** What a health answer says of the commit: `live` (it, or a later one that includes it), else `waiting`. */
export function deployVerdict(expected, reported, includes) {
  if (!reported || typeof reported !== "string") return "waiting";
  if (reported === expected) return "live";
  return includes(expected, reported) ? "live" : "waiting";
}

/**
 * The order guard (bloat review step 1.29): whether a build of `expected` made in CI should be deployed now. `skip` when production already
 * runs it or a later commit that includes it, so an older build never lands on a newer one; `deploy` otherwise, and when production's
 * commit could not be read (a deploy that turns out unneeded is harmless; one held back is not).
 */
export function shouldDeploy(expected, reported, includes) {
  if (!reported || typeof reported !== "string") return "deploy";
  if (reported === expected) return "skip";
  return includes(expected, reported) ? "skip" : "deploy";
}

/** Whole seconds from `pushedAt` (an ISO timestamp, or a time in ms) to `now` (ms); null when `pushedAt` is not a time or lies after `now`. */
export function secondsSince(pushedAt, now) {
  const at = typeof pushedAt === "number" ? pushedAt : Date.parse(String(pushedAt ?? ""));
  if (!Number.isFinite(at) || at > now) return null;
  return Math.round((now - at) / 1000);
}

/** Whether `later` includes `commit` in its history, from the repository's own history (fetched once if it is too shallow to tell). */
function includesWith(cwd) {
  let fetched = false;
  return (commit, later) => {
    const ask = () => {
      try {
        execFileSync("git", ["merge-base", "--is-ancestor", commit, later], { cwd, stdio: "ignore" });
        return true;
      } catch {
        return false;
      }
    };
    if (ask()) return true;
    if (fetched) return false;
    fetched = true;
    try {
      execFileSync("git", ["fetch", "--quiet", "--depth=200", "origin", "main"], { cwd, stdio: "ignore" });
    } catch {
      return false;
    }
    return ask();
  };
}

/** Routes for outsiders, called without a token after a deploy: each must answer with its refusal, never a 500. */
export const SMOKE_CHECKS = [
  { method: "GET", path: "/api/admin/v1/orders", expect: 401 },
  { method: "POST", path: "/api/mcp", expect: 401 },
];

/** The checks whose status was not the one expected, as `METHOD path: status (expected n)` lines; empty when all hold. */
export function smokeProblems(results) {
  return results.filter((r) => r.status !== r.expect).map((r) => `${r.method} ${r.path}: ${r.status ?? "no answer"} (expected ${r.expect})`);
}

async function smokeResults(url) {
  return Promise.all(
    SMOKE_CHECKS.map(async (check) => {
      try {
        const response = await fetch(`${url}${check.path}`, {
          method: check.method,
          headers: { "Cache-Control": "no-store", ...(check.method === "POST" ? { "Content-Type": "application/json" } : {}) },
          body: check.method === "POST" ? "{}" : undefined,
          signal: AbortSignal.timeout(15_000),
        });
        return { ...check, status: response.status };
      } catch {
        return { ...check, status: null };
      }
    }),
  );
}

/** The pages to request after a deploy, from the SMOKE_PAGES variable: paths or full https:// addresses, trimmed, empty ones dropped. */
export function smokePages(value) {
  const pages = (value ?? "")
    .split(",")
    .map((page) => page.trim())
    .filter((page) => page.length > 0);
  return pages.length > 0 ? pages : ["/", "/s/demo/no"];
}

/**
 * The challenge stores' pages production names (`/api/health/smoke`, `docs/100-day-challenge.md` F5): only full https:// addresses, at most
 * 40; none when the answer is not that shape (an older deploy without the route, or no store in challenge mode).
 */
export function challengePagesFrom(body) {
  const pages = body && typeof body === "object" && Array.isArray(body.pages) ? body.pages : [];
  return pages.filter((page) => typeof page === "string" && page.startsWith("https://")).slice(0, 40);
}

/**
 * The store pages production names to warm (`/api/health/smoke`'s `warm`: front pages D1010, then each store's sitemap D1013): only full
 * https:// addresses, each once, at most 1000, leaving out those the smoke requests anyway; none when the answer is not that shape (an older
 * deploy without the list).
 */
export function warmPagesFrom(body, smoked = []) {
  const pages = body && typeof body === "object" && Array.isArray(body.warm) ? body.warm : [];
  const seen = new Set(smoked);
  const out = [];
  for (const page of pages) {
    if (typeof page !== "string" || !page.startsWith("https://") || seen.has(page)) continue;
    seen.add(page);
    out.push(page);
  }
  return out.slice(0, 1000);
}

/** Asks production for the challenge stores' pages and the store pages to warm; none when it cannot answer. */
async function productionListsOnce(url) {
  try {
    // Longer than the other reads: the list reads every open store's sitemap.
    const response = await fetch(`${url}/api/health/smoke`, { headers: { "Cache-Control": "no-store" }, signal: AbortSignal.timeout(60_000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Whether production's lists came from the commit that is live (`commit` the same, or a later one that includes it): just after a deploy an
 * older deployment may still answer for a few seconds (D1013: run 2378 warmed the 14 front pages of the deployment before). An answer that
 * names no commit (an older deployment without it) is not trusted.
 */
export function listsFromLive(body, live, includes) {
  const commit = body && typeof body === "object" && typeof body.commit === "string" ? body.commit : null;
  return deployVerdict(live, commit, includes) === "live";
}

/** Reads production's lists until they come from the live commit, five times at most, 10 s apart; the last answer otherwise. */
async function productionLists(url, live, includes) {
  let body = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 10_000));
    body = await productionListsOnce(url);
    if (listsFromLive(body, live, includes)) return body;
  }
  console.log("Production's lists did not come from the live commit in time; using its last answer.");
  return body;
}

/**
 * The line the log gets once the store pages are warmed: how many, how many the deploy met cold, how many answered otherwise than 200, and
 * how many the time limit left (`left`).
 */
export function warmLine(results, left = 0) {
  const cold = results.filter((r) => r.cache.vercel === "MISS").length;
  const failed = results.filter((r) => r.status !== 200).length;
  return (
    `Warmed ${results.length} store page${results.length === 1 ? "" : "s"}: ${cold} rendered for the first time by this job` +
    `${failed > 0 ? `, ${failed} not 200 (not a failure: a store's own state)` : ""}` +
    `${left > 0 ? `; ${left} left for their first visitor, the time limit reached` : ""}.`
  );
}

/** How many store pages the job requests at once, and for how long at most (a cold store page renders in about a second). */
export const WARM_AT_ONCE = 6;
export const WARM_SECONDS = 360;

/** Requests the pages to warm, `WARM_AT_ONCE` at a time, until they are done or `WARM_SECONDS` have passed; says how many were left. */
async function warmResults(url, pages) {
  const until = Date.now() + WARM_SECONDS * 1000;
  const results = [];
  let i = 0;
  for (; i < pages.length && Date.now() < until; i += WARM_AT_ONCE) results.push(...(await pageResults(url, pages.slice(i, i + WARM_AT_ONCE), true)));
  return { results, left: Math.max(0, pages.length - i) };
}

/** The page requests whose status was not 200, as `GET address: status (expected 200)` lines; empty when all answered 200. */
export function pageProblems(results) {
  return results.filter((r) => r.status !== 200).map((r) => `GET ${r.address}: ${r.status ?? "no answer"} (expected 200)`);
}

/** One log line for a page request: status, bytes and the two cache headers. */
export function pageLine(result) {
  return `GET ${result.address}: ${result.status}, ${result.bytes} bytes, x-vercel-cache ${result.cache.vercel ?? "none"}, x-nextjs-cache ${result.cache.next ?? "none"}`;
}

/**
 * Requests each page in turn (not at once, so the first request starts the proxy and the page function alone), or all at once with
 * `together`. No cookie, no token.
 */
async function pageResults(url, pages, together = false) {
  if (together) return (await Promise.all(pages.map((page) => pageResults(url, [page])))).flat();
  const results = [];
  for (const address of pages) {
    try {
      const response = await fetch(address.startsWith("/") ? `${url}${address}` : address, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": "kaizena-flow-deploy-check" },
        signal: AbortSignal.timeout(30_000),
      });
      const body = await response.arrayBuffer();
      results.push({
        address,
        status: response.status,
        bytes: body.byteLength,
        cache: { vercel: response.headers.get("x-vercel-cache"), next: response.headers.get("x-nextjs-cache") },
      });
    } catch {
      results.push({ address, status: null, bytes: 0, cache: { vercel: null, next: null } });
    }
  }
  return results;
}

/** The line the run's summary gets for the build a deployment reports: its seconds and peak against the ceiling, or that it reports none. */
export function buildLines(build) {
  if (!build || typeof build !== "object" || typeof build.peakKb !== "number" || typeof build.machineKb !== "number" || build.machineKb <= 0) {
    return "This deployment reports no build figures.";
  }
  const history = Array.isArray(build.history) ? build.history.filter((n) => typeof n === "number") : [];
  return buildVerdict({ peakKb: build.peakKb, machineKb: build.machineKb, history, seconds: build.seconds }).line;
}

async function reportedHealth(url) {
  try {
    const response = await fetch(`${url}/api/health`, { headers: { "Cache-Control": "no-store" }, signal: AbortSignal.timeout(15_000) });
    const body = await response.json();
    return { commit: typeof body.commit === "string" ? body.commit : null, build: body.build && typeof body.build === "object" ? body.build : null };
  } catch {
    return { commit: null, build: null };
  }
}

/**
 * `--should-deploy`: reads production's health once and prints the order guard's word first (`deploy`, or `skip: ...` saying what production
 * runs), and writes `go=<word>` to $GITHUB_OUTPUT. It always exits 0: the word decides.
 */
async function orderGuard(url, expected) {
  const { commit } = await reportedHealth(url);
  const word = shouldDeploy(expected, commit, includesWith(process.cwd()));
  console.log(
    word === "deploy"
      ? `deploy: production reports ${commit ?? "nothing (no answer)"}, which does not include ${expected}`
      : commit === expected
        ? `skip: production already runs ${expected}`
        : `skip: production already runs ${commit}, which includes ${expected}`,
  );
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `go=${word}\n`);
}

async function main() {
  const jobStarted = Date.now();
  const url = (process.env.PRODUCTION_URL || "https://kaizenaflow.com").replace(/\/+$/, "");
  const expected = process.env.EXPECTED_COMMIT || process.env.GITHUB_SHA;
  if (!expected) {
    console.error("No commit to wait for: set EXPECTED_COMMIT or GITHUB_SHA.");
    process.exit(1);
  }
  if (process.argv.includes("--should-deploy")) return orderGuard(url, expected);
  const waitSeconds = Number(process.env.DEPLOY_WAIT_SECONDS || 1200);
  const includes = includesWith(process.cwd());
  const until = Date.now() + waitSeconds * 1000;
  let last = null;
  let health = { commit: null, build: null };
  while (Date.now() < until) {
    health = await reportedHealth(url);
    last = health.commit;
    if (deployVerdict(expected, last, includes) === "live") {
      console.log(last === expected ? `Production runs ${expected}.` : `Production runs ${last}, which includes ${expected}.`);
      // From the push (or, without PUSHED_AT, from the start of this job) to the commit being live.
      const toLive = secondsSince(process.env.PUSHED_AT || jobStarted, Date.now()) ?? secondsSince(jobStarted, Date.now());
      console.log(`Push to live: ${toLive} s`);
      if (process.env.GITHUB_STEP_SUMMARY) {
        try {
          appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Push to live: ${toLive} s\n`);
        } catch {
          // A convenience: the deploy check never fails for it.
        }
      }
      const buildLine = buildLines(health.build);
      console.log(buildLine);
      if (process.env.GITHUB_STEP_SUMMARY && health.build) {
        try {
          appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Production build\n\n${buildLine}\n`);
        } catch {
          // A convenience: the deploy check never fails for it.
        }
      }
      // Twice at most, a minute apart: a function still starting may answer late once.
      let problems = smokeProblems(await smokeResults(url));
      if (problems.length > 0) {
        await new Promise((resolve) => setTimeout(resolve, 60_000));
        problems = smokeProblems(await smokeResults(url));
      }
      if (problems.length > 0) {
        console.error(`Production runs the commit, but a route refuses no one as it should:\n${problems.join("\n")}`);
        process.exit(1);
      }
      console.log(`Each route for outsiders refuses a call without a token (${SMOKE_CHECKS.length}).`);
      // The challenge stores' own pages too (F5): a deploy that breaks a contestant's store fails here, as Kaizena Flow's own would.
      const lists = await productionLists(url, last, includes);
      const challenge = challengePagesFrom(lists);
      if (challenge.length > 0) console.log(`Challenge stores' pages: ${challenge.length}.`);
      const pages = [...smokePages(process.env.SMOKE_PAGES), ...challenge];
      let results = await pageResults(url, pages);
      if (pageProblems(results).length > 0) {
        await new Promise((resolve) => setTimeout(resolve, 60_000));
        results = await pageResults(url, pages);
      }
      for (const result of results) console.log(pageLine(result));
      const pageIssues = pageProblems(results);
      if (pageIssues.length > 0) {
        console.error(`Production runs the commit, but a page does not answer 200:\n${pageIssues.join("\n")}`);
        process.exit(1);
      }
      console.log("Second request:");
      for (const result of await pageResults(url, pages)) console.log(pageLine(result));
      // Every open store's pages (D1010 its front pages, D1013 its sitemap): only the template store and Kaizena Flow's own are built with the
      // deployment, so without this each other store's first visitor after the deploy waits for the page to render in Dublin. Logged, never
      // failing the job; the full list only for the pages met cold or not 200, as the rest say nothing.
      const warm = warmPagesFrom(lists, pages.map((page) => (page.startsWith("/") ? `${url}${page}` : page)));
      if (warm.length > 0) {
        const { results: warmed, left } = await warmResults(url, warm);
        for (const result of warmed) if (result.status !== 200 || result.cache.vercel === "MISS") console.log(pageLine(result));
        console.log(warmLine(warmed, left));
        if (process.env.GITHUB_STEP_SUMMARY) {
          try {
            appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${warmLine(warmed, left)}\n`);
          } catch {
            // A convenience: the deploy check never fails for it.
          }
        }
      }
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }
  console.error(
    `Production did not report ${expected} within ${Math.round(waitSeconds / 60)} minutes; it reports ${last ?? "nothing (no answer)"}. ` +
      "A deployment was asked for: look at the job's deploy step and the deployment in Vercel.",
  );
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
