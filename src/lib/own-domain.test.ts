import { afterEach, describe, expect, it, vi } from "vitest";

import { mayBeOwnDomain } from "./own-domain";

afterEach(() => vi.unstubAllEnvs());

describe("which hosts may be a store's own domain the build does not know (bloat review step 2.35)", () => {
  const production = { site: "kaizenaflow.com", storeDomain: "kaizenstore.site" };

  it("may be any other name with a dot, in any case, with a port or a trailing dot", () => {
    for (const host of ["butikk.kari.no", "KARI.NO:443", "kari.no.", "english.kari.example"]) expect(mayBeOwnDomain(host, production), host).toBe(true);
  });

  it("is never Kaizena Flow's site, a preview, an address by number or a name without a dot", () => {
    for (const host of ["kaizenaflow.com", "KaizenaFlow.com:443", "kaizen-abc.vercel.app", "10.0.0.1", "localhost", "", "intranet"]) {
      expect(mayBeOwnDomain(host, production), host).toBe(false);
    }
  });

  it("is never the store domain, www or {store}.{store domain}: the build routes them", () => {
    for (const host of ["kaizenstore.site", "www.kaizenstore.site", "kari.kaizenstore.site", "Kari.KaizenStore.site:443"]) {
      expect(mayBeOwnDomain(host, production), host).toBe(false);
    }
  });

  it("is never the theme store's or the docs' host, even as a name under the store domain", () => {
    vi.stubEnv("NEXT_PUBLIC_THEMES_HOST", "themes.example.org");
    vi.stubEnv("NEXT_PUBLIC_DOCS_HOST", "docs.example.org");
    expect(mayBeOwnDomain("themes.example.org", production)).toBe(false);
    expect(mayBeOwnDomain("docs.example.org", production)).toBe(false);
  });

  it("may be a name two levels under a local store domain, as the hosts' tests give a store's own domain", () => {
    const local = { site: "localhost", storeDomain: "localhost:3000" };
    expect(mayBeOwnDomain("sent.etter.localhost:3000", local)).toBe(true);
    expect(mayBeOwnDomain("etter-bygg.localhost:3000", local)).toBe(false);
    expect(mayBeOwnDomain("localhost:3000", local)).toBe(false);
  });
});
