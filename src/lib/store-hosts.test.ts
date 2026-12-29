import { readdirSync } from "node:fs";

// @ts-expect-error Next bundles path-to-regexp, the router's own matcher, without types.
import { match } from "next/dist/compiled/path-to-regexp";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { matchHas, prepareDestination } from "next/dist/shared/lib/router/utils/prepare-destination";
import { afterEach, describe, expect, it, vi } from "vitest";

import { marketPath, rememberStoreHosts, storeBase, storeDomain, storeFileUrl, storeHome, storeHostsFrom, storeHref, storeOrigin, storeOrigins, storeSiteUrl } from "./paths";
import { storeOfHost } from "./ab-routing";
import { houseServedPath } from "./house-routing";
import { STORE_ROOT_FILES } from "./own-domain";
import { agentProfileUrl } from "./shopping-agents";
import { siteUrl } from "./site";
import { STORE_MATCHER, storePathOf } from "./store-address";
import { storeHostRoutes, type HostRedirect, type HostRewrite } from "./store-hosts";
import { platformHref, themeHostRoutes, themeStoreAlternates, themeStorePath, themeStoreUrl, themesHost } from "./theme-host";

afterEach(() => vi.unstubAllEnvs());

/** Where a request ends up, matched as Next.js matches its routes: redirects first, then rewrites. */
function route(routes: ReturnType<typeof storeHostRoutes>, host: string, pathname: string) {
  const req = { headers: { host } } as never;
  const apply = (rule: HostRedirect | HostRewrite, from = pathname) => {
    const params = getPathMatch(rule.source, { removeUnnamedParams: true })(from);
    if (!params) return null;
    const hasParams = matchHas(req, {}, rule.has, "missing" in rule ? rule.missing : undefined);
    if (!hasParams) return null;
    const { parsedDestination } = prepareDestination({
      appendParamsToQuery: false,
      destination: rule.destination,
      params: { ...params, ...hasParams },
      query: {},
    });
    const { protocol, hostname, port, pathname: to } = parsedDestination;
    return hostname ? `${protocol}//${hostname}${port ? `:${port}` : ""}${to || "/"}` : to;
  };
  for (const rule of routes.redirects) {
    const to = apply(rule);
    if (to) return { redirect: to };
  }
  // Rewrites before files apply in turn, each to the path the one before left.
  let rewritten: string | null = null;
  for (const rule of routes.rewrites) {
    const to = apply(rule, rewritten ?? pathname);
    if (to) rewritten = to;
  }
  return rewritten ? { rewrite: rewritten } : {};
}

describe("stores on their own hosts (P7)", () => {
  it("changes nothing until the store domain is set", () => {
    expect(storeDomain()).toBeNull();
    expect(storeHostRoutes(null, "https://kaizenaflow.com")).toEqual({ redirects: [], rewrites: [] });
    expect(storeBase("demo")).toBe("/s/demo");
    expect(storeHome("demo")).toBe("/s/demo");
    expect(marketPath("demo", "no", "/cart")).toBe("/s/demo/no/cart");
    expect(storeOrigin("demo")).toBeNull();
    expect(storeHref("demo", marketPath("demo", "no"))).toBe("/s/demo/no");
    expect(storeSiteUrl("demo")).toBe("http://localhost:3000");
  });

  it("links inside a store stay on its host; links from elsewhere lead there", () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "KaizenStores.com");
    expect(storeDomain()).toBe("kaizenstores.com");
    expect(storeBase("demo")).toBe("");
    expect(storeHome("demo")).toBe("/");
    expect(marketPath("demo", "no", "/cart")).toBe("/no/cart");
    expect(storeOrigin("demo")).toBe("https://demo.kaizenstores.com");
    expect(storeHref("demo", storeBase("demo"))).toBe("https://demo.kaizenstores.com");
    expect(storeHref("demo", marketPath("demo", "no", "/cookies"))).toBe("https://demo.kaizenstores.com/no/cookies");
    expect(storeSiteUrl("demo")).toBe("https://demo.kaizenstores.com");

    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "localhost:3000");
    expect(storeOrigin("demo")).toBe("http://demo.localhost:3000");

    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "https://kaizenstores.com/");
    expect(() => storeDomain()).toThrow(/host name/);
  });

  it("serves each store's host from its pages, and nothing else of Kaizena Flow's there", () => {
    const routes = storeHostRoutes("kaizenstores.com", "https://kaizenaflow.com");
    const store = (path: string) => route(routes, "demo.kaizenstores.com", path);
    expect(store("/")).toEqual({ rewrite: "/s/demo" });
    expect(store("/no")).toEqual({ rewrite: "/s/demo/no" });
    expect(store("/no/p/demo-keramikkopp")).toEqual({ rewrite: "/s/demo/no/p/demo-keramikkopp" });
    expect(store("/robots.txt")).toEqual({ rewrite: "/s/demo/robots.txt" });
    expect(store("/og.png")).toEqual({ rewrite: "/s/demo/og.png" });
    // Kaizen's own pages are the store's paths there, so the admin is not reachable.
    expect(store("/admin")).toEqual({ rewrite: "/s/demo/admin" });
    expect(store("/admin/demo/products")).toEqual({ rewrite: "/s/demo/admin/demo/products" });
    // Shared: Next.js's files, the API (consent log, fonts), public pictures.
    expect(store("/_next/static/chunks/app.js")).toEqual({});
    expect(store("/api/consent")).toEqual({});
    expect(store("/api/fonts/css/lora")).toEqual({});
    expect(store("/demo/logo.svg")).toEqual({});
    expect(store("/kaizen/favicon.ico")).toEqual({});
    // All a showroom's room is drawn with: without them its garden is black and Photoreal never comes.
    const files = readdirSync("public/showroom", { recursive: true, withFileTypes: true }).filter((file) => file.isFile());
    expect(files.length).toBeGreaterThan(50);
    for (const file of files) expect(store(`/${file.parentPath.replace(/^public\//, "")}/${file.name}`), file.name).toEqual({});
    expect(store("/showroom")).toEqual({ rewrite: "/s/demo/showroom" });
    // A store's icon is its own (D62).
    expect(store("/favicon.ico")).toEqual({ rewrite: "/s/demo/favicon.ico" });
    // A path that only starts like a shared one is the store's.
    expect(store("/apis")).toEqual({ rewrite: "/s/demo/apis" });
  });

  it("moves store addresses on Kaizena Flow's host to the store's, and the bare domain to Kaizena Flow", () => {
    const routes = storeHostRoutes("kaizenstores.com", "https://kaizenaflow.com");
    const kaizen = (path: string) => route(routes, "kaizenaflow.com", path);
    expect(kaizen("/s/demo")).toEqual({ redirect: "https://demo.kaizenstores.com/" });
    expect(kaizen("/s/demo/no/p/demo-keramikkopp")).toEqual({ redirect: "https://demo.kaizenstores.com/no/p/demo-keramikkopp" });
    expect(kaizen("/")).toEqual({});
    expect(kaizen("/admin")).toEqual({});
    expect(route(routes, "kaizenstores.com", "/pricing")).toEqual({ redirect: "https://kaizenaflow.com/pricing" });
    expect(route(routes, "www.kaizenstores.com", "/")).toEqual({ redirect: "https://kaizenaflow.com/" });
    // Another domain ending the same way is not the store domain.
    expect(route(routes, "demo.notkaizenstores.com", "/no")).toEqual({});
  });

  it("works on localhost, where Kaizena Flow and the domain share a host name", () => {
    const routes = storeHostRoutes("localhost:3000", "http://localhost:3000");
    expect(route(routes, "localhost:3000", "/")).toEqual({});
    expect(route(routes, "localhost:3000", "/s/demo/no")).toEqual({ redirect: "http://demo.localhost:3000/no" });
    expect(route(routes, "demo.localhost:3000", "/no")).toEqual({ rewrite: "/s/demo/no" });
  });

  it("holds no rule for a store's own domain: the proxy looks it up (P8, bloat review step 2.35)", () => {
    const routes = storeHostRoutes("kaizenstore.site", "https://kaizenaflow.com");
    // The build's rules are the same whatever the stores' domains: a store's own domain reaches the proxy as it came.
    expect(route(routes, "butikk.example.no", "/")).toEqual({});
    expect(route(routes, "butikk.example.no", "/no/p/kopp")).toEqual({});
    // Its host on the store domain is served there (the proxy sends it to the store's primary), and its old address goes to that host.
    expect(route(routes, "kari.kaizenstore.site", "/no")).toEqual({ rewrite: "/s/kari/no" });
    expect(route(routes, "kaizenaflow.com", "/s/kari/no")).toEqual({ redirect: "https://kari.kaizenstore.site/no" });
    expect(route(routes, "butikk.example.no", "/s/kari/no")).toEqual({ redirect: "https://kari.kaizenstore.site/no" });
    expect(routes.redirects).toHaveLength(2);
    expect(routes.rewrites).toHaveLength(2);
  });

  it("puts links on a store's primary as getStore() last read its domains (P8)", () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "kaizenstore.site");
    try {
      rememberStoreHosts("kari", storeHostsFrom([{ hostname: "butikk.example.no", primary: true }, { hostname: "example.no", primary: false }]));
      rememberStoreHosts("ola", storeHostsFrom([{ hostname: "ola.no", primary: false }]));
      expect(storeOrigin("kari")).toBe("https://butikk.example.no");
      expect(storeOrigin("ola")).toBe("https://ola.kaizenstore.site");
      expect(storeOrigins("kari")).toEqual(["https://kari.kaizenstore.site", "https://butikk.example.no", "https://example.no"]);
      vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "localhost:3000");
      expect(storeOrigin("kari")).toBe("http://butikk.example.no:3000");
      // A store read again without its domain is on its host under the store domain.
      rememberStoreHosts("kari", null);
      expect(storeOrigin("kari")).toBe("http://kari.localhost:3000");
    } finally {
      rememberStoreHosts("kari", null);
      rememberStoreHosts("ola", null);
    }
  });

  it("reads a store's active domains as its reads select them", () => {
    const kari = storeHostsFrom([
      { hostname: "butikk.example.no", primary: true, language: null, market: null },
      { hostname: "english.example.com", primary: false, language: "en", market: null },
      { hostname: "butikk.example.se", primary: false, language: null, market: "SE" },
      { hostname: "", primary: true },
      null,
    ]);
    expect(kari).toEqual({
      primary: "butikk.example.no",
      hosts: ["butikk.example.no", "english.example.com", "butikk.example.se"],
      languages: { en: "english.example.com" },
      countries: { se: "butikk.example.se" },
    });
    // One answer is shared by every caller: nobody can change it.
    expect(Object.isFrozen(kari) && Object.isFrozen(kari?.hosts) && Object.isFrozen(kari?.languages)).toBe(true);
    expect(storeHostsFrom([])).toBeNull();
    expect(storeHostsFrom(null)).toBeNull();
    expect(storeHostsFrom("[]")).toBeNull();
  });
});

describe("a store's own files where they are served (D353)", () => {
  /**
   * The route an address reaches in this deployment: the host routing, after the proxy, which sees the path as asked with the host's store
   * (`src/proxy.ts`) and would serve a page's address from another path (D181). On a store's own domain (`own`, what the proxy's lookup
   * answers, job 7) the proxy serves what its matcher lets through from `/s/{store}`. Throws where the address is moved or taken for a page.
   */
  function servedAt(address: string, own: Record<string, string> = {}): string {
    const url = new URL(address);
    const looked = own[url.hostname];
    if (looked) {
      if (!matched(url.pathname) && !STORE_ROOT_FILES.includes(url.pathname.slice(1))) throw new Error(`${address} never reaches the proxy`);
      return houseServedPath(looked, url.pathname);
    }
    const routed = route(storeHostRoutes(storeDomain(), siteUrl()), url.host, url.pathname);
    if ("redirect" in routed) throw new Error(`${address} moves to ${routed.redirect}`);
    if (matched(url.pathname) && storePathOf(url.pathname, storeOfHost(url.host, storeDomain()))) throw new Error(`${address} is taken for a page`);
    return "rewrite" in routed && routed.rewrite ? routed.rewrite : url.pathname;
  }
  const matched = (pathname: string): boolean => Boolean(match(STORE_MATCHER.source)(pathname));
  const files = (slug: string) => [agentProfileUrl(slug), storeFileUrl(slug, "/agents.md"), storeFileUrl(slug, "/llms.txt")];

  it("advertises the profile under /s/{store} on Kaizena Flow's host while stores have no host of their own", () => {
    expect(agentProfileUrl("demo")).toBe("http://localhost:3000/s/demo/.well-known/ucp");
    expect(files("demo").map((file) => servedAt(file))).toEqual(["/s/demo/.well-known/ucp", "/s/demo/agents.md", "/s/demo/llms.txt"]);
  });

  it("advertises it at the root of the store's host on the store domain", () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "kaizenstore.site");
    expect(agentProfileUrl("demo")).toBe("https://demo.kaizenstore.site/.well-known/ucp");
    expect(files("demo").map((file) => servedAt(file))).toEqual(["/s/demo/.well-known/ucp", "/s/demo/agents.md", "/s/demo/llms.txt"]);
  });

  it("advertises it at the root of the store's own domain (P8)", () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "kaizenstore.site");
    rememberStoreHosts("kari", storeHostsFrom([{ hostname: "butikk.example.no", primary: true }, { hostname: "example.no", primary: false }]));
    try {
      expect(agentProfileUrl("kari")).toBe("https://butikk.example.no/.well-known/ucp");
      expect(files("kari").map((file) => servedAt(file, { "butikk.example.no": "kari" }))).toEqual(["/s/kari/.well-known/ucp", "/s/kari/agents.md", "/s/kari/llms.txt"]);
    } finally {
      rememberStoreHosts("kari", null);
    }
  });
});

describe("the theme store on its own host (docs/theme-phase-3.md step 3)", () => {
  const both = (domain: string | null, themes: string | null) => {
    const s = storeHostRoutes(domain, "https://kaizenaflow.com", themes);
    const t = themeHostRoutes(themes, "https://kaizenaflow.com");
    return { redirects: [...t.redirects, ...s.redirects], rewrites: [...t.rewrites, ...s.rewrites] };
  };

  it("changes nothing until the host is set", () => {
    expect(themeHostRoutes(null, "https://kaizenaflow.com")).toEqual({ redirects: [], rewrites: [] });
    expect(themeStorePath()).toBe("/themes");
    expect(themeStorePath("calm")).toBe("/themes/calm");
    expect(themeStorePath("?kind=food")).toBe("/themes?kind=food");
    expect(themeStoreUrl("calm")).toBe("http://localhost:3000/themes/calm");
    expect(platformHref("/sign-up")).toBe("/sign-up");
    // In Norwegian (D312 P3) under its prefix; the alternates name each language's address, and nothing while English is alone.
    expect(themeStorePath("", "nb")).toBe("/no/themes");
    expect(themeStorePath("calm", "nb")).toBe("/no/themes/calm");
    expect(themeStorePath("?kind=food", "nb")).toBe("/no/themes?kind=food");
    expect(themeStoreAlternates("calm", [])).toBeUndefined();
    expect(themeStoreAlternates("calm", ["nb"])).toEqual({
      en: "http://localhost:3000/themes/calm",
      nb: "http://localhost:3000/no/themes/calm",
      "x-default": "http://localhost:3000/themes/calm",
    });
  });

  it("serves each language's theme store under its prefix on the host, and moves Kaizena Flow's addresses of it there", () => {
    const routes = both("kaizenstore.site", "themes.kaizenaflow.com");
    expect(route(routes, "themes.kaizenaflow.com", "/no")).toEqual({ rewrite: "/no/themes" });
    expect(route(routes, "themes.kaizenaflow.com", "/no/calm")).toEqual({ rewrite: "/no/themes/calm" });
    expect(route(routes, "themes.kaizenaflow.com", "/no/calm/preview")).toEqual({ rewrite: "/no/themes/calm/preview" });
    // Kaizena Flow's own Norwegian pages are Kaizena Flow's.
    expect(route(routes, "themes.kaizenaflow.com", "/no/calm/try")).toEqual({ redirect: "https://kaizenaflow.com/no/calm/try" });
    expect(route(routes, "kaizenaflow.com", "/no/themes")).toEqual({ redirect: "https://themes.kaizenaflow.com/no" });
    expect(route(routes, "kaizenaflow.com", "/no/themes/calm")).toEqual({ redirect: "https://themes.kaizenaflow.com/no/calm" });
    expect(route(routes, "kaizenaflow.com", "/no/themes/calm/preview")).toEqual({ redirect: "https://themes.kaizenaflow.com/no/calm/preview" });
    expect(route(routes, "kaizenaflow.com", "/no/sign-up")).toEqual({});
  });

  it("serves the list and each theme at the host's root, its own files, and Kaizena Flow's other addresses on Kaizena Flow", () => {
    const routes = both("kaizenstore.site", "themes.kaizenaflow.com");
    expect(route(routes, "themes.kaizenaflow.com", "/")).toEqual({ rewrite: "/themes" });
    expect(route(routes, "themes.kaizenaflow.com", "/calm")).toEqual({ rewrite: "/themes/calm" });
    expect(route(routes, "themes.kaizenaflow.com", "/sitemap.xml")).toEqual({ rewrite: "/themes/sitemap.xml" });
    expect(route(routes, "themes.kaizenaflow.com", "/robots.txt")).toEqual({ rewrite: "/themes/robots.txt" });
    expect(route(routes, "themes.kaizenaflow.com", "/admin/sign-in")).toEqual({ redirect: "https://kaizenaflow.com/admin/sign-in" });
    expect(route(routes, "themes.kaizenaflow.com", "/calm/try")).toEqual({ redirect: "https://kaizenaflow.com/calm/try" });
    // A theme's full-screen preview (D275) is the host's own; a longer address with the word is not.
    expect(route(routes, "themes.kaizenaflow.com", "/calm/preview")).toEqual({ rewrite: "/themes/calm/preview" });
    expect(route(routes, "themes.kaizenaflow.com", "/calm/preview/x")).toEqual({ redirect: "https://kaizenaflow.com/calm/preview/x" });
    // Next.js's files, the API and `public` are served on every host.
    expect(route(routes, "themes.kaizenaflow.com", "/_next/static/x.js")).toEqual({});
    expect(route(routes, "themes.kaizenaflow.com", "/api/fonts/css/inter")).toEqual({});
  });

  it("moves Kaizena Flow's own addresses of the theme store there, but keeps the try route", () => {
    const routes = both("kaizenstore.site", "themes.kaizenaflow.com");
    expect(route(routes, "kaizenaflow.com", "/themes")).toEqual({ redirect: "https://themes.kaizenaflow.com/" });
    expect(route(routes, "kaizenaflow.com", "/themes/calm")).toEqual({ redirect: "https://themes.kaizenaflow.com/calm" });
    expect(route(routes, "kaizenaflow.com", "/themes/calm/try")).toEqual({});
    expect(route(routes, "kaizenaflow.com", "/themes/calm/preview")).toEqual({ redirect: "https://themes.kaizenaflow.com/calm/preview" });
    // A store is untouched.
    expect(route(routes, "demo.kaizenstore.site", "/themes")).toEqual({ rewrite: "/s/demo/themes" });
  });

  it("is never a store's host, even as a name under the store domain", () => {
    const routes = both("localhost:3000", "themes.localhost:3000");
    expect(route(routes, "themes.localhost", "/calm")).toEqual({ rewrite: "/themes/calm" });
    expect(route(routes, "themes.localhost", "/")).toEqual({ rewrite: "/themes" });
    expect(route(routes, "demo.localhost", "/no")).toEqual({ rewrite: "/s/demo/no" });
    expect(route(routes, "themesx.localhost", "/")).toEqual({ rewrite: "/s/themesx" });
    vi.stubEnv("NEXT_PUBLIC_THEMES_HOST", "themes.localhost:3000");
    expect(storeOfHost("themes.localhost:3000", "localhost:3000")).toBeNull();
    expect(storeOfHost("demo.localhost:3000", "localhost:3000")).toBe("demo");
  });

  it("links within the host from its root, and to Kaizena Flow in full", () => {
    vi.stubEnv("NEXT_PUBLIC_THEMES_HOST", "Themes.KaizenaFlow.com");
    vi.stubEnv("SITE_URL", "https://kaizenaflow.com");
    expect(themesHost()).toBe("themes.kaizenaflow.com");
    expect(themeStorePath()).toBe("/");
    expect(themeStorePath("calm")).toBe("/calm");
    expect(themeStorePath("?kind=food")).toBe("/?kind=food");
    expect(themeStoreUrl()).toBe("https://themes.kaizenaflow.com/");
    expect(themeStoreUrl("calm")).toBe("https://themes.kaizenaflow.com/calm");
    expect(themeStorePath("", "nb")).toBe("/no");
    expect(themeStorePath("calm", "nb")).toBe("/no/calm");
    expect(themeStoreUrl("?kind=food", "nb")).toBe("https://themes.kaizenaflow.com/no?kind=food");
    expect(platformHref("/sign-up?theme=x")).toBe("https://kaizenaflow.com/sign-up?theme=x");
    vi.stubEnv("NEXT_PUBLIC_THEMES_HOST", "themes kaizenaflow.com");
    expect(() => themesHost()).toThrow(/NEXT_PUBLIC_THEMES_HOST/);
  });
});
