import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

import type { Account } from "./auth";
import type { DomainServices } from "./vercel";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {} }));

const { addStoreDomain, checkStoreDomain, listStoreDomains, removeStoreDomain, setDomainCountry, setDomainLanguage, setPrimaryDomain } = await import("./domains");
const { storeOfOwnHost } = await import("./host-store");
const { getStore } = await import("./stores");
const { countryHosts, languageHosts, storeOrigin } = await import("@/lib/paths");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let owner: Account;
let kari: { id: string; slug: string };
let ola: { id: string; slug: string };

/** Vercel and DNS as a test arranges them: which TXT records exist and which domains point at Vercel. */
function fakeServices() {
  const txt = new Map<string, string[]>();
  const pointed = new Set<string>();
  const onProject = new Set<string>();
  const calls: string[] = [];
  const found = (hostname: string) => ({ verified: true, verification: [], apexName: hostname.split(".").slice(-2).join(".") });
  const services: DomainServices = {
    add: async (hostname) => (calls.push(`add ${hostname}`), onProject.add(hostname), found(hostname)),
    get: async (hostname) => (onProject.has(hostname) ? found(hostname) : null),
    verify: async (hostname) => found(hostname),
    config: async (hostname) => ({ misconfigured: !pointed.has(hostname), aValues: ["76.76.21.21"], cname: "cname.vercel-dns.com" }),
    remove: async (hostname) => void (calls.push(`remove ${hostname}`), onProject.delete(hostname)),
    deploy: async () => void calls.push("deploy"),
    txt: async (name) => txt.get(name) ?? [],
  };
  return { services, txt, pointed, calls };
}

beforeAll(async () => {
  const [account] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name) values (${`domains-${run}@example.com`}, 'Owner') returning id, email
  `);
  owner = { id: String(account.id), email: String(account.email), name: "Owner", platformAdmin: false };
  const store = async (slug: string) => {
    const [row] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${slug}, 'Store') returning id`);
    return { id: String(row.id), slug };
  };
  kari = await store(`domains-kari-${run}`);
  ola = await store(`domains-ola-${run}`);
});

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_STORE_DOMAIN", "kaizenstore.site");
  vi.stubEnv("VERCEL_API_TOKEN", "test");
  vi.stubEnv("VERCEL_PROJECT_ID", "prj_test");
  vi.stubEnv("VERCEL_DEPLOY_HOOK_URL", "https://example.com/hook");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await closeDb();
});

describe("stores' own domains (P8)", () => {
  it("activates a domain once its DNS proves it is the store's and points at Vercel", async () => {
    const { services, txt, pointed, calls } = fakeServices();
    const hostname = `butikk-${run}.example.no`;
    expect(await addStoreDomain(owner, kari.id, { hostname: "not a domain" }, services, true)).toMatchObject({ ok: false });
    expect(await addStoreDomain(owner, kari.id, { hostname }, services, false)).toEqual({
      ok: false,
      problems: ["Custom domains are not set up on Kaizena Flow yet."],
    });
    const added = await addStoreDomain(owner, kari.id, { hostname: `https://${hostname.toUpperCase()}/` }, services, true);
    if (!added.ok) throw new Error(added.problems.join(" "));
    expect(added.domain).toMatchObject({ hostname, status: "pending", isPrimary: false });
    expect(calls).toEqual([`add ${hostname}`]);
    expect(await addStoreDomain(owner, kari.id, { hostname }, services, true)).toEqual({
      ok: false,
      problems: [`${hostname} is already one of your store's domains.`],
    });

    // Pointed at Vercel but without our TXT record: still waiting.
    pointed.add(hostname);
    let checked = await checkStoreDomain(kari.id, added.domain.id, services);
    expect(checked).toMatchObject({ ok: true, domain: { status: "pending", checks: { txt: false, misconfigured: false } } });
    // Another store may claim it meanwhile, but its token is not the one in the DNS.
    const claim = await addStoreDomain(owner, ola.id, { hostname }, services, true);
    if (!claim.ok) throw new Error(claim.problems.join(" "));

    txt.set(`_kaizen.${hostname}`, [`kaizen-verify=${added.domain.token}`]);
    expect((await checkStoreDomain(ola.id, claim.domain.id, services)).ok && (await listStoreDomains(ola.id))[0].status).toBe("pending");
    // Not the store's yet: the proxy's lookup finds nobody, and remembers that for a minute.
    expect(await storeOfOwnHost(hostname)).toBeNull();
    checked = await checkStoreDomain(kari.id, added.domain.id, services);
    expect(checked).toMatchObject({ ok: true, domain: { status: "active", isPrimary: true, checks: { txt: true } } });
    // Active: it answers as the store's at once in this process, and no deployment is asked for (bloat review step 2.35).
    expect(await storeOfOwnHost(hostname)).toMatchObject({ slug: kari.slug, primary: true, primaryHost: hostname });
    expect(calls).not.toContain("deploy");
    // Now it is Kaizen's for this store: others cannot add it.
    expect(await addStoreDomain(owner, ola.id, { hostname: `x-${hostname}` }, services, true)).toMatchObject({ ok: true });
    const again = await addStoreDomain(owner, ola.id, { hostname }, services, true);
    expect(again).toMatchObject({ ok: false });
  });

  it("puts the store's links on its primary once it is read, with no deployment between (bloat review step 2.35)", async () => {
    const [domain] = await listStoreDomains(kari.id);
    await getStore(kari.slug);
    expect(storeOrigin(kari.slug)).toBe(`https://${domain.hostname}`);
  });

  it("changes the store's address and removes domains, leaving Vercel's until no store claims it", async () => {
    const { services, calls } = fakeServices();
    const [domain] = await listStoreDomains(kari.id);
    const [pending] = (await listStoreDomains(ola.id)).filter((d) => d.status === "pending" && d.hostname === domain.hostname);
    expect(await setPrimaryDomain(owner, kari.id, pending.id)).toMatchObject({ ok: false });
    expect(await setPrimaryDomain(owner, kari.id, null)).toEqual({ ok: true });
    expect((await listStoreDomains(kari.id))[0].isPrimary).toBe(false);
    // With no primary, the domain leads to the store's host under the store domain; the store's links are there.
    expect(await storeOfOwnHost(domain.hostname)).toMatchObject({ slug: kari.slug, primary: false, primaryHost: null });
    await getStore(kari.slug);
    expect(storeOrigin(kari.slug)).toBe(`https://${kari.slug}.kaizenstore.site`);
    expect(await setPrimaryDomain(owner, kari.id, domain.id)).toEqual({ ok: true });

    // Ola still claims it, so Vercel keeps it; then Ola lets go.
    expect(await removeStoreDomain(owner, kari.id, domain.id, services)).toEqual({ ok: true });
    // Removed, this process forgets the host at once (another within a minute), and asks for no deployment.
    expect(await storeOfOwnHost(domain.hostname)).toBeNull();
    expect(calls).toEqual([]);
    expect(await removeStoreDomain(owner, ola.id, pending.id, services)).toEqual({ ok: true });
    expect(calls.at(-1)).toBe(`remove ${domain.hostname}`);
    expect(await removeStoreDomain(owner, ola.id, pending.id, services)).toMatchObject({ ok: false });
  });

  it("makes an active domain one language's own address, never the store's address, and serves it so (D313)", async () => {
    const { services, txt, pointed, calls } = fakeServices();
    const add = async (hostname: string) => {
      const added = await addStoreDomain(owner, ola.id, { hostname }, services, true);
      if (!added.ok) throw new Error(added.problems.join(" "));
      txt.set(`_kaizen.${hostname}`, [`kaizen-verify=${added.domain.token}`]);
      pointed.add(hostname);
      return (await checkStoreDomain(ola.id, added.domain.id, services)).ok ? added.domain.id : "";
    };
    const main = await add(`ola-${run}.example.no`);
    const english = await add(`ola-en-${run}.example.com`);
    const domains = await listStoreDomains(ola.id);
    expect(domains.find((d) => d.id === main)?.isPrimary).toBe(true);

    expect(await setDomainLanguage(owner, ola.id, english, "de", ["en"])).toMatchObject({ ok: false });
    expect(await setDomainLanguage(owner, ola.id, main, "en", ["en"])).toMatchObject({ ok: false });
    calls.length = 0;
    expect(await setDomainLanguage(owner, ola.id, english, "en", ["en"])).toEqual({ ok: true });
    expect(await setDomainLanguage(owner, ola.id, main, null, ["en"])).toEqual({ ok: true });
    expect(calls).toEqual([]);
    const saved = await listStoreDomains(ola.id);
    expect(saved.find((d) => d.id === english)?.language).toBe("en");
    // A language's own domain is never the store's address.
    expect(await setPrimaryDomain(owner, ola.id, english)).toMatchObject({ ok: false });

    // The proxy serves English's domain as the store's, and links to English are on it once the store is read.
    expect(await storeOfOwnHost(`ola-en-${run}.example.com`)).toMatchObject({ slug: ola.slug, primary: false, language: "en", primaryHost: `ola-${run}.example.no` });
    await getStore(ola.slug);
    expect(languageHosts(ola.slug)).toEqual({ en: `ola-en-${run}.example.com` });
  });

  it("makes an active domain one country's own address, never with a language's, and serves it so (D338)", async () => {
    const { services, txt, pointed, calls } = fakeServices();
    const shop = await (async () => {
      const [row] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`domains-per-${run}`}, 'Store') returning id`);
      return { id: String(row.id), slug: `domains-per-${run}` };
    })();
    const add = async (hostname: string) => {
      const added = await addStoreDomain(owner, shop.id, { hostname }, services, true);
      if (!added.ok) throw new Error(added.problems.join(" "));
      txt.set(`_kaizen.${hostname}`, [`kaizen-verify=${added.domain.token}`]);
      pointed.add(hostname);
      return (await checkStoreDomain(shop.id, added.domain.id, services)).ok ? added.domain.id : "";
    };
    const main = await add(`per-${run}.example.no`);
    const swedish = await add(`per-${run}.example.se`);
    const english = await add(`per-en-${run}.example.com`);

    // Only a country the store offers for it, never the store's address.
    expect(await setDomainCountry(owner, shop.id, swedish, "DK", ["SE"])).toMatchObject({ ok: false });
    expect(await setDomainCountry(owner, shop.id, main, "SE", ["SE"])).toMatchObject({ ok: false });
    calls.length = 0;
    expect(await setDomainCountry(owner, shop.id, swedish, "SE", ["SE"])).toEqual({ ok: true });
    expect(calls).toEqual([]);
    // Countries or languages on domains of their own, never both: the writer says so, and the database holds it.
    expect(await setDomainLanguage(owner, shop.id, english, "en", ["en"])).toMatchObject({ ok: false });
    await expect(db().execute(sql`update commerce.store_domains set language = 'en' where id = ${english}::uuid`)).rejects.toThrow();
    await expect(db().execute(sql`update commerce.store_domains set market = 'DK', language = 'da' where id = ${english}::uuid`)).rejects.toThrow();
    // A country's own domain is never the store's address.
    expect(await setPrimaryDomain(owner, shop.id, swedish)).toMatchObject({ ok: false });

    const saved = await listStoreDomains(shop.id);
    expect(saved.find((d) => d.id === swedish)?.market).toBe("SE");
    // The proxy serves Sweden's domain as the store's, and links to Sweden are on it once the store is read.
    expect(await storeOfOwnHost(`per-${run}.example.se`)).toMatchObject({ slug: shop.slug, primary: false, market: "se" });
    await getStore(shop.slug);
    expect(countryHosts(shop.slug)).toEqual({ se: `per-${run}.example.se` });

    // Back to every country: then a language may have its own.
    expect(await setDomainCountry(owner, shop.id, swedish, null, ["SE"])).toEqual({ ok: true });
    expect(await setDomainLanguage(owner, shop.id, english, "en", ["en"])).toEqual({ ok: true });
    expect(await setDomainCountry(owner, shop.id, swedish, "SE", ["SE"])).toMatchObject({ ok: false });
  });
});
