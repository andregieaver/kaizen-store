import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storeRequestAnswer = vi.fn();
const recordNotFound = vi.fn();
vi.mock("@/server/redirect-resolve", () => ({ storeRequestAnswer: (...args: unknown[]) => storeRequestAnswer(...args) }));
const privateGate = vi.fn(async (): Promise<{ storeId: string; version: number; landing: string } | null> => null);
const storeFactsOf = vi.fn(async (): Promise<{ primaryHost: string | null } | null> => null);
vi.mock("@/server/store-facts", () => ({
  privateGate: (...args: unknown[]) => privateGate(...(args as [])),
  storeFactsOf: (...args: unknown[]) => storeFactsOf(...(args as [])),
}));
vi.mock("@/server/not-found-record", () => ({ recordNotFound: (...args: unknown[]) => recordNotFound(...args) }));
const holdingFor = vi.fn(async (): Promise<unknown> => null);
vi.mock("@/server/holding-read", () => ({ holdingFor: (...args: unknown[]) => holdingFor(...(args as [])) }));
vi.mock("@/server/instance-start", () => ({ noteFirstRequest: () => undefined }));
vi.mock("@/server/experiments-running", () => ({ runningExperiments: async () => [], storeIdOfSlug: async () => null }));
const siteStore = vi.fn(async (): Promise<string | null> => null);
vi.mock("@/server/site-switch-read", () => ({ siteStore: () => siteStore() }));
type OwnHost = { slug: string; storeId: string; primary: boolean; primaryHost: string | null; language: string | null; market: string | null };
const storeOfOwnHost = vi.fn(async (): Promise<OwnHost | null> => null);
vi.mock("@/server/host-store", () => ({ storeOfOwnHost: (...args: unknown[]) => storeOfOwnHost(...(args as [])) }));

import { proxy } from "./proxy";

const event = { waitUntil: (p: Promise<unknown>) => void p } as never;
const call = (method: string, path = "/s/demo/collections/old") => proxy(new NextRequest(`http://localhost${path}?x=1`, { method }), event);

describe("the proxy's answer for a store's page", () => {
  beforeEach(() => {
    storeRequestAnswer.mockReset();
    recordNotFound.mockReset();
    siteStore.mockReset();
    siteStore.mockResolvedValue(null);
  });

  it.each(["GET", "HEAD"])("sends a %s request that moved there for good", async (method) => {
    storeRequestAnswer.mockResolvedValue({ location: "/s/demo/dk/category/hjem" });
    const response = await call(method);
    expect(storeRequestAnswer).toHaveBeenCalledWith("/s/demo/collections/old", "?x=1", null, true, expect.any(String), expect.objectContaining({ bot: false }));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("http://localhost/s/demo/dk/category/hjem");
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("asks without moving a %s request: no redirect, no count of a missing page", async (method) => {
    storeRequestAnswer.mockResolvedValue(null);
    const response = await call(method);
    expect(storeRequestAnswer).toHaveBeenCalledWith("/s/demo/collections/old", "?x=1", null, false, expect.any(String), expect.objectContaining({ bot: false }));
    expect(recordNotFound).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each(["GET", "POST"])("serves a short address (D181) from the long one for a %s, a server action's included", async (method) => {
    storeRequestAnswer.mockResolvedValue({ rewrite: "/s/kaiza/no/home" });
    const response = await call(method, "/s/kaiza/home");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://localhost/s/kaiza/no/home?x=1");
  });

  it("counts a missing page after the response", async () => {
    storeRequestAnswer.mockResolvedValue({ miss: { storeId: "s1", path: "/collections/old" } });
    const response = await call("GET");
    expect(response.status).toBe(200);
    expect(recordNotFound).toHaveBeenCalledWith("s1", "/collections/old", false);
  });

  it("sends a visitor at the front door to their language for now, never cached (D479)", async () => {
    storeRequestAnswer.mockResolvedValue({ language: "/s/kaiza/en?x=1" });
    const request = new NextRequest("http://localhost/s/kaiza?x=1", {
      headers: { "accept-language": "en-GB,en;q=0.9", "x-vercel-ip-country": "GB", cookie: "kaizen_lang_s1=en" },
    });
    const response = await proxy(request, event);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/s/kaiza/en?x=1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const visitor = storeRequestAnswer.mock.calls[0][5] as { country: string; acceptLanguage: string; cookie: (name: string) => string | undefined };
    expect(visitor).toMatchObject({ bot: false, country: "GB", acceptLanguage: "en-GB,en;q=0.9" });
    expect(visitor.cookie("kaizen_lang_s1")).toBe("en");
  });

  it("tells the answer a crawler is one", async () => {
    storeRequestAnswer.mockResolvedValue(null);
    await proxy(new NextRequest("http://localhost/s/kaiza", { headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" } }), event);
    expect(storeRequestAnswer.mock.calls[0][5]).toMatchObject({ bot: true });
  });

  it("leaves the request alone when the answer fails", async () => {
    storeRequestAnswer.mockRejectedValue(new Error("down"));
    const response = await call("GET");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });
});

describe("Kaizena Flow's site served from its own store (D484, job 6)", () => {
  beforeEach(() => {
    storeRequestAnswer.mockReset();
    recordNotFound.mockReset();
    siteStore.mockReset();
    vi.unstubAllEnvs();
  });

  const site = (method: string, path: string) => proxy(new NextRequest(`http://localhost${path}`, { method, headers: { host: "localhost" } }), event);

  it("answers the site's pages with the store's, under /s/{store}, as the store's own host would", async () => {
    siteStore.mockResolvedValue("kaizenaflow");
    storeRequestAnswer.mockResolvedValue({ rewrite: "/no-nb/about-us" });
    const response = await site("GET", "/no/about-us");
    expect(storeRequestAnswer).toHaveBeenCalledWith("/no/about-us", "", "kaizenaflow", true, "localhost", expect.objectContaining({ bot: false }));
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://localhost/s/kaizenaflow/no-nb/about-us");
  });

  it("serves a path the decision leaves alone from the store too, the front page included", async () => {
    siteStore.mockResolvedValue("kaizenaflow");
    storeRequestAnswer.mockResolvedValue(null);
    expect((await site("GET", "/agents.md")).headers.get("x-middleware-rewrite")).toBe("http://localhost/s/kaizenaflow/agents.md");
    expect((await site("GET", "/")).headers.get("x-middleware-rewrite")).toBe("http://localhost/s/kaizenaflow");
  });

  it("moves an address on the site's own host, never to the store's", async () => {
    siteStore.mockResolvedValue("kaizenaflow");
    storeRequestAnswer.mockResolvedValue({ location: "/no/about-us" });
    const response = await site("GET", "/nb/about-us");
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("http://localhost/no/about-us");
  });

  it("leaves the platform's own routes to the platform", async () => {
    siteStore.mockResolvedValue("kaizenaflow");
    storeRequestAnswer.mockResolvedValue(null);
    for (const path of ["/sign-up", "/themes/atelier", "/no/sign-up", "/status"]) {
      const response = await site("GET", path);
      expect(storeRequestAnswer).toHaveBeenLastCalledWith(path, "", null, true, "localhost", expect.objectContaining({ bot: false }));
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    }
  });

  it("changes nothing while the switch is off, or cannot be read", async () => {
    storeRequestAnswer.mockResolvedValue(null);
    siteStore.mockResolvedValue(null);
    expect((await site("GET", "/about-us")).headers.get("x-middleware-rewrite")).toBeNull();
    expect(storeRequestAnswer).toHaveBeenLastCalledWith("/about-us", "", null, true, "localhost", expect.objectContaining({ bot: false }));
    siteStore.mockRejectedValue(new Error("down"));
    expect((await site("GET", "/about-us")).headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("sends the store's own host to the site while it is on (307), and leaves it be while it is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "localhost:3000");
    storeRequestAnswer.mockResolvedValue(null);
    const own = (path: string) => proxy(new NextRequest(`http://kaizenaflow.localhost:3000${path}`, { method: "GET", headers: { host: "kaizenaflow.localhost:3000" } }), event);
    siteStore.mockResolvedValue("kaizenaflow");
    const response = await own("/about-us?a=1");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/about-us?a=1");
    siteStore.mockResolvedValue(null);
    expect((await own("/about-us")).status).toBe(200);
  });
});

describe("a store's own domain, looked up when the request arrives (bloat review step 2.35, job 7)", () => {
  const HOST = "butikk.ny.example";
  const found: OwnHost = { slug: "ny", storeId: "s-ny", primary: true, primaryHost: HOST, language: null, market: null };

  beforeEach(() => {
    storeRequestAnswer.mockReset();
    storeRequestAnswer.mockResolvedValue(null);
    siteStore.mockReset();
    siteStore.mockResolvedValue(null);
    storeOfOwnHost.mockReset();
    storeOfOwnHost.mockResolvedValue(found);
    privateGate.mockReset();
    privateGate.mockResolvedValue(null);
    holdingFor.mockReset();
    holdingFor.mockResolvedValue(null);
    storeFactsOf.mockReset();
    storeFactsOf.mockResolvedValue(null);
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "kaizenstore.site");
  });

  const on = (host: string, path: string, method = "GET") => proxy(new NextRequest(`https://${host}${path}`, { method, headers: { host } }), event);

  it("serves the store's pages under /s/{store}, decided as on the store's own host", async () => {
    const response = await on(HOST, "/about-us?a=1");
    expect(storeOfOwnHost).toHaveBeenCalledWith(HOST);
    expect(storeRequestAnswer).toHaveBeenCalledWith("/about-us", "?a=1", "ny", true, HOST, expect.objectContaining({ bot: false }));
    expect(response.headers.get("x-middleware-rewrite")).toBe(`https://${HOST}/s/ny/about-us?a=1`);
    expect((await on(HOST, "/")).headers.get("x-middleware-rewrite")).toBe(`https://${HOST}/s/ny`);
    storeRequestAnswer.mockResolvedValue({ rewrite: "/no/home" });
    expect((await on(HOST, "/home")).headers.get("x-middleware-rewrite")).toBe(`https://${HOST}/s/ny/no/home`);
  });

  it("serves a server action's POST from the store too, and a language's or a country's domain as the primary", async () => {
    expect((await on(HOST, "/no/p/kopp", "POST")).headers.get("x-middleware-rewrite")).toBe(`https://${HOST}/s/ny/no/p/kopp`);
    storeOfOwnHost.mockResolvedValue({ ...found, primary: false, language: "en" });
    expect((await on("english.ny.example", "/en")).headers.get("x-middleware-rewrite")).toBe("https://english.ny.example/s/ny/en");
    storeOfOwnHost.mockResolvedValue({ ...found, primary: false, market: "se" });
    expect((await on("ny.se", "/")).headers.get("x-middleware-rewrite")).toBe("https://ny.se/s/ny");
  });

  it("sends the store's other domains to its primary (307), with the path and the query", async () => {
    storeOfOwnHost.mockResolvedValue({ ...found, primary: false });
    const response = await on("gammel.ny.example", "/no/p/kopp?a=1");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`https://${HOST}/no/p/kopp?a=1`);
    expect(storeRequestAnswer).not.toHaveBeenCalled();
    // Without a primary, to its host under the store domain.
    storeOfOwnHost.mockResolvedValue({ ...found, primary: false, primaryHost: null });
    expect((await on("gammel.ny.example", "/")).headers.get("location")).toBe("https://ny.kaizenstore.site/");
  });

  it("serves the store's root files from the store there, and leaves them to their routes on every other host", async () => {
    for (const file of ["/robots.txt", "/store-sitemap.xml", "/llms.txt", "/og.png", "/favicon.ico"]) {
      expect((await on(HOST, file)).headers.get("x-middleware-rewrite")).toBe(`https://${HOST}/s/ny${file}`);
    }
    expect(storeRequestAnswer).not.toHaveBeenCalled();
    storeOfOwnHost.mockClear();
    for (const host of ["localhost:3000", "kari.kaizenstore.site", "www.kaizenstore.site"]) {
      const response = await on(host, "/robots.txt");
      expect(response.headers.get("x-middleware-rewrite"), host).toBeNull();
      expect(response.headers.get("x-middleware-next"), host).toBe("1");
    }
    storeOfOwnHost.mockResolvedValue(null);
    expect((await on("parkert.example", "/robots.txt")).headers.get("x-middleware-next")).toBe("1");
    expect(holdingFor).not.toHaveBeenCalled();
    expect(storeOfOwnHost).toHaveBeenCalledTimes(1);
  });

  it("keeps a private store's pages behind its pass on a looked-up domain (D339)", async () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    privateGate.mockResolvedValue({ storeId: "s-ny", version: 1, landing: "/no/private" });
    const response = await on(HOST, "/no/p/kopp");
    expect(privateGate).toHaveBeenCalledWith("/no/p/kopp", "ny");
    expect(response.headers.get("x-middleware-rewrite")).toBe(`https://${HOST}/s/ny/no/private?to=%2Fno%2Fp%2Fkopp`);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("goes on as for an unknown host when the lookup finds nothing, and leaves the request alone when it fails", async () => {
    storeOfOwnHost.mockResolvedValue(null);
    const unknown = await on("ukjent.example", "/about-us");
    expect(storeRequestAnswer).toHaveBeenLastCalledWith("/about-us", "", null, true, "ukjent.example", expect.objectContaining({ bot: false }));
    expect(holdingFor).toHaveBeenCalledWith("ukjent.example");
    expect(unknown.headers.get("x-middleware-rewrite")).toBeNull();
    storeOfOwnHost.mockRejectedValue(new Error("down"));
    const failed = await on(HOST, "/about-us");
    expect(failed.status).toBe(200);
    expect(failed.headers.get("x-middleware-rewrite")).toBeNull();
    expect(storeRequestAnswer).toHaveBeenLastCalledWith("/about-us", "", null, true, HOST, expect.objectContaining({ bot: false }));
  });

  it("sends a store's host under the store domain to its primary (307), for every method and file, and leaves it alone without one", async () => {
    storeFactsOf.mockResolvedValue({ primaryHost: HOST });
    for (const [path, method] of [["/no/p/kopp?a=1", "GET"], ["/no/cart", "POST"], ["/robots.txt", "GET"]]) {
      const response = await on("ny.kaizenstore.site", path, method);
      expect(response.status, path).toBe(307);
      expect(response.headers.get("location"), path).toBe(`https://${HOST}${path}`);
    }
    expect(storeFactsOf).toHaveBeenCalledWith("ny");
    expect(storeOfOwnHost).not.toHaveBeenCalled();
    // Without a primary, or with facts that cannot be read, the host under the store domain serves the store as ever.
    storeFactsOf.mockResolvedValue({ primaryHost: null });
    expect((await on("ny.kaizenstore.site", "/no")).status).toBe(200);
    storeFactsOf.mockRejectedValue(new Error("down"));
    expect((await on("ny.kaizenstore.site", "/no")).status).toBe(200);
    expect(storeRequestAnswer).toHaveBeenLastCalledWith("/no", "", "ny", true, "ny.kaizenstore.site", expect.objectContaining({ bot: false }));
  });

  it("never looks up Kaizena Flow's own hosts, a preview, or a host under the store domain", async () => {
    for (const host of ["localhost:3000", "kari.kaizenstore.site", "kaizenstore.site", "www.kaizenstore.site", "kaizen-abc.vercel.app", "10.0.0.1"]) {
      await on(host, "/about-us");
    }
    expect(storeOfOwnHost).not.toHaveBeenCalled();
  });
});
