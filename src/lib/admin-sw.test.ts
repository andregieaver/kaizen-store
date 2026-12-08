import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ADMIN_PICTURES_CACHE,
  ADMIN_PAGES_CACHE,
  ADMIN_SHELL_CACHE,
  ADMIN_STATIC_CACHE,
  OFFLINE_KEEP_PAGES,
  isKeptAdminPath,
  savedTime,
} from "./admin-offline";
import { adminServiceWorker } from "./admin-sw";

/**
 * Reading the admin offline (D946): the worker's own text, run against a stand-in for the browser's Cache Storage and network, so what it
 * keeps, shows and forgets is held by what it does.
 */

const ORIGIN = "https://kaizenaflow.com";
const STORAGE = "https://proj.supabase.co";
const PRODUCT_PICTURE = `${STORAGE}/storage/v1/object/public/product-media/s1/abc-480.webp`;
const MARK_A = "a".repeat(32);
const MARK_B = "b".repeat(32);

/** A same-site answer, as the browser types it ("basic"), which a Response built in Node is not. */
class SiteResponse extends Response {
  get type(): ResponseType {
    return "basic";
  }
  clone(): Response {
    return asSite(super.clone());
  }
}
/** A picture from the storage host fetched with CORS, as the browser types it. */
class CorsResponse extends Response {
  get type(): ResponseType {
    return "cors";
  }
  clone(): Response {
    const copy = super.clone();
    Object.setPrototypeOf(copy, CorsResponse.prototype);
    return copy;
  }
}
const asked: { url: string; mode?: string }[] = [];
function asSite(response: Response): Response {
  Object.setPrototypeOf(response, SiteResponse.prototype);
  return response;
}
function page(body: string, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return new SiteResponse(body, { status: init.status ?? 200, headers: { "content-type": "text/html; charset=utf-8", ...init.headers } });
}
function signedIn(title: string, mark = MARK_A, extra = ""): string {
  return `<!DOCTYPE html><html><head><title>${title}</title><script src="/_next/static/immutable/chunks/app.js" async></script></head><body><span hidden="" data-kaizen-offline="${mark}"></span><main>${title}</main>${extra}</body></html>`;
}

/** Cache Storage as the worker uses it: named caches, entries by address, in the order they were put. */
/** An entry's address as the browser keys it: a relative one against the worker's site. */
const keyOf = (request: string | { url: string }) => new URL(typeof request === "string" ? request : request.url, ORIGIN).href;

class FakeCache {
  entries = new Map<string, { body: string; status: number; headers: [string, string][] }>();
  async match(request: string | { url: string }) {
    const hit = this.entries.get(keyOf(request));
    return hit ? new SiteResponse(hit.body, { status: hit.status, headers: hit.headers }) : undefined;
  }
  async put(request: string | { url: string }, response: Response) {
    const key = keyOf(request);
    const body = await response.text();
    this.entries.delete(key);
    this.entries.set(key, { body, status: response.status, headers: [...response.headers.entries()] });
  }
  async addAll(paths: string[]) {
    for (const path of paths) await this.put(new URL(path, ORIGIN).href, await net(new URL(path, ORIGIN).href));
  }
  async delete(request: string | { url: string }) {
    return this.entries.delete(keyOf(request));
  }
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
}
class FakeCaches {
  stores = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.stores.has(name)) this.stores.set(name, new FakeCache());
    return this.stores.get(name)!;
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async match(request: string) {
    for (const cache of this.stores.values()) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

let online = true;
let routes: Record<string, () => Response> = {};
const fetched: string[] = [];
async function net(input: string | { url: string }, init: { mode?: string } = {}): Promise<Response> {
  const url = typeof input === "string" ? input : input.url;
  fetched.push(url);
  asked.push({ url, mode: init.mode });
  if (!online) throw new TypeError("Failed to fetch");
  if (url.startsWith(STORAGE)) return new CorsResponse("picture", { headers: { "content-type": "image/webp" } });
  const route = routes[url.replace(ORIGIN, "")];
  return route ? route() : new SiteResponse("not found", { status: 404 });
}

type Listener = (event: Record<string, unknown>) => void;
let listeners: Record<string, Listener> = {};
let caches: FakeCaches;

function boot(storage: string | null = STORAGE) {
  listeners = {};
  caches = new FakeCaches();
  const self = {
    location: new URL(`${ORIGIN}/admin/sw.js`),
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    registration: {},
  };
  new Function("self", "caches", "fetch", adminServiceWorker(storage))(self, caches, net);
}

/** Dispatches an event and waits for everything it asked to wait for, including what it asked for later. */
async function dispatch(type: string, fields: Record<string, unknown> = {}): Promise<Response | undefined> {
  const waits: Promise<unknown>[] = [];
  let answer: Promise<Response> | undefined;
  listeners[type]({ ...fields, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
  const response = answer ? await answer : undefined;
  for (let seen = 0; seen < waits.length; seen += 1) await waits[seen];
  return response;
}
function load(path: string, clientId = "c1") {
  return dispatch("fetch", { request: { method: "GET", mode: "navigate", url: ORIGIN + path }, resultingClientId: clientId });
}
async function status(clientId: string): Promise<number> {
  let savedAt = -1;
  await dispatch("message", { data: { type: "status" }, source: { id: clientId }, ports: [{ postMessage: (m: { savedAt: number }) => (savedAt = m.savedAt) }] });
  return savedAt;
}
async function pages() {
  return [...(await caches.open(ADMIN_PAGES_CACHE)).entries.keys()].map((url) => url.replace(ORIGIN, ""));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T09:14:00Z"));
  online = true;
  fetched.length = 0;
  asked.length = 0;
  routes = {
    "/admin/offline": () => page("<html><title>Offline</title><link rel=stylesheet href=\"/_next/static/immutable/chunks/off.css\"></html>"),
    "/kaizen/favicon.ico": () => new SiteResponse("icon", { headers: { "content-type": "image/x-icon" } }),
    "/_next/static/immutable/chunks/app.js": () => new SiteResponse("app()", { headers: { "content-type": "text/javascript" } }),
    "/_next/static/immutable/chunks/off.css": () => new SiteResponse("a{}", { headers: { "content-type": "text/css" } }),
    "/admin/demo/orders/1042": () =>
      page(signedIn("Order 1042 &amp; more · Kaizena Flow"), { headers: { "content-security-policy": "frame-ancestors 'self'" } }),
    "/admin/demo/settings": () => page(signedIn("Settings")),
    "/admin/demo/orders": () => page(signedIn("Orders")),
  };
  boot();
  await dispatch("install");
  await dispatch("activate");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the pages a device may keep (D946)", () => {
  it("are a store's Home, orders, products, customers and invoices, and the platform's Home, customers and stores", () => {
    for (const path of [
      "/admin/demo",
      "/admin/demo/",
      "/admin/demo/orders",
      "/admin/demo/orders/1042",
      "/admin/demo/products/abc/passport",
      "/admin/demo/customers/9",
      "/admin/demo/invoices/12",
      "/admin/platform",
      "/admin/platform/customers/acc-1",
      "/admin/platform/stores/demo",
    ]) {
      expect(isKeptAdminPath(path), path).toBe(true);
    }
  });

  it("are never an account's own pages, settings, the builder, sign-in, a sandbox or another area", () => {
    for (const path of [
      "/admin",
      "/admin/account",
      "/admin/account/developer",
      "/admin/stores",
      "/admin/sign-in",
      "/admin/offline",
      "/admin/hosting",
      "/admin/try-abc",
      "/admin/demo/settings",
      "/admin/demo/settings/payments",
      "/admin/demo/pages/1",
      "/admin/demo/ordersx",
      "/admin/platform/settings",
      "/admin/platform/team",
      "/s/demo/no",
    ]) {
      expect(isKeptAdminPath(path), path).toBe(false);
    }
  });

  it("say when they were saved in the admin's language", () => {
    const now = Date.parse("2026-12-07T12:00:00");
    expect(savedTime(Date.parse("2026-12-07T09:14:00"), "en", now)).toBe("at 09:14");
    expect(savedTime(Date.parse("2026-12-07T09:14:00"), "nb", now)).toBe("kl. 09:14");
    expect(savedTime(Date.parse("2026-12-05T09:14:00"), "en", now)).toMatch(/^on Sat 5 Dec at 09:14$/);
  });
});

describe("the admin's service worker reading offline (D946)", () => {
  it("installs the offline page with its files, and nothing of anyone's", async () => {
    expect([...(await caches.open(ADMIN_SHELL_CACHE)).entries.keys()]).toEqual([`${ORIGIN}/admin/offline`, `${ORIGIN}/kaizen/favicon.ico`]);
    expect([...(await caches.open(ADMIN_STATIC_CACHE)).entries.keys()]).toEqual([`${ORIGIN}/_next/static/immutable/chunks/off.css`]);
    expect(await pages()).toEqual([]);
  });

  it("keeps a page it may keep as loaded, with when, its title and its security policy, and the files it needs", async () => {
    const live = await load("/admin/demo/orders/1042");
    expect(await live!.text()).toContain("Order 1042");
    expect(await pages()).toEqual(["/admin/offline/account", "/admin/demo/orders/1042"]);
    const copy = (await (await caches.open(ADMIN_PAGES_CACHE)).match(`${ORIGIN}/admin/demo/orders/1042`))!;
    expect(copy.headers.get("x-kaizen-saved-at")).toBe(String(Date.parse("2026-12-07T09:14:00Z")));
    expect(decodeURIComponent(copy.headers.get("x-kaizen-title")!)).toBe("Order 1042 & more · Kaizena Flow");
    expect(copy.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    expect(await (await caches.open(ADMIN_STATIC_CACHE)).match(`${ORIGIN}/_next/static/immutable/chunks/app.js`)).toBeDefined();
  });

  it("answers a page load it cannot fetch with the copy, and tells that page when it was saved", async () => {
    await load("/admin/demo/orders/1042");
    online = false;
    vi.setSystemTime(new Date("2026-12-08T07:00:00Z"));
    const answer = await load("/admin/demo/orders/1042", "phone");
    expect(await answer!.text()).toContain("<main>Order 1042");
    expect(await status("phone")).toBe(Date.parse("2026-12-07T09:14:00Z"));
    expect(await status("someone-else")).toBe(0);
  });

  it("answers a page it has no copy of with the offline page", async () => {
    online = false;
    expect(await (await load("/admin/demo/customers/9"))!.text()).toContain("<title>Offline</title>");
  });

  it("never keeps a page drawn for no one, nor a page it may not keep", async () => {
    routes["/admin/demo/orders"] = () => page("<html><title>Checking your session</title></html>");
    await load("/admin/demo/orders");
    await load("/admin/demo/settings");
    expect(await pages()).toEqual([]);
  });

  it("removes a page's copy when the page now comes back drawn for no one (a redirect the Android app followed)", async () => {
    await load("/admin/demo/orders/1042");
    await load("/admin/demo/orders");
    routes["/admin/demo/orders/1042"] = () => page("<html><title>Sign in</title></html>");
    await load("/admin/demo/orders/1042");
    expect(await pages()).toEqual(["/admin/offline/account", "/admin/demo/orders"]);
  });

  it("shows no copy older than 7 days, and removes it", async () => {
    await load("/admin/demo/orders/1042");
    online = false;
    vi.setSystemTime(new Date("2026-12-14T09:15:00Z"));
    expect(await (await load("/admin/demo/orders/1042"))!.text()).toContain("<title>Offline</title>");
    expect(await pages()).toEqual(["/admin/offline/account"]);
  });

  it("forgets every copy when another account signs in on the device", async () => {
    await load("/admin/demo/orders/1042");
    routes["/admin/other/orders"] = () => page(signedIn("Other orders", MARK_B));
    await load("/admin/other/orders");
    expect(await pages()).toEqual(["/admin/offline/account", "/admin/other/orders"]);
  });

  it("forgets every copy on the way to sign-in, and when the page asks", async () => {
    await load("/admin/demo/orders/1042");
    routes["/admin/sign-in"] = () => page("<html><title>Sign in</title></html>");
    await load("/admin/sign-in");
    expect(await pages()).toEqual([]);
    await load("/admin/demo/orders/1042");
    await dispatch("message", { data: { type: "forget" } });
    expect(await pages()).toEqual([]);
  });

  it("removes a page's copy when the server now refuses or moves it", async () => {
    await load("/admin/demo/orders/1042");
    routes["/admin/demo/orders/1042"] = () => page("gone", { status: 404 });
    await load("/admin/demo/orders/1042");
    expect(await pages()).toEqual(["/admin/offline/account"]);
    const moved = { type: "opaqueredirect", status: 0, ok: false, headers: new Headers(), clone: () => moved };
    routes["/admin/demo/orders"] = () => moved as unknown as Response;
    await load("/admin/demo/orders");
    expect(await pages()).toEqual(["/admin/offline/account"]);
  });

  it("keeps a page opened inside the admin when asked, at most once in 10 minutes, and only one it may keep", async () => {
    await dispatch("message", { data: { type: "keep", url: `${ORIGIN}/admin/demo/orders/1042` } });
    expect(await pages()).toEqual(["/admin/offline/account", "/admin/demo/orders/1042"]);
    fetched.length = 0;
    vi.setSystemTime(new Date("2026-12-07T09:20:00Z"));
    await dispatch("message", { data: { type: "keep", url: `${ORIGIN}/admin/demo/orders/1042` } });
    expect(fetched).toEqual([]);
    vi.setSystemTime(new Date("2026-12-07T09:25:00Z"));
    await dispatch("message", { data: { type: "keep", url: `${ORIGIN}/admin/demo/orders/1042` } });
    expect(fetched).toContain(`${ORIGIN}/admin/demo/orders/1042`);
    await dispatch("message", { data: { type: "keep", url: `${ORIGIN}/admin/demo/settings` } });
    await dispatch("message", { data: { type: "keep", url: "https://elsewhere.example/admin/demo/orders" } });
    expect(await pages()).toEqual(["/admin/offline/account", "/admin/demo/orders/1042"]);
  });

  it(`keeps at most ${OFFLINE_KEEP_PAGES} pages, the oldest going first`, async () => {
    for (let n = 1; n <= OFFLINE_KEEP_PAGES + 2; n += 1) {
      routes[`/admin/demo/orders/${n}`] = () => page(signedIn(`Order ${n}`));
      await load(`/admin/demo/orders/${n}`);
    }
    const kept = await pages();
    expect(kept).toHaveLength(OFFLINE_KEEP_PAGES + 1);
    expect(kept).not.toContain("/admin/demo/orders/1");
    expect(kept).not.toContain("/admin/demo/orders/2");
    expect(kept).toContain(`/admin/demo/orders/${OFFLINE_KEEP_PAGES + 2}`);
  });

  it("answers the admin's hashed files from what it kept, and leaves every other request alone", async () => {
    fetched.length = 0;
    const file = await dispatch("fetch", { request: { method: "GET", mode: "no-cors", url: `${ORIGIN}/_next/static/immutable/chunks/off.css` } });
    expect(await file!.text()).toBe("a{}");
    expect(fetched).toEqual([]);
    expect(await dispatch("fetch", { request: { method: "GET", mode: "cors", url: `${ORIGIN}/api/health` } })).toBeUndefined();
    expect(await dispatch("fetch", { request: { method: "POST", mode: "navigate", url: `${ORIGIN}/admin/demo/orders` } })).toBeUndefined();
    expect(await dispatch("fetch", { request: { method: "GET", mode: "navigate", url: `${ORIGIN}/s/demo/no` } })).toBeUndefined();
  });

  it("drops the caches of an earlier version when it takes over", async () => {
    await caches.open("kaizen-admin-shell-1");
    await caches.open("kaizen-admin-pages-1");
    await caches.open("someone-elses-cache");
    await dispatch("activate");
    expect(await caches.keys()).not.toContain("kaizen-admin-shell-1");
    expect(await caches.keys()).not.toContain("kaizen-admin-pages-1");
    expect(await caches.keys()).toContain("someone-elses-cache");
  });

  it("keeps a product or team picture the admin shows, fetched with CORS, and shows it offline", async () => {
    const picture = (url: string) => dispatch("fetch", { request: { method: "GET", mode: "no-cors", url } });
    expect(await (await picture(PRODUCT_PICTURE))!.text()).toBe("picture");
    expect(asked.at(-1)).toEqual({ url: PRODUCT_PICTURE, mode: "cors" });
    const avatar = `${STORAGE}/storage/v1/object/public/avatars/u1/me.webp`;
    await picture(avatar);
    expect([...(await caches.open(ADMIN_PICTURES_CACHE)).entries.keys()]).toEqual([PRODUCT_PICTURE, avatar]);
    online = false;
    expect(await (await picture(PRODUCT_PICTURE))!.text()).toBe("picture");
  });

  it("leaves every other file alone: another bucket, a query, another host, or no storage host known", async () => {
    const picture = (url: string) => dispatch("fetch", { request: { method: "GET", mode: "no-cors", url } });
    expect(await picture(`${STORAGE}/storage/v1/object/public/field-files/s1/contract.pdf`)).toBeUndefined();
    expect(await picture(`${STORAGE}/storage/v1/object/public/field-files/s1/customer.webp`)).toBeUndefined();
    expect(await picture(`${PRODUCT_PICTURE}?width=200`)).toBeUndefined();
    expect(await picture(`${STORAGE}/storage/v1/object/sign/exports/x.webp`)).toBeUndefined();
    expect(await picture("https://elsewhere.example/storage/v1/object/public/product-media/a.webp")).toBeUndefined();
    boot(null);
    expect(await picture(PRODUCT_PICTURE)).toBeUndefined();
  });

  it("forgets the pictures with the copies", async () => {
    await dispatch("fetch", { request: { method: "GET", mode: "no-cors", url: PRODUCT_PICTURE } });
    await dispatch("message", { data: { type: "forget" } });
    expect(await caches.keys()).not.toContain(ADMIN_PICTURES_CACHE);
  });
});
