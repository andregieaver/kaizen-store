/**
 * Reading the admin offline (D946): which of the admin's pages a device keeps a copy of, for how long, and the names its service worker
 * (`src/lib/admin-sw.ts`) keeps them under. Pure and small, so the browser's parts (the offline banner, the offline page's list, sign-in's
 * forgetting) and the worker read the same facts.
 *
 * Kept: a store's Home, orders, products, customers and invoices, and the platform's Home, customers and stores, each page as the signed-in
 * person last saw it. Never kept: an account's own pages (security, keys, billing), settings, the builder or any other screen.
 */

export const ADMIN_SW_VERSION = 2;
export const ADMIN_SHELL_CACHE = `kaizen-admin-shell-${ADMIN_SW_VERSION}`;
export const ADMIN_PAGES_CACHE = `kaizen-admin-pages-${ADMIN_SW_VERSION}`;
export const ADMIN_STATIC_CACHE = `kaizen-admin-static-${ADMIN_SW_VERSION}`;
export const ADMIN_PICTURES_CACHE = `kaizen-admin-pictures-${ADMIN_SW_VERSION}`;
export const ADMIN_PAGES_PREFIX = "kaizen-admin-pages-";
export const ADMIN_OFFLINE_PATH = "/admin/offline";

/** A copy older than this is never shown and is removed. */
export const OFFLINE_KEEP_DAYS = 7;
/** The most pages one device keeps; the oldest goes first. */
export const OFFLINE_KEEP_PAGES = 50;
/** A page opened again within this many minutes is not fetched again for its copy. */
export const OFFLINE_FRESH_MINUTES = 10;

/**
 * The attribute the signed-in layout writes once on every admin page, with an opaque mark of the account (`offlineMark()`,
 * `src/server/offline-mark.ts`). The worker keeps only a page that carries it, and forgets every copy when the mark changes, so a page drawn
 * for no one (the session check) is never kept and one person's copies are never shown to the next person signed in on the device.
 */
export const OFFLINE_MARK_ATTR = "data-kaizen-offline";

/** The public storage buckets whose pictures a copy may show offline: products' and the team's own pictures, never a customer's file. */
export const KEPT_PICTURE_BUCKETS = ["product-media", "avatars"];

/** The pictures a device may keep for the copies (D946): a public picture of a kept bucket on the storage host, with no query. */
export function keptPicturePattern(storageOrigin: string): RegExp {
  const origin = new URL(storageOrigin).origin.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return new RegExp(`^${origin}/storage/v1/object/public/(?:${KEPT_PICTURE_BUCKETS.join("|")})/[^?#]+\\.(?:webp|jpe?g|png|avif)$`);
}

/** First segments under /admin that are not a store's address. */
const NOT_A_STORE = ["account", "stores", "hosting", "legal", "platform", "try", "sign-in", "forgot-password", "frame", "oauth", "offline", "schemes"];
const STORE_AREAS = ["orders", "products", "customers", "invoices"];
const PLATFORM_AREAS = ["customers", "stores"];

/** The admin addresses a device may keep a copy of (path only, no query). The worker carries the same expression as text. */
export const KEPT_ADMIN_PATH = new RegExp(
  "^/admin/(?:" +
    `platform(?:/(?:${PLATFORM_AREAS.join("|")})(?:/[^/]+)*)?` +
    "|" +
    `(?!(?:${NOT_A_STORE.join("|")})(?:/|$))(?!try-)[a-z0-9][a-z0-9-]*(?:/(?:${STORE_AREAS.join("|")})(?:/[^/]+)*)?` +
    ")/?$",
);

export function isKeptAdminPath(pathname: string): boolean {
  return KEPT_ADMIN_PATH.test(pathname);
}

/** When a copy was saved, from the header the worker writes on it; 0 when unknown. */
export function savedAtOf(response: Pick<Response, "headers"> | undefined | null): number {
  const at = Number(response?.headers.get("x-kaizen-saved-at"));
  return Number.isFinite(at) && at > 0 ? at : 0;
}

/** A copy's page title, from the header the worker writes on it. */
export function titleOf(response: Pick<Response, "headers">): string | null {
  const raw = response.headers.get("x-kaizen-title");
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/** When a copy was saved, as the banner says it: "at 09:14" today, "on Sat 5 Dec at 09:14" another day ("kl. 09:14", "lør. 5. des. kl. 09:14"). */
export function savedTime(at: number, lang: "en" | "nb", now = Date.now()): string {
  const locale = lang === "nb" ? "nb-NO" : "en-GB";
  // The device's own zone, named: the copy was saved on this device, and the person reads its clock.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clock = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone }).format(at);
  const at_ = lang === "nb" ? `kl. ${clock}` : `at ${clock}`;
  if (new Date(at).toDateString() === new Date(now).toDateString()) return at_;
  const date = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone }).format(at);
  return lang === "nb" ? `${date} ${at_}` : `on ${date} ${at_}`;
}
