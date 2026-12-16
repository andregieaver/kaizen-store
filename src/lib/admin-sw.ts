import {
  ADMIN_OFFLINE_PATH,
  ADMIN_PAGES_CACHE,
  ADMIN_PICTURES_CACHE,
  ADMIN_SHELL_CACHE,
  ADMIN_STATIC_CACHE,
  ADMIN_SW_VERSION,
  KEPT_ADMIN_PATH,
  OFFLINE_FRESH_MINUTES,
  OFFLINE_KEEP_DAYS,
  OFFLINE_KEEP_PAGES,
  OFFLINE_MARK_ATTR,
  keptPicturePattern,
} from "./admin-offline";

export { ADMIN_OFFLINE_PATH, ADMIN_SHELL_CACHE, ADMIN_SW_VERSION };

/** The most script, style and font files kept for the copies, the oldest going first. */
export const OFFLINE_KEEP_ASSETS = 400;
/** The most pictures kept for the copies, the oldest going first. */
export const OFFLINE_KEEP_PICTURES = 300;

/**
 * The admin's service worker (wave 9 unit H, D361; reading offline, D946), as the text `/admin/sw.js` serves, scoped to `/admin/`.
 *
 * - The shell (`kaizen-admin-shell-{version}`): the offline page and Kaizena Flow's default icon, for everyone.
 * - The copies (`kaizen-admin-pages-{version}`, D946): a page of `KEPT_ADMIN_PATH` as the signed-in person last loaded it, kept only when
 *   it carries the account's mark (`OFFLINE_MARK_ATTR`); every copy is forgotten when the mark changes, on the way to sign-in, and after
 *   `OFFLINE_KEEP_DAYS`; a page the server now refuses (a redirect, 401, 403, 404, 410) or draws for no one loses its copy. At most `OFFLINE_KEEP_PAGES`.
 * - The files the copies need (`kaizen-admin-static-{version}`): Next's hashed scripts, styles and fonts, which never change.
 * - The pictures they show (`kaizen-admin-pictures-{version}`): a picture the admin shows from the storage host's public product and
 *   avatar buckets (`keptPicturePattern()`), fetched with CORS so it is no opaque copy, at most `OFFLINE_KEEP_PICTURES`, forgotten with
 *   the copies. Their addresses never change (each upload has its own name), so a kept one is shown without asking the host again.
 *
 * A page load that cannot be fetched gets its copy, else the offline page. A page opened inside the admin (no page load) is fetched again
 * for its copy when the page asks (`keep`), at most once in `OFFLINE_FRESH_MINUTES`. It shows a push's notification (title, body, tag) and
 * opens its address on a press, only an address of the admin on the same site. Pure text, so a test runs what it does.
 */
export function adminServiceWorker(storageOrigin: string | null = null): string {
  const picture = storageOrigin ? keptPicturePattern(storageOrigin).source : null;
  return `/* Kaizena Flow admin service worker, version ${ADMIN_SW_VERSION} (D361, D946). */
const CACHE = ${JSON.stringify(ADMIN_SHELL_CACHE)};
const PAGES = ${JSON.stringify(ADMIN_PAGES_CACHE)};
const STATIC = ${JSON.stringify(ADMIN_STATIC_CACHE)};
const PICTURES = ${JSON.stringify(ADMIN_PICTURES_CACHE)};
const CURRENT = [CACHE, PAGES, STATIC, PICTURES];
const PICTURE = ${picture ? `new RegExp(${JSON.stringify(picture)})` : "null"};
const MAX_PICTURES = ${OFFLINE_KEEP_PICTURES};
const OFFLINE = ${JSON.stringify(ADMIN_OFFLINE_PATH)};
const SIGN_IN = "/admin/sign-in";
const SHELL = [OFFLINE, "/kaizen/favicon.ico"];
const KEPT = new RegExp(${JSON.stringify(KEPT_ADMIN_PATH.source)});
const MARK = ${JSON.stringify(`${OFFLINE_MARK_ATTR}="`)};
const ACCOUNT = new URL("/admin/offline/account", self.location.origin).href;
const ASSET = /^\\/_next\\/static\\/[A-Za-z0-9_.~%/-]+\\.(?:js|css|woff2?)$/;
const ASSET_IN_PAGE = /\\/_next\\/static\\/[A-Za-z0-9_.~%/-]+\\.(?:js|css|woff2?)/g;
const KEEP_MS = ${OFFLINE_KEEP_DAYS} * 24 * 60 * 60 * 1000;
const FRESH_MS = ${OFFLINE_FRESH_MINUTES} * 60 * 1000;
const MAX_PAGES = ${OFFLINE_KEEP_PAGES};
const MAX_ASSETS = ${OFFLINE_KEEP_ASSETS};
const GONE = [401, 403, 404, 410];
const served = new Map();

function kept(url) {
  return url.origin === self.location.origin && KEPT.test(url.pathname);
}

function pageKey(url) {
  return url.origin + url.pathname + url.search;
}

function savedAt(response) {
  const at = Number(response && response.headers.get("x-kaizen-saved-at"));
  return Number.isFinite(at) && at > 0 ? at : 0;
}

function youngerThan(response, ms) {
  const at = savedAt(response);
  return at > 0 && Date.now() - at < ms;
}

function titleIn(html) {
  const found = /<title[^>]*>([^<]{1,200})<\\/title>/.exec(html);
  if (!found) return "";
  return found[1]
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&")
    .trim()
    .slice(0, 120);
}

async function keepAssets(html) {
  const cache = await caches.open(STATIC);
  const found = Array.from(new Set(html.match(ASSET_IN_PAGE) || []));
  await Promise.all(found.slice(0, 200).map(async (path) => {
    const url = new URL(path, self.location.origin).href;
    if (await cache.match(url)) return;
    try {
      const response = await fetch(url);
      if (response.ok && response.type === "basic") await cache.put(url, response);
    } catch (error) {}
  }));
}

async function fromStatic(request, event) {
  const cache = await caches.open(STATIC);
  const url = new URL(request.url);
  const key = url.origin + url.pathname;
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
  return response;
}

async function fromPicture(request, event) {
  const cache = await caches.open(PICTURES);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  let response;
  try {
    response = await fetch(request.url, { mode: "cors", credentials: "omit" });
  } catch (error) {
    return fetch(request);
  }
  if (response.ok && response.type === "cors") event.waitUntil(cache.put(request.url, response.clone()).catch(() => {}));
  return response;
}

async function forget() {
  served.clear();
  await caches.delete(PAGES);
  await caches.delete(PICTURES);
}

async function keep(url, response) {
  const key = pageKey(url);
  let pages = await caches.open(PAGES);
  if (response.type === "opaqueredirect" || GONE.includes(response.status)) {
    await pages.delete(key);
    return;
  }
  const type = response.headers.get("content-type") || "";
  if (!response.ok || response.type !== "basic" || response.redirected || !type.startsWith("text/html")) return;
  const html = await response.text();
  const at = html.indexOf(MARK);
  // Drawn for no one: the session lapsed, or a redirect was followed before the worker saw it (the Android app's web view does that).
  if (at < 0) {
    await pages.delete(key);
    return;
  }
  const account = html.slice(at + MARK.length, html.indexOf('"', at + MARK.length));
  if (!/^[a-f0-9]{16,64}$/.test(account)) return;
  const known = await pages.match(ACCOUNT);
  if (!known || (await known.text()) !== account) {
    await forget();
    pages = await caches.open(PAGES);
    await pages.put(ACCOUNT, new Response(account));
  }
  const headers = new Headers({ "content-type": type, "x-kaizen-saved-at": String(Date.now()) });
  for (const name of ["content-security-policy", "content-security-policy-report-only"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  const title = titleIn(html);
  if (title) headers.set("x-kaizen-title", encodeURIComponent(title));
  await pages.put(key, new Response(html, { status: 200, headers }));
  await keepAssets(html);
  await trim();
}

async function refresh(url) {
  const pages = await caches.open(PAGES);
  const copy = await pages.match(pageKey(url));
  if (copy && youngerThan(copy, FRESH_MS)) return;
  try {
    const response = await fetch(pageKey(url), {
      credentials: "same-origin",
      cache: "no-store",
      redirect: "manual",
      headers: { Accept: "text/html" },
    });
    await keep(url, response);
  } catch (error) {}
}

async function fromCopy(url, clientId) {
  if (kept(url)) {
    const pages = await caches.open(PAGES);
    const copy = await pages.match(pageKey(url));
    if (copy && youngerThan(copy, KEEP_MS)) {
      if (clientId) served.set(clientId, savedAt(copy));
      return copy;
    }
    if (copy) await pages.delete(pageKey(url));
  }
  const shell = await caches.open(CACHE);
  return (await shell.match(OFFLINE)) || Response.error();
}

async function trim() {
  const pages = await caches.open(PAGES);
  const left = [];
  for (const request of await pages.keys()) {
    if (request.url === ACCOUNT) continue;
    const copy = await pages.match(request);
    if (copy && youngerThan(copy, KEEP_MS)) left.push(request);
    else await pages.delete(request);
  }
  for (const request of left.slice(0, Math.max(0, left.length - MAX_PAGES))) await pages.delete(request);
  const assets = await caches.open(STATIC);
  const files = await assets.keys();
  for (const request of files.slice(0, Math.max(0, files.length - MAX_ASSETS))) await assets.delete(request);
  const pictures = await caches.open(PICTURES);
  const shown = await pictures.keys();
  for (const request of shown.slice(0, Math.max(0, shown.length - MAX_PICTURES))) await pictures.delete(request);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL).then(() => cache.match(OFFLINE)))
      .then((page) => (page ? page.clone().text().then(keepAssets) : undefined))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => /^kaizen-admin-(?:shell|pages|static|pictures)-/.test(key) && !CURRENT.includes(key))
        .map((key) => caches.delete(key))))
      .then(() => trim())
      .catch(() => {})
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    if (PICTURE && PICTURE.test(request.url)) event.respondWith(fromPicture(request, event));
    return;
  }
  if (request.mode !== "navigate") {
    if (ASSET.test(url.pathname)) event.respondWith(fromStatic(request, event));
    return;
  }
  if (!url.pathname.startsWith("/admin")) return;
  if (url.pathname === SIGN_IN) event.waitUntil(forget());
  event.respondWith(
    fetch(request).then(
      (response) => {
        if (kept(url)) event.waitUntil(keep(url, response.clone()).catch(() => {}));
        return response;
      },
      () => fromCopy(url, event.resultingClientId),
    ),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "keep" && typeof data.url === "string") {
    let url;
    try {
      url = new URL(data.url, self.location.origin);
    } catch (error) {
      return;
    }
    if (kept(url)) event.waitUntil(refresh(url));
  } else if (data.type === "status") {
    const id = event.source && event.source.id;
    const reply = { type: "kaizen-offline-status", savedAt: (id && served.get(id)) || 0 };
    if (event.ports && event.ports[0]) event.ports[0].postMessage(reply);
  } else if (data.type === "forget") {
    event.waitUntil(forget());
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {};
  }
  const title = typeof data.title === "string" ? data.title.slice(0, 120) : "Kaizena Flow";
  const options = {
    body: typeof data.body === "string" ? data.body.slice(0, 240) : "",
    tag: typeof data.tag === "string" ? data.tag.slice(0, 60) : undefined,
    icon: "/kaizen/favicon.ico",
    data: { url: typeof data.url === "string" ? data.url : "/admin" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target = "/admin";
  try {
    const url = new URL(event.notification.data && event.notification.data.url, self.location.origin);
    if (url.origin === self.location.origin && url.pathname.startsWith("/admin")) target = url.pathname + url.search;
  } catch (error) {
    target = "/admin";
  }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client && new URL(client.url).pathname === target) return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
`;
}

/** The admin's web app manifest (D361): installed, it opens the admin on its own, with Kaizena Flow's icon (D62) where one is set. */
export function adminManifest(favicon: { url: string; smallUrl: string } | null) {
  return {
    name: "Kaizena Flow",
    short_name: "Kaizena Flow",
    description: "Run your stores: orders, products, customers and your site.",
    id: "/admin",
    start_url: "/admin",
    // `/admin`, not `/admin/`: the start page must be inside the scope, or the browser drops the scope and the installed admin claims every
    // address of the site, a store's pages and every link to them on an Android phone included (D920).
    scope: "/admin",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: manifestIcons(favicon),
  };
}

/** A web app manifest's icons from Kaizena Flow's own (D361): the admin's and the TV board's (D1028). */
export function manifestIcons(favicon: { url: string; smallUrl: string } | null) {
  return favicon
    ? [
        { src: favicon.smallUrl, sizes: "64x64", type: "image/png" },
        { src: favicon.url, sizes: "512x512", type: "image/png", purpose: "any" },
      ]
    : [{ src: "/kaizen/favicon.ico", sizes: "48x48", type: "image/x-icon" }];
}
