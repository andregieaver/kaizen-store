import "server-only";

import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { limitRefusal } from "@/lib/usage-format";
import { LIMIT_REFUSALS } from "@/lib/usage-labels";
import { domainInput, MAX_DOMAINS, verifyName, verifyValue, type DomainChecks } from "@/lib/custom-domains";
import { storeHosts } from "@/lib/paths";

import { checkLimit } from "./limits";
import { audit, type Account } from "./auth";
import { domainsConfigured, vercelDomains, VercelError, type DomainServices } from "./vercel";

/**
 * Stores' own domains (P8). An owner adds one; it waits until its DNS
 * carries our TXT record with the claim's token (so a domain is only ever
 * the store's that proves it holds it) and points at Vercel, then it is
 * active and, if the store has none, its primary address. Routing to
 * domains is built into each deployment, so a change asks for a new one.
 */

type Row = Record<string, unknown>;
type Result<T = object> = ({ ok: true } & T) | { ok: false; problems: string[] };

export type StoreDomain = {
  id: string;
  hostname: string;
  token: string;
  status: "pending" | "active";
  isPrimary: boolean;
  /** The language this domain is the address of (D313), two letters; null for every language. */
  language: string | null;
  /** The country this domain is the address of (D338), a market code; null for every country. */
  market: string | null;
  checks: DomainChecks;
  checkedAt: string | null;
  activatedAt: string | null;
};

const toDomain = (row: Row): StoreDomain => ({
  id: String(row.id),
  hostname: String(row.hostname),
  token: String(row.token),
  status: row.status === "active" ? "active" : "pending",
  isPrimary: row.is_primary === true,
  language: row.language ? String(row.language) : null,
  market: row.market ? String(row.market) : null,
  checks: (row.checks ?? {}) as DomainChecks,
  checkedAt: row.checked_at ? new Date(String(row.checked_at)).toISOString() : null,
  activatedAt: row.activated_at ? new Date(String(row.activated_at)).toISOString() : null,
});

export async function listStoreDomains(storeId: string): Promise<StoreDomain[]> {
  const rows = await db().execute<Row>(sql`
    select id, hostname, token, status, is_primary, language, market, checks, checked_at, activated_at
    from commerce.store_domains where store_id = ${storeId}::uuid
    order by is_primary desc, status, created_at
  `);
  return rows.map(toDomain);
}

/**
 * Whether the running deployment routes the store as the database says:
 * its active domains and its primary. Otherwise a deployment is on its way.
 */
export function routedAsSaved(storeSlug: string, domains: StoreDomain[]): boolean {
  const routed = storeHosts()[storeSlug] ?? { primary: null, hosts: [] };
  const active = domains.filter((d) => d.status === "active");
  const primary = domains.find((d) => d.isPrimary)?.hostname ?? null;
  const languages = (list: [string, string][]) => list.sort().map(([lang, host]) => `${lang}=${host}`).join(" ");
  return (
    routed.primary === primary &&
    [...routed.hosts].sort().join(" ") === active.map((d) => d.hostname).sort().join(" ") &&
    languages(Object.entries(routed.languages ?? {})) === languages(active.flatMap((d) => (d.language ? [[d.language, d.hostname] as [string, string]] : []))) &&
    languages(Object.entries(routed.countries ?? {})) === languages(active.flatMap((d) => (d.market ? [[d.market.toLowerCase(), d.hostname] as [string, string]] : [])))
  );
}

/** Deploys again so routing follows the domains (P8), noting when it was asked for. */
/** The proxy's memory of looked-up hosts (bloat review step 2.35), loaded where it is used: the jobs that reach this file stay as small. */
async function forgetLookedUpHosts(): Promise<void> {
  const { forgetOwnHosts } = await import("./host-store");
  forgetOwnHosts();
}

async function requestDeploy(services: DomainServices): Promise<void> {
  await db().execute(sql`update commerce.platform_settings set domains_deploy_requested_at = now()`);
  await services.deploy();
}

/**
 * Deploys again when the store's domains and the running deployment's
 * routing differ and no deployment was asked for in the last 15 minutes:
 * one that failed or was replaced is tried again, never more often.
 */
export async function deployIfBehind(storeSlug: string, domains: StoreDomain[], services = vercelDomains): Promise<boolean> {
  if (routedAsSaved(storeSlug, domains) || !domainsConfigured()) return false;
  const [claim] = await db().execute<Row>(sql`
    update commerce.platform_settings set domains_deploy_requested_at = now()
    where domains_deploy_requested_at is null or domains_deploy_requested_at < now() - interval '15 minutes'
    returning 1 as claimed
  `);
  if (!claim) return false;
  await services.deploy();
  return true;
}

const problemText = (error: unknown) =>
  error instanceof VercelError ? `Vercel: ${error.message}` : "The check could not finish. Try again in a minute.";

/** Adds a domain for the store to prove and point: owners only, checked by the action. */
export async function addStoreDomain(
  account: Account,
  storeId: string,
  input: unknown,
  services: DomainServices = vercelDomains,
  configured = domainsConfigured(),
): Promise<Result<{ domain: StoreDomain }>> {
  if (!configured) return { ok: false, problems: ["Custom domains are not set up on Kaizena Flow yet."] };
  const parsed = domainInput.safeParse(input);
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map((i) => i.message))] };
  const { hostname } = parsed.data;
  const [counts] = await db().execute<Row>(sql`
    select
      (select count(*)::int from commerce.store_domains where store_id = ${storeId}::uuid) as own,
      exists (select 1 from commerce.store_domains where store_id = ${storeId}::uuid and hostname = ${hostname}) as mine,
      exists (select 1 from commerce.store_domains where hostname = ${hostname} and status = 'active') as taken
  `);
  if (counts.mine) return { ok: false, problems: [`${hostname} is already one of your store's domains.`] };
  if (counts.taken) return { ok: false, problems: [`${hostname} is another store's address on Kaizena Flow.`] };
  if (Number(counts.own) >= MAX_DOMAINS) return { ok: false, problems: [`A store can have at most ${MAX_DOMAINS} domains.`] };
  // The plan's domains (D314), under the platform's own ceiling above.
  const room = await checkLimit(storeId, "custom_domains");
  if (!room.ok) return { ok: false, problems: [limitRefusal("custom_domains", room.limit, LIMIT_REFUSALS)] };

  // On the project already when another store is claiming it too; it stays until neither needs it.
  let checks: DomainChecks;
  try {
    const found = (await services.get(hostname)) ?? (await services.add(hostname));
    checks = { vercelVerified: found.verified, challenges: found.verification, apexName: found.apexName ?? undefined };
  } catch (error) {
    return { ok: false, problems: [problemText(error)] };
  }
  const [row] = await db().execute<Row>(sql`
    insert into commerce.store_domains (store_id, hostname, token, checks, created_by)
    values (${storeId}::uuid, ${hostname}, ${randomBytes(12).toString("hex")}, ${JSON.stringify(checks)}::jsonb, ${account.id}::uuid)
    returning id, hostname, token, status, is_primary, language, checks, checked_at, activated_at
  `);
  await audit(account.id, storeId, "store.domain_added", { hostname });
  return { ok: true, domain: toDomain(row) };
}

/**
 * Connects a domain Kaizena Flow registered for the store, or whose DNS it keeps (D315 4.4): no TXT proof is needed (the registration or the
 * zone is the store's), so it is added to the project and is active at once, the store's address if it has none, and a deployment is asked
 * for. The plan's domain limit was checked before anything was charged; it is not checked again here, so a paid domain always connects.
 */
export async function connectOwnedDomain(
  account: Account | null,
  storeId: string,
  hostname: string,
  services: DomainServices = vercelDomains,
): Promise<Result<{ domain: StoreDomain }>> {
  const [existing] = await db().execute<Row>(sql`
    select id, store_id, status from commerce.store_domains where hostname = ${hostname} and (store_id = ${storeId}::uuid or status = 'active')
    order by (store_id = ${storeId}::uuid) desc limit 1
  `);
  if (existing && String(existing.store_id) !== storeId) return { ok: false, problems: [`${hostname} is another store's address on Kaizena Flow.`] };
  let found;
  try {
    found = (await services.get(hostname)) ?? (await services.add(hostname));
    if (!found.verified) found = await services.verify(hostname).catch(() => found!);
  } catch (error) {
    return { ok: false, problems: [problemText(error)] };
  }
  const checks: DomainChecks = { txt: true, vercelVerified: found.verified, apexName: found.apexName ?? undefined, misconfigured: false, challenges: found.verification };
  const [row] = existing
    ? await db().execute<Row>(sql`
        update commerce.store_domains d set status = 'active', checks = ${JSON.stringify(checks)}::jsonb, checked_at = now(),
          activated_at = coalesce(d.activated_at, now()),
          is_primary = d.is_primary or (d.language is null and not exists (select 1 from commerce.store_domains p where p.store_id = d.store_id and p.is_primary))
         where d.id = ${String(existing.id)}::uuid
        returning id, hostname, token, status, is_primary, language, checks, checked_at, activated_at
      `)
    : await db().execute<Row>(sql`
        insert into commerce.store_domains (store_id, hostname, token, status, checks, checked_at, activated_at, created_by, is_primary)
        values (${storeId}::uuid, ${hostname}, ${randomBytes(12).toString("hex")}, 'active', ${JSON.stringify(checks)}::jsonb, now(), now(), ${account?.id ?? null}::uuid,
          not exists (select 1 from commerce.store_domains p where p.store_id = ${storeId}::uuid and p.is_primary))
        returning id, hostname, token, status, is_primary, language, checks, checked_at, activated_at
      `);
  const domain = toDomain(row);
  await audit(account?.id ?? null, storeId, "store.domain_activated", { hostname, primary: domain.isPrimary, registered: true });
  // This instance's proxy follows at once; another within a minute (bloat review step 2.35).
  await forgetLookedUpHosts();
  await requestDeploy(services).catch(() => {});
  return { ok: true, domain };
}

/**
 * Checks a waiting domain's DNS: our TXT record, Vercel's verification and
 * where it points. With all three in place it becomes active, the store's
 * primary if it has none, and a deployment is asked for.
 */
export async function checkStoreDomain(
  storeId: string,
  domainId: string,
  services: DomainServices = vercelDomains,
): Promise<Result<{ domain: StoreDomain }>> {
  const [row] = await db().execute<Row>(sql`
    select id, hostname, token, status, is_primary, language, checks, checked_at, activated_at
    from commerce.store_domains where store_id = ${storeId}::uuid and id = ${domainId}::uuid
  `);
  if (!row) return { ok: false, problems: ["That domain is gone."] };
  const domain = toDomain(row);
  if (domain.status === "active") return { ok: true, domain };

  let checks: DomainChecks;
  try {
    const [txt, vercel, config] = await Promise.all([
      services.txt(verifyName(domain.hostname)),
      services.get(domain.hostname).then(async (found) => {
        const current = found ?? (await services.add(domain.hostname));
        return current.verified ? current : services.verify(domain.hostname).catch(() => current);
      }),
      services.config(domain.hostname),
    ]);
    checks = {
      txt: txt.includes(verifyValue(domain.token)),
      vercelVerified: vercel.verified,
      challenges: vercel.verification,
      apexName: vercel.apexName ?? domain.checks.apexName,
      misconfigured: config.misconfigured,
      aValues: config.aValues,
      cname: config.cname ?? undefined,
    };
  } catch (error) {
    checks = { ...domain.checks, problem: problemText(error) };
  }

  const ready = checks.txt === true && checks.vercelVerified === true && checks.misconfigured === false;
  const [taken] = ready
    ? await db().execute<Row>(sql`
        select 1 as taken from commerce.store_domains
        where hostname = ${domain.hostname} and status = 'active' and store_id <> ${storeId}::uuid
      `)
    : [];
  if (taken) checks = { ...checks, problem: `${domain.hostname} became another store's address on Kaizena Flow first.` };

  const activate = ready && !taken;
  const save = (found: DomainChecks, active: boolean) =>
    db().execute<Row>(sql`
      update commerce.store_domains d set
        checks = ${JSON.stringify(found)}::jsonb,
        checked_at = now(),
        status = case when ${active}::boolean then 'active' else d.status end,
        activated_at = case when ${active}::boolean then now() else d.activated_at end,
        -- The first active domain for every language becomes the store's address (a language's own never does, D313).
        is_primary = ${active}::boolean and d.language is null and not exists (
          select 1 from commerce.store_domains p where p.store_id = d.store_id and p.is_primary
        )
      where d.id = ${domain.id}::uuid
      returning id, hostname, token, status, is_primary, language, checks, checked_at, activated_at
    `);
  // Two stores proving the same domain at once: the database lets one have it.
  const [updated] = await save(checks, activate).catch(() =>
    save({ ...checks, problem: `${domain.hostname} became another store's address on Kaizena Flow first.` }, false),
  );
  const result = toDomain(updated);
  if (result.status === "active") {
    await audit(null, storeId, "store.domain_activated", { hostname: result.hostname, primary: result.isPrimary });
    // This instance's proxy follows at once; another within a minute (bloat review step 2.35).
    await forgetLookedUpHosts();
    await requestDeploy(services).catch(() => {});
  }
  return { ok: true, domain: result };
}

/** Checks the store's waiting domains not checked in the last minute: when the owner opens the page. */
export async function checkWaitingDomains(storeId: string, services: DomainServices = vercelDomains): Promise<void> {
  if (!domainsConfigured()) return;
  const due = await db().execute<Row>(sql`
    select id from commerce.store_domains
    where store_id = ${storeId}::uuid and status = 'pending'
      and (checked_at is null or checked_at < now() - interval '1 minute')
  `);
  for (const row of due) await checkStoreDomain(storeId, String(row.id), services);
}

/** Makes an active domain the store's address, or none (its `{store}.{domain}` host). */
export async function setPrimaryDomain(
  account: Account,
  storeId: string,
  domainId: string | null,
  services: DomainServices = vercelDomains,
): Promise<Result> {
  const changed = await db().transaction(async (tx) => {
    if (domainId) {
      const [target] = await tx.execute<Row>(sql`
        select hostname from commerce.store_domains
        where store_id = ${storeId}::uuid and id = ${domainId}::uuid and status = 'active' and language is null and market is null
      `);
      if (!target) return null;
    }
    await tx.execute(sql`update commerce.store_domains set is_primary = false where store_id = ${storeId}::uuid and is_primary`);
    if (domainId) {
      await tx.execute(sql`update commerce.store_domains set is_primary = true where id = ${domainId}::uuid`);
    }
    return true;
  });
  if (!changed) return { ok: false, problems: ["Only an active domain for every language and country can be the store's address."] };
  await audit(account.id, storeId, "store.domain_primary", { domainId });
  // This instance's proxy follows at once; another within a minute (bloat review step 2.35).
  await forgetLookedUpHosts();
  await requestDeploy(services).catch(() => {});
  return { ok: true };
}

/** Removes a domain from the store, and from Vercel once no store claims it. */
export async function removeStoreDomain(
  account: Account,
  storeId: string,
  domainId: string,
  services: DomainServices = vercelDomains,
): Promise<Result> {
  const [removed] = await db().execute<Row>(sql`
    delete from commerce.store_domains where store_id = ${storeId}::uuid and id = ${domainId}::uuid
    returning hostname, status
  `);
  if (!removed) return { ok: false, problems: ["That domain is gone."] };
  const hostname = String(removed.hostname);
  const [claimed] = await db().execute<Row>(sql`select 1 as claimed from commerce.store_domains where hostname = ${hostname}`);
  if (!claimed) await services.remove(hostname).catch(() => {});
  await audit(account.id, storeId, "store.domain_removed", { hostname });
  // This instance's proxy follows at once; another within a minute (bloat review step 2.35).
  await forgetLookedUpHosts();
  if (removed.status === "active") await requestDeploy(services).catch(() => {});
  return { ok: true };
}

/**
 * Makes a domain the address of one of the store's languages (D313, `docs/language-domains.md`), or of every language again (`null`): owners
 * only, checked by the action. `allowed` are the languages a domain may be for (`domainLanguages()`); the store's address (its primary) stays
 * for every language, and a language has at most one domain. Routing follows with a deployment when the domain is active.
 */
export async function setDomainLanguage(
  account: Account,
  storeId: string,
  domainId: string,
  language: string | null,
  allowed: readonly string[],
  services: DomainServices = vercelDomains,
): Promise<Result> {
  if (language !== null && !allowed.includes(language)) return { ok: false, problems: ["Choose one of the store's languages."] };
  const [row] = await db().execute<Row>(sql`
    select hostname, status, is_primary, language from commerce.store_domains where store_id = ${storeId}::uuid and id = ${domainId}::uuid
  `);
  if (!row) return { ok: false, problems: ["That domain is gone."] };
  if (row.is_primary && language !== null) {
    return { ok: false, problems: ["The store's address is for every language. Make another domain its address first."] };
  }
  if ((row.language ?? null) === language) return { ok: true };
  if (language !== null) {
    // Countries or languages on domains of their own, never both (D338): every market has one address.
    const [country] = await db().execute<Row>(sql`select 1 as x from commerce.store_domains where store_id = ${storeId}::uuid and market is not null`);
    if (country) return { ok: false, problems: ["The store's countries have domains of their own. A store gives domains to its countries or to its languages, not both."] };
    const [taken] = await db().execute<Row>(sql`
      select hostname from commerce.store_domains where store_id = ${storeId}::uuid and language = ${language} and id <> ${domainId}::uuid
    `);
    if (taken) return { ok: false, problems: [`${String(taken.hostname)} is already that language's domain.`] };
  }
  await db().execute(sql`update commerce.store_domains set language = ${language} where id = ${domainId}::uuid`);
  await audit(account.id, storeId, "store.domain_language", { hostname: String(row.hostname), language });
  // This instance's proxy follows at once; another within a minute (bloat review step 2.35).
  await forgetLookedUpHosts();
  if (row.status === "active") await requestDeploy(services).catch(() => {});
  return { ok: true };
}

/**
 * Makes a domain the address of one of the store's countries (D338, `docs/wave-7-storefront.md` D2), or of every country again (`null`): owners
 * only, checked by the action. `allowed` are the countries a domain may be for (`domainCountries()`: a store that sells in several, never its
 * own, whose address is the store's); the primary stays for every country, a country has at most one domain, and a store gives domains to its
 * countries or to its languages, never both. Routing follows with a deployment when the domain is active.
 */
export async function setDomainCountry(
  account: Account,
  storeId: string,
  domainId: string,
  market: string | null,
  allowed: readonly string[],
  services: DomainServices = vercelDomains,
): Promise<Result> {
  if (market !== null && !allowed.includes(market)) return { ok: false, problems: ["Choose one of the store's other countries."] };
  const [row] = await db().execute<Row>(sql`
    select hostname, status, is_primary, language, market from commerce.store_domains where store_id = ${storeId}::uuid and id = ${domainId}::uuid
  `);
  if (!row) return { ok: false, problems: ["That domain is gone."] };
  if (row.is_primary && market !== null) {
    return { ok: false, problems: ["The store's address is for every country. Make another domain its address first."] };
  }
  if ((row.market ?? null) === market) return { ok: true };
  if (market !== null) {
    const [language] = await db().execute<Row>(sql`select 1 as x from commerce.store_domains where store_id = ${storeId}::uuid and language is not null`);
    if (language) return { ok: false, problems: ["The store's languages have domains of their own. A store gives domains to its countries or to its languages, not both."] };
    const [taken] = await db().execute<Row>(sql`
      select hostname from commerce.store_domains where store_id = ${storeId}::uuid and market = ${market} and id <> ${domainId}::uuid
    `);
    if (taken) return { ok: false, problems: [`${String(taken.hostname)} is already that country's domain.`] };
  }
  await db().execute(sql`update commerce.store_domains set market = ${market} where id = ${domainId}::uuid`);
  await audit(account.id, storeId, "store.domain_country", { hostname: String(row.hostname), market });
  // This instance's proxy follows at once; another within a minute (bloat review step 2.35).
  await forgetLookedUpHosts();
  if (row.status === "active") await requestDeploy(services).catch(() => {});
  return { ok: true };
}
