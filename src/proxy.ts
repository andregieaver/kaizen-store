import { NextResponse, userAgent, type NextFetchEvent, type NextRequest } from "next/server";

import { ROLE_SEGMENT } from "@/lib/ab-site";
import { parseStoreRequest, storeOfHost, variantPath } from "@/lib/ab-routing";
import { PREVIEW_COOKIE, withPreview } from "@/lib/ab-preview";
import { readPreviewCookie } from "@/lib/ab-preview-sign";
import { dataCookieName } from "@/lib/experiments";
import { mayBeHeld } from "@/lib/holding";
import { mayBeOwnDomain, STORE_ROOT_FILES } from "@/lib/own-domain";
import { HOUSE_SLUG, houseHostStore, houseServedPath, hostnameOf } from "@/lib/house-routing";
import { hostOrigin, storeDomain, storeSiteUrl } from "@/lib/paths";
import { siteUrl } from "@/lib/site";
import { holdingFor } from "@/server/holding-read";
import { storeOfOwnHost } from "@/server/host-store";
import { siteStore } from "@/server/site-switch-read";
import { noteFirstRequest } from "@/server/instance-start";
import { recordNotFound } from "@/server/not-found-record";
import { unlockCookieName, unlocks } from "@/lib/unlock-pass";
import { unlockSecret } from "@/server/private-secret";
import { privateGate, storeFactsOf } from "@/server/store-facts";
import { storeRequestAnswer } from "@/server/redirect-resolve";
import { runningExperiments, storeIdOfSlug } from "@/server/experiments-running";

/**
 * Three jobs, each only for the requests its matcher lets through.
 *
 * 1. The shape of a store's addresses (D181, `docs/marketless-addresses.md`): a store that sells in one country has no country in its addresses,
 *    so `/home` (on its own host, or `/s/{store}/home`) is served from `/no/home`, `/en/home` from `/no-en/home`, and its old addresses with the
 *    country move there for good (308); a store that sells in several moves a short address back to the long one. The second matcher entry is
 *    `STORE_MATCHER` of `src/lib/store-address.ts` written out as a literal (a matcher cannot use a constant; a test holds the two together): every
 *    page, so the decision (`addressDecision()`) sees each request for a store's page. It reads the store's facts from the database at most once per
 *    store and instance every few seconds (`storeRequestAnswer()`), never per request. The store's own files it lets through (`STORE_FILES`: the UCP
 *    profile at `/.well-known/ucp` and `agents.md`) are no page: `storePathOf()` leaves them to their routes.
 * 2. Addresses with no country (wave 2, D168, `docs/wave-2-redirects.md` 2.1.3, 5.3) of a store that sells in several: an old shop's
 *    `/collections/shoes` is looked up as a manual redirect source and sent, permanently (308), to its target in the store's main market; an address
 *    live in its own country (from when it sold in one) goes there; anything else is left to the routes (the 404 it was) and counted for the 404 report.
 *    The front door of a store in one country (`/` on its host, `/s/{store}`) may send a visitor to the language they chose before or the
 *    store's rule picks for them (D479, `languageAtDoor()`): a 307 for them alone, never for a crawler, never for any other address.
 * 3. A/B tests (D148, docs/ab-testing.md): sends a visitor who was given another version of a tested page to that version's page. It runs only for
 *    requests that carry the `kaizen_ab` cookie, which only a browser that accepted statistics cookies has, or one that opened a preview link (phase
 *    20, `src/lib/ab-preview.ts`: its signed cookie names one version of a running test, served to it alone, `noindex` and never cached); the tests
 *    are read only then. What it does is the pure decision in `variantPath()`, on the address as served (after job 1's rewrite).
 *
 * 5. Private stores (D339, `docs/wave-7-storefront.md` E): a page request of a private store from a visitor without the unlock pass (the cookie
 *    `kaizen_unlock_{storeId}`, checked by its signature, `unlocks()`) is served the store's landing page instead (`privateGate()`, read from the
 *    same few-second facts), marked `noindex` and never cached; the landing page itself and the pages of what was already sold stay open.
 *
 * 4. Held domains (D317 8): a host that is no store's and not Kaizena Flow's own may be a domain someone holds here with no store using it; it
 *    answers with its holding page or the holder's redirect (`holdingFor()`, read at most every 30 seconds a host), never a deployment.
 *
 * 6. Kaizena Flow's site served from its own store (D484, step 5 of `docs/platform-parity-plan.md`): while the switch is on (`siteStore()`, read
 *    at most every few seconds), a request on Kaizena Flow's own host for an address that is no platform route (`houseHostStore()`) is the
 *    store's, as if it came to the store's own host: jobs 1, 3 and 5 decide on it so, and what they serve is under `/s/{store}` (the host
 *    routing of `next.config.ts` knows nothing of the switch). The store's own host sends its visitors to Kaizena Flow's (307: the switch can
 *    go back). Off, nothing of this runs.
 *
 * 7. A store's own domain (P8, bloat review step 2.35, D1041): no deployment holds the stores' domains, so a host that is not Kaizena Flow's
 *    own and no `{store}.{store domain}` (`mayBeOwnDomain()`) is looked up (`storeOfOwnHost()`, one indexed read a host and instance a
 *    minute). A store's domain that serves no pages (neither its primary nor a language's or a country's) sends the request to the store's
 *    primary (307); one that serves them is the store's, as on a store's own host: jobs 1, 3 and 5 decide on it so, and what they serve is
 *    under `/s/{store}`, as for job 6. The store's files with an extension at the root (`STORE_ROOT_FILES`, the third matcher entry) are
 *    served from `/s/{store}` there and left alone on every other host. The `{store}.{store domain}` host of a store with a primary sends
 *    its requests there (307), read from the store's few-second facts (`primaryHost`); `/s/{store}/…` on any other host reaches that host
 *    first by `next.config.ts`'s rule. A lookup that fails leaves the request alone: never another store's pages, never an error page.
 *
 * Anything unexpected leaves the request alone.
 */
// The cookie's name, the store matcher and the store's root files are written out: a matcher is read at build time and cannot use a constant
// (`MARKER_COOKIE`, `STORE_MATCHER` and `STORE_ROOT_FILES`, tested to agree).
export const config = {
  matcher: [
    { source: "/((?!_next/|api/|admin/|demo/|kaizen/|favicon.ico|.*\\..*).*)", has: [{ type: "cookie", key: "kaizen_ab" }] },
    {
      source:
        "/((?!_next/|api/|admin/|demo/|kaizen/|favicon\\.ico|.*\\.(?:ico|png|jpg|jpeg|gif|webp|avif|svg|css|js|map|txt|xml|json|woff|woff2|ttf|pdf|csv|zip|mp4|webm)$).*)",
    },
    { source: "/(favicon\\.ico|llms\\.txt|og\\.png|robots\\.txt|store-sitemap\\.xml)" },
  ],
};

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  noteFirstRequest("proxy", (work) => event.waitUntil(work()));
  const host = request.headers.get("host") ?? "";
  // A store's host under the store domain, by its name alone; a store's own domain is looked up (job 7).
  const ownHostStore = storeOfHost(host, storeDomain());
  // Job 7: a store with a primary domain is served there; its host under the store domain leads there (307), for every method, as its domain's do.
  if (ownHostStore !== null) {
    try {
      const primary = (await storeFactsOf(ownHostStore))?.primaryHost;
      if (primary) return NextResponse.redirect(new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, hostOrigin(primary)), 307);
    } catch (error) {
      console.error("[own-host] proxy", error);
    }
  }
  const site = new URL(siteUrl()).hostname;
  // A store's file at the root (the third matcher entry) is the proxy's only on a domain job 7 may find: on every other host, its route.
  const rootFile = STORE_ROOT_FILES.includes(request.nextUrl.pathname.slice(1));
  const mayBeOwn = ownHostStore === null && mayBeOwnDomain(host, { site, storeDomain: storeDomain() });
  if (rootFile && !mayBeOwn) return NextResponse.next();
  // Job 6: the store whose pages are Kaizena Flow's site while the switch is on, read only for Kaizena Flow's own host and the store's own.
  let house: string | null = null;
  if (ownHostStore === null ? hostnameOf(host) === site : ownHostStore === HOUSE_SLUG) {
    try {
      const served = await siteStore();
      if (served && ownHostStore === served && (request.method === "GET" || request.method === "HEAD")) {
        return NextResponse.redirect(new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, siteUrl()), 307);
      }
      if (ownHostStore === null) house = houseHostStore({ host, pathname: request.nextUrl.pathname, site, house: served });
    } catch (error) {
      // The switch that cannot be read leaves the request alone: Kaizena Flow's own pages answer, as they did before it.
      console.error("[house] proxy", error);
    }
  }
  // Job 7: a store's own domain, looked up.
  let ownDomain: string | null = null;
  if (mayBeOwn && house === null) {
    try {
      const found = await storeOfOwnHost(host);
      if (found && !found.primary && found.language === null && found.market === null) {
        // Another of the store's domains: to its primary, else to its host under the store domain (307).
        const to = found.primaryHost ? hostOrigin(found.primaryHost) : storeSiteUrl(found.slug);
        return NextResponse.redirect(new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, to), 307);
      }
      ownDomain = found?.slug ?? null;
    } catch (error) {
      // A lookup that cannot be read leaves the request alone: never another store's pages, never an error page.
      console.error("[own-host] proxy", error);
    }
  }
  if (rootFile) {
    if (!ownDomain) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = houseServedPath(ownDomain, request.nextUrl.pathname);
    return NextResponse.rewrite(url);
  }
  // The store whose pages the proxy serves under `/s/{store}` itself: Kaizena Flow's while the switch is on (job 6), or the one a looked-up
  // domain belongs to (job 7). On a store's host under the store domain, the host routing of `next.config.ts` puts them there.
  const servedUnderS = house ?? ownDomain;
  const hostStore = ownHostStore ?? servedUnderS;
  if (!hostStore && mayBeHeld(host, { site: new URL(siteUrl()).hostname, storeDomain: storeDomain() })) {
    try {
      const held = await holdingFor(host);
      if (held?.kind === "redirect") return NextResponse.redirect(held.to, 308);
      if (held?.kind === "page") {
        const url = request.nextUrl.clone();
        url.pathname = `/holding/${held.apex}`;
        url.search = `?lang=${held.lang}`;
        return NextResponse.rewrite(url);
      }
    } catch (error) {
      console.error("[holding] proxy", error);
    }
  }
  // The path the request is served from: as asked, or the long form of a short address (D181).
  let served = request.nextUrl.pathname;
  try {
    // Only a request that asks for a page is moved (spec 4.1 rule 8): a 308 makes a client replay a POST's body at the new address, and a POST is no
    // page request to count as missing. A server action's POST to a short address is still served from the long one.
    const page = request.method === "GET" || request.method === "HEAD";
    // The front door of a store in one country may show a visitor their language (D479): what is known of them, read only there.
    const visitor = {
      bot: userAgent(request).isBot,
      country: request.headers.get("x-vercel-ip-country"),
      acceptLanguage: request.headers.get("accept-language"),
      cookie: (name: string) => request.cookies.get(name)?.value,
    };
    const answer = await storeRequestAnswer(request.nextUrl.pathname, request.nextUrl.search, hostStore, page, host, visitor);
    if (answer && "location" in answer) return NextResponse.redirect(new URL(answer.location, request.url), 308);
    // A path of the store's own app (D922): to the app, for now (307), so a path the owner takes back is never remembered by a browser.
    if (answer && "away" in answer) return NextResponse.redirect(answer.away, 307);
    if (answer && "language" in answer) {
      // For this visitor, now: never kept by a cache, as another visitor at the same door may be shown another language.
      const response = NextResponse.redirect(new URL(answer.language, request.url), 307);
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("Vary", "Accept-Language, Cookie");
      return response;
    }
    if (answer && "rewrite" in answer) served = answer.rewrite;
    if (answer && "miss" in answer) {
      // The 404 it was, counted after the response: the robots' flag is a boolean from the request and nothing else of it is read.
      const crawler = userAgent(request).isBot;
      event.waitUntil(recordNotFound(answer.miss.storeId, answer.miss.path, crawler));
    }
  } catch (error) {
    console.error("[addresses] proxy", error);
  }
  // On Kaizena Flow's own host (job 6) and a store's own domain (job 7) the store's pages are under `/s/{store}`; on its host under the
  // store domain, the host routing puts them there.
  const out = (pathname: string) => (servedUnderS ? houseServedPath(servedUnderS, pathname) : pathname);
  const rewrite = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = out(pathname);
    return NextResponse.rewrite(url);
  };
  const plain = () => (served === request.nextUrl.pathname && !servedUnderS ? NextResponse.next() : rewrite(served));
  // A private store (D339): a request without a good pass is shown the landing page, never the page asked (job 5).
  try {
    // Kaizena Flow's store while it serves the site is never private (the database holds it, D484): its facts of a few seconds ago are not asked.
    const gate = house ? null : await privateGate(served, hostStore);
    if (gate && !unlocks(unlockSecret(), request.cookies.get(unlockCookieName(gate.storeId))?.value, { id: gate.storeId, version: gate.version })) {
      const url = request.nextUrl.clone();
      url.pathname = out(gate.landing);
      url.search = `?to=${encodeURIComponent(`${request.nextUrl.pathname}${request.nextUrl.search}`)}`;
      const response = NextResponse.rewrite(url);
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  } catch (error) {
    // As the address's decisions do, a store's facts that cannot be read leave the request alone: every store's pages stay up.
    console.error("[private] proxy", error);
  }
  if (!request.cookies.has("kaizen_ab")) return plain();
  try {
    const request_ = parseStoreRequest(served, hostStore);
    if (!request_) return plain();
    const storeId = await storeIdOfSlug(request_.store);
    if (!storeId) return plain();
    const tests = await runningExperiments(storeId);
    if (tests.length === 0) return plain();
    // A preview link of this store's running test (D148 phase 20): its version for that test, never indexed or kept by a cache.
    const preview = readPreviewCookie(unlockSecret(), request.cookies.get(PREVIEW_COOKIE)?.value);
    const previewing =
      preview && preview.storeId === storeId && tests.some((t) => t.id === preview.experiment && t.variants.some((v) => v.key === preview.version)) ? preview : null;
    const data = request.cookies.get(dataCookieName(storeId))?.value;
    const to = variantPath(
      request_,
      tests.map((t) => ({ id: t.id, kind: t.kind, slug: t.kind === "page" ? t.slug : null, segment: t.role ? ROLE_SEGMENT[t.role] : null })),
      previewing ? withPreview(data, previewing) : data,
    );
    const response = to ? rewrite(to) : plain();
    if (previewing) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  } catch (error) {
    console.error("[ab] proxy", error);
    return plain();
  }
}
