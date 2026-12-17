import { isDocsHost } from "./docs-host";
import { isThemesHost } from "./theme-host";

/**
 * A store's own domain the deployment was not built with (bloat review step 2.35): which hosts the proxy may look up as one. Pure: the
 * proxy and its tests share it.
 */

/**
 * The store's own files at the root of its pages whose names have an extension the proxy's page matcher leaves out (`STORE_MATCHER`):
 * the proxy's third matcher entry names exactly these (a test holds both to the routes under `src/app/s/[store]`), so on a store's own
 * domain the build does not know they are served from `/s/{store}` too. `agents.md` and `/.well-known/ucp` already pass the page matcher.
 */
export const STORE_ROOT_FILES: readonly string[] = ["favicon.ico", "llms.txt", "og.png", "robots.txt", "store-sitemap.xml"];

/**
 * Whether a request's host can be a store's own domain at all: never Kaizena Flow's own site, the theme store's or the docs' host, a
 * preview (`*.vercel.app`), an address by number or a name without a dot, nor the store domain, `www.` or `{store}.{store domain}`, which
 * the build routes. A name below those can be: locally a store's own domain is one (`butikk.kari.localhost`).
 */
export function mayBeOwnDomain(host: string, own: { site: string; storeDomain: string | null }): boolean {
  const name = host.toLowerCase().trim().split(":")[0].replace(/\.$/, "");
  if (!name || !name.includes(".") || /^[\d.]+$/.test(name) || name.endsWith(".vercel.app")) return false;
  if (name === own.site.toLowerCase() || isThemesHost(host) || isDocsHost(host)) return false;
  const stores = own.storeDomain?.toLowerCase().split(":")[0];
  // `{label}.{store domain}`: one label before the store domain.
  if (stores && (name === stores || (name.endsWith(`.${stores}`) && !name.slice(0, -stores.length - 1).includes(".")))) return false;
  return true;
}
