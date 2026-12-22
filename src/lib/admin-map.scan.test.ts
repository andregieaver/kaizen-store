import { readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";
import { PAGES_WORDS } from "./admin-words/pages";

import {
  ADMIN_PAGES,
  adminMapText as mapTextFor,
  findPages as findPagesFor,
  matchPath,
  pageHref,
  pagesFor as pagesOf,
  type AdminArea,
  type SiteFlags,
} from "./admin-map";
import { FEATURE_IDS, featureOn, requirementMet } from "./store-features";

/** A store with the online shop on, as every store starts (D178), unless a test names its features. */
const shopOn = (flags: SiteFlags = {}): SiteFlags => ({ features: ["shop"], ...flags });
const findPages = (area: "store" | "platform", query: string, flags?: SiteFlags) => findPagesFor(area, query, PAGES_WORDS.nb, shopOn(flags));
const pagesFor = (area: "store" | "platform", flags?: SiteFlags) => pagesOf(area, shopOn(flags));
const adminMapText = (area: "store" | "platform", flags?: SiteFlags) => mapTextFor(area, shopOn(flags));

/** Every page.tsx under a folder, as the route after it (`/orders/[orderId]`). */
function routes(root: string, prefix = ""): string[] {
  const found: string[] = [];
  for (const name of readdirSync(root)) {
    const full = path.join(root, name);
    if (statSync(full).isDirectory()) found.push(...routes(full, `${prefix}/${name}`));
    else if (name === "page.tsx") found.push(prefix);
  }
  return found;
}

const gated = path.join(process.cwd(), "src/app/admin/(gated)");

describe("the admin map (D103)", () => {
  it("lists every page of the store admin, the platform admin and the account pages", () => {
    const listed = (area: AdminArea) => new Set(ADMIN_PAGES.filter((p) => p.area === area).map((p) => p.path));
    const missing = [
      ...routes(path.join(gated, "[store]"))
        .filter((r) => !listed("store").has(r))
        .map((r) => `store ${r || "/"}`),
      ...routes(path.join(gated, "platform"))
        .filter((r) => !listed("platform").has(r))
        .map((r) => `platform ${r || "/"}`),
      ...["", "/stores", "/account", "/account/usage", "/account/billing", "/account/referrals", "/account/wordpress"].filter((r) => !listed("account").has(r)).map((r) => `account ${r || "/"}`),
      // Duplicating a store (D129) lives under the owner's stores.
      ...routes(path.join(gated, "(owner)/stores"), "/stores")
        .filter((r) => !listed("account").has(r))
        .map((r) => `account ${r}`),
      // Work (D123) is the owner's: the combined pages and one store's own screens under it.
      ...routes(path.join(gated, "(owner)/account/income"), "/account/income")
        .filter((r) => !listed("account").has(r))
        .map((r) => `account ${r}`),
    ];
    expect(missing).toEqual([]);
    // And nothing listed that is not a page.
    const pages = new Set([...routes(path.join(gated, "[store]")).map((r) => `store:${r}`), ...routes(path.join(gated, "platform")).map((r) => `platform:${r}`)]);
    const stale = ADMIN_PAGES.filter((p) => p.area !== "account" && !pages.has(`${p.area}:${p.path}`)).map((p) => `${p.area}:${p.path}`);
    expect(stale).toEqual([]);
    const workPages = new Set(routes(path.join(gated, "(owner)/account/income"), "/account/income"));
    expect(ADMIN_PAGES.filter((p) => p.area === "account" && p.group === "Income" && !workPages.has(p.path)).map((p) => p.path)).toEqual([]);
    expect(new Set(ADMIN_PAGES.map((p) => `${p.area}:${p.id}`)).size).toBe(ADMIN_PAGES.length);
  });

  it("finds pages by what people call things", () => {
    expect(findPages("store", "where do I refund an order")[0]?.id).toBe("order");
    expect(findPages("store", "change the colours and fonts")[0]?.id).toBe("design");
    expect(findPages("store", "abandoned cart emails")[0]?.id).toBe("cart-reminders");
    expect(findPages("store", "upload pictures")[0]?.id).toBe("media");
    expect(findPages("platform", "approve sign-ups")[0]?.id).toBe("requests");
    // Pages behind a switch are only offered when it is on.
    expect(findPages("store", "subscription box").map((p) => p.id)).not.toContain("deliveries");
    expect(findPages("store", "subscription box", { features: ["shop", "shipping", "boxes"] })[0]?.id).toBe("deliveries");
  });

  it("knows where withdrawals and returns are worked, and their rules (D153)", () => {
    expect(findPages("store", "a customer withdrew from a purchase and wants a refund")[0]?.id).toBe("returns");
    expect(findPages("store", "who pays return shipping", { owner: true })[0]?.id).toBe("returns.settings");
    // The rules are the owner's.
    expect(findPages("store", "return window", {}).map((p) => p.id)).not.toContain("returns.settings");
    const order = ADMIN_PAGES.find((p) => p.area === "store" && p.id === "return")!;
    expect(pageHref(order, { returnId: "abc-123" }, "kaffe")).toBe("/admin/kaffe/returns/abc-123");
    expect(matchPath("/admin/kaffe/returns/abc-123")).toMatchObject({ page: { id: "return" }, params: { returnId: "abc-123" }, storeSlug: "kaffe" });
    expect(matchPath("/admin/kaffe/returns")?.page.id).toBe("returns");
    expect(matchPath("/admin/kaffe/settings/returns")?.page.id).toBe("returns.settings");
    expect(ADMIN_PAGES.find((p) => p.id === "returns")?.group).toBe("Orders");
    expect(ADMIN_PAGES.find((p) => p.id === "returns.settings")?.group).toBe("Settings");
  });

  it("knows where a store's invoices and credit notes are, and their settings (D159)", () => {
    expect(findPages("store", "download the pdf of a credit note")[0]?.id).toBe("invoices");
    expect(findPages("store", "which orders are waiting for an invoice")[0]?.id).toBe("invoices");
    expect(findPages("store", "csv for my accountant")[0]?.id).toBe("invoices");
    expect(findPages("store", "change the invoice number prefix", { owner: true })[0]?.id).toBe("invoices.settings");
    // The settings are the owner's, as they change legal numbering.
    expect(findPages("store", "change the invoice number prefix", {}).map((p) => p.id)).not.toContain("invoices.settings");
    expect(matchPath("/admin/kaffe/invoices")?.page.id).toBe("invoices");
    expect(matchPath("/admin/kaffe/settings/invoices")).toMatchObject({ page: { id: "invoices.settings" }, storeSlug: "kaffe" });
    expect(ADMIN_PAGES.find((p) => p.id === "invoices")?.group).toBe("Orders");
    expect(ADMIN_PAGES.find((p) => p.id === "invoices.settings")).toMatchObject({ group: "Settings", needs: "owner" });
  });

  it("offers only what the person can open, where that is told (wave 1, 1f)", () => {
    const readOnly = (page: { id: string }) => page.id !== "campaigns";
    expect(findPages("store", "campaigns buy n pay for m").map((p) => p.id)).toContain("campaigns");
    expect(findPages("store", "campaigns buy n pay for m", { canOpen: readOnly }).map((p) => p.id)).not.toContain("campaigns");
    expect(pagesFor("store", { canOpen: () => false })).toEqual([]);
  });

  it("finds each page by its one name and the words it had before (ecosystem plan E3.7, D718)", () => {
    expect(findPages("store", "coupon")[0]?.id).toBe("discounts");
    expect(findPages("store", "discount code")[0]?.id).toBe("discounts");
    expect(findPages("store", "set up 3 for 2")[0]?.id).toBe("campaigns");
    expect(ADMIN_PAGES.find((p) => p.area === "store" && p.id === "campaigns")).toMatchObject({ title: "Automatic discounts", group: "Marketing" });
    expect(matchPath("/admin/kaffe/campaigns/abc")?.page.id).toBe("campaign");
    expect(findPages("store", "change log", { owner: true })[0]?.id).toBe("activity");
    expect(findPages("store", "activity log", { owner: true })[0]?.id).toBe("activity");
    expect(findPages("platform", "access requests")[0]?.id).toBe("requests");
    expect(findPages("platform", "illegal content notices")[0]?.id).toBe("reports");
    expect(findPages("store", "refer a friend", { features: ["shop", "bonus", "referrals"] })[0]?.id).toBe("affiliates");
  });

  it("knows the team's roles, the activity log, the legal pages and the accessibility page", () => {
    expect(matchPath("/admin/kaffe/staff/roles")?.page.id).toBe("staff.roles");
    expect(matchPath("/admin/kaffe/activity")?.page.id).toBe("activity");
    expect(matchPath("/admin/kaffe/settings/legal")?.page.id).toBe("legal");
    expect(matchPath("/admin/kaffe/settings/accessibility")?.page.id).toBe("accessibility");
    expect(matchPath("/admin/kaffe/orders/abc/terms/terms")?.page.id).toBe("order.terms");
    expect(matchPath("/admin/platform/activity")?.page.id).toBe("activity");
    // The owner's pages stay the owner's.
    for (const id of ["staff", "staff.roles", "legal", "accessibility"]) expect(ADMIN_PAGES.find((p) => p.area === "store" && p.id === id)?.needs, id).toBe("owner");
    expect(findPages("store", "two-step authenticator", { owner: true })[0]?.id).toBe("staff");
    expect(findPages("store", "make a draft privacy policy", { owner: true })[0]?.id).toBe("legal");
    expect(findPages("store", "make a draft privacy policy").map((p) => p.id)).not.toContain("legal");
  });

  it("builds addresses, and reads them back", () => {
    const order = ADMIN_PAGES.find((p) => p.area === "store" && p.id === "order")!;
    expect(pageHref(order, { orderId: "abc-123" }, "kaffe")).toBe("/admin/kaffe/orders/abc-123");
    expect(pageHref(order, {}, "kaffe")).toBeNull();
    expect(pageHref(order, { orderId: "../x" }, "kaffe")).toBeNull();
    expect(matchPath("/admin/kaffe/orders/abc-123?x=1")).toMatchObject({ page: { id: "order" }, params: { orderId: "abc-123" }, storeSlug: "kaffe" });
    expect(matchPath("/admin/kaffe/products/new")?.page.id).toBe("product.new");
    expect(matchPath("/admin/kaffe")?.page.id).toBe("overview");
    expect(matchPath("/admin/platform/stores/kaffe")?.page.id).toBe("store");
    expect(matchPath("/admin/account")?.page.id).toBe("account");
    expect(matchPath("/s/kaffe/no")).toBeNull();
  });

  it("gives the AI a short map of where things are", () => {
    const text = adminMapText("store", { owner: true });
    expect(text).toContain("Orders [orders]");
    expect(text).not.toContain("[order]");
    expect(text).not.toContain("Calendar [bookings]");
    expect(adminMapText("store", { owner: true, features: ["shop", "appointments"] })).toContain("Calendar [bookings]");
    expect(pagesFor("platform").some((p) => p.area === "store")).toBe(false);
  });

  it("finds Leads by its words, and names it in the AI's map with the CRM tools (ecosystem plan E2.8 and E2.5r, D713)", () => {
    const selling: SiteFlags = { owner: true, features: ["shop", "sales"] };
    expect(findPages("store", "leads", selling)[0]?.id).toBe("leads");
    expect(matchPath("/admin/kaffe/leads")?.page.id).toBe("leads");
    const text = adminMapText("store", selling);
    expect(text).toContain("Deals [deals]");
    expect(text).toContain("[leads]");
  });

  it("has pages behind store features (D178) and Work, offered only when they are on", () => {
    const work = ADMIN_PAGES.filter((p) => p.needs === "work");
    expect(work.length).toBeGreaterThan(0);
    expect(pagesFor("store").filter((p) => p.needs === "work")).toEqual([]);
    expect(pagesFor("store", { work: true })).toEqual(expect.arrayContaining(work.filter((p) => p.area === "store")));
    const gated = ADMIN_PAGES.filter((p) => p.feature !== undefined);
    expect(gated.every((p) => p.area === "store")).toBe(true);
    // With the shop alone on, a page behind another feature is not offered; one the shop is enough for (customers: the shop or Deals) is.
    const shopEnough = (feature: (typeof ADMIN_PAGES)[number]["feature"]) => feature === "shop" || (Array.isArray(feature) && feature.includes("shop"));
    expect(pagesFor("store", { features: ["shop"] }).filter((p) => p.feature !== undefined && !shopEnough(p.feature))).toEqual([]);
    // A website with Deals has its customers (D467: Kaizena Flow's own store is one).
    expect(pagesFor("store", { features: ["sales"] }).map((p) => p.id)).toEqual(expect.arrayContaining(["customers", "customer", "deals"]));
    // A website (D178 step 5: the online shop off) is offered none of the shop's pages: orders, products, customers, sales analytics; its
    // Overview, Live and Emails are its own (D1026).
    const website = pagesFor("store", { features: [] }).map((p) => p.id);
    for (const id of ["orders", "order", "returns", "invoices", "products", "inventory", "customers", "campaigns", "discounts", "analytics.finance", "payments", "shipping", "tax"]) {
      expect(website, id).not.toContain(id);
    }
    for (const id of ["pages", "articles", "media", "menus", "privacy", "customer.erase", "analytics.traffic", "analytics", "analytics.live", "analytics.marketing", "emails", "features", "fields"]) expect(website, id).toContain(id);
    expect(pagesFor("store", { owner: true, features: FEATURE_IDS.filter((id) => featureOn([...FEATURE_IDS], id)) })).toEqual(expect.arrayContaining(gated));
    for (const id of ["shipping", "subscriptions", "boxes", "appointments", "bookings", "business", "bonus", "referrals"] as const) {
      const base = id === "referrals" ? ["shop", "bonus"] : id === "boxes" ? ["shop", "shipping"] : ["shop"];
      expect(gated.some((p) => requirementMet([...base, id], p.feature) && !requirementMet(base, p.feature)), id).toBe(true);
    }
    // Work (D122, D123): at the owner's level, the combined pages and one store's own screens.
    expect(matchPath("/admin/account/income")?.page.id).toBe("work");
    expect(matchPath("/admin/account/income/settings")?.page.id).toBe("work.settings");
    expect(matchPath("/admin/account/income/s/kaffe/settings")).toMatchObject({ page: { id: "work.store.settings" }, storeSlug: "kaffe" });
    expect(matchPath("/admin/account/income/s/kaffe/invoices/abc")).toMatchObject({ page: { id: "work.invoice" }, params: { invoiceId: "abc" }, storeSlug: "kaffe" });
    const store = ADMIN_PAGES.find((p) => p.id === "work.store.clients")!;
    expect(pageHref(store, {}, "kaffe")).toBe("/admin/account/income/s/kaffe/clients");
    expect(pageHref(store, { store: "acme" })).toBe("/admin/account/income/s/acme/clients");
    expect(findPages("store", "log my hours with a timer").map((p) => p.id)).not.toContain("work.time");
    expect(findPages("store", "log my hours with a timer", { work: true })[0]?.id).toBe("work.time");
    // The store's own invoices (wave 1b) share these words, so a question about Income's invoices says "work" (its old name, D952).
    expect(findPages("store", "work invoice number prefix", { work: true })[0]?.id).toBe("work.store.settings");
    expect(findPages("store", "which invoices are overdue", { work: true })[0]?.id).toBe("work.invoices");
    // Where Work is switched on is always offered, or nobody could find the switch.
    expect(findPages("store", "switch on work").map((p) => p.id)).toContain("work.settings");
    expect(adminMapText("store", { owner: true })).not.toContain("[work.invoices]");
    expect(adminMapText("store", { owner: true, work: true })).toContain("Invoices [work.invoices]");
  });
});
