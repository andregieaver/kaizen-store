/**
 * Routing by host (P6, P7): configuration Next.js hands to Vercel's routing
 * layer, so it costs no function call and reads nothing but the host name.
 * Built from `NEXT_PUBLIC_STORE_DOMAIN` at build time; nothing without it.
 *
 * - `{store}.{domain}/…` serves `/s/{store}/…`, except Next.js's own files,
 *   the API (the consent log, fonts) and the pictures in `public`. Kaizen's
 *   own pages, the admin among them, are not reachable there.
 * - `/s/{store}/…` anywhere else moves to the store's host, so the store's
 *   pages, and what the store adds to them, only run there.
 * - The domain itself and `www.` go to Kaizen.
 *
 * A store's own domains (P8, D313, D338) are no rule here: the proxy looks a domain up when a request arrives and serves the store's pages
 * there, or sends the request to the store's primary (`src/proxy.ts` job 7, bloat review step 2.35), so no deployment is asked for when a
 * domain changes and the rules' count does not grow with the stores' domains.
 */

type Match = { type: "host"; value: string };
export type HostRedirect = { source: string; destination: string; permanent: boolean; has?: Match[]; missing?: Match[] };
export type HostRewrite = { source: string; destination: string; has: Match[] };

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Served from the platform on every host: Next.js's files, the API, and
 * `public` (its folders `demo`, `kaizen` with Kaizen's own icon, `flags`, which the
 * language switcher shows, and `showroom`, which a showroom's room is drawn with: D1047).
 * A store's `/favicon.ico` is its own (D62).
 */
const SHARED = "_next/|api/|demo/|flags/|kaizen/|showroom/";

export function storeHostRoutes(
  domain: string | null,
  platformUrl: string,
  platformHosts: string | null | readonly (string | null)[] = null,
): { redirects: HostRedirect[]; rewrites: HostRewrite[] } {
  if (!domain) return { redirects: [], rewrites: [] };
  const [hostname] = domain.split(":");
  const host = escape(hostname);
  const scheme = /^localhost$/.test(hostname) ? "http" : "https";
  // Kaizena Flow's own hosts besides its site, the theme store's (`themes.{domain}`, docs/theme-phase-3.md step 3) and the docs' (D442), may
  // be names under the store domain: they are never a store's.
  const labels = (Array.isArray(platformHosts) ? platformHosts : [platformHosts])
    .map((name) => name?.replace(/:\d+$/, "") ?? "")
    .filter((name) => name.endsWith(`.${hostname}`))
    .map((name) => name.slice(0, -hostname.length - 1))
    .filter((label) => /^[a-z0-9-]+$/.test(label));
  const notPlatform = labels.length > 0 ? `(?!(?:${labels.map(escape).join("|")})\\.)` : "";
  const storeHost: Match = { type: "host", value: `(?<store>${notPlatform}[a-z0-9-]+)\\.${host}` };
  return {
    redirects: [
      {
        source: "/:path*",
        // Kaizen itself on the domain (trying it on localhost) keeps it; `www.` still goes.
        has: [{ type: "host", value: new URL(platformUrl).hostname === hostname ? `www\\.${host}` : `(?:www\\.)?${host}` }],
        destination: `${platformUrl}/:path*`,
        permanent: false,
      },
      {
        source: "/s/:store/:path*",
        missing: [storeHost],
        destination: `${scheme}://:store.${domain}/:path*`,
        permanent: true,
      },
    ],
    // Rewrites before files apply in turn, each to the path the one before left: the front door
    // comes last, so its `/s/{store}` is not rewritten again.
    rewrites: [
      { source: `/:path((?!${SHARED}).+)`, has: [storeHost], destination: "/s/:store/:path" },
      { source: "/", has: [storeHost], destination: "/s/:store" },
    ],
  };
}
