// A store with a domain of its own (P8), for e2e/store-hosts.spec.ts. The
// proxy looks a store's domain up when a request arrives (bloat review step
// 2.35); this runs before `pnpm build` in CI's `hosts` job, which builds from
// the seeded database:
//
//   DATABASE_URL=postgres://... node e2e/hosts-seed.mjs
import postgres from "postgres";

// Kept in step with e2e/store-hosts.spec.ts.
const CUSTOM_STORE = "kari-domene";
const CUSTOM_HOST = "butikk.kari.localhost";
// English's own domain (D313).
const ENGLISH_HOST = "english.kari.localhost";
// A store that sells in Norway and Sweden, with Sweden on a domain of its own (D338).
const COUNTRY_STORE = "lars-land";
const COUNTRY_HOST = "butikk.lars.localhost";
const SWEDEN_HOST = "sverige.lars.localhost";

{
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values ('kari-domene@example.com', 'Kari', 'Karis Domene') returning id`;
    await sql`select commerce.approve_access_request(${request.id}, ${CUSTOM_STORE}, 'Karis Domene', null)`;
    await sql`
      insert into commerce.store_domains (store_id, hostname, token, status, is_primary, activated_at)
      select id, ${CUSTOM_HOST}, 'e2e', 'active', true, now() from commerce.stores where slug = ${CUSTOM_STORE}`;
    // It offers English too, on English's own domain.
    await sql`
      update commerce.stores set features = array_append(features, 'languages'), locales = '{nb-NO,en-GB}'
      where slug = ${CUSTOM_STORE}`;
    await sql`
      insert into commerce.store_domains (store_id, hostname, token, status, is_primary, language, activated_at)
      select id, ${ENGLISH_HOST}, 'e2e-en', 'active', false, 'en', now() from commerce.stores where slug = ${CUSTOM_STORE}`;
    console.log(`${CUSTOM_STORE} is at ${CUSTOM_HOST}, in English at ${ENGLISH_HOST}`);
  } finally {
    await sql.end();
  }
}

{
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values ('lars-land@example.com', 'Lars', 'Lars Land') returning id`;
    await sql`select commerce.approve_access_request(${request.id}, ${COUNTRY_STORE}, 'Lars Land', null)`;
    // It sells in several countries (D178), Sweden among them.
    await sql`update commerce.stores set features = array_append(features, 'countries') where slug = ${COUNTRY_STORE}`;
    await sql`
      insert into commerce.store_domains (store_id, hostname, token, status, is_primary, activated_at)
      select id, ${COUNTRY_HOST}, 'e2e-land', 'active', true, now() from commerce.stores where slug = ${COUNTRY_STORE}`;
    await sql`
      insert into commerce.store_domains (store_id, hostname, token, status, is_primary, market, activated_at)
      select id, ${SWEDEN_HOST}, 'e2e-se', 'active', false, 'SE', now() from commerce.stores where slug = ${COUNTRY_STORE}`;
    console.log(`${COUNTRY_STORE} is at ${COUNTRY_HOST}, Sweden at ${SWEDEN_HOST}`);
  } finally {
    await sql.end();
  }
}

// A store with no domain when the site is built (bloat review step 2.35): e2e/store-hosts.spec.ts gives it one after the build, which the
// proxy finds by looking the host up, with no deployment.
{
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values ('etter-bygg@example.com', 'Etter', 'Etters Bygg') returning id`;
    await sql`select commerce.approve_access_request(${request.id}, 'etter-bygg', 'Etters Bygg', null)`;
    console.log("etter-bygg has no domain of its own when the site is built");
  } finally {
    await sql.end();
  }
}

// Kaizena Flow's site from its own store (D484), read when the site is built: prerenderedShops() then builds its markets (bloat review
// step 0.3). Only this job has the switch on; the e2e and signed-in jobs test the platform's own pages.
{
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const [admin] = await sql`insert into commerce.accounts (email, platform_admin) values ('house-e2e@example.com', true) returning id`;
    await sql`select commerce.set_site_from_store(true, ${admin.id})`;
    console.log("Kaizena Flow's site is served from its own store");
  } finally {
    await sql.end();
  }
}
