import { describe, expect, it } from "vitest";

import {
  buildLines,
  challengePagesFrom,
  deployVerdict,
  listsFromLive,
  pageLine,
  pageProblems,
  secondsSince,
  shouldDeploy,
  SMOKE_CHECKS,
  smokePages,
  smokeProblems,
  warmLine,
  warmPagesFrom,
} from "../../scripts/await-deploy.mjs";

/** CI's wait for production to run a pushed commit (D389): the commit itself, or a later deployment that includes it, is live. */
describe("deployVerdict", () => {
  const history: Record<string, string[]> = { later: ["mine", "earlier"], mine: ["earlier"] };
  const includes = (commit: string, later: string) => (history[later] ?? []).includes(commit);

  it("is live when production reports the commit, or one that includes it", () => {
    expect(deployVerdict("mine", "mine", includes)).toBe("live");
    expect(deployVerdict("mine", "later", includes)).toBe("live");
  });

  it("waits while production reports an older commit, another branch's, or nothing", () => {
    expect(deployVerdict("mine", "earlier", includes)).toBe("waiting");
    expect(deployVerdict("mine", "elsewhere", includes)).toBe("waiting");
    expect(deployVerdict("mine", null, includes)).toBe("waiting");
  });
});

/** The order guard (step 1.29): CI deploys its own build only when production does not already run it or a later commit that includes it. */
describe("shouldDeploy", () => {
  const history: Record<string, string[]> = { later: ["mine", "earlier"], mine: ["earlier"] };
  const includes = (commit: string, later: string) => (history[later] ?? []).includes(commit);

  it("deploys when production's commit could not be read", () => {
    expect(shouldDeploy("mine", null, includes)).toBe("deploy");
  });

  it("skips when production runs the commit already", () => {
    expect(shouldDeploy("mine", "mine", includes)).toBe("skip");
  });

  it("skips when production runs a newer commit that includes it, so an older build never lands on a newer one", () => {
    expect(shouldDeploy("mine", "later", includes)).toBe("skip");
  });

  it("deploys when production runs an older commit, or one that does not include it", () => {
    expect(shouldDeploy("mine", "earlier", includes)).toBe("deploy");
    expect(shouldDeploy("mine", "elsewhere", includes)).toBe("deploy");
  });
});

/** After the deploy, each route for outsiders is called without a token and must refuse it (D440: a route that cannot load answers 500). */
describe("smokeProblems", () => {
  it("names each route that did not refuse as it should, and nothing when all did", () => {
    expect(smokeProblems(SMOKE_CHECKS.map((c) => ({ ...c, status: c.expect })))).toEqual([]);
    expect(
      smokeProblems([
        { method: "GET", path: "/api/admin/v1/orders", expect: 401, status: 500 },
        { method: "POST", path: "/api/mcp", expect: 401, status: null },
      ]),
    ).toEqual(["GET /api/admin/v1/orders: 500 (expected 401)", "POST /api/mcp: no answer (expected 401)"]);
  });

  it("calls the Admin API and the MCP", () => {
    expect(SMOKE_CHECKS.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /api/admin/v1/orders", "POST /api/mcp"]);
  });
});

/** After the routes, the job itself requests the pages a visitor would meet first, and each must answer 200. */
describe("the challenge stores' pages (F5)", () => {
  it("takes only full https addresses production names, and none from an answer of another shape", () => {
    expect(challengePagesFrom({ pages: ["https://shop.example/s/clone", "/s/clone/cart", 4, "http://plain.example/"] })).toEqual(["https://shop.example/s/clone"]);
    expect(challengePagesFrom({ status: "ok" })).toEqual([]);
    expect(challengePagesFrom(null)).toEqual([]);
    expect(challengePagesFrom({ pages: Array.from({ length: 50 }, (_, i) => `https://s.example/${i}`) })).toHaveLength(40);
  });
});

/** Last, every open store's front pages and sitemap, so no visitor meets their first render after a deploy (D1010, D1013). */
describe("the store pages a deploy warms", () => {
  it("trusts production's lists only from the live commit or a later one, never from an answer without a commit", () => {
    const includes = (commit: string, later: string) => commit === "a" && later === "b";
    expect(listsFromLive({ commit: "a", warm: [] }, "a", includes)).toBe(true);
    expect(listsFromLive({ commit: "b", warm: [] }, "a", includes)).toBe(true);
    expect(listsFromLive({ commit: "old", warm: [] }, "a", includes)).toBe(false);
    expect(listsFromLive({ warm: [] }, "a", includes)).toBe(false);
    expect(listsFromLive(null, "a", includes)).toBe(false);
  });

  it("takes full https addresses once, leaves out those the smoke requested, and none from an answer of another shape", () => {
    const body = { warm: ["https://a.example/", "https://a.example/", "/s/b/no", 4, "https://kaizenaflow.com/", "https://b.example/en"] };
    expect(warmPagesFrom(body, ["https://kaizenaflow.com/"])).toEqual(["https://a.example/", "https://b.example/en"]);
    expect(warmPagesFrom({ pages: ["https://a.example/"] })).toEqual([]);
    expect(warmPagesFrom(null)).toEqual([]);
    expect(warmPagesFrom({ warm: Array.from({ length: 1200 }, (_, i) => `https://s.example/${i}`) })).toHaveLength(1000);
  });

  it("says how many were warmed and met cold, and names a page that did not answer 200 without failing", () => {
    const page = (vercel: string | null, status: number | null = 200) => ({ address: "https://a.example/", status, bytes: 1, cache: { vercel, next: null } });
    expect(warmLine([page("MISS"), page("HIT")])).toBe("Warmed 2 store pages: 1 rendered for the first time by this job.");
    expect(warmLine([page("MISS", 404)])).toBe("Warmed 1 store page: 1 rendered for the first time by this job, 1 not 200 (not a failure: a store's own state).");
    expect(warmLine([page("HIT")], 40)).toBe("Warmed 1 store page: 0 rendered for the first time by this job; 40 left for their first visitor, the time limit reached.");
  });
});

describe("page checks", () => {
  const none = { vercel: null, next: null };

  it("requests Kaizena Flow's home and the template store's front page unless SMOKE_PAGES says otherwise", () => {
    expect(smokePages(undefined)).toEqual(["/", "/s/demo/no"]);
    expect(smokePages("")).toEqual(["/", "/s/demo/no"]);
    expect(smokePages(" /, /s/demo/no ,https://example.com/x ,")).toEqual(["/", "/s/demo/no", "https://example.com/x"]);
  });

  it("names each page that did not answer 200, and nothing when all did", () => {
    expect(
      pageProblems([
        { address: "/", status: 200, bytes: 10, cache: none },
        { address: "/s/demo/no", status: 200, bytes: 10, cache: none },
      ]),
    ).toEqual([]);
    expect(
      pageProblems([
        { address: "/", status: 500, bytes: 0, cache: none },
        { address: "/s/demo/no", status: null, bytes: 0, cache: none },
      ]),
    ).toEqual(["GET /: 500 (expected 200)", "GET /s/demo/no: no answer (expected 200)"]);
  });

  it("writes one log line with status, bytes and the cache headers", () => {
    expect(pageLine({ address: "/", status: 200, bytes: 48213, cache: { vercel: "HIT", next: null } })).toBe(
      "GET /: 200, 48213 bytes, x-vercel-cache HIT, x-nextjs-cache none",
    );
  });
});

describe("secondsSince", () => {
  it("counts whole seconds from a push time to now", () => {
    expect(secondsSince("2026-11-18T10:00:00Z", Date.parse("2026-11-18T10:02:30Z"))).toBe(150);
    expect(secondsSince(Date.parse("2026-11-18T10:00:00Z"), Date.parse("2026-11-18T10:00:01Z"))).toBe(1);
  });

  it("gives null for a missing, garbled or future time", () => {
    expect(secondsSince("", 1_000)).toBeNull();
    expect(secondsSince(undefined, 1_000)).toBeNull();
    expect(secondsSince("not a time", 1_000)).toBeNull();
    expect(secondsSince(5_000, 1_000)).toBeNull();
  });
});

describe("buildLines (step 1.21)", () => {
  it("gives one line naming the build's figures and its ceiling", () => {
    const line = buildLines({ seconds: 263, peakKb: 5662310, machineKb: 8388608, history: [] });
    expect(line).toMatch(/^Build: 263 s, peak 5\.4 GB of 8\.0 GB; ceiling 6\.0 GB/);
  });

  it("says so when the deployment reports no build", () => {
    expect(buildLines(null)).toBe("This deployment reports no build figures.");
    expect(buildLines({ seconds: 5, peakKb: 0, machineKb: 0, history: [] })).toBe("This deployment reports no build figures.");
  });
});
